import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { siteContacts } from '@/components/site/contacts';
import { logEvent } from '../events';
import { esc, type RenderedMail } from './confirmation';
import { mailConfigured, sendMail } from './send';

/**
 * Сигнал студии о сорванном заказе. Покупатель нажал «Оформить заказ», а заказ не прошёл: контакты и состав ждут здесь.
 * Повтор удался — запись стирается, письма нет. За DELAY_MS не удался — студия получает письмо и связывается сама.
 * После письма контакты стираются, остаётся метка `<id>.sent`: одно оформление — одно письмо.
 */
const DIR = path.join(path.resolve(process.env.ORDER_STORE_DIR || 'data/orders'), '_failed');
/** FAILED_ORDER_DELAY_MS — только для тестов. */
const DELAY_MS = Number(process.env.FAILED_ORDER_DELAY_MS) || 10 * 60_000;
/** Почта не принимает письмо: следующая попытка через полчаса, через трое суток запись с контактами стирается. */
const RETRY_MS = 30 * 60_000;
const KEEP_MS = 3 * 24 * 3600_000;
/** Больше стольких записей разом не держим: поток поддельных сигналов не должен забить диск и ящик студии. */
const PENDING_MAX = 100;

const REASONS = {
  network: 'обрыв связи или сбой сервера',
  asset: 'картинка макета не сохранилась в браузере покупателя',
  files: 'файлы печати не собрались в браузере покупателя',
  catalog: 'товар или размер в каталоге изменился',
  rate: 'слишком много попыток подряд',
  rejected: 'сайт не принял содержимое заявки',
} as const;
export type FailedReason = keyof typeof REASONS;
export const isFailedReason = (v: string): v is FailedReason => Object.hasOwn(REASONS, v);

export interface FailedOrder {
  id: string;
  name: string;
  phone: string;
  email: string;
  telegram: string;
  delivery: string;
  /** Позиции строками: «Футболка, чёрный: M×1». */
  items: string[];
  total: number;
  reason: FailedReason;
  /** Шаг, код и ответ сервера — для разбора причины. */
  code: string;
  /** Номера частей заказа, которые сайт уже принял. */
  accepted: string[];
}
interface Stored extends FailedOrder { firstAt: string; lastAt: string; attempts: number; mailAfter: number }

const recordFile = (id: string) => path.join(DIR, `${id}.json`);
const sentFile = (id: string) => path.join(DIR, `${id}.sent`);
const read = (id: string) => readFile(recordFile(id), 'utf8').then((text) => JSON.parse(text) as Stored).catch(() => null);

async function write(record: Stored): Promise<void> {
  await mkdir(DIR, { recursive: true });
  const tmp = `${recordFile(record.id)}.tmp`;
  await writeFile(tmp, JSON.stringify(record));
  await rename(tmp, recordFile(record.id));
}

/** Запоминает неудачную попытку. Следующая неудача того же оформления отодвигает письмо. */
export async function saveFailedOrder(order: FailedOrder): Promise<void> {
  // Без почты сигнал не отправить — тогда и контакты не копим.
  if (!mailConfigured() || (await stat(sentFile(order.id)).catch(() => null))) return;
  const before = await read(order.id);
  if (!before && (await readdir(DIR).catch(() => [])).filter((n) => n.endsWith('.json')).length >= PENDING_MAX) {
    console.error('[failed-order] too many pending records, signal dropped');
    return;
  }
  const now = new Date();
  await write({
    ...order,
    firstAt: before?.firstAt ?? now.toISOString(),
    lastAt: now.toISOString(),
    attempts: (before?.attempts ?? 0) + 1,
    mailAfter: now.getTime() + DELAY_MS,
  });
}

/** Заказ всё-таки прошёл: сигнал не нужен. */
export const dropFailedOrder = (id: string) => rm(recordFile(id), { force: true });

let sending = false;

/** Шлёт студии письма о заказах, которые так и не прошли, и стирает старое. Вызывается по таймеру повторной отправки. */
export async function sendFailedOrders(): Promise<void> {
  if (sending) return;
  sending = true;
  try {
    for (const name of await readdir(DIR).catch(() => [])) {
      const file = path.join(DIR, name);
      const record = name.endsWith('.json') ? await read(name.slice(0, -5)) : null;
      const age = Date.now() - (record ? Date.parse(record.firstAt) : (await stat(file).catch(() => null))?.mtimeMs ?? Date.now());
      if (age > KEEP_MS) await rm(file, { force: true });
      else if (record && Date.now() >= record.mailAfter) await sendOne(record);
    }
  } finally {
    sending = false;
  }
}

async function sendOne(record: Stored): Promise<void> {
  try {
    if (!(await sendMail(siteContacts.email, failedOrderMail(record)))) return;
  } catch (e) {
    await write({ ...record, mailAfter: Date.now() + RETRY_MS });
    await logEvent({ event: 'failed_order_mail_failed', error: String(e).slice(0, 300) });
    return;
  }
  // Метка — раньше удаления: перезапуск между ними не даст второго письма.
  await writeFile(sentFile(record.id), '');
  await dropFailedOrder(record.id);
  await logEvent({ event: 'failed_order_mailed', reason: record.reason, code: record.code, attempts: record.attempts });
}

const time = (iso: string) =>
  new Date(iso).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

function failedOrderMail(o: Stored): RenderedMail {
  const digits = o.phone.replace(/\D/g, '');
  const phone = `+${digits}`;
  const rows: Array<[label: string, value: string, href?: string]> = [
    ['Имя', o.name],
    ['Телефон', phone, `tel:${phone}`],
    ...(o.telegram ? [['Telegram', `@${o.telegram}`, `https://t.me/${o.telegram}`] as [string, string, string]] : []),
    ['Почта', o.email, `mailto:${o.email}`],
    ['Получение', o.delivery],
  ];
  const facts = [
    `Причина: ${REASONS[o.reason]}`,
    `Попыток: ${o.attempts}`,
    `Последняя: ${time(o.lastAt)} по Москве`,
    ...(o.accepted.length ? [`Часть заказа сайт уже принял: ${o.accepted.join(', ')}. Не хватает остального`] : []),
    `Для разработчика: ${o.code}`,
  ];
  const lead = 'Покупатель заполнил оформление и нажал «Оформить заказ», но заказ не прошёл. Свяжись с ним и оформи заказ вручную.';
  const total = `Итого на сайте: ${Math.round(o.total).toLocaleString('ru-RU')} ₽`;
  const text = [
    lead, '', ...rows.map(([label, value]) => `${label}: ${value}`), '', 'Заказ:', ...o.items.map((x) => `— ${x}`), total, '', ...facts,
  ].join('\n');
  const cell = 'padding:4px 16px 4px 0;vertical-align:top;';
  const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:24px 16px;background:#ffffff;color:#050505;font:16px/24px Roboto,'Helvetica Neue',Helvetica,Arial,sans-serif;">
<div style="max-width:560px;margin:0 auto;">
<h1 style="margin:0 0 12px;font-size:24px;line-height:30px;">Покупатель не смог оформить заказ</h1>
<p style="margin:0 0 20px;">${esc(lead)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="font-size:16px;line-height:24px;">
${rows.map(([label, value, href]) => `<tr><td style="${cell}color:#595959;">${label}</td><td style="${cell}">${href ? `<a href="${esc(href)}" style="color:#050505;font-weight:700;">${esc(value)}</a>` : esc(value)}</td></tr>`).join('\n')}
</table>
<h2 style="margin:24px 0 8px;font-size:18px;line-height:24px;">Заказ</h2>
<ul style="margin:0 0 8px;padding:0 0 0 20px;">${o.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<p style="margin:0 0 24px;font-weight:700;">${esc(total)}</p>
<p style="margin:0;padding-top:16px;border-top:1px solid #cfcfcf;font-size:14px;line-height:20px;color:#595959;">${facts.map(esc).join('<br>')}</p>
</div></body></html>`;
  return { subject: `Покупатель не смог оформить заказ: ${o.name}`, html, text, attachments: [] };
}

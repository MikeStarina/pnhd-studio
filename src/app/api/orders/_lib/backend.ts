import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { logEvent } from './events';
import { orderSource, readLedger } from './ledger';
import { itemsOf, type Order, type OrderFile } from './parse';
import { findOrder, markBackendAttempt, markBackendSaved, type StoredOrder } from './store';

/**
 * Копия заявки в базе бэкенда (админка «Заявки»): без файлов, они остаются в сделке Битрикса.
 * Включается переменными окружения: ORDERS_INGEST_TOKEN (без него шаг пропускается молча — dev и e2e)
 * и ORDERS_INGEST_URL (по умолчанию `${NEXT_PUBLIC_API_URL}/api/orders/site`).
 * Сбой бэкенда не мешает заявке клиента и доставке: копия ждёт в записи заявки на диске и уходит фоновым повтором;
 * зависшую копию видно на /api/health (проверка copies).
 */
const TIMEOUT_MS = 10_000;
/** Паузы перед повторами: бэкенд может перезапускаться во время выкладки. */
const RETRY_DELAYS_MS = [5_000, 30_000, 120_000];

/** Размер картинки в пикселях из заголовка файла: PNG и JPEG. Другие форматы и повреждённые файлы — null. */
export async function imageSize(file: File): Promise<{ width: number; height: number } | null> {
  const head = new DataView(await file.slice(0, 65_536).arrayBuffer());
  if (head.byteLength >= 24 && head.getUint32(0) === 0x89504e47) {
    return { width: head.getUint32(16), height: head.getUint32(20) };
  }
  if (head.byteLength < 4 || head.getUint16(0) !== 0xffd8) return null;
  // JPEG: идём по сегментам до кадра SOF (0xC0–0xCF, кроме 0xC4, 0xC8 и 0xCC) — в нём высота и ширина.
  let at = 2;
  while (at + 9 < head.byteLength) {
    if (head.getUint8(at) !== 0xff) return null;
    const marker = head.getUint8(at + 1);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: head.getUint16(at + 5), width: head.getUint16(at + 7) };
    }
    at += 2 + head.getUint16(at + 2);
  }
  return null;
}

/** Размер в пикселях нужен только у файлов печати и исходников клиента: у превью и PDF он ни о чём не говорит. */
const SIZED_KINDS: Array<OrderFile['kind']> = ['print_png', 'client'];

async function fileInfo(f: OrderFile) {
  const size = SIZED_KINDS.includes(f.kind) ? await imageSize(f.file).catch(() => null) : null;
  return {
    name: f.name, title: f.title, kind: f.kind, side: f.side, item: f.item,
    type: f.file.type || undefined, sizeBytes: f.file.size,
    widthPx: size?.width, heightPx: size?.height,
  };
}

/** Заявка в виде, который принимает POST /api/orders/site. Качество — sourceDpi стороны: разрешение картинок клиента при печати. */
export async function backendPayload(order: Order) {
  const c = order.contacts;
  return {
    number: order.number,
    source: orderSource(order.page),
    contacts: {
      name: c.name, phone: c.phone, email: c.email, telegram: c.telegram, comment: c.comment,
      delivery: c.delivery, city: c.city, address: c.address,
    },
    promocode: order.promocode ?? null,
    total: order.total,
    items: itemsOf(order).map((item) => ({
      garment: item.garment.name, method: item.method, qty: item.qty, total: item.total, fullTotal: item.fullTotal,
      lines: item.lines.map((l) => ({ color: l.color, qty: l.qty, perItem: l.perItem, total: l.total, sizes: l.sizes })),
      prints: (item.prints ?? []).map((p) => ({ side: p.side, method: p.method, format: p.format, wCm: p.wCm, hCm: p.hCm, sourceDpi: p.sourceDpi })),
    })),
    files: await Promise.all(order.files.map(fileInfo)),
    roistat: order.roistat,
  };
}

async function send(url: string, token: string, body: string): Promise<void> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store',
  });
  if (!res.ok) throw new BackendRefused(res.status);
}

class BackendRefused extends Error {
  constructor(public status: number) {
    super(`backend_${status}`);
  }
  /** Отказ по содержимому или токену: повтор того же запроса ничего не изменит. 408 и 429 — временные. */
  get final() {
    return this.status >= 400 && this.status < 500 && this.status !== 408 && this.status !== 429;
  }
}

const ingestUrl = () => process.env.ORDERS_INGEST_URL || `${process.env.NEXT_PUBLIC_API_URL || 'https://api.pnhd.ru'}/api/orders/site`;

/** Копия заявки в админку включена: без токена (dev) шаг пропускается. */
export const ingestEnabled = () => Boolean(process.env.ORDERS_INGEST_TOKEN);

/**
 * Отправки копий, которые идут прямо сейчас. На globalThis: у приёма заявок и фонового повтора свои копии модуля,
 * и без общей метки повтор отправил бы копию второй раз поверх быстрых повторов.
 */
const sending = ((globalThis as { __backendCopyBusy?: Set<string> }).__backendCopyBusy ??= new Set<string>());

/** Одна попытка; бросает BackendRefused или сетевую ошибку. */
const sendCopy = (number: string, payload: unknown) =>
  send(ingestUrl(), process.env.ORDERS_INGEST_TOKEN ?? '', JSON.stringify(payload));

/**
 * Копия заявки в бэкенд сразу после приёма: несколько быстрых повторов (бэкенд мог перезапускаться на выкладке).
 * Если заявка сохранена на диске (`stored`), каждая попытка отмечается в её записи, а не дошедшую копию
 * дальше шлёт фоновый повтор (retryBackendCopies) — она не теряется при перезапуске сервера. Ничего не бросает.
 */
export async function forwardToBackend(number: string, payload: unknown, stored: boolean): Promise<void> {
  if (!ingestEnabled() || sending.has(number)) return;
  sending.add(number);
  let error = '';
  let attempts = 0;
  try {
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, Number(process.env.ORDERS_INGEST_RETRY_MS) || RETRY_DELAYS_MS[attempt - 1]));
      attempts = attempt + 1;
      try {
        await sendCopy(number, payload);
        if (stored) await markBackendSaved(number).catch((e) => console.error('[order]', number, 'backend mark:', e));
        await logEvent({ event: 'backend_saved', number, attempts });
        return;
      } catch (e) {
        error = String(e).slice(0, 200);
        const final = e instanceof BackendRefused && e.final;
        if (stored) await markBackendAttempt(number, final ? error : undefined).catch(() => undefined);
        if (final) break;
      }
    }
    await logEvent({ event: 'backend_failed', number, error, attempts });
  } finally {
    sending.delete(number);
  }
}

/** Пауза фонового повтора копии: 1, 2, 4… базовых пауз после быстрых повторов, не больше 60. База — минута. */
const copyBackoffMs = (attempts: number) =>
  Math.min(2 ** Math.max(attempts - RETRY_DELAYS_MS.length - 1, 0), 60) * (Number(process.env.ORDERS_INGEST_RETRY_MS) || 60_000);
/** После стольких попыток (около двух суток при паузе до часа) копия больше не шлётся сама — её видно на /api/health. */
const MAX_COPY_ATTEMPTS = 60;

/** Досылает копии, которые бэкенд не принял сразу. Вызывается фоновым повтором заявок (deliver.ts). */
export async function retryBackendCopies(orders: StoredOrder[]): Promise<void> {
  if (!ingestEnabled()) return;
  for (const listed of orders) {
    // Список прочитан в начале прохода: копию могли уже отправить быстрые повторы новой заявки.
    const m = await findOrder(listed.number);
    const copy = m?.backend;
    if (!m || !copy || copy.refused || sending.has(m.number)) continue;
    if (copy.attempts >= MAX_COPY_ATTEMPTS) {
      await markBackendAttempt(m.number, 'gave_up').catch(() => undefined);
      continue;
    }
    if (copy.lastAttemptAt && Date.now() - Date.parse(copy.lastAttemptAt) < copyBackoffMs(copy.attempts)) continue;
    sending.add(m.number);
    try {
      await sendCopy(m.number, copy.payload);
      await markBackendSaved(m.number);
      await logEvent({ event: 'backend_saved', number: m.number, attempts: copy.attempts + 1 });
    } catch (e) {
      const error = String(e).slice(0, 200);
      await markBackendAttempt(m.number, e instanceof BackendRefused && e.final ? error : undefined).catch(() => undefined);
      await logEvent({ event: 'backend_failed', number: m.number, error, attempts: copy.attempts + 1 });
    } finally {
      sending.delete(m.number);
    }
  }
}

/** Отметка «журнал перенесён» лежит рядом с журналом: переживает перезапуск и выкладку. */
const LEDGER_SENT = path.join(path.resolve(process.env.ORDER_STORE_DIR || 'data/orders'), 'ledger-sent.json');

/** Перенос, который идёт сейчас. На globalThis: у приёма заявок и фонового повтора свои копии модуля. */
const ledgerJob = globalThis as { __ledgerSending?: Promise<void> };

/**
 * Разовый перенос журнала в бэкенд: заявки, принятые до того, как сайт начал слать копии, появляются в админке
 * короткими записями (номер, дата, изделие, количество, сумма). Бэкенд не трогает заявки, которые у него уже есть,
 * поэтому сбой не страшен: следующая попытка шлёт журнал целиком. После успеха больше не повторяется.
 */
export function sendLedgerOnce(): Promise<void> {
  return (ledgerJob.__ledgerSending ??= sendLedger().finally(() => { ledgerJob.__ledgerSending = undefined; }));
}

async function sendLedger(): Promise<void> {
  const token = process.env.ORDERS_INGEST_TOKEN;
  if (!token || (await readFile(LEDGER_SENT, 'utf8').catch(() => ''))) return;
  const entries = await readLedger();
  if (!entries.length) return;
  try {
    const res = await fetch(`${ingestUrl()}/ledger`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ entries }),
      signal: AbortSignal.timeout(60_000),
      cache: 'no-store',
    });
    if (!res.ok) throw new BackendRefused(res.status);
    const created = Number(((await res.json().catch(() => null)) as { created?: number } | null)?.created) || 0;
    await writeFile(LEDGER_SENT, JSON.stringify({ at: new Date().toISOString(), count: entries.length, created }));
    await logEvent({ event: 'ledger_sent', count: entries.length, created });
  } catch (e) {
    await logEvent({ event: 'ledger_failed', error: String(e).slice(0, 200) });
  }
}


import { orderSource } from './ledger';
import { mockupSheet } from './mockup-sheet';
import { orderSections, type Order, type OrderFile } from './parse';

/** COMMENTS сделки — HTML: текст клиента экранируем, переносы строк ставим сами. */
const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Предел ожидания одного вызова: зависший Битрикс не держит заявку клиента и повторную отправку. */
const CALL_TIMEOUT_MS = 120_000;

/**
 * Схема CRM Pinhead: воронка, свои поля сделки и значения списков. Задана в CRM, на сайте не меняется.
 * Источник сделки сайт не ставит: его подставляет Roistat по номеру визита и ClientID Метрики.
 */
const CRM = {
  category: 52, // воронка «Студия»
  orderNumber: 'UF_CRM_1700558521016',
  metrikaClientId: 'UF_CRM_DCT_YA_CID',
  roistatVisit: 'UF_CRM_ROISTAT',
  project: { field: 'UF_CRM_6A7B1BE7505A0', studio: 2256 },
  /** Страница, с которой отправлена заявка: Конструктор 2500, Главная 2502, Каталог 2504, Корзина 2506. */
  page: { field: 'UF_CRM_DEAL_URL_PAGE', constructor: 2500, cart: 2506 },
} as const;


/**
 * Что уже ушло в Битрикс по заявке: сделка, подзаголовки принятых комментариев и файлы, которые он не принял.
 * Пишется в хранилище по ходу отправки. Если сервер перезапустился посреди неё, повтор продолжает с этого места:
 * догружает остальное в ту же сделку, а не создаёт вторую.
 */
export interface BitrixProgress { dealId: number; comments: string[]; failed: string[] }

/** Отметка в BitrixProgress.comments: предупреждение о недоставленных файлах уже ушло в сделку. */
const FAILED_NOTE = '__failed_note';

/**
 * Заявка в Битрикс24 через входящий вебхук (права: CRM).
 * Создаётся сделка и контакт (если клиента с таким телефоном в Битриксе ещё нет); файлы прикладываются в ленту сделки тремя комментариями: файлы клиента,
 * одна картинка со всеми макетами на изделии, PDF печати с PDF заказа. JSON макета и PNG печати менеджерам
 * не нужны и в сделку не идут. Если Битрикс не принял комментарий целиком, его файлы уходят по одному,
 * чтобы один большой файл не уронил остальные.
 *
 * @param webhook  адрес вебхука вида https://<портал>.bitrix24.ru/rest/<id>/<ключ>/
 * @param resume   что ушло при прошлой попытке; без него заявка отправляется с начала
 * @param save     запоминает ход отправки
 * @returns имена недоставленных файлов; бросает ошибку, если не создалась сделка.
 */
export async function sendToBitrix(
  o: Order, webhook: string, resume: BitrixProgress | undefined, save: (p: BitrixProgress) => Promise<void>,
): Promise<string[]> {
  const base = webhook.replace(/\/+$/, '');
  const call = async <T>(method: string, body: unknown): Promise<T> => {
    const r = await fetch(`${base}/${method}.json`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
    const json = (await r.json().catch(() => ({}))) as { result?: T; error?: string; error_description?: string };
    if (!r.ok || json.error || json.result === undefined) {
      throw new Error(`bitrix ${method}: ${json.error_description || json.error || r.status}`);
    }
    return json.result;
  };

  const progress = resume ?? { dealId: await createDeal(o, call), comments: [], failed: [] };
  if (!resume) await save(progress);
  const { dealId, failed } = progress;

  const comment = async (text: string, files: OrderFile[]) => {
    const encoded = await Promise.all(files.map(async (f) => [f.name, Buffer.from(await f.file.arrayBuffer()).toString('base64')]));
    await call('crm.timeline.comment.add', { fields: { ENTITY_ID: dealId, ENTITY_TYPE: 'deal', COMMENT: text, FILES: encoded } });
  };
  for (const g of await fileGroups(o)) {
    const batches = bySize(g.files);
    for (const [i, batch] of batches.entries()) {
      const title = batches.length > 1 ? `${g.title} (${i + 1} из ${batches.length})` : g.title;
      if (progress.comments.includes(title)) continue;
      try {
        await comment([title, ...g.notes].join('\n'), batch);
      } catch (e) {
        console.error('[order]', o.number, title, e);
        for (const f of g.fallback ?? batch) {
          await comment(`${g.title}: ${f.name}`, [f]).catch((err) => {
            console.error('[order]', o.number, err);
            failed.push(f.name);
          });
        }
      }
      progress.comments.push(title);
      await save(progress);
    }
  }
  if (failed.length && !progress.comments.includes(FAILED_NOTE)) {
    await call('crm.timeline.comment.add', {
      fields: {
        ENTITY_ID: dealId, ENTITY_TYPE: 'deal',
        COMMENT: `⚠️ Не удалось приложить файлы: ${failed.join(', ')}. Запросите макет у клиента. Копии 30 дней лежат на сервере сайта.`,
      },
    }).catch(() => undefined);
    progress.comments.push(FAILED_NOTE);
    await save(progress);
  }
  return failed;
}

type Call = <T>(method: string, body: unknown) => Promise<T>;

/**
 * Контакт с телефоном клиента, самый старый из найденных; undefined — такого нет.
 * Поиск не сработал — тоже undefined: тогда контакт создаётся, как для нового клиента.
 */
async function knownContact(o: Order, call: Call): Promise<number | undefined> {
  try {
    // Битрикс отвечает { CONTACT: [id…] }, а без совпадений — пустым массивом.
    const found = await call<{ CONTACT?: number[] } | []>('crm.duplicate.findbycomm', {
      type: 'PHONE', values: [o.contacts.phone], entity_type: 'CONTACT',
    });
    const ids = Array.isArray(found) ? [] : found.CONTACT ?? [];
    return ids.length ? Math.min(...ids) : undefined;
  } catch (e) {
    console.error('[order]', o.number, 'contact lookup:', e);
    return undefined;
  }
}

type Multi = { VALUE: string; VALUE_TYPE: string };

/**
 * Дописывает найденному контакту почту и мессенджер из заявки, которых у него ещё нет: по нику менеджер открывает
 * чат из карточки, а ChatApp связывает контакт с перепиской. Остальные поля не трогает: их мог поправить менеджер.
 */
async function addMissing(id: number, email: Multi[], im: Multi[], call: Call): Promise<void> {
  const card = await call<{ EMAIL?: Multi[]; IM?: Multi[] }>('crm.contact.get', { id });
  const missing = (wanted: Multi[], have: Multi[] = []) =>
    wanted.filter((w) => !have.some((h) => h.VALUE.toLowerCase() === w.VALUE.toLowerCase()));
  const fields = { EMAIL: missing(email, card.EMAIL), IM: missing(im, card.IM) };
  if (!fields.EMAIL.length && !fields.IM.length) return;
  await call('crm.contact.update', {
    id, fields: { ...(fields.EMAIL.length ? { EMAIL: fields.EMAIL } : {}), ...(fields.IM.length ? { IM: fields.IM } : {}) },
  });
}

/** Контакт и сделка заявки. @returns id сделки */
async function createDeal(o: Order, call: Call): Promise<number> {
  const c = o.contacts;
  const email: Multi[] = [
    { VALUE: c.email, VALUE_TYPE: 'WORK' },
    // Адрес из ника: по нему ChatApp связывает контакт с перепиской в Telegram
    ...(c.telegram ? [{ VALUE: `${c.telegram.slice(1)}@telegram.chatapp.online`, VALUE_TYPE: 'OTHER' }] : []),
  ];
  // Стандартное поле «Мессенджеры»: из карточки контакта открывается чат
  const im: Multi[] = c.telegram ? [{ VALUE: c.telegram.slice(1), VALUE_TYPE: 'TELEGRAM' }] : [];
  // Контакт — не обязательное условие: если не создался, сделка всё равно уйдёт с контактами в тексте.
  let contactId: number | undefined;
  try {
    // Клиент уже есть в Битриксе — берём его контакт: иначе каждая заявка плодит одинаковые контакты.
    contactId = await knownContact(o, call);
    if (contactId) {
      const known = contactId;
      await addMissing(known, email, im, call).catch((e) => console.error('[order]', o.number, 'contact update:', e));
    } else {
      contactId = await call<number>('crm.contact.add', {
        fields: {
          NAME: c.name,
          OPENED: 'Y',
          PHONE: [{ VALUE: c.phone, VALUE_TYPE: 'WORK' }],
          EMAIL: email,
          ...(im.length ? { IM: im } : {}),
          ADDRESS_CITY: c.city,
          ADDRESS: c.address,
        },
      });
    }
  } catch (e) {
    console.error('[order]', o.number, e);
  }

  return call<number>('crm.deal.add', {
    fields: {
      TITLE: `Конструктор № ${o.number}: ${o.garment.name}, ${o.qty} шт${o.lines.length > 1 ? `, ${o.lines.length} цв.` : ''}`,
      CATEGORY_ID: CRM.category,
      ...(contactId ? { CONTACT_ID: contactId } : {}),
      OPENED: 'Y',
      OPPORTUNITY: o.total,
      CURRENCY_ID: 'RUB',
      COMMENTS: orderSections(o)
        .map((x) => [x.title && `<b>${escapeHtml(x.title)}</b>`, ...x.lines.map(escapeHtml)].filter(Boolean).join('<br>'))
        .join('<br><br>'),
      [CRM.orderNumber]: o.number,
      [CRM.project.field]: CRM.project.studio,
      [CRM.page.field]: orderSource(o.page) === 'cart' ? CRM.page.cart : CRM.page.constructor,
      ...(o.clientId ? { [CRM.metrikaClientId]: o.clientId } : {}),
      ...(o.roistat ? { [CRM.roistatVisit]: o.roistat } : {}),
      UTM_SOURCE: o.utm.source,
      UTM_MEDIUM: o.utm.medium,
      UTM_CAMPAIGN: o.utm.campaign,
      UTM_CONTENT: o.utm.content,
      UTM_TERM: o.utm.term,
    },
    params: { REGISTER_SONET_EVENT: 'Y' },
  });
}

/**
 * Предел файлов в одном комментарии. Запрос несёт файлы в base64 и целиком собирается в памяти сервера:
 * без предела 10 файлов клиента по 50 МБ дали бы запрос больше гигабайта.
 */
const BATCH_BYTES = 30 * 1024 * 1024;

/** Файлы пачками до BATCH_BYTES по порядку; файл крупнее предела идёт отдельной пачкой. */
const bySize = (files: OrderFile[]) => files.reduce<OrderFile[][]>((batches, f) => {
  const last = batches.at(-1);
  const size = last?.reduce((n, x) => n + x.file.size, 0) ?? 0;
  return last && size + f.file.size <= BATCH_BYTES ? [...batches.slice(0, -1), [...last, f]] : [...batches, [f]];
}, []);

const SIDE_ORDER = ['front', 'back', 'pocket', 'sleeve_left', 'sleeve_right'];

const byKind = (o: Order, ...kinds: OrderFile['kind'][]) => o.files.filter((f) => kinds.includes(f.kind));

/**
 * Комментарии с файлами: подзаголовок, пояснения и файлы; fallback — что слать по одному, если Битрикс
 * не принял комментарий (без него — файлы самого комментария). Картинка макетов собирается здесь;
 * не собралась — превью идут как есть.
 */
async function fileGroups(o: Order): Promise<Array<{ title: string; notes: string[]; files: OrderFile[]; fallback?: OrderFile[] }>> {
  const previews = byKind(o, 'preview');
  const sheet = previews.length
    ? await mockupSheet(o.number, o.garment.name, previews).catch((e) => {
      console.error('[order]', o.number, 'mockup sheet:', e);
      return null;
    })
    : null;
  const print = [
    ...byKind(o, 'print_pdf').sort((a, b) => SIDE_ORDER.indexOf(a.side ?? '') - SIDE_ORDER.indexOf(b.side ?? '')),
    ...byKind(o, 'order_pdf'),
  ];
  return [
    { title: 'Файлы клиента', notes: [], files: byKind(o, 'client') },
    sheet
      ? { title: 'Макет на изделии', notes: [], files: [{ title: 'Макет на изделии', name: sheet.name, file: sheet, kind: 'preview' }], fallback: previews }
      : { title: 'Макет на изделии', notes: [], files: previews },
    {
      title: 'Файлы печати PDF в размер',
      notes: print.filter((f) => f.title.startsWith('Файл печати DTF')).map((f) => `${f.name} — DTF, текст в кривых`),
      files: print,
    },
    // Заявки, сохранённые до разметки файлов по видам: каждый файл — своим комментарием, как раньше.
    ...byKind(o, 'other').map((f) => ({ title: f.title, notes: [], files: [f] })),
  ];
}

import { orderSource } from './ledger';
import { mockupSheet } from './mockup-sheet';
import { itemsOf, orderSections, type Order, type OrderFile } from './parse';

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
 * Создаётся сделка и контакт (если клиента ещё нет в Битриксе, см. matchContact); файлы прикладываются в ленту сделки тремя комментариями: файлы клиента,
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
    // Отметка — только когда предупреждение дошло: не дошло — уйдёт при повторе после перезапуска.
    const warned = await call('crm.timeline.comment.add', {
      fields: {
        ENTITY_ID: dealId, ENTITY_TYPE: 'deal',
        COMMENT: `⚠️ Не удалось приложить файлы: ${failed.join(', ')}. Запросите макет у клиента. Копии 30 дней лежат на сервере сайта.`,
      },
    }).then(() => true, () => false);
    if (warned) {
      progress.comments.push(FAILED_NOTE);
      await save(progress);
    }
  }
  return failed;
}

type Call = <T>(method: string, body: unknown) => Promise<T>;

type Multi = { VALUE: string; VALUE_TYPE: string };
interface Card { NAME?: string | null; SECOND_NAME?: string | null; LAST_NAME?: string | null; PHONE?: Multi[]; EMAIL?: Multi[]; IM?: Multi[] }

/** Признаки, по которым заявка сверяется с контактом, — в порядке, в котором они названы в сделке. */
const SIGNS = ['телефон', 'почта', 'Telegram', 'имя'] as const;
type Sign = (typeof SIGNS)[number];

/** Сколько найденных контактов сверяем: на каждый — отдельный запрос в Битрикс. */
const CANDIDATES_MAX = 10;

/** Телефон без оформления и кода страны: «+7 (900) 555-01-01» и «89005550101» — один номер. */
const phoneKey = (v: string) => v.replace(/\D/g, '').slice(-10);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Слова имени без регистра и порядка: «Семенов Игорь» и «игорь семёнов» — одно имя. */
const nameWords = (v: string) => v.toLowerCase().replace(/ё/g, 'е').split(/[^a-zа-я0-9]+/).filter(Boolean);
const cardName = (card: Card) => [card.NAME, card.SECOND_NAME, card.LAST_NAME].filter(Boolean).join(' ');

/** Почта, мессенджер и телефон заявки в виде полей контакта Битрикса. */
function contactFields(c: Order['contacts']): { PHONE: Multi[]; EMAIL: Multi[]; IM: Multi[] } {
  const nick = c.telegram ? c.telegram.slice(1) : '';
  return {
    PHONE: [{ VALUE: c.phone, VALUE_TYPE: 'WORK' }],
    EMAIL: [
      { VALUE: c.email, VALUE_TYPE: 'WORK' },
      // Адрес из ника: по нему ChatApp связывает контакт с перепиской в Telegram
      ...(nick ? [{ VALUE: `${nick}@telegram.chatapp.online`, VALUE_TYPE: 'OTHER' }] : []),
    ],
    // Стандартное поле «Мессенджеры»: из карточки контакта открывается чат
    IM: nick ? [{ VALUE: nick, VALUE_TYPE: 'TELEGRAM' }] : [],
  };
}

/**
 * Одно ли это имя. Да, если слова совпадают полностью (порядок не важен) или одно имя целиком входит в другое
 * и общих слов не меньше двух: «Игорь Семенов» и «Семенов Игорь Петрович». Одного общего слова мало — «Игорь»
 * и «Игорь Семенов» при общем телефоне могут быть разными людьми.
 */
function sameName(a: string, b: string): boolean {
  const ours = nameWords(a);
  const theirs = nameWords(b);
  const common = ours.filter((w) => theirs.includes(w)).length;
  if (!common) return false;
  if (common === ours.length && common === theirs.length) return true;
  return common >= 2 && (common === ours.length || common === theirs.length);
}

/** Какие признаки заявки совпали с контактом. */
function matchedSigns(c: Order['contacts'], card: Card): Sign[] {
  const wanted = contactFields(c);
  const has = (list: Multi[] | undefined, value: string) => (list ?? []).some((x) => same(x.VALUE, value));
  const hit: Record<Sign, boolean> = {
    телефон: (card.PHONE ?? []).some((x) => phoneKey(x.VALUE) === phoneKey(c.phone)),
    почта: has(card.EMAIL, c.email),
    Telegram: wanted.IM.some((im) => has(card.IM, im.VALUE)) || wanted.EMAIL.slice(1).some((e) => has(card.EMAIL, e.VALUE)),
    имя: sameName(c.name, cardName(card)),
  };
  return SIGNS.filter((sign) => hit[sign]);
}

interface ContactMatch {
  /** Контакт, к которому привязать сделку; нет — создаётся новый. */
  linked?: { id: number; card: Card; signs: Sign[] };
  /** Контакт, у которого совпал только телефон: его не берём, но называем в сделке. */
  shared?: { id: number; card: Card };
}

/**
 * Сколько признаков должно совпасть, чтобы дописать контакту телефон, почту и мессенджер из заявки.
 * По одному признаку (например, только почта) сделку привязываем, но карточку не меняем: иначе чужие телефон
 * и ник попали бы в контакт другого человека с той же почтой.
 */
const SIGNS_TO_UPDATE = 2;

/**
 * Ищет контакт клиента в Битриксе по телефону, почте и нику в Telegram и сверяет найденные с заявкой.
 * Подходит контакт, у которого совпал телефон и ещё хотя бы один признак (почта, Telegram или имя), либо
 * телефон другой, но совпали почта или Telegram (клиент сменил номер). Совпал только телефон — это может быть
 * общий номер, такой контакт не берём. Из подходящих — тот, где совпадений больше, при равенстве самый старый.
 */
async function matchContact(o: Order, call: Call): Promise<ContactMatch> {
  const c = o.contacts;
  const wanted = contactFields(c);
  // Битрикс отвечает { CONTACT: [id…] }, а без совпадений — пустым массивом.
  const find = async (type: 'PHONE' | 'EMAIL', values: string[]) => {
    const found = await call<{ CONTACT?: Array<number | string> } | []>('crm.duplicate.findbycomm', { type, values, entity_type: 'CONTACT' });
    return Array.isArray(found) ? [] : (found.CONTACT ?? []).map(Number);
  };
  const ids = [...new Set([...(await find('PHONE', [c.phone])), ...(await find('EMAIL', wanted.EMAIL.map((e) => e.VALUE)))])]
    .sort((a, b) => a - b).slice(0, CANDIDATES_MAX);
  const candidates: Array<{ id: number; card: Card; signs: Sign[] }> = [];
  for (const id of ids) {
    // Карточку не удалось прочитать (удалена, нет доступа) — сверяем остальных, а не бросаем поиск.
    const card = await call<Card>('crm.contact.get', { id }).catch((e) => {
      console.error('[order]', o.number, 'contact', id, e);
      return null;
    });
    if (card) candidates.push({ id, card, signs: matchedSigns(c, card) });
  }

  const [best] = candidates
    .filter((x) => (x.signs.includes('телефон') ? x.signs.length > 1 : x.signs.includes('почта') || x.signs.includes('Telegram')))
    .sort((a, b) => b.signs.length - a.signs.length || a.id - b.id);
  return best ? { linked: best } : { shared: candidates.find((x) => x.signs.includes('телефон')) };
}

/** Строка для сделки о привязанном контакте: что совпало, что нет и менялась ли карточка. */
function linkedNote(c: Order['contacts'], { card, signs }: NonNullable<ContactMatch['linked']>): string {
  const missed = SIGNS.filter((sign) => !signs.includes(sign) && (sign !== 'Telegram' || c.telegram))
    .map((sign) => (sign === 'имя' ? `имя (в контакте — «${cardName(card)}»)` : sign));
  return [
    `Привязан существующий контакт. Совпали: ${signs.join(', ')}.`,
    missed.length ? `Не совпали: ${missed.join(', ')}.` : '',
    signs.length < SIGNS_TO_UPDATE ? 'Данные контакта не менялись: совпал один признак.' : '',
  ].filter(Boolean).join(' ');
}

/**
 * Дописывает найденному контакту телефон, почту и мессенджер из заявки, которых у него ещё нет: по нику менеджер
 * открывает чат из карточки, а ChatApp связывает контакт с перепиской. Остальные поля не трогает: их мог поправить менеджер.
 */
async function addMissing(id: number, card: Card, c: Order['contacts'], call: Call): Promise<void> {
  const wanted = contactFields(c);
  const fields = {
    PHONE: wanted.PHONE.filter((w) => !(card.PHONE ?? []).some((h) => phoneKey(h.VALUE) === phoneKey(w.VALUE))),
    EMAIL: wanted.EMAIL.filter((w) => !(card.EMAIL ?? []).some((h) => same(h.VALUE, w.VALUE))),
    IM: wanted.IM.filter((w) => !(card.IM ?? []).some((h) => same(h.VALUE, w.VALUE))),
  };
  const changed = Object.fromEntries(Object.entries(fields).filter(([, list]) => list.length));
  if (Object.keys(changed).length) await call('crm.contact.update', { id, fields: changed });
}

/** Название сделки: номер, изделие (у заявки с несколькими — их названия через запятую), штуки и цвета. */
function dealTitle(o: Order): string {
  const items = itemsOf(o);
  if (items.length > 1) {
    const names = [...new Set(items.map((x) => x.garment.name))].join(', ');
    return `Конструктор № ${o.number}: ${items.length} изд., ${names}, ${o.qty} шт`;
  }
  return `Конструктор № ${o.number}: ${o.garment.name}, ${o.qty} шт${o.lines.length > 1 ? `, ${o.lines.length} цв.` : ''}`;
}

/** Контакт и сделка заявки. @returns id сделки */
async function createDeal(o: Order, call: Call): Promise<number> {
  const c = o.contacts;
  // Поиск не сработал — контакт создаётся, как для нового клиента.
  const match = await matchContact(o, call).catch((e): ContactMatch => {
    console.error('[order]', o.number, 'contact lookup:', e);
    return {};
  });
  // Контакт — не обязательное условие: если не нашёлся и не создался, сделка всё равно уйдёт с контактами в тексте.
  let contactId: number | undefined;
  // Строка для сделки: на чём основан выбор контакта. У нового клиента без совпадений пояснять нечего.
  let note: string | undefined;
  if (match.linked) {
    const { id, card, signs } = match.linked;
    contactId = id;
    note = linkedNote(c, match.linked);
    if (signs.length >= SIGNS_TO_UPDATE) {
      await addMissing(id, card, c, call).catch((e) => console.error('[order]', o.number, 'contact update:', e));
    }
  } else {
    const { PHONE, EMAIL, IM } = contactFields(c);
    contactId = await call<number>('crm.contact.add', {
      fields: { NAME: c.name, OPENED: 'Y', PHONE, EMAIL, ...(IM.length ? { IM } : {}), ADDRESS_CITY: c.city, ADDRESS: c.address },
    }).catch((e) => {
      console.error('[order]', o.number, e);
      return undefined;
    });
    if (match.shared) {
      note = [
        contactId ? 'Создан новый контакт.' : 'Новый контакт создать не удалось.',
        `Телефон совпал с контактом «${cardName(match.shared.card)}» (ID ${match.shared.id}), но имя, почта и Telegram другие — возможно, общий номер.`,
      ].join(' ');
    }
  }

  return call<number>('crm.deal.add', {
    fields: {
      TITLE: dealTitle(o),
      CATEGORY_ID: CRM.category,
      ...(contactId ? { CONTACT_ID: contactId } : {}),
      OPENED: 'Y',
      OPPORTUNITY: o.total,
      CURRENCY_ID: 'RUB',
      // Последним разделом — как выбран контакт: менеджер видит, на чём основана привязка.
      COMMENTS: [...orderSections(o), ...(note ? [{ title: 'Контакт в CRM', lines: [note] }] : [])]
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

type FileGroup = { title: string; notes: string[]; files: OrderFile[]; fallback?: OrderFile[] };

/**
 * Комментарии с файлами: подзаголовок, пояснения и файлы; fallback — что слать по одному, если Битрикс
 * не принял комментарий (без него — файлы самого комментария). Картинка макетов собирается здесь;
 * не собралась — превью идут как есть.
 * У заявки с несколькими изделиями файлы идут по изделиям: у каждого свои файлы клиента, макеты и печать;
 * приложенное на оформлении и PDF заказа — общие, отдельными комментариями.
 */
async function fileGroups(o: Order): Promise<FileGroup[]> {
  const items = itemsOf(o);
  if (items.length === 1) return itemGroups(o, o.files, 0, '');
  const common = o.files.filter((f) => f.item === undefined);
  const groups: FileGroup[] = [{ title: 'Файлы клиента', notes: [], files: common.filter((f) => f.kind === 'client') }];
  for (const [k, item] of items.entries()) {
    groups.push(...await itemGroups(o, o.files.filter((f) => f.item === k), k, ` — изделие ${k + 1} из ${items.length}`, item.garment.name));
  }
  return [...groups, { title: 'PDF заказа', notes: [], files: common.filter((f) => f.kind === 'order_pdf') }];
}

/** Комментарии с файлами одного изделия; у заявки с одним изделием — все её файлы и подзаголовки без пометки изделия. */
async function itemGroups(o: Order, files: OrderFile[], k: number, suffix: string, garment = o.garment.name): Promise<FileGroup[]> {
  const byKind = (...kinds: OrderFile['kind'][]) => files.filter((f) => kinds.includes(f.kind));
  const notes = suffix ? [garment] : [];
  const previews = byKind('preview');
  const sheet = previews.length
    ? await mockupSheet(o.number, garment, previews, suffix ? `${o.number}_${k + 1}_maket.jpg` : undefined).catch((e) => {
      console.error('[order]', o.number, 'mockup sheet:', e);
      return null;
    })
    : null;
  const print = [
    ...byKind('print_pdf').sort((a, b) => SIDE_ORDER.indexOf(a.side ?? '') - SIDE_ORDER.indexOf(b.side ?? '')),
    ...byKind('order_pdf'),
  ];
  const mockups = `Макет на изделии${suffix}`;
  return [
    { title: `Файлы клиента${suffix}`, notes, files: byKind('client') },
    sheet
      ? { title: mockups, notes, files: [{ title: 'Макет на изделии', name: sheet.name, file: sheet, kind: 'preview' }], fallback: previews }
      : { title: mockups, notes, files: previews },
    {
      title: `Файлы печати PDF в размер${suffix}`,
      notes: [...notes, ...print.filter((f) => f.title.startsWith('Файл печати DTF')).map((f) => `${f.name} — DTF, текст в кривых`)],
      files: print,
    },
    // Заявки, сохранённые до разметки файлов по видам: каждый файл — своим комментарием, как раньше.
    ...byKind('other').map((f) => ({ title: f.title, notes: [], files: [f] })),
  ];
}

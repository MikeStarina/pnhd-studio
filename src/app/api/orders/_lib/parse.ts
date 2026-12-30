import { createHash } from 'node:crypto';
import { fetchCatalog } from '@/features/constructor/api/catalog';
import { MAX_ORDER_ITEMS } from '@/features/constructor/config/order-limits';
import { PROMO_TEXT } from '@/features/constructor/config/promo';
import { fileExt, PRINT_FILES } from '@/features/constructor/config/print-files';
import { UPLOADS_FIELD } from '@/features/constructor/config/uploads';
import type { SideBounds } from '@/features/constructor/model/pricing';
import { printKeys, printRuns, type PrintKeys } from '@/features/constructor/model/printRun';
import { methodsLabel, type DesignLayer, type Garment, type PrintMethod, type Side } from '@/features/constructor/model/types';
import { newOrderNumber, ORDER_NUMBER } from './number';
import { priceOrder, requestedQty, type RequestedLine } from './price';
import { findPromocode } from './promocode';
import { readUpload } from './uploads';
import { designPromoRatio, designPromoTotal } from '@/features/constructor/cart/promocode';
import { printPdf } from './print-pdf';
import { findOrder } from './store';
import { telegramNick } from '@/app/utils/telegram';
import { isOrderNote } from '@/features/constructor/config/order-notes';
import { MIN_DPI } from '@/features/constructor/model/quality';

/** Проверенная заявка: всё, что пришло от клиента, обрезано и приведено к типам. */
export interface Order {
  number: string;
  /** Отпечаток содержимого заявки (sha256 поля order без аналитики) — по нему узнаётся повторная отправка. */
  fingerprint: string;
  garment: { name: string };
  method: string;
  /** Цвета заявки: у каждого свои размеры и цена за штуку. */
  lines: OrderLine[];
  /** Всего штук по всем цветам. */
  qty: number;
  /** Сумма к оплате, посчитанная сервером по каталогу и прайсу (см. price.ts) и промокоду; цена от клиента не принимается. */
  total: number;
  /** Промокод оформления снизил сумму: код, скидка в процентах и сумма без него. */
  promocode?: { name: string; percent: number; fullTotal: number };
  /** Печать по сторонам: формат и габарит, в порядке OrderLine.sides. */
  prints: Array<{
    side: Side; method: PrintMethod; format: string; wCm: number; hCm: number;
    /** Самое слабое разрешение картинок клиента на стороне, как посчитал конструктор. Нет — только текст, вектор или старая заявка. */
    sourceDpi?: number;
  }>;
  /**
   * Заявка сохранена до разбивки цены (store.ts, loadOrder): нет prints, warnings и цен изделия и печати в строках.
   * Печать у неё — готовыми строками прежнего вида, позиция выводится без разбивки.
   */
  legacy?: { sides: string[] };
  /** Что менеджеру проверить до счёта: принт крупнее формата — строки для блока «Проверить». */
  warnings: string[];
  /** Цена изделия снижена по акции (config/promo.ts) */
  promo: boolean;
  contacts: { name: string; phone: string; email: string; telegram: string; delivery: 'pickup' | 'delivery'; city: string; address: string; comment: string };
  utm: Record<string, string>;
  /** ClientID Метрики посетителя: по нему сделка сводится с визитом и рекламой (офлайн-конверсии). Пусто — счётчик не ответил. */
  clientId: string;
  /** Откуда посетитель пришёл в конструктор: header, footer, home, catalog, product, direct… */
  source: string;
  page: string;
  /** Номер визита Roistat (кука roistat_visit): по нему Roistat ставит сделке источник. */
  roistat: string;
  files: OrderFile[];
  /** Файлы для печати от клиента, которые не приняли: формат не сошёлся с расширением. */
  rejectedFiles: string[];
  /**
   * Все изделия заявки по порядку — только когда их несколько. Поля garment, method, lines, prints выше повторяют
   * первое изделие, qty и total — сумма по всем. Читать изделия — через itemsOf.
   */
  items?: OrderItem[];
}

/** Изделия заявки: у заявки с одним изделием (и у сохранённых прежде) оно собирается из полей самой заявки. */
export const itemsOf = (o: Pick<Order, 'garment' | 'method' | 'lines' | 'prints' | 'qty' | 'total' | 'promo' | 'legacy' | 'promocode' | 'items'>): OrderItem[] =>
  o.items ?? [{
    garment: o.garment, method: o.method, lines: o.lines, prints: o.prints, qty: o.qty, total: o.total,
    fullTotal: o.promocode?.fullTotal ?? o.total, promo: o.promo, legacy: o.legacy,
  }];

/**
 * Изделие заявки. Корзина с несколькими изделиями со своим принтом уходит одной заявкой: у каждого изделия своя модель,
 * метод, цвета и печать. Если изделие одно, поля Order.garment, lines, prints… и есть оно (см. itemsOf).
 */
export interface OrderItem {
  garment: { name: string };
  method: string;
  lines: OrderLine[];
  prints: Order['prints'];
  qty: number;
  /** Сумма изделия к оплате: с промокодом, если он действует. */
  total: number;
  /** Сумма изделия без промокода. */
  fullTotal: number;
  promo: boolean;
  legacy?: Order['legacy'];
}

export interface OrderLine {
  color: string;
  sizes: Array<[size: string, qty: number]>;
  qty: number;
  /** Цена изделия за штуку с учётом акции и без неё. */
  garment: number;
  garmentFull: number;
  /** Цена печати каждой стороны за штуку: у белой ткани своя. */
  sides: Array<{ side: Side; price: number; /** Цена снижена за тираж: сколько вещей с этим принтом. */ run?: number }>;
  perItem: number;
  total: number;
}

/**
 * Вид файла заявки — по нему канал раскладывает файлы:
 * client — картинки из конструктора и файлы, приложенные на оформлении; preview — изделие с принтом;
 * print_png — файл печати из конструктора; print_pdf — файл печати в размер; order_pdf — сводка заказа;
 * design_json — слои макета; other — заявка сохранена до этого поля.
 */
export type FileKind = 'client' | 'preview' | 'print_png' | 'print_pdf' | 'order_pdf' | 'design_json' | 'other';

export interface OrderFile {
  /** Что это за файл — для подписи в канале заявок. */
  title: string;
  /** Имя с номером заказа в начале. */
  name: string;
  file: File;
  kind: FileKind;
  /** У превью: цвет и сторона — подписи на общей картинке макетов. У PDF печати — сторона для порядка в сделке. */
  color?: string;
  side?: Side;
  /** Номер изделия заявки (с нуля). Нет у общих файлов — приложенных на оформлении и PDF заказа — и у сохранённых до этого поля. */
  item?: number;
}

export class BadOrder extends Error {
  /** `detail` — для журнала событий: что именно не так, без данных клиента. */
  constructor(public code: string, public status = 400, public detail?: string) {
    super(code);
  }
}

/** Та же заявка уже принята: второй раз в канал не отправляем, клиенту отвечаем тем же номером. */
export class DuplicateOrder extends Error {
  constructor(public number: string) {
    super('duplicate');
  }
}

export const SIDE_NAME: Record<string, string> = {
  front: 'перед', back: 'спина', pocket: 'карман', sleeve_left: 'левый рукав', sleeve_right: 'правый рукав',
};
/** Превью по цветам: индекс — номер строки заявки. Подпись берётся из цвета строки в parseOrder. */
const PREVIEW_KEY = /^preview_(\d|1\d)_(front|back|pocket|sleeve_left|sleeve_right)$/;
const PRINT_KEY = /^print_(front|back|pocket|sleeve_left|sleeve_right)$/;
const METHODS = ['dtf', 'dtg'];
const UTM_KEYS = ['source', 'medium', 'campaign', 'content', 'term'];
const MB = 1024 * 1024;
/** Не больше цветов у изделия заявки: по ним же нумеруются превью. */
const MAX_LINES = 20;
/** Предел названия размера, как у бэкенда: детские длинные («12-14 лет 140-146 см»), обрезанный размер в каталоге не найдётся. */
export const SIZE_NAME_MAX = 40;
/** Общий предел размера всех файлов заявки с одним изделием. */
const TOTAL_MAX_MB = 300;
/** То же для заявки с несколькими изделиями: у каждого свои файлы печати и превью, но не по 300 МБ на каждое. */
const TOTAL_MAX_MULTI_MB = 450;
/** Предел всего запроса: файлы плюс запас на JSON заявки и разметку multipart. Проверяется до чтения тела, когда число изделий ещё не известно. */
const BODY_MAX = (TOTAL_MAX_MULTI_MB + 5) * MB;
const PNG = ['image/png'];
const IMAGES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

/** Какие поля с файлами принимаем: шаблон имени поля, типы, предел размера, подпись. */
const FILE_RULES: Array<{ key: RegExp; types: string[]; maxMb: number; kind: FileKind; title: (m: RegExpMatchArray) => string }> = [
  { key: PREVIEW_KEY, types: PNG, maxMb: 20, kind: 'preview', title: (m) => `Макет на изделии: ${SIDE_NAME[m[2]]}` },
  { key: PRINT_KEY, types: PNG, maxMb: 80, kind: 'print_png', title: (m) => `Файл печати: ${SIDE_NAME[m[1]]}` },
  // Число картинок в конструкторе не ограничено: 1000 — с запасом, общий предел размера всё равно действует.
  { key: /^original_\d{1,3}$/, types: IMAGES, maxMb: 15, kind: 'client', title: () => 'Файл клиента' },
  { key: /^print_vector_(front|back|pocket|sleeve_left|sleeve_right)$/, types: ['application/pdf'], maxMb: 80, kind: 'print_pdf', title: (m) => `Файл печати DTF, текст в кривых (PDF): ${SIDE_NAME[m[1]]}` },
  { key: /^order_pdf$/, types: ['application/pdf'], maxMb: 20, kind: 'order_pdf', title: () => 'PDF заказа' },
  { key: /^design_json$/, types: ['application/json'], maxMb: 5, kind: 'design_json', title: () => 'Данные макета (JSON): слои, положение, шрифты' },
];

const rub = (n: number) => `${n.toLocaleString('ru-RU')} ₽`;
/** Вещей с тем же принтом в соседних заявках одного заказа — с запасом. */
const RUN_EXTRA_MAX = 10_000;
/** Цвета в каталоге со строчной буквы («черный»), в начале строки — с заглавной. */
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Строка для менеджера под нечёткими картинками: что клиент выбрал на оформлении. none — заявка без выбора (старая вкладка). */
const LOW_QUALITY_NOTE = {
  help: 'Клиент просит помочь с макетом — связаться до печати',
  as_is: 'Клиент выбрал печатать как есть, о нечёткости предупреждён',
  none: 'Клиент не выбрал, как печатать, — уточнить до печати',
} as const;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
/** Имя файла без путей и управляющих символов. */
const safeName = (name: string, fallback: string) =>
  name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '').slice(-80) || fallback;

/**
 * Расширение по типу и проверка начала файла: тип присылает клиент, поэтому верим только содержимому.
 * Расширение ставим сами — иначе под видом картинки менеджеру придёт, например, .exe или .html.
 */
const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((x, i) => b[at + i] === x);
const FILE_KINDS: Record<string, { ext: string; looksRight: (head: Uint8Array) => boolean }> = {
  'image/png': { ext: 'png', looksRight: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
  'image/jpeg': { ext: 'jpg', looksRight: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  'image/webp': { ext: 'webp', looksRight: (b) => startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8) },
  'image/svg+xml': { ext: 'svg', looksRight: (b) => new TextDecoder().decode(b).toLowerCase().includes('<svg') },
  'application/json': { ext: 'json', looksRight: (b) => b[0] === 0x7b },
  'application/pdf': { ext: 'pdf', looksRight: (b) => startsWith(b, [0x25, 0x50, 0x44, 0x46, 0x2d]) },
};
/**
 * Файлы для печати от клиента (config/print-files.ts): тип от браузера у .ai, .cdr, .psd ненадёжен, поэтому
 * формат узнаём по началу файла и принимаем, только если он сходится с расширением.
 */
const PRINT_FILE_KINDS: Array<{ exts: string[]; looksRight: (head: Uint8Array) => boolean }> = [
  { exts: ['pdf', 'ai'], looksRight: (b) => startsWith(b, [0x25, 0x50, 0x44, 0x46, 0x2d]) },
  { exts: ['ai', 'eps', 'ps'], looksRight: (b) => startsWith(b, [0x25, 0x21, 0x50, 0x53]) },
  { exts: ['eps'], looksRight: (b) => startsWith(b, [0xc5, 0xd0, 0xd3, 0xc6]) },
  { exts: ['psd', 'psb'], looksRight: (b) => startsWith(b, [0x38, 0x42, 0x50, 0x53]) },
  { exts: ['cdr'], looksRight: (b) => startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x43, 0x44, 0x52], 8) },
  // CorelDRAW с версии X4 и все ZIP-архивы начинаются одинаково.
  { exts: ['zip', 'cdr'], looksRight: (b) => startsWith(b, [0x50, 0x4b, 0x03, 0x04]) },
  { exts: ['rar'], looksRight: (b) => startsWith(b, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07]) },
  { exts: ['tif', 'tiff'], looksRight: (b) => startsWith(b, [0x49, 0x49, 0x2a, 0x00]) || startsWith(b, [0x4d, 0x4d, 0x00, 0x2a]) },
  { exts: ['png'], looksRight: FILE_KINDS['image/png'].looksRight },
  { exts: ['jpg', 'jpeg'], looksRight: FILE_KINDS['image/jpeg'].looksRight },
  { exts: ['webp'], looksRight: FILE_KINDS['image/webp'].looksRight },
  { exts: ['svg'], looksRight: FILE_KINDS['image/svg+xml'].looksRight },
  { exts: ['heic', 'heif'], looksRight: (b) => startsWith(b, [0x66, 0x74, 0x79, 0x70], 4) },
];
const PRINT_FILE_KEY = /^attachment_(\d)$/;

/** Сколько байт начала файла читаем для проверки: у SVG из графических редакторов перед <svg бывают длинный заголовок и комментарии. */
const HEAD_BYTES = 64 * 1024;

const readHead = async (file: File) => new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());

/** Почему файл отклонён — в журнал событий: поле, заявленный тип, размер и первые байты. Имени файла нет: его придумал клиент. */
const fileDetail = (key: string, file: File, head: Uint8Array) =>
  `${key.slice(0, 40)}, ${file.type.slice(0, 40) || 'без типа'}, ${file.size} байт, начало ${Buffer.from(head.subarray(0, 12)).toString('hex') || 'пусто'}`;

/** Хост, на котором открыт сайт; за прокси — из x-forwarded-host. */
const siteHost = (req: Request) => (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '').split(',')[0].trim();
const originHost = (origin: string) => {
  try {
    return new URL(origin).host;
  } catch {
    return '';
  }
};

/** Запрос пришёл со страницы этого сайта или без Origin (не из браузера). */
export const sameOrigin = (req: Request) => {
  const origin = req.headers.get('origin');
  return !origin || originHost(origin) === siteHost(req);
};

/** Изделие заявки так, как его прислал клиент: метод, цвета с размерами и габарит принта. Файлы изделия — в полях с префиксом `i<номер>_` (у первого префикса нет). */
interface RawItem { method: string; lines: unknown[]; printSizes: unknown; runExtra: Record<string, unknown> }
const FILE_PREFIX = /^i(\d{1,2})_(.+)$/;

/** Разбирает и проверяет multipart-заявку. Бросает BadOrder с кодом ошибки. */
export async function parseOrder(req: Request): Promise<Order> {
  // Браузер шлёт Origin с каждым POST: заявку с чужого сайта не принимаем.
  if (!sameOrigin(req)) throw new BadOrder('bad_origin', 403);
  // Размер проверяем до formData(): она читает всё тело в память.
  const length = Number(req.headers.get('content-length'));
  if (!length) throw new BadOrder('length_required', 411);
  if (length > BODY_MAX) throw new BadOrder('file_too_large', 413);
  if (!req.headers.get('content-type')?.includes('multipart/form-data')) throw new BadOrder('bad_content_type', 415);
  let form: FormData;
  let raw: Record<string, unknown>;
  let fingerprint: string;
  try {
    form = await req.formData();
    raw = obj(JSON.parse(String(form.get('order') ?? '')));
    // Аналитика в отпечаток не входит: номер посетителя Метрика может отдать только со второй попытки, а заявка та же.
    // runExtra (и у изделий в items) — про соседние заявки заказа: их могли поправить перед повтором, а эта прежняя.
    const content = Object.entries(raw).filter(([key]) => !ANALYTICS_FIELDS.has(key) && key !== 'runExtra');
    fingerprint = createHash('sha256').update(JSON.stringify(content, (key, v) => (key === 'runExtra' ? undefined : v))).digest('hex');
  } catch {
    throw new BadOrder('bad_request');
  }

  const number = await claimNumber(str(raw.number, 20), fingerprint);
  // Номер занят до записи заявки на диск (route.ts освобождает его после saveOrder); отказ при разборе освобождает сразу.
  return readOrder(req, form, raw, number, fingerprint).catch((e) => {
    releaseNumber(number);
    throw e;
  });
}

/** Поля заявки с аналитикой: по ним повтор той же заявки не отличается. */
const ANALYTICS_FIELDS = new Set(['clientId', 'utm', 'source', 'page']);

/**
 * Номера заявок, которые сейчас принимаются, — до записи на диск. Повтор той же заявки ждёт первую и узнаётся по её
 * записи: иначе две одновременные отправки (обрыв связи и «Повторить») прошли бы обе. Сервер один — хватает памяти процесса.
 */
const receiving = new Map<string, { done: Promise<void>; free: () => void }>();

function hold(number: string): string {
  let free = () => {};
  const done = new Promise<void>((resolve) => { free = resolve; });
  receiving.set(number, { done, free });
  return number;
}

/** Заявка с этим номером записана на диск или отклонена: следующая с тем же номером проверяется по записи. */
export function releaseNumber(number: string): void {
  receiving.get(number)?.free();
  receiving.delete(number);
}

/**
 * Номер заявки, занятый до записи на диск. Номер от клиента берём, если он свободен. Та же заявка с ним уже принята
 * (сбой сети, двойное нажатие) — DuplicateOrder; другая заявка с чужим или старым номером получает новый.
 */
async function claimNumber(asked: string, fingerprint: string): Promise<string> {
  if (!ORDER_NUMBER.test(asked)) return hold(await newOrderNumber());
  for (let busy = receiving.get(asked); busy; busy = receiving.get(asked)) await busy.done;
  // Между проверкой выше и этой строкой нет await: второй запрос с тем же номером не проскочит.
  hold(asked);
  const known = await findOrder(asked);
  if (!known) return asked;
  releaseNumber(asked);
  if (known.fingerprint === fingerprint) throw new DuplicateOrder(asked);
  return hold(await newOrderNumber());
}

/** Слои макета из design.json; не разобрался — пусто: принт просто не сложится в тираж с другими вещами. */
async function designLayers(file: File): Promise<DesignLayer[]> {
  try {
    const { layers } = obj(JSON.parse(await file.text()));
    return (Array.isArray(layers) ? layers.map(obj) : []).filter((l) => typeof l.side === 'string' && l.side in SIDE_NAME) as unknown as DesignLayer[];
  } catch {
    return [];
  }
}

/** Отпечатки принтов изделия: своя картинка — по содержимому файла original_<номер>, картинка сайта — по адресу. */
const orderPrintKeys = (layers: DesignLayer[], imageIds: Map<number, string>): PrintKeys =>
  printKeys(layers, (l) => {
    const { original, src } = l as { original?: unknown; src?: unknown };
    return typeof original === 'number' ? imageIds.get(original) ?? null : typeof src === 'string' ? src : null;
  });

/** Файлы, загруженные частями до заявки (_lib/uploads.ts), встают в её поля: дальше они проверяются как присланные в ней. */
async function addUploads(form: FormData, totalMaxMb: number): Promise<void> {
  const value = form.get(UPLOADS_FIELD);
  if (typeof value !== 'string') return;
  let refs: Array<[string, Record<string, unknown>]>;
  try {
    refs = Object.entries(obj(JSON.parse(value))).map(([key, ref]) => [key, obj(ref)]);
  } catch {
    throw new BadOrder('bad_request');
  }
  // До чтения с диска: файлы читаются в память целиком.
  if (!refs.every(([, ref]) => Number.isSafeInteger(ref.size) && Number(ref.size) > 0)) throw new BadOrder('bad_request');
  if (refs.reduce((sum, [, ref]) => sum + Number(ref.size), 0) > totalMaxMb * MB) throw new BadOrder('file_too_large', 413);
  for (const [key, ref] of refs) {
    const data = await readUpload(str(ref.id, 64), Number(ref.size));
    if (!data) throw new BadOrder('uploads_missing', 410);
    form.append(key, new File([new Uint8Array(data)], str(ref.name, 200) || key, { type: str(ref.type, 100) }));
  }
}

/** Содержимое заявки под занятым номером: изделия, файлы, контакты, цена. */
async function readOrder(req: Request, form: FormData, raw: Record<string, unknown>, number: string, fingerprint: string): Promise<Order> {
  // Изделия: первое — в самой заявке, остальные (корзина с несколькими изделиями) — в items.
  const rest = Array.isArray(raw.items) ? raw.items.map(obj) : [];
  if (rest.length >= MAX_ORDER_ITEMS) throw new BadOrder('bad_request');
  const rawItems: RawItem[] = [raw, ...rest].map((x) => ({
    method: str(x.method, 8), lines: Array.isArray(x.lines) ? x.lines : [], printSizes: x.printSizes, runExtra: obj(x.runExtra),
  }));
  const totalMaxMb = rawItems.length > 1 ? TOTAL_MAX_MULTI_MB : TOTAL_MAX_MB;
  await addUploads(form, totalMaxMb);

  // Файлы: только ожидаемые поля, по одному на поле, нужного типа и размера.
  const files: OrderFile[] = [];
  const rejectedFiles: string[] = [];
  const seen = new Set<string>();
  const printPx = rawItems.map((): Partial<Record<Side, { w: number; h: number }>> => ({}));
  const printFiles = rawItems.map((): Partial<Record<Side, File>> => ({}));
  // Отпечатки картинок клиента (по номеру original_<номер>) и слои: по ним узнаются одинаковые принты.
  const imageIds = rawItems.map(() => new Map<number, string>());
  const layers = rawItems.map((): DesignLayer[] => []);
  let totalSize = 0;
  for (const [key, v] of form.entries()) {
    if (typeof v === 'string') continue;
    const attachment = key.match(PRINT_FILE_KEY);
    if (attachment) {
      if (seen.has(key)) throw new BadOrder('bad_file_field');
      seen.add(key);
      if (v.size > PRINT_FILES.maxMb * MB) throw new BadOrder('file_too_large', 413);
      totalSize += v.size;
      if (totalSize > totalMaxMb * MB) throw new BadOrder('file_too_large', 413);
      // Нераспознанный файл заявку не роняет: менеджер увидит его имя в тексте и запросит макет иначе.
      const ext = fileExt(v.name);
      const head = await readHead(v);
      if (!PRINT_FILE_KINDS.some((k) => k.exts.includes(ext) && k.looksRight(head))) {
        rejectedFiles.push(safeName(v.name, key));
        continue;
      }
      const base = safeName(v.name.replace(/\.[^.]*$/, ''), key);
      files.push({ title: 'Файл для печати от клиента', name: `${number}_file_${attachment[1]}_${base}.${ext}`, file: v, kind: 'client' });
      continue;
    }
    // Поле изделия: «i1_print_front» — файл второго изделия, без префикса — первого.
    const prefixed = key.match(FILE_PREFIX);
    const item = prefixed ? Number(prefixed[1]) : 0;
    const field = prefixed ? prefixed[2] : key;
    if (prefixed && (item === 0 || item >= rawItems.length)) throw new BadOrder('bad_file_field');
    const rule = FILE_RULES.find((r) => r.key.test(field));
    // PDF заказа один на заявку: в полях изделий его нет.
    if (!rule || seen.has(key) || (prefixed && rule.kind === 'order_pdf')) throw new BadOrder('bad_file_field');
    seen.add(key);
    if (v.size > rule.maxMb * MB) throw new BadOrder('file_too_large', 413);
    totalSize += v.size;
    if (totalSize > totalMaxMb * MB) throw new BadOrder('file_too_large', 413);
    const head = await readHead(v);
    // Тип картинки клиента браузер ставит по расширению, а внутри бывает другой формат (JPG под именем .png):
    // узнаём его по содержимому. Остальные файлы собирает сам сайт — у них тип обязан совпасть.
    const isOriginal = rule.kind === 'client';
    if (isOriginal) imageIds[item].set(Number(field.slice('original_'.length)), createHash('sha256').update(Buffer.from(await v.arrayBuffer())).digest('hex'));
    if (rule.kind === 'design_json') layers[item] = await designLayers(v);
    const type = isOriginal ? rule.types.find((t) => FILE_KINDS[t].looksRight(head)) : v.type;
    if (isOriginal && !type) {
      // Как и нераспознанный файл для печати, заявку не роняет: принт целиком есть в файле печати.
      rejectedFiles.push(safeName(v.name, field));
      continue;
    }
    if (!type || !rule.types.includes(type) || !FILE_KINDS[type].looksRight(head)) {
      throw new BadOrder('bad_file', 400, fileDetail(key, v, head));
    }
    const kind = FILE_KINDS[type];
    const m = field.match(rule.key)!;
    // Размер файла печати в пикселях — из заголовка PNG (IHDR): по нему сервер считает габарит принта.
    if (PRINT_KEY.test(field)) {
      if (head.length < 24) throw new BadOrder('bad_file', 400, fileDetail(key, v, head));
      const dv = new DataView(head.buffer, head.byteOffset);
      printPx[item][m[1] as Side] = { w: dv.getUint32(16), h: dv.getUint32(20) };
      printFiles[item][m[1] as Side] = v;
    }
    // Превью по цветам: индекс — номер строки изделия, в подписи нужен её цвет.
    const pv = field.match(PREVIEW_KEY);
    const color = pv ? str(obj(rawItems[item].lines[Number(pv[1])]).color, 60) : '';
    const title = pv ? `Макет на изделии: ${color ? `${color}, ` : ''}${SIDE_NAME[pv[2]]}` : rule.title(m);
    // Файлы клиента нумеруем: два из них могут называться одинаково (на iPhone все фото — image.jpg).
    // Файлы второго и следующих изделий — с номером изделия: у разных изделий имена полей одинаковые.
    const tag = item ? `${number}_${item + 1}` : number;
    const base = safeName(v.name.replace(/\.[^.]*$/, ''), field);
    const name = field.startsWith('original_') ? `${tag}_${field.slice('original_'.length)}_${base}` : `${tag}_${base}`;
    files.push({
      title, name: `${name}.${kind.ext}`, file: type === v.type ? v : new File([v], v.name, { type }), kind: rule.kind,
      ...(rule.kind === 'order_pdf' ? {} : { item }),
      ...(pv ? { color, side: pv[2] as Side } : {}),
      ...(rule.kind === 'print_pdf' ? { side: m[1] as Side } : {}),
    });
  }
  if (!printPx.every((px) => Object.keys(px).length)) throw new BadOrder('no_print_file');

  const c = obj(raw.contacts);
  // Ника нет у заявок со старых страниц, открытых до выкладки поля: такие принимаем
  const telegram = str(c.telegram, 100) ? telegramNick(str(c.telegram, 100)) : '';
  if (telegram === null) throw new BadOrder('bad_contacts');
  const contacts = {
    name: str(c.name, 100), phone: str(c.phone, 30), email: str(c.email, 100),
    telegram,
    // Без поля delivery (старые клиенты) — доставка, если указан город.
    delivery: (c.delivery === 'delivery' || (c.delivery === undefined && str(c.city, 100)) ? 'delivery' : 'pickup') as 'pickup' | 'delivery',
    city: str(c.city, 100), address: str(c.address, 200), comment: str(c.comment, 1500),
  };
  if (contacts.delivery === 'pickup') { contacts.city = ''; contacts.address = ''; }
  const okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contacts.email);
  if (!contacts.name || contacts.phone.replace(/\D/g, '').length < 5 || !okEmail || (contacts.delivery === 'delivery' && !contacts.city)) {
    throw new BadOrder('bad_contacts');
  }
  if (c.consent !== true) throw new BadOrder('no_consent');

  if (!rawItems.every((x) => METHODS.includes(x.method))) throw new BadOrder('bad_method');

  let catalog: Garment[];
  try {
    catalog = await fetchCatalog();
  } catch {
    throw new BadOrder('catalog_unavailable', 503);
  }
  // От клиента берём только что и сколько: изделие (productId) и количество по размерам. Цену считает сервер.
  const asked = rawItems.map((x) => {
    const requested: RequestedLine[] = x.lines.slice(0, MAX_LINES).map(obj).map((l) => ({
      productId: str(l.productId, 40),
      sizes: Object.fromEntries(Object.entries(obj(l.sizes))
        .slice(0, 40)
        .map(([key, n]): [string, number] => [str(key, SIZE_NAME_MAX), Math.round(Number(n))])
        .filter(([key, n]) => key && n > 0 && n <= 999)),
    })).filter((l) => l.productId && Object.keys(l.sizes).length);
    if (!requested.length) throw new BadOrder('no_sizes');
    return { requested, qty: requestedQty(catalog, requested) };
  });
  // Тираж одинаковых принтов сервер считает сам, по содержимому картинок.
  const runs = printRuns(rawItems.map((x, k) => ({
    method: x.method as PrintMethod, keys: orderPrintKeys(layers[k], imageIds[k]), qty: asked[k].qty,
  })));
  const pricedItems = rawItems.map((x, k) => {
    const { requested, qty } = asked[k];
    // Соседних заявок того же заказа (больше MAX_ORDER_ITEMS изделий) сервер не видит: число вещей в них — от клиента,
    // и менеджер сверяет его по строке в «Проверить».
    const outside = Object.fromEntries((Object.keys(printPx[k]) as Side[])
      .map((side): [Side, number] => [side, Math.round(Number(x.runExtra[side]))])
      .filter(([, n]) => n > 0 && n <= RUN_EXTRA_MAX)) as Partial<Record<Side, number>>;
    const itemRuns = { ...runs[k], ...Object.fromEntries((Object.entries(outside) as Array<[Side, number]>).map(([side, n]) => [side, (runs[k][side] ?? qty) + n])) };
    // Габарит принта, который посчитал конструктор: сервер возьмёт не меньше, чем выходит по файлу печати.
    const claimed: SideBounds = {};
    const sourceDpi: Partial<Record<Side, number>> = {};
    for (const p of (Array.isArray(x.printSizes) ? x.printSizes : []).map(obj)) {
      const [w, h] = [Number(p.wCm), Number(p.hCm)];
      if (typeof p.side === 'string' && p.side in SIDE_NAME && w > 0 && h > 0 && w < 1000 && h < 1000) {
        claimed[p.side as Side] = { wCm: w, hCm: h };
        const dpi = Math.round(Number(p.sourceDpi));
        if (dpi > 0 && dpi < 100_000) sourceDpi[p.side as Side] = dpi;
      }
    }
    const priced = priceOrder(catalog, x.method as PrintMethod, requested, printPx[k], claimed, itemRuns);
    if (!priced) {
      const wanted = requested.map((l) => `${l.productId}: ${Object.entries(l.sizes).map(([size, n]) => `${size}×${n}`).join(', ')}`);
      throw new BadOrder('bad_product', 400, wanted.join('; ').slice(0, 300));
    }
    return { ...priced, method: x.method as PrintMethod, sourceDpi, outside };
  });
  const multi = pricedItems.length > 1;
  const { total, totals, promocode, promocodeWarning } = await applyPromocode(
    str(raw.promocode, 40), pricedItems.map((p) => ({ total: p.total, type: p.garmentType })),
  );
  // Разрешение считает конструктор у клиента: это подсказка менеджеру, а не проверка, поэтому заказ не отклоняем.
  const blurry = pricedItems.flatMap((p) => p.sides.flatMap((x) => {
    const dpi = p.sourceDpi[x.side];
    return dpi !== undefined && dpi < MIN_DPI
      ? [`${multi ? `${p.garmentName}: ` : ''}${cap(SIDE_NAME[x.side])}: картинка ${dpi} dpi, принт выйдет нечётким`]
      : [];
  }));
  const choice = raw.lowQuality === 'help' || raw.lowQuality === 'as_is' ? raw.lowQuality : 'none';
  const warnings = [
    ...pricedItems.flatMap((p) => p.sides.filter((x) => x.oversize).map((x) =>
      `${multi ? `${p.garmentName}: ` : ''}${cap(SIDE_NAME[x.side])}: принт крупнее формата ${x.format} — цену подтвердить с клиентом`)),
    ...pricedItems.flatMap((p) => p.sides.filter((x) => x.tierFrom > 1 && p.outside[x.side]).map((x) =>
      `${multi ? `${p.garmentName}: ` : ''}${cap(SIDE_NAME[x.side])}: цена за тираж ${x.run} шт вместе с другими заявками этого заказа — сверить, что пришли все`)),
    ...(blurry.length ? [...blurry, LOW_QUALITY_NOTE[choice]] : []),
    ...(promocodeWarning ? [promocodeWarning] : []),
  ];
  const items = pricedItems.map((p, k): OrderItem => ({
    garment: { name: p.garmentName },
    // Метод по сторонам («dtg + dtf»): рукава печатаем DTF при любом выборе.
    method: methodsLabel(p.method, p.sides.map((x) => x.side)).toLowerCase(),
    lines: p.lines,
    prints: p.sides.map(({ side, method: m, format, wCm, hCm }) => ({ side, method: m, format, wCm, hCm, sourceDpi: p.sourceDpi[side] })),
    qty: p.qty, total: totals[k], fullTotal: p.total, promo: p.promo,
  }));
  // Тот же файл печати в PDF точно в размер принта — для макетчика и печатной машины.
  for (const [k, p] of pricedItems.entries()) {
    for (const x of p.sides) {
      const png = printFiles[k][x.side];
      if (!png) continue;
      const pdfName = `${k ? `${number}_${k + 1}` : number}_print_${x.side}.pdf`;
      files.push({
        title: `Файл печати (PDF в размер): ${SIDE_NAME[x.side]}`,
        name: pdfName,
        file: await printPdf(png, x.wCm, pdfName),
        kind: 'print_pdf',
        side: x.side,
        item: k,
      });
    }
  }

  const rawUtm = obj(raw.utm);
  const utm: Record<string, string> = {};
  for (const k of UTM_KEYS) if (str(rawUtm[k], 200)) utm[k] = str(rawUtm[k], 200);

  const [first] = items;
  return {
    number,
    fingerprint,
    garment: first.garment,
    method: first.method, lines: first.lines, qty: items.reduce((sum, x) => sum + x.qty, 0), total,
    ...(promocode ? { promocode } : {}), prints: first.prints, warnings, promo: items.some((x) => x.promo), contacts, utm,
    clientId: /^\d{5,30}$/.test(str(raw.clientId, 40)) ? str(raw.clientId, 40) : '',
    source: /^[\w.:-]{1,40}$/.test(str(raw.source, 40)) ? str(raw.source, 40) : '',
    page: /^https?:\/\//.test(str(raw.page, 300)) ? str(raw.page, 300) : '',
    roistat: req.headers.get('cookie')?.match(/(?:^|;\s*)roistat_visit=([\w-]{1,40})(?:;|$)/)?.[1] ?? '',
    files,
    rejectedFiles,
    ...(multi ? { items } : {}),
  };
}

/**
 * Промокод с оформления: сервер проверяет его в бэкенде каталога сам, скидке от клиента не верит.
 * Скидка считается по каждому изделию со своим типом (промокод может действовать на один тип), сумма — по всем.
 * Код не подтвердился или бэкенд не ответил — заявка всё равно принимается по полной цене,
 * а менеджер видит предупреждение и сверяет цену с клиентом.
 * @returns сумма заявки и суммы изделий по порядку
 */
async function applyPromocode(name: string, parts: Array<{ total: number; type: Garment['type'] }>): Promise<{
  total: number; totals: number[]; promocode?: NonNullable<Order['promocode']>; promocodeWarning?: string;
}> {
  const sum = (list: number[]) => list.reduce((n, x) => n + x, 0);
  const full = parts.map((p) => p.total);
  const fullTotal = sum(full);
  const undiscounted = { total: fullTotal, totals: full };
  if (!name) return undiscounted;
  const found = await findPromocode(name).catch(() => undefined);
  if (found === undefined) return { ...undiscounted, promocodeWarning: `Промокод ${name} не удалось проверить — цена без скидки, сверить с клиентом` };
  if (!found) return { ...undiscounted, promocodeWarning: `Промокод ${name} не действует — цена без скидки, сверить с клиентом` };
  const totals = parts.map((p) => designPromoTotal(p.total, found, p.type));
  const total = sum(totals);
  if (total >= fullTotal) return undiscounted;
  // Процент — общий, если у всех изделий со скидкой он один; иначе по сумме заявки.
  const percents = [...new Set(parts.filter((p, i) => totals[i] < p.total).map((p) => Math.round((1 - designPromoRatio(found, p.type)) * 100)))];
  const percent = percents.length === 1 ? percents[0] : Math.round((1 - total / fullTotal) * 100);
  return { total, totals, promocode: { name: found.name, percent, fullTotal } };
}

/** Почему печать дешевле — менеджеру рядом с ценой. */
const runNote = ({ run }: OrderLine['sides'][number]) => (run ? `, цена за тираж: один принт на ${run} шт` : '');

/** Блок текста заявки: подзаголовок (у первого блока нет) и строки. */
export interface OrderSection { title: string; lines: string[] }

/**
 * Текст заявки для менеджера блоками — один для всех каналов; канал сам решает, как выделить подзаголовки.
 * Порядок — как читает менеджер: номер, что проверить, слова клиента, позиции с ценами, итог, связанные заказы, клиент.
 * Аналитики (UTM, Roistat, Метрика) здесь нет: в сделке Битрикса она в своих полях, для Telegram — orderText.
 */
export function orderSections(o: Order): OrderSection[] {
  const c = o.contacts;
  const items = itemsOf(o);
  // Позиция — цвет изделия: цена изделия, размеры, печать по сторонам со своей ценой (у белой ткани она другая).
  // В заявке с несколькими изделиями позиции идут по изделиям, у каждого своя модель и своя печать.
  const positions = items.flatMap((item, k) => {
    const method = item.method.toUpperCase();
    const mixed = new Set(item.prints.map((p) => p.method)).size > 1;
    const prints = item.prints.map((p) =>
      `${SIDE_NAME[p.side]}${mixed ? `, ${p.method.toUpperCase()}` : ''}, формат ${p.format} (примерно ${Math.round(p.wCm)} × ${Math.round(p.hCm)} см)`);
    return item.lines.map((l, i) => ({
      title: items.length > 1
        ? `Изделие ${k + 1} из ${items.length}${item.lines.length > 1 ? `, цвет ${i + 1} из ${item.lines.length}` : ''}`
        : item.lines.length > 1 ? `Позиция ${i + 1} из ${item.lines.length}` : 'Позиция',
      lines: [
        item.legacy
          ? `${item.garment.name}, ${l.color}`
          : `${item.garment.name}, ${l.color} — ${rub(l.garment)} за шт${l.garment < l.garmentFull ? ` (по акции, без неё ${rub(l.garmentFull)})` : ''}`,
        `Размеры: ${l.sizes.map(([size, n]) => `${size} — ${n} шт`).join(', ')}`,
        ...(item.legacy
          ? [`Печать ${method}: ${item.legacy.sides.join('; ')}`]
          : l.sides.length === 1
            ? [`Печать ${method}: ${prints[0]} — ${rub(l.sides[0].price)} за шт${runNote(l.sides[0])}`]
            : [`Печать ${method}:`, ...l.sides.map((x, j) => `${prints[j]} — ${rub(x.price)} за шт${runNote(x)}`)]),
        `Сумма: ${rub(l.perItem)} × ${l.qty} шт = ${rub(l.total)}`,
      ],
    }));
  });
  // Оформление дописывает в комментарий служебные строки: проверять в них нечего, это ссылки на другие заказы.
  const said = c.comment.split('\n').map((l) => l.trim()).filter(Boolean);
  return [
    { title: '', lines: [`🧩 Заявка № ${o.number} из конструктора`] },
    {
      title: '⚠️ Проверить',
      lines: [
        ...o.warnings,
        o.rejectedFiles.length ? `Не приняты файлы клиента (формат не распознан): ${o.rejectedFiles.join(', ')} — запросить у клиента` : '',
      ],
    },
    { title: 'Клиент написал', lines: said.filter((l) => !isOrderNote(l)) },
    ...positions,
    {
      title: `Итого: ${o.qty} шт, ${rub(o.total)}`,
      lines: [
        'по расчёту конструктора, перед счётом проверить',
        o.promocode ? `Промокод ${o.promocode.name}: −${o.promocode.percent}%, без него ${rub(o.promocode.fullTotal)}` : '',
        o.promo ? PROMO_TEXT.order : '',
      ],
    },
    { title: 'Связанные заказы', lines: said.filter(isOrderNote) },
    {
      title: 'Клиент',
      lines: [
        c.name, `${c.phone}, ${c.email}`,
        c.telegram ? `Telegram: ${c.telegram}, https://t.me/${c.telegram.slice(1)}` : '',
        c.delivery === 'delivery' ? `Доставка: ${c.city}${c.address ? `, ${c.address}` : ''}` : 'Получение: самовывоз из студии',
      ],
    },
  ].map((x) => ({ ...x, lines: x.lines.filter(Boolean) })).filter((x) => x.lines.length);
}

/** Текст заявки одной строкой с переносами — для Telegram и лога сервера. Аналитика — одной строкой в конце: у чата нет полей сделки. */
export function orderText(o: Order): string {
  const service = [
    o.source && `вход: ${o.source}`,
    o.page && o.page,
    ...Object.entries(o.utm).map(([k, v]) => `utm_${k}=${v}`),
    o.clientId && `Метрика ${o.clientId}`,
    o.roistat && `Roistat ${o.roistat}`,
  ].filter(Boolean).join(', ');
  return [
    ...orderSections(o).map((x) => [x.title, ...x.lines].filter(Boolean).join('\n')),
    service && `Служебное: ${service}`,
  ].filter(Boolean).join('\n\n');
}

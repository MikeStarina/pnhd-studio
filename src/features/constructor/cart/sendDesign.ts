'use client';
import { getClientId, readEntry } from '@/components/site/analytics';
import { getUtm } from '@/components/site/utm';
import { fetchCatalog } from '../api/catalog';
import { printAreaFor } from '../config/print-areas';
import { calcPrice, priceVariants } from '../model/pricing';
import { imageDpi, MIN_DPI, type LowQualityChoice } from '../model/quality';
import { visibleLayers } from '../model/visibility';
import type { OrderContacts, Side } from '../model/types';
import { buildOrderPdf, type OrderPdfData } from '../pdf/orderPdf';
import { UPLOAD, UPLOADS_FIELD } from '../config/uploads';
import { getAsset } from './assets';
import type { CartDesign } from './types';
import { finishUploads, forgetUploads, type UploadProgress } from './uploader';
import { cartRuns, designGarment, designQty } from './useDesignPrice';

const ENDPOINT = '/api/orders';

/**
 * Одна заявка на все изделия со своим принтом из оформления (adr/0001): тот же пакет, что у формы в конструкторе, —
 * файлы печати, превью по цветам, исходники клиента, PDF и design.json. Картинки берутся из IndexedDB:
 * на оформлении холста нет. Цену сервер считает сам, от клиента — только что и сколько печатать.
 * Первое изделие описано в самой заявке и в обычных полях файлов, остальные — в `items` и в полях с префиксом `i<номер>_`.
 * PDF заказа один, по странице на изделие.
 * `number` — номер заявки (issueNumber): он печатается в PDF, и по нему сервер узнаёт повтор той же заявки.
 * `printFiles` — файлы для печати, которые клиент приложил на оформлении.
 * `promocode` — код с оформления: сервер проверит его сам и снизит сумму заявки.
 * `all` — вся корзина: одинаковый принт может уйти в соседней заявке (больше MAX_ORDER_ITEMS изделий), а тираж у него общий.
 * `lowQuality` — выбор клиента, если картинка ниже MIN_DPI (blurrySides): менеджер увидит его в «Проверить».
 */
export async function buildDesignOrder(
  designs: CartDesign[], contacts: OrderContacts, number: string, all: CartDesign[], printFiles: File[] = [], promocode = '',
  lowQuality?: LowQualityChoice,
): Promise<{ number: string; form: FormData }> {
  const catalog = await fetchCatalog();
  const runs = new Map(cartRuns(all).map((r, i) => [all[i].id, r]));
  // Тираж внутри этой заявки сервер посчитает сам; вещи из соседних заявок он не видит — их число уходит отдельно.
  const ownRuns = cartRuns(designs);
  const parts = designs.map((design, i) => {
    const garment = designGarment(catalog, design);
    if (!garment) throw new Error('garment_missing');
    // Файл печати нужен каждой стороне: сервер проверяет только, что у изделия есть хотя бы один.
    if (design.files || design.sides.some((side) => !design.prints.some((p) => p.side === side))) throw new Error('files_failed');
    const price = calcPrice({ method: design.method, bounds: design.bounds, variants: priceVariants(garment, design.quantities), currentId: null, runs: runs.get(design.id) });
    if (!price.lines.length) throw new Error('no_sizes');
    // Размер или цвет пропал из каталога: расчёт молча отбросил бы его, и в заявку ушло бы меньше, чем видит покупатель.
    // Штуки считаются так же, как в корзине: у позиций до 25.11 в количествах лежат и размеры других моделей.
    if (price.qty !== designQty(design, design.quantities)) throw new Error('catalog_changed');
    const runExtra = Object.fromEntries((Object.entries(runs.get(design.id) ?? {}) as Array<[Side, number]>)
      .map(([side, run]): [Side, number] => [side, run - (ownRuns[i][side] ?? run)]).filter(([, n]) => n > 0));
    return { design, garment, price, runExtra };
  });

  const form = new FormData();
  const pages: OrderPdfData[] = [];
  const urls: string[] = [];
  try {
    for (const [k, { design, garment, price }] of parts.entries()) {
      // Поля файлов второго и следующих изделий — с префиксом: имена полей у изделий одинаковые.
      const field = (name: string) => (k ? `i${k}_${name}` : name);
      const previews: Array<{ color: string; side: Side; dataUrl: string }> = [];
      // Превью нумеруются по строкам изделия: по номеру сервер подписывает цвет.
      for (const [i, line] of price.lines.entries()) {
        for (const side of design.sides) {
          const preview = design.previews.find((p) => p.productId === line.productId && p.side === side);
          const blob = preview && (await getAsset(preview.asset));
          if (!blob) continue;
          form.append(field(`preview_${i}_${side}`), blob, `preview_${i}_${side}.png`);
          const url = URL.createObjectURL(blob);
          urls.push(url);
          previews.push({ color: line.color, side, dataUrl: url });
        }
      }
      for (const print of design.prints) {
        form.append(field(`print_${print.side}`), await required(print.asset), `print_${print.side}_${print.dpi}dpi.png`);
        if (print.vector) form.append(field(`print_vector_${print.side}`), await required(print.vector), `print_${print.side}_vector.pdf`);
      }
      for (const [i, original] of design.originals.entries()) {
        form.append(field(`original_${i}`), await required(original.asset), original.name);
      }
      pages.push({
        number, createdAt: new Date(), garment: garment.name, method: design.method, price, contacts, previews,
        fileNames: design.originals.map((o) => o.name),
        ...(parts.length > 1 ? { position: { index: k + 1, count: parts.length, orderTotal: parts.reduce((sum, x) => sum + x.price.total, 0) } } : {}),
      });
      // Слои с положением, размером и шрифтами; картинки — файлами заявки, в JSON вместо них имя файла.
      const assetKey = `${design.id}/`;
      form.append(field('design_json'), new Blob([JSON.stringify({
        version: 1,
        garment: { id: garment.id, name: garment.name, shapeId: garment.shapeId },
        method: design.method,
        layers: visibleLayers(design.layers).filter((l) => design.sides.includes(l.side)).map((l) =>
          l.kind === 'image' ? { ...l, src: l.src.startsWith(assetKey) ? undefined : l.src, file: l.fileName, original: originalOf(design, l.src) } : l),
      })], { type: 'application/json' }), 'design.json');
    }
    // Приложенный файл уже есть в заявке исходником макета — второй раз не шлём: на медленной связи это лишние минуты.
    const originals = [...form.entries()].flatMap(([key, v]) => (typeof v !== 'string' && /(^|_)original_\d+$/.test(key) ? [v] : []));
    for (const [i, file] of printFiles.entries()) {
      if (!(await includesFile(originals, file))) form.append(`attachment_${i}`, file, file.name);
    }
    form.append('order_pdf', await buildOrderPdf(pages), `order_${number}.pdf`);
  } finally {
    urls.forEach((url) => URL.revokeObjectURL(url));
  }

  const itemOf = ({ design, garment, price, runExtra }: (typeof parts)[number]) => ({
    garment: { id: garment.id, name: garment.name },
    method: design.method,
    lines: price.lines.map((l) => ({ productId: l.productId, color: l.color, sizes: Object.fromEntries(l.sizes) })),
    printSizes: (price.lines[0]?.sides ?? []).map(({ side, wCm, hCm }) => {
      const dpi = sideDpi(design, side);
      return { side, wCm, hCm, ...(dpi === null ? {} : { sourceDpi: dpi }) };
    }),
    ...(Object.keys(runExtra).length ? { runExtra } : {}),
  });
  form.append('order', JSON.stringify({
    number,
    ...itemOf(parts[0]),
    ...(parts.length > 1 ? { items: parts.slice(1).map(itemOf) } : {}),
    contacts,
    ...(promocode ? { promocode } : {}),
    ...(lowQuality ? { lowQuality } : {}),
    utm: getUtm(),
    clientId: await getClientId(),
    source: readEntry().source,
    page: window.location.href.split('?')[0],
  }));
  return { number, form };
}

/** Номер файла original_<номер> у картинки слоя: по нему сервер узнаёт одинаковые картинки. */
function originalOf(design: CartDesign, src: string): number | undefined {
  const i = design.originals.findIndex((o) => o.asset === src);
  return i < 0 ? undefined : i;
}

/** Самое слабое разрешение растровых картинок клиента на стороне: файл печати его не показывает — он всегда в полном dpi. */
function sideDpi(design: CartDesign, side: Side): number | null {
  const values = visibleLayers(design.layers).flatMap((l) =>
    l.kind === 'image' && l.side === side && !l.isVector && !l.placeholder ? [imageDpi(l, printAreaFor(design.garment, side).widthCm)] : []);
  return values.length ? Math.min(...values) : null;
}

/** Стороны изделия, где картинка ниже MIN_DPI: на оформлении клиент выбирает, как их печатать. */
export const blurrySides = (design: CartDesign): Array<{ side: Side; dpi: number }> =>
  design.sides.flatMap((side) => {
    const dpi = sideDpi(design, side);
    return dpi !== null && dpi < MIN_DPI ? [{ side, dpi }] : [];
  });

/** Сервер не принял заявку или не выдал номер по лимиту частоты (api/orders/_lib/limit.ts): `retryAfter` — через сколько секунд можно снова. */
export class TooManyOrders extends Error {
  constructor(public retryAfter: number) {
    super('too_many_requests');
  }
}

/** Столько отправка может стоять на месте (мс): дольше — связь пропала, а браузер сам об этом может не сказать. */
const STALL_MS = 60_000;
/** Столько ждём ответа, когда всё уже ушло (мс). Повтор безопасен: принятую заявку сервер узнаёт по номеру. */
const ANSWER_MS = 120_000;

/** POST с ходом отправки: fetch его не сообщает. Общего предела нет — большие файлы по медленной связи идут минутами. */
const upload = (form: FormData, onProgress: (progress: UploadProgress) => void) => new Promise<Response>((resolve, reject) => {
  const xhr = new XMLHttpRequest();
  let timer: ReturnType<typeof setTimeout>;
  const fail = (code: string) => {
    clearTimeout(timer);
    reject(new Error(code));
  };
  const wait = (ms: number, code: string) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      fail(code);
      xhr.abort();
    }, ms);
  };
  let sent = 0;
  xhr.upload.onprogress = ({ loaded, total }) => {
    if (loaded <= sent) return;
    sent = loaded;
    wait(STALL_MS, 'upload_stalled');
    onProgress({ loaded, total });
  };
  xhr.upload.onload = () => wait(ANSWER_MS, 'answer_timeout');
  xhr.onerror = () => fail('connection_lost');
  xhr.onload = () => {
    clearTimeout(timer);
    resolve(new Response(xhr.responseText, { status: xhr.status, headers: { 'Retry-After': xhr.getResponseHeader('Retry-After') ?? '' } }));
  };
  xhr.open('POST', ENDPOINT);
  wait(STALL_MS, 'upload_stalled');
  xhr.send(form);
});

/**
 * Отправляет собранную заявку; возвращает номер, под которым сервер её принял. Файлы уходят частями (uploader.ts),
 * большинство — ещё до нажатия кнопки; сама заявка ссылается на них.
 */
export async function sendDesignOrder(
  order: { number: string; form: FormData }, onProgress: (progress: UploadProgress) => void, again = true,
): Promise<string> {
  const big = [...order.form.entries()].filter((e): e is [string, File] => typeof e[1] !== 'string' && e[1].size >= UPLOAD.fileMin);
  const uploaded = await finishUploads(big.map(([, file]) => file), STALL_MS, onProgress);
  const refs = Object.fromEntries(big.flatMap(([key], i) => (uploaded[i] ? [[key, uploaded[i]]] : [])));
  const form = new FormData();
  for (const [key, value] of order.form.entries()) if (!(key in refs)) form.append(key, value);
  form.append(UPLOADS_FIELD, JSON.stringify(refs));
  const before = uploaded.reduce((sum, f) => sum + (f?.size ?? 0), 0);
  const res = await upload(form, ({ loaded, total }) => onProgress({ loaded: before + loaded, total: before + total }));
  // Загруженное раньше сервер уже стёр (страница была открыта больше суток): грузим заново.
  if (res.status === 410 && again) {
    forgetUploads();
    return sendDesignOrder(order, onProgress, false);
  }
  if (res.status === 429) throw new TooManyOrders(Number(res.headers.get('Retry-After')) || 600);
  // Сервер не дождался конца отправки: дело в связи, а не в содержимом, — повтор поможет.
  if (res.status === 408 || res.status === 410) throw new Error(`order_${res.status}`);
  if (res.status >= 400 && res.status < 500) {
    // Сервер не принял заявку по содержимому (api/orders/_lib/parse.ts): повтор той же не поможет.
    const body: { error?: unknown } = await res.json().catch(() => ({}));
    throw new Error(body.error === 'bad_product' || body.error === 'no_sizes' ? 'catalog_changed' : 'order_rejected');
  }
  if (!res.ok) throw new Error(`order_${res.status}`);
  return String((await res.json().catch(() => ({}))).number ?? order.number);
}

/** Номер новой заявки. Выдаётся до сборки: его хранит оформление, и повтор после сбоя берёт тот же. */
export async function issueNumber(): Promise<string> {
  const res = await fetch(`${ENDPOINT}/number`, { method: 'POST' });
  if (res.status === 429) throw new TooManyOrders(Number(res.headers.get('Retry-After')) || 600);
  const number = res.ok ? String((await res.json()).number ?? '') : '';
  if (!number) throw new Error(`number_${res.status}`);
  return number;
}

/** Есть ли среди файлов точно такой же по содержимому. */
async function includesFile(files: File[], file: File): Promise<boolean> {
  const sameSize = files.filter((f) => f.size === file.size);
  if (!sameSize.length) return false;
  const bytes = new Uint8Array(await file.arrayBuffer());
  for (const other of sameSize) {
    const otherBytes = new Uint8Array(await other.arrayBuffer());
    if (bytes.every((b, i) => b === otherBytes[i])) return true;
  }
  return false;
}

/** Файл печати или исходник пропал из хранилища браузера — заявку без него не отправляем. */
async function required(key: string): Promise<Blob> {
  const blob = await getAsset(key);
  if (!blob) throw new Error('asset_missing');
  return blob;
}

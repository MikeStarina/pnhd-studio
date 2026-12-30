'use client';
import { UPLOAD, type UploadedFile } from '../config/uploads';
import { getAsset } from './assets';
import type { CartDesign } from './types';

/**
 * Загрузка файлов заявки частями (adr/0003): с места обрыва, сама, пока открыта страница.
 * Начинается на оформлении, когда покупатель ещё заполняет контакты. Нажали «Оформить» — ждём остаток.
 */
const ENDPOINT = '/api/orders/upload';
/** Столько часть может стоять на месте (мс): дольше — связь пропала, повторяем часть меньше. */
const STALL_MS = 30_000;
/** Часть ушла быстрее — следующая вдвое больше. */
const FAST_MS = 2_000;
const RETRY_MS = [1_000, 2_000, 5_000, 10_000];
/** Файлов одновременно: на дальней связи один поток не выбирает канал. */
const PARALLEL = 3;

interface Job { id: string; size: number; sent: number; state: 'loading' | 'done' | 'refused'; finished: Promise<void> }
const jobs = new Map<string, Job>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((fn) => fn());

let active = 0;
const waiting: Array<() => void> = [];
const slot = async () => {
  if (active >= PARALLEL) await new Promise<void>((resolve) => { waiting.push(resolve); });
  active += 1;
};
const release = () => {
  active -= 1;
  waiting.shift()?.();
};

/** crypto.subtle есть только на https и localhost: без него файлы уходят одним пакетом, как раньше. */
const fileId = async (blob: Blob): Promise<string | null> => {
  if (!globalThis.crypto?.subtle) return null;
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

/** Ставит файл на загрузку; тот же файл второй раз не грузится. null — частями не выйдет. */
export async function startUpload(blob: Blob): Promise<Job | null> {
  if (blob.size < UPLOAD.fileMin || blob.size > UPLOAD.fileMax) return null;
  const id = await fileId(blob);
  if (!id) return null;
  const known = jobs.get(id);
  if (known && known.state !== 'refused') return known;
  const job: Job = { id, size: blob.size, sent: 0, state: 'loading', finished: Promise.resolve() };
  jobs.set(id, job);
  job.finished = run(job, blob);
  changed();
  return job;
}

async function run(job: Job, blob: Blob): Promise<void> {
  await slot();
  try {
    let offset = await knownOffset(job.id);
    let part: number = UPLOAD.partStart;
    let failures = 0;
    while (offset < job.size) {
      const from = offset;
      job.sent = from;
      changed();
      const started = performance.now();
      const answer = await sendPart(job, blob.slice(from, from + part), from).catch(() => null);
      if (answer && (answer.status === 200 || answer.status === 409) && answer.offset !== null && answer.offset <= job.size) {
        offset = answer.offset;
        if (answer.status === 200) {
          failures = 0;
          if (performance.now() - started < FAST_MS) part = Math.min(part * 2, UPLOAD.partMax);
          continue;
        }
      } else if (answer && answer.status >= 400 && answer.status < 500 && answer.status !== 408 && answer.status !== 429 || answer?.status === 507) {
        job.state = 'refused';
        return;
      } else {
        part = Math.max(Math.floor(part / 2), UPLOAD.partMin);
      }
      await pause(RETRY_MS[Math.min(failures, RETRY_MS.length - 1)]);
      failures += 1;
    }
    job.sent = job.size;
    job.state = 'done';
  } finally {
    release();
    changed();
  }
}

/** Пауза перед повтором; вернулась связь — раньше. */
const pause = (ms: number) => new Promise<void>((resolve) => {
  const done = () => {
    clearTimeout(timer);
    window.removeEventListener('online', done);
    resolve();
  };
  const timer = setTimeout(done, ms);
  window.addEventListener('online', done);
});

const knownOffset = (id: string): Promise<number> =>
  fetch(`${ENDPOINT}?id=${id}`, { signal: AbortSignal.timeout?.(STALL_MS) })
    .then(async (r) => (r.ok ? Number((await r.json()).offset) || 0 : 0), () => 0);

const sendPart = (job: Job, part: Blob, offset: number) => new Promise<{ status: number; offset: number | null }>((resolve, reject) => {
  const xhr = new XMLHttpRequest();
  let timer: ReturnType<typeof setTimeout>;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => xhr.abort(), STALL_MS);
  };
  xhr.upload.onprogress = ({ loaded }) => {
    alive();
    job.sent = offset + Math.min(loaded, part.size);
    changed();
  };
  xhr.onloadend = () => {
    clearTimeout(timer);
    if (!xhr.status) return reject(new Error('connection_lost'));
    const answered = /"offset":(\d+)/.exec(xhr.responseText);
    resolve({ status: xhr.status, offset: answered ? Number(answered[1]) : null });
  };
  xhr.open('POST', `${ENDPOINT}?id=${job.id}&offset=${offset}&size=${job.size}`);
  xhr.setRequestHeader('Content-Type', 'application/octet-stream');
  alive();
  xhr.send(part);
});

/** Сколько байт ушло. */
export interface UploadProgress { loaded: number; total: number }

export const onUploads = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/**
 * Дожидается загрузки файлов заявки. Файл, который частями не принят, — null: он уйдёт в самой заявке.
 * Ход стоит дольше `stallMs` — ошибка upload_stalled; загрузка при этом продолжается, и повтор ждёт уже остаток.
 */
export async function finishUploads(files: File[], stallMs: number, onProgress: (p: UploadProgress) => void): Promise<Array<UploadedFile | null>> {
  const started = await Promise.all(files.map(startUpload));
  const mine = [...new Set(started.filter((j): j is Job => j !== null))];
  const progress = () => ({ loaded: mine.reduce((sum, j) => sum + j.sent, 0), total: mine.reduce((sum, j) => sum + j.size, 0) });
  await new Promise<void>((resolve, reject) => {
    let best = -1;
    let timer: ReturnType<typeof setTimeout>;
    const finish = (settle: () => void) => {
      clearTimeout(timer);
      stop();
      settle();
    };
    const check = () => {
      const now = progress();
      // Считаем и чужие загрузки (убранный из списка файл): пока байты идут, связь жива.
      const moved = [...jobs.values()].reduce((sum, j) => sum + j.sent, 0);
      if (moved > best) {
        best = moved;
        clearTimeout(timer);
        timer = setTimeout(() => finish(() => reject(new Error('upload_stalled'))), stallMs);
        if (now.total) onProgress(now);
      }
    };
    const stop = onUploads(check);
    check();
    void Promise.all(mine.map((j) => j.finished)).then(() => finish(resolve), (err) => finish(() => reject(err)));
  });
  return started.map((job, i) => (job?.state === 'done' ? { id: job.id, name: files[i].name, type: files[i].type, size: files[i].size } : null));
}

/** Сервер не нашёл файлы (срок вышел): при повторе грузим заново. */
export const forgetUploads = () => {
  for (const [id, job] of jobs) if (job.state === 'done') jobs.delete(id);
};

/** Загрузка заранее: сколько файлов уже ушло. Мелкие и не принятые частями не считаем: они уйдут в самой заявке. */
export interface Preloaded { done: number; total: number }
/** inOrder — уйдёт в самой заявке, missing — картинки нет в хранилище браузера. */
type Preload = { state: 'loading'; job?: Job } | { state: 'done' | 'inOrder' | 'missing' };
const preloads = new Map<string, Preload>();
const pending: Array<() => Promise<void>> = [];
let workers = 0;

export function preloaded(): Preloaded {
  const states = [...preloads.values()].map((p) => p.state).filter((s) => s === 'loading' || s === 'done');
  return { done: states.filter((s) => s === 'done').length, total: states.length };
}

/**
 * Готовность группы файлов, 0–100: 100 — все загружены или уйдут в самой заявке. Доли файлов равные: размер файла
 * до его очереди неизвестен, и счёт по байтам откатывался бы назад.
 */
export function preloadPercent(keys: string[]): number {
  const parts = keys.map((key) => {
    const preload = preloads.get(key);
    if (preload?.state !== 'loading') return preload ? 1 : 0;
    return preload.job ? preload.job.sent / preload.job.size : 0;
  });
  if (keys.every((key) => (preloads.get(key)?.state ?? 'loading') !== 'loading')) return 100;
  return Math.min(99, Math.floor((parts.reduce((sum, n) => sum + n, 0) / parts.length) * 100));
}

/** Картинки нет в хранилище браузера: заявка с ней не соберётся. */
export const preloadMissing = (keys: string[]) => keys.some((key) => preloads.get(key)?.state === 'missing');

/**
 * Грузит заранее, пока покупатель заполняет контакты. Файл читается, только когда до него дошла очередь:
 * корзина на десять изделий целиком в память телефона не поместится.
 */
function preload(key: string, load: () => Promise<Blob | undefined>): void {
  if (preloads.has(key)) return;
  preloads.set(key, { state: 'loading' });
  pending.push(async () => {
    const blob = await load().catch(() => undefined);
    // Не хватило памяти на отпечаток — файл уйдёт при отправке, ошибку покажет она.
    const job = blob ? await startUpload(blob).catch(() => null) : null;
    if (job) preloads.set(key, { state: 'loading', job });
    await job?.finished;
    preloads.set(key, { state: !blob ? 'missing' : job?.state === 'done' ? 'done' : 'inOrder' });
    changed();
  });
  if (workers < PARALLEL) void work();
}

async function work(): Promise<void> {
  workers += 1;
  for (let next = pending.shift(); next; next = pending.shift()) await next();
  workers -= 1;
}

export function preloadFiles(designs: CartDesign[], printFiles: File[]): void {
  for (const design of designs) {
    if (design.files) continue;
    const assets = [
      ...design.prints.flatMap((p) => [p.asset, ...(p.vector ? [p.vector] : [])]),
      ...design.originals.map((o) => o.asset),
      ...design.previews.map((p) => p.asset),
    ];
    for (const asset of assets) preload(asset, () => getAsset(asset));
  }
  for (const file of printFiles) preload(`${file.name}/${file.size}/${file.lastModified}`, async () => file);
  changed();
}

import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, statfs, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { BitrixProgress } from './bitrix';
import { ORDER_NUMBER } from './number';
import type { FileKind, Order, OrderFile } from './parse';

/**
 * Хранилище заявок на диске: заявка сначала сохраняется, потом отправляется в канал.
 * Если канал недоступен, она остаётся здесь и уходит при повторной попытке (см. deliver.ts).
 *
 *   <папка>/<номер>/meta.json   — состояние и, пока заявка не доставлена, её данные
 *   <папка>/<номер>/files/*     — файлы заявки; после доставки удаляются, кроме тех, что канал не принял
 *
 * После доставки от заявки остаётся короткая запись без контактов клиента: по ней сервер узнаёт
 * повторную отправку той же заявки и не создаёт вторую сделку. Копия для админки (BackendCopy) с контактами
 * живёт в записи отдельно и удаляется, только когда бэкенд её принял: доставка в Битрикс её не трогает.
 */
const DIR = path.resolve(process.env.ORDER_STORE_DIR || 'data/orders');

/** Сколько хранить записи о доставленных заявках и заявки, принятые без каналов. */
const KEEP_DELIVERED_DAYS = 30;

export interface StoredFile {
  title: string; name: string; type: string;
  /** Нет у заявок, сохранённых до этого поля. */
  kind?: FileKind; color?: string; side?: OrderFile['side']; item?: number;
}

export interface StoredOrder {
  number: string;
  /** Отпечаток содержимого заявки: тот же номер с другим содержимым — другая заявка. */
  fingerprint: string;
  /** pending — ждёт отправки в канал; delivered — доставлена; logged — принята без каналов (разработка), сама не отправляется. */
  status: 'pending' | 'delivered' | 'logged';
  receivedAt: string;
  attempts: number;
  lastAttemptAt?: string;
  deliveredAt?: string;
  channel?: string;
  total: number;
  /** Данные заявки без файлов — только пока она не доставлена. */
  order?: Omit<Order, 'files'>;
  files?: StoredFile[];
  /** Файлы, которые канал не принял: лежат в files/, пока запись не удалится по сроку. */
  filesKept?: string[];
  /** Ход отправки в Битрикс — пока заявка не доставлена (см. BitrixProgress). */
  bitrix?: BitrixProgress;
  /** Копия для админки, пока бэкенд её не принял (см. backend.ts). */
  backend?: BackendCopy;
  /** Когда бэкенд принял копию. */
  backendSavedAt?: string;
}

/** Тело запроса копии в бэкенд (с контактами клиента) и ход её отправки. */
export interface BackendCopy {
  payload: unknown;
  attempts: number;
  lastAttemptAt?: string;
  /** Бэкенд отказал окончательно (4xx) или попытки кончились: копия больше не отправляется сама. */
  refused?: string;
}

const dirOf = (number: string) => path.join(DIR, number);
const metaOf = (number: string) => path.join(dirOf(number), 'meta.json');

export async function findOrder(number: string): Promise<StoredOrder | null> {
  if (!ORDER_NUMBER.test(number)) return null;
  try {
    return JSON.parse(await readFile(metaOf(number), 'utf8')) as StoredOrder;
  } catch {
    return null;
  }
}

/**
 * Запись через временный файл и rename: файл meta.json всегда целый. Запись поверх оставила бы его пустым,
 * если процесс остановили посреди неё, и недописанным для того, кто читает в этот момент, — заявка пропала бы
 * из повторной отправки, а проверка повтора не узнала бы её.
 */
async function writeMeta(m: StoredOrder): Promise<void> {
  // Своё имя у каждой записи: две записи одной заявки не делят временный файл.
  const tmp = `${metaOf(m.number)}.${randomUUID()}.tmp`;
  await writeFile(tmp, JSON.stringify(m, null, 2));
  await rename(tmp, metaOf(m.number));
}

/** Сохраняет принятую заявку с файлами. Бросает ошибку, если диск недоступен. */
export async function saveOrder(o: Order, backendPayload?: unknown): Promise<void> {
  const filesDir = path.join(dirOf(o.number), 'files');
  await mkdir(filesDir, { recursive: true });
  for (const f of o.files) await writeFile(path.join(filesDir, f.name), Buffer.from(await f.file.arrayBuffer()));
  const { files, ...order } = o;
  await writeMeta({
    number: o.number, fingerprint: o.fingerprint, status: 'pending', receivedAt: new Date().toISOString(), attempts: 0,
    total: o.total, order, files: files.map((f) => ({ title: f.title, name: f.name, type: f.file.type, kind: f.kind, color: f.color, side: f.side, item: f.item })),
    ...(backendPayload === undefined ? {} : { backend: { payload: backendPayload, attempts: 0 } }),
  });
}

/**
 * Заявка доставлена: файлы и контакты клиента удаляются, остаётся короткая запись.
 * Файлы, которые канал не принял (`kept`), остаются: это может быть сам файл печати, а второй копии нет.
 */
export async function markDelivered(number: string, channel: string, kept: string[] = []): Promise<void> {
  const m = await findOrder(number);
  // Уже отмечена доставленной: вторая отметка удалила бы файлы, которые первая оставила как недоставленные.
  if (!m || m.status === 'delivered') return;
  const filesDir = path.join(dirOf(number), 'files');
  if (kept.length) {
    for (const name of await readdir(filesDir)) if (!kept.includes(name)) await rm(path.join(filesDir, name), { force: true });
  } else {
    await rm(filesDir, { recursive: true, force: true });
  }
  await writeMeta({
    number, fingerprint: m.fingerprint, status: 'delivered', receivedAt: m.receivedAt, attempts: m.attempts,
    deliveredAt: new Date().toISOString(), channel, total: m.total,
    ...(kept.length ? { filesKept: kept } : {}),
    ...(m.backend ? { backend: m.backend } : {}),
    ...(m.backendSavedAt ? { backendSavedAt: m.backendSavedAt } : {}),
  });
}

/** Бэкенд принял копию: тело с контактами удаляется, остаётся отметка. */
export async function markBackendSaved(number: string): Promise<void> {
  const m = await findOrder(number);
  if (!m?.backend) return;
  // undefined JSON не пишет: поле backend из записи пропадает.
  await writeMeta({ ...m, backend: undefined, backendSavedAt: new Date().toISOString() });
}

/** Неудачная попытка отправить копию; `refused` — больше не отправлять самой. */
export async function markBackendAttempt(number: string, refused?: string): Promise<void> {
  const m = await findOrder(number);
  if (!m?.backend) return;
  await writeMeta({
    ...m,
    backend: { ...m.backend, attempts: m.backend.attempts + 1, lastAttemptAt: new Date().toISOString(), ...(refused ? { refused } : {}) },
  });
}

/** Каналов нет (локальная разработка): заявка остаётся на диске целиком, но в канал потом сама не уйдёт. */
export async function markLogged(number: string): Promise<void> {
  const m = await findOrder(number);
  if (m) await writeMeta({ ...m, status: 'logged' });
}

/** Запоминает ход отправки в Битрикс: повтор после сбоя или перезапуска продолжает с этого места. */
export async function saveProgress(number: string, bitrix: BitrixProgress): Promise<void> {
  const m = await findOrder(number);
  if (m?.status === 'pending') await writeMeta({ ...m, bitrix });
}

/** Отмечает неудачную попытку доставки. */
export async function markAttempt(number: string): Promise<void> {
  const m = await findOrder(number);
  if (!m || m.status !== 'pending') return;
  await writeMeta({ ...m, attempts: m.attempts + 1, lastAttemptAt: new Date().toISOString() });
}

/** Собирает заявку обратно из сохранённого — для повторной отправки. */
export async function loadOrder(m: StoredOrder): Promise<Order | null> {
  if (!m.order || !m.files) return null;
  const files: OrderFile[] = [];
  for (const f of m.files) {
    try {
      const buf = await readFile(path.join(dirOf(m.number), 'files', f.name));
      const { type, ...rest } = f;
      files.push({ ...rest, kind: f.kind ?? 'other', file: new File([buf], f.name, { type }) });
    } catch {
      // Файл пропал с диска — заявка уйдёт без него, менеджер запросит макет у клиента.
    }
  }
  // Заявки, сохранённые до полей rejectedFiles и prints, их не содержат (см. Order.legacy).
  const saved: Partial<Order> & { sides?: string[] } = m.order;
  return {
    ...m.order,
    rejectedFiles: saved.rejectedFiles ?? [],
    warnings: saved.warnings ?? [],
    prints: saved.prints ?? [],
    ...(saved.prints ? {} : { legacy: { sides: saved.sides ?? [] } }),
    files,
  };
}

/** Все записи хранилища; заодно удаляет старые записи о доставленных заявках. */
export async function listOrders(): Promise<StoredOrder[]> {
  let names: string[];
  try {
    names = await readdir(DIR);
  } catch {
    return [];
  }
  const out: StoredOrder[] = [];
  const tooOld = Date.now() - KEEP_DELIVERED_DAYS * 24 * 3600 * 1000;
  for (const name of names) {
    const m = await findOrder(name);
    if (!m) continue;
    const copyWaits = m.backend && !m.backend.refused;
    if (m.status !== 'pending' && !copyWaits && Date.parse(m.deliveredAt ?? m.receivedAt) < tooOld) {
      await rm(dirOf(name), { recursive: true, force: true }).catch(() => undefined);
      continue;
    }
    out.push(m);
  }
  return out;
}

/** Можно ли записать заявку на диск: пишет и удаляет пробный файл. */
export async function storeWritable(): Promise<boolean> {
  const probe = path.join(DIR, `.health-${process.pid}`);
  try {
    await mkdir(DIR, { recursive: true });
    await writeFile(probe, 'ok');
    await rm(probe, { force: true });
    return true;
  } catch {
    return false;
  }
}

/** Свободное место на диске хранилища, в байтах. */
export async function storeFreeBytes(): Promise<number> {
  await mkdir(DIR, { recursive: true });
  const s = await statfs(DIR);
  return s.bavail * s.bsize;
}

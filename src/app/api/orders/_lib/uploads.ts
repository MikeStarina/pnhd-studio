import { createHash } from 'node:crypto';
import { appendFile, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { UPLOAD_ID } from '@/features/constructor/config/uploads';

/**
 * Файлы заявки, загруженные частями до её отправки (adr/0003): <папка заявок>/_uploads/<id>.
 * id — sha256 содержимого: файл продолжается с места обрыва, а одинаковый второй раз не грузится.
 * Контактов рядом нет: чей это файл, известно только после отправки заявки.
 */
const DIR = path.join(path.resolve(process.env.ORDER_STORE_DIR || 'data/orders'), '_uploads');
/** Сутки: покупатель возвращается к оформлению и продолжает; дальше файл чужого незавершённого заказа не храним. */
const KEEP_MS = 24 * 3600_000;
/** Предел всех загрузок вместе. На диске рядом лежат заявки: им место нужнее, а файлы при отказе уйдут одним пакетом. */
const TOTAL_MAX = (Number(process.env.ORDER_UPLOADS_MAX_MB) || 1536) * 1024 * 1024;

const fileOf = (id: string) => path.join(DIR, id);

/** Сколько байт файла уже принято. */
export const uploadedBytes = (id: string): Promise<number> =>
  UPLOAD_ID.test(id) ? stat(fileOf(id)).then((s) => s.size, () => 0) : Promise.resolve(0);

export type Appended = { kind: 'ok' | 'conflict' | 'corrupt'; offset: number } | { kind: 'full' };

/** Части пишутся по очереди: две вкладки с одним файлом не должны перемешать его. Сервер один — хватает памяти процесса. */
let queue: Promise<unknown> = Promise.resolve();

/** Дописывает часть. conflict — часть не с того места: клиент продолжает с `offset`. corrupt — собранный файл не тот, начинать заново. */
export function appendPart(id: string, offset: number, size: number, part: Buffer): Promise<Appended> {
  const run = queue.then(async (): Promise<Appended> => {
    await mkdir(DIR, { recursive: true });
    const have = await uploadedBytes(id);
    if (have !== offset || offset + part.length > size) return { kind: 'conflict', offset: have };
    if ((await totalBytes()) + part.length > TOTAL_MAX) return { kind: 'full' };
    await appendFile(fileOf(id), part);
    const now = offset + part.length;
    if (now === size && !(await matches(id))) {
      await rm(fileOf(id), { force: true });
      return { kind: 'corrupt', offset: 0 };
    }
    return { kind: 'ok', offset: now };
  });
  queue = run.catch(() => undefined);
  return run;
}

/** Загруженный файл целиком; null — его нет или он загружен не до конца. */
export async function readUpload(id: string, size: number): Promise<Buffer | null> {
  if (!UPLOAD_ID.test(id) || (await uploadedBytes(id)) !== size) return null;
  return readFile(fileOf(id)).catch(() => null);
}

/** Удаляет загрузки, к которым давно не возвращались. */
export async function dropStaleUploads(): Promise<void> {
  for (const name of await readdir(DIR).catch(() => [])) {
    const s = await stat(fileOf(name)).catch(() => null);
    if (s && Date.now() - s.mtimeMs > KEEP_MS) await rm(fileOf(name), { force: true });
  }
}

const matches = async (id: string) => createHash('sha256').update(await readFile(fileOf(id))).digest('hex') === id;

const totalBytes = async () => {
  const sizes = await Promise.all((await readdir(DIR).catch(() => [])).map((name) => stat(fileOf(name)).then((s) => s.size, () => 0)));
  return sizes.reduce((sum, n) => sum + n, 0);
};

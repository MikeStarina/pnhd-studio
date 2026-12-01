import { appendFile, mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';

/**
 * Журнал событий заявок: по строке JSON на событие, файл на месяц. Лежит в томе заявок (ORDER_STORE_DIR),
 * поэтому переживает перевыкладку — логи контейнера при новой выкладке пропадают.
 * Без контактов клиента: только номер, шаг, код и ответ сервера. Ответ api.pnhd.ru в `client_failed.detail` пишется
 * как есть — ошибка проверки бэкенда может повторять имя. Хранится KEEP_MONTHS месяцев.
 */
const DIR = path.join(path.resolve(process.env.ORDER_STORE_DIR || 'data/orders'), 'events');
const KEEP_MONTHS = 3;

export type OrderEvent =
  | { event: 'number'; number: string }
  | { event: 'received'; number: string; bytes: number }
  | { event: 'rejected'; code: string; status: number; bytes?: number }
  | { event: 'delivered'; number: string; channel: string; ms: number; filesFailed: string[]; retry: boolean }
  | { event: 'delivery_failed'; number: string; error: string; retry: boolean }
  | { event: 'client_failed'; stage: string; code: string; status?: number; detail?: string; number?: string };

/** Пишет событие в журнал и в лог сервера. Сбой записи не мешает приёму заявки. */
export async function logEvent(e: OrderEvent, req?: Request): Promise<void> {
  const at = new Date();
  const ua = req?.headers.get('user-agent')?.slice(0, 200);
  const line = JSON.stringify({ at: at.toISOString(), ...e, ...(ua ? { ua } : {}) });
  console.log('[order-event]', line);
  try {
    await mkdir(DIR, { recursive: true });
    await appendFile(path.join(DIR, `${at.toISOString().slice(0, 7)}.jsonl`), `${line}\n`);
  } catch (err) {
    console.error('[order-event] not written:', err);
  }
}

/** Удаляет файлы журнала старше KEEP_MONTHS месяцев. */
export async function dropOldEvents(): Promise<void> {
  const now = new Date();
  const oldest = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - KEEP_MONTHS + 1, 1)).toISOString().slice(0, 7);
  for (const name of await readdir(DIR).catch(() => [])) {
    if (/^\d{4}-\d{2}\.jsonl$/.test(name) && name.slice(0, 7) < oldest) await rm(path.join(DIR, name), { force: true });
  }
}

import { appendFile, mkdir, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';

/**
 * Журнал событий заявок: по строке JSON на событие, файл на месяц. Лежит в томе заявок (ORDER_STORE_DIR),
 * поэтому переживает перевыкладку — логи контейнера при новой выкладке пропадают.
 * Без контактов клиента: только номер, шаг, код и ответ сервера. Ответ api.pnhd.ru в `client_failed.detail` пишется
 * как есть — ошибка проверки бэкенда может повторять имя. Хранится KEEP_MONTHS месяцев.
 */
const DIR = path.join(path.resolve(process.env.ORDER_STORE_DIR || 'data/orders'), 'events');
const KEEP_MONTHS = 3;
/**
 * Предел файла месяца. Журнал делит диск с заявками: поток запросов с тысяч адресов не должен занять место,
 * нужное заявкам. Обычный месяц — сотни килобайт; сверх предела события не пишутся до следующего месяца.
 */
const MAX_FILE_BYTES = 50 * 1024 * 1024;
/**
 * Размер файлов журнала: с диска читается один раз, дальше считается по записанному.
 * На globalThis: у приёма заявок, выдачи номеров и фонового повтора свои копии модуля, счёт у них общий.
 */
const sizes = ((globalThis as { __orderEventSizes?: Map<string, number> }).__orderEventSizes ??= new Map<string, number>());

export type OrderEvent =
  | { event: 'number'; number: string }
  | { event: 'received'; number: string; bytes: number }
  | { event: 'rejected'; code: string; status: number; bytes?: number; detail?: string }
  | { event: 'delivered'; number: string; channel: string; ms: number; filesFailed: string[]; retry: boolean }
  | { event: 'delivery_failed'; number: string; error: string; retry: boolean }
  | { event: 'backend_saved'; number: string; attempts: number }
  | { event: 'backend_failed'; number: string; error: string; attempts: number }
  | { event: 'ledger_sent'; count: number; created: number }
  | { event: 'ledger_failed'; error: string }
  | { event: 'failed_order_mailed'; reason: string; code: string; attempts: number }
  | { event: 'failed_order_mail_failed'; error: string }
  | { event: 'client_failed'; stage: string; code: string; status?: number; detail?: string; number?: string; clientAt?: string };

/** Пишет событие в журнал и в лог сервера. Сбой записи не мешает приёму заявки. */
export async function logEvent(e: OrderEvent, req?: Request): Promise<void> {
  const at = new Date();
  const ua = req?.headers.get('user-agent')?.slice(0, 200);
  const line = `${JSON.stringify({ at: at.toISOString(), ...e, ...(ua ? { ua } : {}) })}\n`;
  const file = path.join(DIR, `${at.toISOString().slice(0, 7)}.jsonl`);
  try {
    const size = sizes.get(file) ?? (await stat(file).catch(() => null))?.size ?? 0;
    if (size >= MAX_FILE_BYTES) {
      // Один раз на файл: дальше события этого месяца не пишутся, и это должно быть видно в логе сервера.
      if (size !== Infinity) console.error('[order-event] journal is full, events are dropped until next month:', file);
      sizes.set(file, Infinity);
      return;
    }
    sizes.set(file, size + Buffer.byteLength(line));
    console.log('[order-event]', line.trimEnd());
    await mkdir(DIR, { recursive: true });
    await appendFile(file, line);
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

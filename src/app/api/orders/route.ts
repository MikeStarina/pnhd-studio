import { NextResponse } from 'next/server';
import { backendPayload, forwardToBackend, ingestEnabled, sendLedgerOnce } from './_lib/backend';
import { deliverAndMark, ensureRetryLoop, hasChannel, logOrder } from './_lib/deliver';
import { logEvent } from './_lib/events';
import { BadOrder, DuplicateOrder, parseOrder, releaseNumber, type Order } from './_lib/parse';
import { recordOrder } from './_lib/ledger';
import { saveDraft } from './_lib/mail/drafts';
import { retryAfter } from './_lib/limit';
import { markBackendNotBuilt, markLogged, saveOrder } from './_lib/store';

/**
 * Приём заявки из конструктора.
 * 0. С одного адреса — не больше 20 заявок за 10 минут (_lib/limit.ts), иначе 429.
 * 1. Заявка проверяется; повторная отправка той же заявки (тот же номер и содержимое) второй сделки не создаёт.
 * 2. Заявка записывается в журнал (_lib/ledger.ts) и с файлами сохраняется на диск (ORDER_STORE_DIR).
 * 3. Клиент сразу получает номер, а заявка уходит в канал в фоне: Битрикс24, иначе Telegram (см. _lib/deliver.ts).
 *    Битрикс принимает файлы минутами — так долго клиента не держим: телефон обрывает запрос, и покупатель видит
 *    ошибку, хотя заявка принята. Не дошла — уходит при повторных попытках.
 *    Если диск недоступен, заявка отправляется сразу и считается принятой, только если дошла до канала.
 * 4. Копия заявки без файлов уходит в бэкенд для админки (ORDERS_INGEST_TOKEN, _lib/backend.ts). Она хранится
 *    в записи заявки, пока бэкенд её не примет, и досылается фоновым повтором.
 * Без настроенных каналов (локальная разработка) заявка остаётся на диске и в логе сервера.
 * Каждый отказ и каждая принятая заявка пишутся в журнал событий (_lib/events.ts).
 */
export async function POST(req: Request) {
  ensureRetryLoop();
  const limited = retryAfter(req);
  if (limited) {
    if (limited.first) await logEvent({ event: 'rejected', code: 'too_many_requests', status: 429 }, req);
    return NextResponse.json({ ok: false, error: 'too_many_requests' }, { status: 429, headers: { 'Retry-After': String(limited.wait) } });
  }
  let order: Order;
  try {
    order = await parseOrder(req);
  } catch (e) {
    if (e instanceof DuplicateOrder) return NextResponse.json({ ok: true, number: e.number, duplicate: true });
    const bad = e instanceof BadOrder;
    await logEvent({
      event: 'rejected', code: bad ? e.code : `error: ${String(e).slice(0, 200)}`, status: bad ? e.status : 500,
      bytes: Number(req.headers.get('content-length')) || undefined,
      ...(bad && e.detail ? { detail: e.detail } : {}),
    }, req);
    if (bad) return NextResponse.json({ ok: false, error: e.code }, { status: e.status });
    throw e;
  }
  await logEvent({ event: 'received', number: order.number, bytes: Number(req.headers.get('content-length')) || 0 }, req);
  const done = (delivered: string, filesFailed = 0) =>
    NextResponse.json({ ok: true, number: order.number, delivered, filesFailed });

  // Журнал — не условие приёма: если запись не удалась, заявка всё равно уходит менеджеру.
  await recordOrder(order).catch((e) => console.error('[order]', order.number, 'not in ledger:', e));
  // Черновик письма покупателю (mail/drafts.ts): без него письмо просто не упомянет это изделие.
  await saveDraft(order).catch((e) => console.error('[mail]', order.number, 'draft not saved:', e));

  // Копия для админки собирается сразу: после доставки в Битрикс файлов и контактов на диске уже не будет.
  const copy = ingestEnabled()
    ? await backendPayload(order).then((payload) => ({ payload, error: '' }), (e) => ({ payload: undefined, error: String(e).slice(0, 200) }))
    : null;

  let stored = true;
  try {
    await saveOrder(order, copy?.payload);
  } catch (e) {
    // Диск недоступен — работаем как без хранилища: заявка считается принятой, только если дошла до канала.
    stored = false;
    console.error('[order]', order.number, 'not stored:', e);
  } finally {
    // Заявка на диске: повтор с тем же номером, который ждал её, теперь узнаётся по записи.
    releaseNumber(order.number);
  }
  if (copy?.error) {
    // Копию не собрать — заявки не будет в админке: отметка попадает на /api/health, событие — в журнал.
    if (stored) await markBackendNotBuilt(order.number).catch(() => undefined);
    await logEvent({ event: 'backend_failed', number: order.number, error: `not_built: ${copy.error}`, attempts: 0 });
  }

  // Копия в базе бэкенда для админки — только у принятой заявки: в фоне, сбой на приём и доставку не влияет (см. _lib/backend.ts).
  const { number } = order;
  const copyToBackend = () => {
    if (copy?.payload !== undefined) void forwardToBackend(number, copy.payload, stored).catch((e) => console.error('[order]', number, 'backend copy failed:', e));
    // Журнал прежних заявок — один раз (см. sendLedgerOnce): здесь на случай, если попытка при старте сервера сорвалась.
    void sendLedgerOnce().catch((e) => console.error('[order] ledger copy failed:', e));
  };

  if (!hasChannel()) {
    logOrder(order);
    if (stored) await markLogged(order.number).catch(() => undefined);
    copyToBackend();
    return done('log');
  }
  if (stored) {
    void deliverAndMark(order).catch((e) => console.error('[order]', order.number, 'delivery failed:', e));
    copyToBackend();
    return done('queued');
  }
  try {
    const res = await deliverAndMark(order);
    copyToBackend();
    return done(res.channel, res.filesFailed.length);
  } catch (e) {
    console.error('[order]', order.number, 'delivery failed:', e);
    logOrder(order);
    return NextResponse.json({ ok: false, error: 'delivery_failed' }, { status: 502 });
  }
}

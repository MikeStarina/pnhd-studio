import { NextResponse } from 'next/server';
import { rateLimit } from '../_lib/limit';
import { dropFailedOrder, isFailedReason, saveFailedOrder, type FailedOrder } from '../_lib/mail/failed-order';
import { sameOrigin } from '../_lib/parse';

export const dynamic = 'force-dynamic';

const BODY_MAX = 16 * 1024;
/** Каждая неудача и каждый успех после неё — по запросу; 30 за 10 минут хватает и с повторами. */
const limited = rateLimit(30);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Текст клиента без управляющих символов и переводов строк: он попадает в тему и текст письма. */
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
const list = (v: unknown, count: number, max: number) => (Array.isArray(v) ? v.slice(0, count).map((x) => clean(x, max)).filter(Boolean) : []);

/** Оформление сорвалось: контакты и состав для студии. `resolved` — заказ всё-таки прошёл, сигнал снимается. */
export async function POST(req: Request) {
  const answer = (status: number) => new NextResponse(null, { status });
  if (!sameOrigin(req)) return answer(403);
  if (limited(req)) return answer(429);
  // Размер проверяем до чтения: text() читает всё тело в память.
  const length = Number(req.headers.get('content-length'));
  if (!length) return answer(411);
  if (length > BODY_MAX) return answer(413);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = clean(body?.id, 36);
  if (!body || !UUID.test(id)) return answer(400);
  if (body.resolved === true) {
    await dropFailedOrder(id);
    return answer(204);
  }
  const order = parse(id, body);
  if (!order) return answer(400);
  await saveFailedOrder(order);
  return answer(204);
}

function parse(id: string, body: Record<string, unknown>): FailedOrder | null {
  const name = clean(body.name, 100);
  const phone = clean(body.phone, 30);
  const email = clean(body.email, 100);
  const telegram = clean(body.telegram, 40).replace(/^@/, '');
  const reason = clean(body.reason, 20);
  const total = Number(body.total);
  if (!name || phone.replace(/\D/g, '').length < 10 || !EMAIL.test(email) || !isFailedReason(reason)) return null;
  return {
    id, name, phone, email, reason,
    telegram: /^\w{1,40}$/.test(telegram) ? telegram : '',
    delivery: clean(body.delivery, 200),
    items: list(body.items, 21, 200),
    total: Number.isFinite(total) && total >= 0 ? total : 0,
    code: clean(body.code, 400),
    accepted: list(body.accepted, 20, 64),
  };
}

import { NextResponse } from 'next/server';
import { logEvent } from '../_lib/events';
import { rateLimit } from '../_lib/limit';
import { ORDER_NUMBER } from '../_lib/number';
import { sameOrigin } from '../_lib/parse';

export const dynamic = 'force-dynamic';

/** Шаги оформления, на которых сбой виден только браузеру (checkoutClient.tsx). */
const STAGES = new Set(['catalog', 'number', 'build', 'send']);
const BODY_MAX = 2048;
/** Отчёт приходит на каждую неудачную попытку; 30 за 10 минут хватает и с повторами, а журнал не забить. */
const limited = rateLimit(30);

const text = (v: unknown, max: number) => (typeof v === 'string' && v ? v.slice(0, max) : undefined);

/**
 * Отчёт браузера о сбое оформления: на каком шаге и что ответил сервер. Без контактов клиента.
 * Ответ всегда пустой: покупателю он не нужен, а сбой отчёта не должен ничего ломать.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new NextResponse(null, { status: 403 });
  if (limited(req)) return new NextResponse(null, { status: 429 });
  // Размер проверяем до чтения: text() читает всё тело в память.
  const length = Number(req.headers.get('content-length'));
  if (!length) return new NextResponse(null, { status: 411 });
  if (length > BODY_MAX) return new NextResponse(null, { status: 413 });
  const raw = await req.text();
  const body = parse(raw);
  const stage = text(body?.stage, 20);
  const code = text(body?.code, 100);
  if (!body || !stage || !STAGES.has(stage) || !code) return new NextResponse(null, { status: 400 });
  const number = text(body.number, 20);
  const status = Number(body.status);
  const clientAt = Date.parse(text(body.at, 30) ?? '');
  await logEvent({
    event: 'client_failed', stage, code,
    ...(Number.isInteger(status) && status > 0 ? { status } : {}),
    ...(text(body.detail, 300) ? { detail: text(body.detail, 300) } : {}),
    ...(number && ORDER_NUMBER.test(number) ? { number } : {}),
    ...(Number.isNaN(clientAt) ? {} : { clientAt: new Date(clientAt).toISOString() }),
  }, req);
  return new NextResponse(null, { status: 204 });
}

function parse(raw: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

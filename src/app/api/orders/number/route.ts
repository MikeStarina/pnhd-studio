import { NextResponse } from 'next/server';
import { logEvent } from '../_lib/events';
import { rateLimit } from '../_lib/limit';
import { newOrderNumber } from '../_lib/number';

export const dynamic = 'force-dynamic';

/** Номер нужен на каждое изделие с принтом, повтор берёт прежний: 40 за 10 минут живому покупателю хватает с запасом. */
const limited = rateLimit(40);

/** Выдаёт номер заказа до отправки заявки: он нужен клиенту для PDF. */
export async function POST(req: Request) {
  const over = limited(req);
  if (over) {
    if (over.first) await logEvent({ event: 'rejected', code: 'too_many_numbers', status: 429 }, req);
    return NextResponse.json({ ok: false, error: 'too_many_requests' }, { status: 429, headers: { 'Retry-After': String(over.wait) } });
  }
  const number = await newOrderNumber();
  // По журналу видно номера, до которых заявка так и не дошла.
  await logEvent({ event: 'number', number }, req);
  return NextResponse.json({ number });
}

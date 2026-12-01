import { NextResponse } from 'next/server';
import { logEvent } from '../_lib/events';
import { newOrderNumber } from '../_lib/number';

export const dynamic = 'force-dynamic';

/** Выдаёт номер заказа до отправки заявки: он нужен клиенту для PDF. */
export async function POST(req: Request) {
  const number = await newOrderNumber();
  // По журналу видно номера, до которых заявка так и не дошла.
  await logEvent({ event: 'number', number }, req);
  return NextResponse.json({ number });
}

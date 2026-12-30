import { NextResponse } from 'next/server';
import { UPLOAD, UPLOAD_ID } from '@/features/constructor/config/uploads';
import { rateLimit } from '../_lib/limit';
import { sameOrigin } from '../_lib/parse';
import { appendPart, uploadedBytes } from '../_lib/uploads';

export const dynamic = 'force-dynamic';

/** Заказ 300 МБ на плохой связи — до 2400 частей по 128 КБ, но за 10 минут столько не уйдёт. */
const limited = rateLimit(1500);

/** Сколько файла уже на сервере: с этого места браузер продолжает. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!UPLOAD_ID.test(id)) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  return NextResponse.json({ offset: await uploadedBytes(id) });
}

/** Часть файла: ?id=<sha256>&offset=<с какого байта>&size=<размер файла>, в теле — байты. */
export async function POST(req: Request) {
  const over = limited(req);
  if (over) return NextResponse.json({ error: 'too_many_requests' }, { status: 429, headers: { 'Retry-After': String(over.wait) } });
  if (!sameOrigin(req)) return NextResponse.json({ error: 'bad_origin' }, { status: 403 });
  const params = new URL(req.url).searchParams;
  const id = params.get('id') ?? '';
  const offset = Number(params.get('offset') ?? NaN);
  const size = Number(params.get('size') ?? NaN);
  const length = Number(req.headers.get('content-length'));
  if (!UPLOAD_ID.test(id) || !Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(size) || size <= 0 || !length) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  // Размеры проверяем до чтения тела: оно читается в память целиком.
  if (size > UPLOAD.fileMax || length > UPLOAD.partMax) return NextResponse.json({ error: 'file_too_large' }, { status: 413 });
  const part = await req.arrayBuffer().then((b) => Buffer.from(b), () => null);
  // Связь оборвалась посреди части: не пишем её вовсе, браузер повторит.
  if (part?.length !== length) return NextResponse.json({ error: 'incomplete' }, { status: 408 });
  const result = await appendPart(id, offset, size, part);
  if (result.kind === 'full') return NextResponse.json({ error: 'no_space' }, { status: 507 });
  return NextResponse.json({ offset: result.offset }, { status: result.kind === 'ok' ? 200 : 409 });
}

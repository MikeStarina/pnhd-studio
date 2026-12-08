import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import type { APIRequestContext } from '@playwright/test';
import { expect, test } from './fixtures';
import { INGEST_STUB_PORT, ORDERS_DIR } from '../playwright.config';
import { openConstructor, orderAndSubmit, solidPng, uploadImage } from './helpers';

const stub = `http://localhost:${INGEST_STUB_PORT}`;
const acceptedNumbers = async (request: APIRequestContext): Promise<string[]> =>
  ((await (await request.get(`${stub}/accepted`)).json()) as Array<{ order: { number: string } }>).map((a) => a.order.number);
const meta = async (number: string) => JSON.parse(await readFile(path.resolve(ORDERS_DIR, number, 'meta.json'), 'utf8'));
/** Копия для админки, пока бэкенд её не принял; null — файла нет. */
const copy = async (number: string): Promise<{ attempts: number; payload?: unknown; refused?: string } | null> =>
  readFile(path.resolve(ORDERS_DIR, number, 'backend.json'), 'utf8').then(JSON.parse, () => null);

/**
 * Копия заявки уходит в бэкенд для админки (api/orders/_lib/backend.ts): без файлов, с токеном, с повтором при сбое.
 * Бэкенд здесь — заглушка (e2e/ingest-stub.mjs): первую отправку каждой заявки она отклоняет.
 */
test('заявка с принтом попадает в бэкенд после повтора: токен, контакты, изделие и сведения о файле', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'desktop-1440', 'передача серверная — хватает одного прогона');

  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
  const number = await orderAndSubmit(page, { M: 2, L: 1 });

  await expect.poll(async () => {
    const accepted = await (await request.get(`http://localhost:${INGEST_STUB_PORT}/accepted`)).json();
    return accepted.find((a: { order: { number: string } }) => a.order.number === number);
  }, { timeout: 30_000 }).toBeTruthy();

  const accepted = await (await request.get(`http://localhost:${INGEST_STUB_PORT}/accepted`)).json();
  const { authorization, order } = accepted.find((a: { order: { number: string } }) => a.order.number === number);
  expect(authorization).toBe('Bearer e2e-ingest');
  expect(order.contacts.email).toBe('autotest@example.com');
  expect(order.items).toHaveLength(1);
  expect(order.items[0].qty).toBe(3);
  expect(order.items[0].lines[0].sizes).toEqual([['M', 2], ['L', 1]]);
  const png = order.files.find((f: { kind: string }) => f.kind === 'print_png');
  expect(png.widthPx).toBeGreaterThan(0);
  expect(png.heightPx).toBeGreaterThan(0);
  expect(png.type).toBe('image/png');
  // Качество — по картинке клиента (800 px), а не по файлу печати: он всегда в полном разрешении.
  const front = order.items[0].prints.find((p: { side: string }) => p.side === 'front');
  expect(front.sourceDpi).toBe(150);
  // У превью макета размеров нет: по ним нельзя судить о качестве.
  const preview = order.files.find((f: { kind: string }) => f.kind === 'preview');
  expect(preview.widthPx).toBeUndefined();
  // Самих файлов в теле нет — только сведения о них.
  expect(JSON.stringify(order)).not.toContain('base64');
});

test('журнал прежних заявок уходит в бэкенд один раз: после отметки новая заявка его не повторяет', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'desktop-1440', 'передача серверная — хватает одного прогона');
  const marker = path.resolve(ORDERS_DIR, 'ledger-sent.json');
  const ledgers = async (): Promise<Array<{ authorization: string; entries: Array<{ number: string; qty: number; total: number }> }>> =>
    (await request.get(`http://localhost:${INGEST_STUB_PORT}/ledger`)).json();
  // Отметка могла остаться от прежнего прогона или старта сервера: без неё следующая заявка шлёт журнал заново.
  await rm(marker, { force: true });
  const sentBefore = (await ledgers()).length;

  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
  const number = await orderAndSubmit(page, { M: 2, L: 1 });

  await expect.poll(async () => (await ledgers()).length, { timeout: 30_000 }).toBe(sentBefore + 1);
  const sent = (await ledgers()).at(-1)!;
  expect(sent.authorization).toBe('Bearer e2e-ingest');
  const entry = sent.entries.find((e) => e.number === number)!;
  expect(entry.qty).toBe(3);
  expect(entry.total).toBeGreaterThan(0);
  // В журнале нет контактов клиента — в бэкенд они этим путём не попадают.
  expect(JSON.stringify(sent.entries)).not.toContain('autotest@example.com');
  expect(JSON.parse(await readFile(marker, 'utf8')).count).toBe(sent.entries.length);

  // Вторая заявка: журнал уже отмечен перенесённым и больше не уходит.
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
  const second = await orderAndSubmit(page, { M: 1 });
  await expect.poll(async () => {
    const accepted = await (await request.get(`http://localhost:${INGEST_STUB_PORT}/accepted`)).json();
    return accepted.some((a: { order: { number: string } }) => a.order.number === second);
  }, { timeout: 30_000 }).toBe(true);
  expect((await ledgers()).length).toBe(sentBefore + 1);
});

test('бэкенд лежал дольше быстрых повторов: копия ждёт на диске с контактами и уходит, когда он поднялся', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'desktop-1440', 'передача серверная — хватает одного прогона');
  await request.post(`${stub}/down`);
  try {
    await openConstructor(page);
    await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
    const number = await orderAndSubmit(page, { M: 1 });

    // Быстрые повторы (по 300 мс в тестах) и несколько проходов фонового повтора прошли — бэкенд всё ещё лежит.
    await expect.poll(async () => (await copy(number))?.attempts ?? 0, { timeout: 30_000 }).toBeGreaterThanOrEqual(6);
    expect(await acceptedNumbers(request)).not.toContain(number);
    expect(JSON.stringify((await copy(number))?.payload)).toContain('autotest@example.com');

    await request.post(`${stub}/up`);
    await expect.poll(() => acceptedNumbers(request), { timeout: 30_000 }).toContain(number);
    // Дошла — копия с контактами с диска удалена.
    await expect.poll(() => copy(number), { timeout: 10_000 }).toBeNull();
  } finally {
    await request.post(`${stub}/up`);
  }
});

test('заявка дошла до менеджеров, а бэкенд лежит: контакты из заявки стёрты, копия для админки ждёт и уходит', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'desktop-1440', 'передача серверная — хватает одного прогона');
  await request.post(`${stub}/down`);
  await request.post(`${stub}/channel/up`);
  try {
    await openConstructor(page);
    await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
    const number = await orderAndSubmit(page, { M: 1 });

    // Канал принял заявку: от неё осталась короткая запись без контактов и файлов.
    await expect.poll(async () => (await meta(number)).status, { timeout: 30_000 }).toBe('delivered');
    expect(JSON.stringify(await meta(number))).not.toContain('autotest@example.com');
    const messages: string[] = await (await request.get(`${stub}/channel/messages`)).json();
    expect(messages.some((t) => t.includes(number))).toBe(true);

    // Копия для админки с контактами — на месте, бэкенд её ещё не принял.
    await expect.poll(async () => (await copy(number))?.attempts ?? 0, { timeout: 30_000 }).toBeGreaterThanOrEqual(5);
    expect(JSON.stringify((await copy(number))?.payload)).toContain('autotest@example.com');
    expect(await acceptedNumbers(request)).not.toContain(number);

    await request.post(`${stub}/up`);
    await expect.poll(() => acceptedNumbers(request), { timeout: 30_000 }).toContain(number);
    await expect.poll(() => copy(number), { timeout: 10_000 }).toBeNull();
    expect((await meta(number)).status).toBe('delivered');
  } finally {
    await request.post(`${stub}/up`);
    await request.post(`${stub}/channel/down`);
  }
});

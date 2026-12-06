import { expect, test } from '@playwright/test';
import { INGEST_STUB_PORT } from '../playwright.config';
import { openConstructor, orderAndSubmit, solidPng, uploadImage } from './helpers';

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
  // Самих файлов в теле нет — только сведения о них.
  expect(JSON.stringify(order)).not.toContain('base64');
});

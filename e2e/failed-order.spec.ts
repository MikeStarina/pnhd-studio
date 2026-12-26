import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MAIL_DIR, ORDERS_DIR } from '../playwright.config';

/**
 * Сигнал студии о сорванном заказе (api/orders/failed): покупатель не смог оформить заказ и не вернулся —
 * студия получает письмо с контактами. Оформил со второй попытки — письма нет.
 * Заказ каталога на api.pnhd.ru не уходит: запрос перехватывается.
 */
interface Mail { to: string; subject: string; text: string; html: string }

const readAll = async (dir: string) => {
  const names = (await readdir(path.resolve(dir)).catch(() => [])).filter((n) => n.endsWith('.json'));
  return Promise.all(names.map((n) => readFile(path.resolve(dir, n), 'utf8')));
};
const studioMails = async (phone: string) =>
  (await readAll(MAIL_DIR)).map((raw) => JSON.parse(raw) as Mail).filter((m) => m.to === 'studio@pnhd.ru' && m.text.includes(phone));

async function checkout(page: Page, phone: string) {
  await page.goto('/shop/futbolka-regular-chernaya');
  await page.getByRole('button', { name: 'Добавить M' }).click();
  await page.getByRole('button', { name: 'В корзину' }).click();
  await page.goto('/checkout');
  await page.getByLabel('Имя', { exact: true }).fill('Анна <b>');
  await page.getByLabel('Фамилия').fill('Тестова');
  await page.getByLabel('Телефон').fill(phone);
  await page.getByLabel('Почта').fill('autotest@example.com');
  await page.getByLabel('Ник в Telegram').fill('@pinhead_test');
  await page.getByLabel(/согласие\sна\sобработку/).check();
}
/** Папка писем у браузеров одного прогона общая: телефон у каждого свой. */
const phoneFor = (test: string, project: string) => `99900${['desktop-1440', 'mobile-375', 'safari-1440'].indexOf(project) + 1}${test}`;

// Dev-сервер собирает маршрут при первом запросе: прогреваем, чтобы сборка не съела паузу перед письмом.
test.beforeEach(async ({ request }) => {
  await Promise.all(['failed', 'confirm', 'client-error'].map((name) => request.post(`/api/orders/${name}`, { data: {} })));
  await request.get('/thanks');
});

const failure = (page: Page) => page.getByRole('alert').filter({ hasText: 'Не удалось оформить заказ' });

test('покупатель не смог оформить заказ и ушёл: студия получает одно письмо с контактами', async ({ page }, { project }) => {
  const phone = phoneFor('0101', project.name);
  await page.route('**/api/orders', (route) => route.fulfill({ status: 400, contentType: 'application/json', body: '{"message":"fail"}' }));
  await checkout(page, phone);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(failure(page)).toBeVisible();
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(failure(page)).toBeVisible();

  await expect.poll(async () => (await studioMails(`+7${phone}`)).length, { timeout: 30_000 }).toBe(1);
  const [mail] = await studioMails(`+7${phone}`);
  expect(mail.subject).toBe('Покупатель не смог оформить заказ: Анна <b> Тестова');
  expect(mail.text).toContain('autotest@example.com');
  expect(mail.text).toContain('@pinhead_test');
  expect(mail.text).toMatch(/Футболка REGULAR.*: M×1/);
  expect(mail.text).toContain('Попыток: 2');
  expect(mail.html).toContain('Анна &lt;b&gt; Тестова');

  // Письмо ушло — контактов на сервере не остаётся, а новая неудача того же оформления второго письма не шлёт.
  await expect.poll(async () => (await readAll(`${ORDERS_DIR}/_failed`)).filter((raw) => raw.replace(/\D/g, '').includes(phone))).toEqual([]);
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(failure(page)).toBeVisible();
  await page.waitForTimeout(10_000);
  expect(await studioMails(`+7${phone}`)).toHaveLength(1);
});

test('заказ прошёл со второй попытки: письма студии нет', async ({ page }, { project }) => {
  const phone = phoneFor('0102', project.name);
  let calls = 0;
  await page.route('**/api/orders', (route) => {
    calls += 1;
    return calls === 1
      ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"fail"}' })
      : route.fulfill({ status: 200, contentType: 'application/json', body: '{"id":"test","paymentUrl":""}' });
  });
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/orders/failed'));
  await checkout(page, phone);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(failure(page)).toBeVisible();
  expect((await saved).status()).toBe(204);
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  await expect.poll(async () => (await readAll(`${ORDERS_DIR}/_failed`)).filter((raw) => raw.replace(/\D/g, '').includes(phone))).toEqual([]);
  await page.waitForTimeout(10_000);
  expect(await studioMails(`+7${phone}`)).toEqual([]);
});

test('сигнал принимается только с сайта, с верным id и контактами', async ({ request }) => {
  const id = '3f0f7c1e-5a55-4d0c-9d3b-0a4c5a1f0001';
  const good = { id, name: 'Тест', phone: '+79990000103', email: 'autotest@example.com', reason: 'network', code: 'x', items: [], total: 0 };
  const send = (data: unknown, headers = {}) => request.post('/api/orders/failed', { data, headers }).then((r) => r.status());
  expect(await send(good, { origin: 'https://evil.example' })).toBe(403);
  expect(await send({ ...good, id: '../../x' })).toBe(400);
  expect(await send({ ...good, phone: '1' })).toBe(400);
  expect(await send({ ...good, code: 'x'.repeat(20_000) })).toBe(413);
});

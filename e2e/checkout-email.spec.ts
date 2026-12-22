import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { fillCheckout, isSite } from './helpers';

/** Товар в корзине, оформление заполнено. Заказы каталога (api.pnhd.ru) перехвачены: в настоящий бэкенд не уходят. */
async function checkoutWithItem(page: Page) {
  const orders: Array<{ owner_email?: string }> = [];
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.route((url) => url.pathname === '/api/orders' && !isSite(url), async (route) => {
    orders.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"id":"cat-901","paymentUrl":""}' });
  });
  await page.goto('/shop/futbolka-regular-chernaya');
  await page.getByRole('button', { name: 'Добавить M' }).click();
  await page.getByRole('button', { name: 'В корзину' }).click();
  await expect(page.getByRole('link', { name: /Корзина,\sтоваров:\s1/ })).toBeVisible();
  await fillCheckout(page, undefined, false);
  return orders;
}

test('опечатка в почте: подсказка исправляет адрес, заказ уходит с исправленным', async ({ page }) => {
  const orders = await checkoutWithItem(page);
  const email = page.getByLabel('Почта');
  await email.fill('ivan@mail.com');
  await email.blur();
  await page.getByRole('button', { name: 'ivan@mail.ru' }).click();
  await expect(email).toHaveValue('ivan@mail.ru');
  await expect(page.getByText('Может быть,')).toHaveCount(0);

  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  expect(orders.map((order) => order.owner_email)).toEqual(['ivan@mail.ru']);
});

test('подсказку не заметили: первая отправка останавливается, вторая уходит с тем адресом, что введён', async ({ page }) => {
  const orders = await checkoutWithItem(page);
  const email = page.getByLabel('Почта');
  await email.fill('ivan@mail.com');
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(email).toBeFocused();
  await expect(page.getByText('Может быть, ivan@mail.ru? Если всё верно, нажми «Оформить заказ» ещё раз')).toBeVisible();
  await expect(email).toHaveAccessibleDescription(/ivan@mail\.ru.*ещё\sраз$/);
  expect(orders).toHaveLength(0);

  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  expect(orders.map((order) => order.owner_email)).toEqual(['ivan@mail.com']);
});

test('подсказка есть у похожих на опечатку адресов и не мешает настоящим', async ({ page }) => {
  await checkoutWithItem(page);
  const email = page.getByLabel('Почта');
  for (const [typed, suggested] of [
    ['Ivan.P@gmail.con', 'Ivan.P@gmail.com'],
    ['ivan@gmail.cm', 'ivan@gmail.com'],
    ['ivan@gmial.com', 'ivan@gmail.com'],
    ['ivan@gmail.ru', 'ivan@gmail.com'],
    ['ivan@yandex.ry', 'ivan@yandex.ru'],
    ['ivan@ya.ry', 'ivan@ya.ru'],
    ['ivan@mail.ru.', 'ivan@mail.ru'],
  ]) {
    await email.fill(typed);
    await email.blur();
    await expect(page.getByRole('button', { name: suggested, exact: true }), typed).toBeVisible();
  }
  for (const typed of ['ivan@mail.ru', 'ivan@YANDEX.RU', 'ivan@yandex.kz', 'ivan@ymail.com', 'ivan@vk.ru', 'ivan@va.ru', 'zakaz@pnhd.ru', 'ivan@mail']) {
    await email.fill(typed);
    await email.blur();
    await expect(page.getByText('Может быть,'), typed).toHaveCount(0);
  }
  // Пока адрес набирают, подсказка не мелькает.
  await email.fill('ivan@gmail.co');
  await expect(page.getByText('Может быть,')).toHaveCount(0);
});

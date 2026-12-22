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

  await page.waitForTimeout(1000); // раньше секунды повтор считается двойным нажатием
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  expect(orders.map((order) => order.owner_email)).toEqual(['ivan@mail.com']);
});

test('двойное нажатие не подтверждает адрес с опечаткой и не меняет его, следующее — подтверждает', async ({ page }) => {
  const orders = await checkoutWithItem(page);
  const email = page.getByLabel('Почта');
  const submit = page.getByRole('button', { name: 'Оформить заказ' });
  for (const [typed, submitTwice] of [
    ['ivan@gmail.con', async () => { await email.press('Enter'); await email.press('Enter'); }],
    ['ivan@mail.com', () => submit.dblclick()],
  ] as const) {
    await email.fill(typed);
    await submitTwice();
    await expect(page.getByText('Если всё верно, нажми «Оформить заказ» ещё раз')).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(email).toHaveValue(typed);
    expect(orders).toHaveLength(0);
  }

  await submit.click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  expect(orders.map((order) => order.owner_email)).toEqual(['ivan@mail.com']);
});

test('в домене забыта точка: подсказка остаётся рядом с ошибкой, исправление убирает обе', async ({ page }) => {
  const orders = await checkoutWithItem(page);
  const email = page.getByLabel('Почта');
  const error = page.getByText('Проверь адрес почты');
  const fix = page.getByRole('button', { name: 'ivan@gmail.com', exact: true });
  for (const submit of [() => email.press('Enter'), () => page.getByRole('button', { name: 'Оформить заказ' }).click()]) {
    await email.fill('ivan@gmailcom');
    await submit();
    await expect(error).toBeVisible();
    await expect(fix).toBeVisible();
    await expect(email).toHaveAccessibleDescription(/^Проверь адрес почты Может быть, ivan@gmail\.com/);
  }
  // Ошибка держится до следующей отправки, но подсказку для нового адреса не прячет.
  await email.fill('ivan@gmail.con');
  await email.blur();
  await fix.click();
  await expect(email).toHaveValue('ivan@gmail.com');
  await expect(error).toHaveCount(0);
  await expect(page.getByText('Может быть,')).toHaveCount(0);

  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  expect(orders.map((order) => order.owner_email)).toEqual(['ivan@gmail.com']);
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

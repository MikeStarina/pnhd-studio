import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { isSite } from './helpers';

/**
 * Рекламные метки: клиент приходит по объявлению на любую страницу, а заказ или заявку отправляет с другой,
 * где меток в адресе уже нет. Запросы на бэкенд перехватываются.
 */
const LANDING = '/?utm_source=yandex&utm_medium=cpc&utm_campaign=%D0%97%D0%B8%D0%BC%D0%B0';
const UTM = { source: 'yandex', medium: 'cpc', campaign: 'Зима' };

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
});

test('заказ из каталога несёт метки объявления, с которого клиент пришёл на главную', async ({ page }) => {
  const bodies: unknown[] = [];
  await page.route('**/api/orders', (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"id":"test","paymentUrl":""}' });
  });
  await page.goto(LANDING);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto('/shop/futbolka-regular-chernaya');
  await page.getByRole('button', { name: 'Добавить M' }).click();
  await page.getByRole('button', { name: 'В корзину' }).click();
  await expect(page.getByRole('link', { name: 'Корзина, товаров: 1' })).toBeVisible();

  await page.goto('/checkout');
  await page.getByLabel('Имя', { exact: true }).fill('Тест');
  await page.getByLabel('Фамилия').fill('Тестов');
  await page.getByLabel('Телефон').fill('9991234567');
  await page.getByLabel('Почта').fill('autotest@example.com');
  await page.getByLabel('Ник в Telegram').fill('@pinhead_test');
  await page.getByLabel(/согласие\sна\sобработку/).check();
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect.poll(() => bodies.length, { timeout: 60_000 }).toBe(1);

  expect(bodies[0]).toMatchObject({ utm: UTM });
});

/** Заявка с формы на главной; возвращает тело запроса на бэкенд. */
const sendLead = async (page: Page, landing: string): Promise<unknown> => {
  const bodies: unknown[] = [];
  await page.route((url) => !isSite(url) && url.pathname.startsWith('/api/leads'), (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"message":"Заявка отправлена"}' });
  });
  await page.goto(landing);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto('/');
  await page.locator('#price-name').fill('Тест');
  await page.locator('#price-phone').pressSequentially('9991234567');
  await page.locator('#price-agree').check();
  await page.getByRole('button', { name: 'Передать менеджеру' }).click();
  await expect(page.getByText('Спасибо! Менеджер свяжется с тобой')).toBeVisible();
  expect(bodies).toHaveLength(1);
  return bodies[0];
};

test('заявка на звонок несёт метки объявления после перехода на другую страницу', async ({ page }) => {
  expect(await sendLead(page, LANDING.replace('/', '/shop'))).toMatchObject({ utm: UTM });
});

test('без меток в заявке нет поля utm', async ({ page }) => {
  expect(await sendLead(page, '/shop')).not.toHaveProperty('utm');
});

test('длинная метка не обрывается посреди эмодзи', async ({ page }) => {
  const campaign = 'a'.repeat(199);
  expect(await sendLead(page, `/shop?utm_campaign=${encodeURIComponent(`${campaign}🎄 зима`)}`)).toMatchObject({ utm: { campaign } });
});

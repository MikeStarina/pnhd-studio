import { expect, test } from './fixtures';

/** Каталог из двух цветов одной футболки и худи: slug-и известны заранее. */
const product = (slug: string, type: string, name: string, color: string, stageColor: string) => ({
  _id: `id-${slug}`, slug, name, type, price: 1000, color, stageColor, isForPrinting: true, photos: [],
  editor_front_view: '', editor_back_view: '', sizes: [{ name: 'M', qty: 5 }], description: '',
});
const FAKE_CATALOG = [
  product('tee-white', 'tshirt', 'Футболка REGULAR белая', 'белая', '#ffffff'),
  product('tee-black', 'tshirt', 'Футболка REGULAR черная', 'черная', '#1c1c1c'),
  product('hoodie-grey', 'hoodie', 'Худи OVERSIZE серое', 'серое', '#9a9a9a'),
  product('hoodie-pink', 'hoodie', 'Худи OVERSIZE розовое', 'розовое', '#f4c2c9'),
];

async function openWithQuery(page: import('@playwright/test').Page, query: string) {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.route('**/api/products', (route) => route.fulfill({ json: { data: FAKE_CATALOG } }));
  await page.goto(`/constructor${query}`);
  await expect(page.getByRole('radiogroup', { name: 'Модель' }).getByRole('radio', { checked: true })).toBeVisible({ timeout: 60_000 });
}

test('?product=<slug> открывает конструктор с этим изделием и цветом, параметр уходит из адреса', async ({ page }) => {
  await openWithQuery(page, '?utm_source=ad&product=hoodie-pink');
  await expect(page.getByRole('radiogroup', { name: 'Модель' }).getByRole('radio', { checked: true })).toContainText('OVERSIZE');
  await expect(page.getByRole('button', { name: 'Изменить тип изделия' })).toBeVisible();
  await expect(page.getByRole('radio', { name: /розовое/i, checked: true })).toBeVisible();
  const url = new URL(page.url());
  expect(url.searchParams.get('product')).toBeNull();
  expect(url.searchParams.get('utm_source')).toBe('ad');
});

test('?product не возвращается в адрес, когда Next сам переписывает адрес', async ({ page }) => {
  await openWithQuery(page, '?utm_source=ad&product=hoodie-pink');
  await expect.poll(() => new URL(page.url()).searchParams.get('product')).toBeNull();
  // Обновление данных страницы: роутер Next записывает в адрес тот, что помнит сам
  await Promise.all([
    page.waitForResponse((res) => res.request().headers().rsc === '1'),
    page.evaluate(() => (window as unknown as { next: { router: { refresh: () => void } } }).next.router.refresh()),
  ]);
  // Ответ пришёл — даём роутеру записать адрес
  await page.waitForTimeout(500);
  const url = new URL(page.url());
  expect(url.searchParams.get('product')).toBeNull();
  expect(url.searchParams.get('utm_source')).toBe('ad');
});

test('?sizes= со страницы товара: выбранные размеры уже стоят в конструкторе, параметр уходит из адреса', async ({ page }) => {
  await openWithQuery(page, '?product=tee-black&sizes=M%3A2%2CXXL%3A4');
  await expect(page.getByRole('radio', { name: /черная/i, checked: true })).toBeVisible();
  // Размера XXL у модели нет — он не появляется, M переезжает
  await expect(page.getByLabel('Количество M')).toHaveValue('2');
  await expect(page.getByLabel('Количество XXL')).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get('sizes')).toBeNull();
});

test('?sizes= больше остатка — ставится остаток', async ({ page }) => {
  await openWithQuery(page, '?product=tee-black&sizes=M%3A9');
  await expect(page.getByLabel('Количество M')).toHaveValue('5');
});

test('черновик на той же вещи: «Продолжить» оставляет размеры со страницы товара, окно называет товар', async ({ page }) => {
  await openWithQuery(page, '?product=tee-black&sizes=M%3A1');
  await expect(page.getByLabel('Количество M')).toHaveValue('1');
  // Черновик сохраняется с задержкой после правки
  await page.waitForTimeout(1500);
  await page.goto('/constructor?product=tee-black&sizes=M%3A3');
  const prompt = page.getByRole('dialog', { name: 'Продолжить дизайн?' });
  await expect(prompt).toContainText('«Футболка REGULAR»', { timeout: 60_000 });
  await prompt.getByRole('button', { name: 'Продолжить' }).click();
  await expect(page.getByLabel('Количество M')).toHaveValue('3');
});

test('?product с неизвестным slug — обычный старт, параметр уходит из адреса', async ({ page }) => {
  await openWithQuery(page, '?product=no-such-product');
  await expect(page.getByRole('radiogroup', { name: 'Модель' }).getByRole('radio', { checked: true })).toContainText('REGULAR');
  await expect(page.getByRole('radiogroup', { name: 'Тип изделия' })).toBeVisible();
  expect(new URL(page.url()).searchParams.get('product')).toBeNull();
});

test('товар с ценой 0 в конструктор не попадает: ссылка на него открывает обычный старт', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  const free = { ...product('hoodie-free', 'hoodie', 'Худи OVERSIZE розовое', 'розовое', '#f4c2c9'), price: 0 };
  await page.route('**/api/products', (route) => route.fulfill({ json: { data: [...FAKE_CATALOG.slice(0, 3), free] } }));
  await page.goto('/constructor?product=hoodie-free');
  await expect(page.getByRole('radiogroup', { name: 'Модель' }).getByRole('radio', { checked: true })).toContainText('REGULAR', { timeout: 60_000 });
  await expect(page.getByRole('radio', { name: /розовое/i })).toHaveCount(0);
});

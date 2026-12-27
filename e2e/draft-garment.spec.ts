import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { layerCount, openConstructor, openPanel, openTemplates, showColors } from './helpers';

/** Свой каталог: у худи две модели по два цвета — тест не зависит от того, что сейчас в продаже. */
const product = (slug: string, type: string, name: string, color: string, stageColor: string) => ({
  _id: `id-${slug}`, slug, name, type, price: 1000, color, stageColor, isForPrinting: true, photos: [],
  editor_front_view: '', editor_back_view: '', sizes: [{ name: 'M', qty: 5 }], description: '',
});
const FAKE_CATALOG = [
  product('tee-white', 'tshirt', 'Футболка REGULAR белая', 'белая', '#ffffff'),
  product('hoodie-reg-white', 'hoodie', 'Худи REGULAR белое', 'белое', '#ffffff'),
  product('hoodie-reg-black', 'hoodie', 'Худи REGULAR черное', 'черное', '#1c1c1c'),
  product('hoodie-over-grey', 'hoodie', 'Худи OVERSIZE серое', 'серое', '#9a9a9a'),
  product('hoodie-over-pink', 'hoodie', 'Худи OVERSIZE розовое', 'розовое', '#f4c2c9'),
];
const serveCatalog = (page: Page, delayMs = 0) =>
  page.route('**/api/products', async (route) => {
    await new Promise((r) => setTimeout(r, delayMs));
    await route.fulfill({ json: { data: FAKE_CATALOG } });
  });

const models = (page: Page) => page.getByRole('radiogroup', { name: 'Модель' }).getByRole('radio');
const colors = (page: Page) => page.getByRole('radiogroup', { name: 'Цвет изделия' }).getByRole('radio');

/** Выбирает не первую модель и не первый цвет, кладёт принт; возвращает, что выбрано. */
async function composeDesign(page: Page, isMobile: boolean) {
  await serveCatalog(page);
  await openConstructor(page);
  await page.getByRole('radiogroup', { name: 'Тип изделия' }).getByRole('radio', { name: /Худи/ }).click();
  // Не первые модель и цвет: восстановление не должно совпасть с выбором по умолчанию случайно
  await expect(models(page)).toHaveCount(2);
  // Модель запоминаем до нажатия: на компьютере выбранная модель сворачивает список в строку.
  const target = models(page).nth(1);
  const chosenModel = (await target.getAttribute('title')) ?? '';
  await target.click();
  await showColors(page);
  await expect(colors(page)).toHaveCount(2);
  await colors(page).nth(1).click();
  const chosenColor = (await colors(page).and(page.locator('[aria-checked=true]')).getAttribute('aria-label')) ?? '';

  await openTemplates(page, isMobile);
  const dialog = page.getByRole('dialog', { name: 'Готовые принты' });
  await dialog.getByRole('button', { name: 'Полароид', exact: true }).click();
  await expect.poll(() => layerCount(page)).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('pnhd-constructor-draft:1') !== null)).toBe(true);
  return { chosenModel, chosenColor };
}

async function expectRestored(page: Page, want: { chosenModel: string; chosenColor: string }) {
  await openPanel(page, 'Вещь');
  await expect(models(page).and(page.locator('[aria-checked=true]'))).toHaveAttribute('title', want.chosenModel);
  await expect(page.getByRole('radiogroup', { name: 'Тип изделия' }).getByRole('radio', { name: /Худи/ })).toHaveAttribute('aria-checked', 'true');
  await showColors(page);
  await expect(colors(page).and(page.locator('[aria-checked=true]'))).toHaveAttribute('aria-label', want.chosenColor);
}

test('«Продолжить» возвращает выбранные модель и цвет, а не первые в каталоге', async ({ page, isMobile }) => {
  const want = await composeDesign(page, isMobile);
  await page.reload();
  const prompt = page.getByRole('dialog', { name: 'Продолжить дизайн?' });
  await expect(prompt).toBeVisible({ timeout: 60_000 });
  await prompt.getByRole('button', { name: 'Продолжить' }).click();
  await expect(prompt).toHaveCount(0);
  await expect.poll(() => layerCount(page)).toBeGreaterThan(0);
  await expectRestored(page, want);
});

test('«Продолжить» при медленном каталоге и заходе по ?product= оставляет черновик, а не товар из ссылки', async ({ page, isMobile }) => {
  const want = await composeDesign(page, isMobile);
  // Каталог отвечает с задержкой: окно появляется только после него
  await page.unrouteAll();
  await serveCatalog(page, 3000);
  await page.goto('/constructor?product=no-such-slug');
  const prompt = page.getByRole('dialog', { name: 'Продолжить дизайн?' });
  await expect(prompt).toBeVisible({ timeout: 60_000 });
  await prompt.getByRole('button', { name: 'Продолжить' }).click();
  await expect.poll(() => layerCount(page)).toBeGreaterThan(0);
  await expectRestored(page, want);
});

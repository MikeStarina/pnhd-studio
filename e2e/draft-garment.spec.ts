import { expect, test, type Page } from '@playwright/test';
import { layerCount, openConstructor } from './helpers';

const models = (page: Page) => page.getByRole('radiogroup', { name: 'Модель' }).getByRole('radio');
const colors = (page: Page) => page.getByRole('radiogroup', { name: 'Цвет изделия' }).getByRole('radio');

/** Выбирает не первую модель и не первый цвет, кладёт принт; возвращает, что выбрано. */
async function composeDesign(page: Page, isMobile: boolean) {
  await openConstructor(page);
  await page.getByRole('radiogroup', { name: 'Тип изделия' }).getByRole('radio', { name: /Худи/ }).click();
  // Не первая модель — той, что по умолчанию, быть не должно
  const modelCount = await models(page).count();
  await models(page).nth(modelCount > 1 ? 1 : 0).click();
  const colorCount = await colors(page).count();
  await colors(page).nth(colorCount > 1 ? 1 : 0).click();
  const chosenModel = (await models(page).and(page.locator('[aria-checked=true]')).getAttribute('title')) ?? '';
  const chosenColor = (await colors(page).and(page.locator('[aria-checked=true]')).getAttribute('aria-label')) ?? '';

  if (isMobile) await page.getByRole('button', { name: 'Добавить принт' }).click();
  await page.getByRole('button', { name: /Готовые\sпринты/ }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Готовые принты' });
  await dialog.getByRole('button', { name: /Снимок\sс\sподписью/ }).click();
  await expect.poll(() => layerCount(page)).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('pnhd-constructor-draft:1') !== null)).toBe(true);
  return { chosenModel, chosenColor };
}

async function expectRestored(page: Page, want: { chosenModel: string; chosenColor: string }) {
  await expect(models(page).and(page.locator('[aria-checked=true]'))).toHaveAttribute('title', want.chosenModel);
  await expect(colors(page).and(page.locator('[aria-checked=true]'))).toHaveAttribute('aria-label', want.chosenColor);
  await expect(page.getByRole('radiogroup', { name: 'Тип изделия' }).getByRole('radio', { name: /Худи/ })).toHaveAttribute('aria-checked', 'true');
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
  await page.route('**/api/products', async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto('/constructor?product=no-such-slug');
  const prompt = page.getByRole('dialog', { name: 'Продолжить дизайн?' });
  await expect(prompt).toBeVisible({ timeout: 60_000 });
  await prompt.getByRole('button', { name: 'Продолжить' }).click();
  await expect.poll(() => layerCount(page)).toBeGreaterThan(0);
  await expectRestored(page, want);
});

import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openConstructor } from './helpers';

test.skip(({ isMobile }) => !!isMobile, 'Сценарий тот же на любом экране; модели меняют в левой колонке компьютера');

/** Свой каталог: у худи две модели — тест не зависит от того, что сейчас в продаже. */
const product = (slug: string, name: string, color: string, stageColor: string) => ({
  _id: `id-${slug}`, slug, name, type: 'hoodie', price: 1000, color, stageColor, isForPrinting: true, photos: [],
  editor_front_view: '', editor_back_view: '', sizes: [{ name: 'M', qty: 5 }], description: '',
});
const FAKE_CATALOG = [
  product('hoodie-reg-black', 'Худи REGULAR черное', 'черное', '#1c1c1c'),
  product('hoodie-over-grey', 'Худи OVERSIZE серое', 'серое', '#9a9a9a'),
];

const models = (page: Page) => page.getByRole('radiogroup', { name: 'Модель' }).getByRole('radio');
const plusM = (page: Page) => page.getByRole('button', { name: 'Больше M', exact: true });

test('«В корзину» кладёт все модели, у которых набраны размеры: каждую своей позицией', async ({ page }) => {
  await page.route('**/api/products', (route) => route.fulfill({ json: { data: FAKE_CATALOG } }));
  await openConstructor(page);
  await page.getByRole('button', { name: 'Добавить текст' }).click();
  await page.keyboard.type('Пинхэд');
  await page.keyboard.press('Escape');

  await plusM(page).click();
  await page.getByRole('button', { name: /^Изменить модель:/ }).click();
  await models(page).nth(1).click();
  await plusM(page).click();

  // Итог — по обеим моделям, а «Ещё в заявке» говорит, что первая уйдёт вместе.
  await expect(page.getByText(/2\sшт,\s2\sмодели/)).toBeVisible();
  await expect(page.getByText(/тоже уйдёт в\sкорзину/)).toBeVisible();
  const openModel = await page.getByRole('button', { name: /^Изменить модель:/ }).textContent();

  await page.getByRole('button', { name: 'В корзину', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Добавлено в корзину' });
  await expect(dialog).toBeVisible({ timeout: 90_000 });
  await expect(dialog).toContainText(/OVERSIZE.*REGULAR/);
  await expect(dialog).toContainText(/свой принт,\s2\sшт/);
  // После снимков конструктор вернулся на ту модель, где нажали.
  await expect(page.getByRole('button', { name: /^Изменить модель:/ })).toHaveText(openModel!);

  await dialog.getByRole('button', { name: 'Перейти в корзину' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByRole('heading', { level: 2, name: /REGULAR|OVERSIZE/ })).toHaveCount(2);
  await expect(page.getByText(/^свой принт/)).toHaveCount(2);
});

test('после «В корзину» размеры ушедших моделей обнуляются: следующий вариант не кладёт их второй раз', async ({ page }) => {
  await page.route('**/api/products', (route) => route.fulfill({ json: { data: FAKE_CATALOG } }));
  await openConstructor(page);
  await page.getByRole('button', { name: 'Добавить текст' }).click();
  await page.keyboard.type('Пинхэд');
  await page.keyboard.press('Escape');

  await plusM(page).click();
  await plusM(page).click();
  await page.getByRole('button', { name: 'В корзину', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Добавлено в корзину' });
  await expect(dialog).toBeVisible({ timeout: 90_000 });
  await dialog.getByRole('button', { name: 'Сделать ещё вариант' }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole('button', { name: /^Изменить модель:/ }).click();
  await models(page).nth(1).click();
  await expect(page.getByText(/тоже уйдёт в\sкорзину/)).toHaveCount(0);
  await plusM(page).click();
  await page.getByRole('button', { name: 'В корзину', exact: true }).click();
  await expect(dialog).toBeVisible({ timeout: 90_000 });
  await expect(dialog).toContainText(/свой принт,\s1\sшт/);

  await dialog.getByRole('button', { name: 'Перейти в корзину' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByText(/^свой принт/)).toHaveCount(2);
});

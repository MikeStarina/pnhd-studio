import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { addToCart, fillCheckout, openConstructor, solidPng, tool, uploadImage } from './helpers';

const places = (page: Page) => page.getByRole('group', { name: 'Куда напечатать' });
const place = (page: Page, name: RegExp) => places(page).getByRole('button', { name });
const outOfZone = (page: Page) => page.getByRole('button', { name: /Принт\sвне\sзоны/i });

test('после загрузки фото: варианты размещения одним нажатием, «На спине» переносит принт на другую сторону', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'photo.png', solidPng(2000, 2000, [230, 20, 120]));
  await expect(place(page, /^Крупно\sспереди$/)).toHaveAttribute('aria-pressed', 'true');

  await place(page, /^Маленький\sна\sгруди$/).click();
  await expect(page.getByText(/^9\s×\s9\sсм$/)).toBeVisible();
  await expect(place(page, /^Маленький\sна\sгруди$/)).toHaveAttribute('aria-pressed', 'true');
  await expect(outOfZone(page)).toHaveCount(0);

  await place(page, /^На\sспине$/).click();
  await expect(page.getByText(/^28\s×\s28\sсм$/)).toBeVisible();
  await expect(place(page, /^На\sспине$/)).toHaveAttribute('aria-pressed', 'true');
  const back = tool(page, 'Назад');
  if (await back.isVisible()) await back.click();
  await expect(page.getByRole('button', { name: 'Спина, есть принт' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Перед', exact: true })).toBeVisible();
});

test('«Заполнить зону» кадрирует фото под лист печати, вариант размещения возвращает снимок целиком', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'wide.png', solidPng(4000, 3000, [20, 120, 230]));

  await place(page, /^Заполнить\sзону$/).click();
  await expect(page.getByText(/^38\s×\s45\sсм$/)).toBeVisible();
  await expect(outOfZone(page)).toHaveCount(0);

  await place(page, /^Крупно\sспереди$/).click();
  await expect(page.getByText(/^28\s×\s21\sсм$/)).toBeVisible();
});

test('«Заполнить зону» на рукаве: широкое фото встаёт вертикально и не выходит за рукав', async ({ page }) => {
  await openConstructor(page);
  const close = tool(page, 'Вещь');
  if ((await close.isVisible()) && (await close.getAttribute('aria-pressed')) === 'true') await close.click();
  await page.getByRole('button', { name: /рукав/i }).first().click();
  await uploadImage(page, 'wide.png', solidPng(3000, 2000, [20, 160, 60]));

  await expect(place(page, /^Крупно\sспереди$/)).toHaveCount(0);
  await place(page, /^Заполнить\sзону$/).click();
  await expect(page.locator('[data-quality="ok"]')).toBeAttached();
  await expect(outOfZone(page)).toHaveCount(0);
  const caption = await page.getByText(/^\d+(,\d)?\s×\s\d+(,\d)?\sсм$/).first().textContent();
  const [w, h] = (caption ?? '').replace(/,/g, '.').match(/\d+(\.\d)?/g)!.map(Number);
  // Зона рукава REGULAR — 15 × 17 см со скруглённым верхом: занята почти вся.
  expect(w).toBeGreaterThan(11);
  expect(h).toBeGreaterThan(11);
});

test('мелкое фото: кнопка называет чёткий размер и убирает предупреждение', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'small.png', solidPng(900, 900, [230, 20, 20]));
  // 900 точек при 150 dpi — 15,2 см: сразу после загрузки ругаться не на что.
  await expect(page.locator('[data-quality="ok"]')).toBeAttached();

  await place(page, /^Заполнить\sзону$/).click();
  await expect(page.locator('[data-quality="low"]')).toBeVisible();
  // Кадр под лист 38 × 45: из 900 точек по высоте остаётся 760 по ширине — при 150 dpi это 12,9 × 15,2 см; на кнопке — целыми.
  await page.getByRole('button', { name: /^Уменьшить\sдо\s13\s×\s15\sсм$/ }).click();
  await expect(page.locator('[data-quality="ok"]')).toBeAttached();
  await expect(page.getByText(/^12,9\s×\s15,2\sсм$/)).toBeVisible();
  await expect(outOfZone(page)).toHaveCount(0);
});

test('«Оставить такой размер»: предупреждение снято, на оформлении выбор уже сделан', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'tiny.png', solidPng(200, 200, [230, 20, 20]));
  // Чётким такой файл был бы только на 3 см — уменьшать не предлагаем.
  await expect(page.getByRole('button', { name: /^Уменьшить\sдо/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^Оставить\sтакой\sразмер$/ }).click();
  await expect(page.locator('[data-quality="help"]')).toBeVisible();

  await addToCart(page, { M: 1 });
  await fillCheckout(page);
  await expect(page.getByRole('group', { name: 'Как печатать нечёткую картинку' }).getByLabel(/Нужна\sпомощь\sс\sфото/)).toBeChecked();
});

test('телефон: из места принта — сразу к размерам', async ({ page }) => {
  test.skip(!test.info().project.name.startsWith('mobile'), 'на компьютере размеры и кнопка видны всегда');
  await openConstructor(page);
  await uploadImage(page, 'photo.png', solidPng(2000, 2000, [230, 20, 120]));
  await page.getByRole('button', { name: /^Дальше:\sразмеры$/ }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Больше M', exact: true })).toBeVisible();
});

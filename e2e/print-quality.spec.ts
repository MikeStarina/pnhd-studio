import { expect, test } from './fixtures';
import { addToCart, fillCheckout, openConstructor, solidPng, uploadImage } from './helpers';

const LOW = 'Файл маленький для такого размера';
const SOFT = 'Разрешение чуть ниже идеального';

test('маленькая картинка: заметное предупреждение у настроек и рядом с размерами, заказ не блокируется', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'small.png', solidPng(200, 200, [230, 20, 20]));

  const badge = page.locator('[data-quality="low"]');
  await expect(badge).toContainText(LOW);
  await expect(badge).toContainText('принт выйдет нечётким. Загрузи картинку крупнее или уменьши размер.');
  await expect(page.getByTestId('quality-warn')).toContainText(LOW);
  await expect(page.getByRole('button', { name: /Принт\sвне\sзоны/i })).toHaveCount(0);
});

test('картинка среднего размера: мягкое предупреждение', async ({ page }) => {
  await openConstructor(page);
  // Ширина зоны печати зависит от изделия, которое открылось первым: меряем её крупной картинкой,
  // вторую подбираем под 175 dpi при той же ширине принта.
  await uploadImage(page, 'probe.png', solidPng(4000, 4000, [20, 160, 20]));
  const probeDpi = Number(/\((\d+)\sdpi\)/.exec((await page.locator('[data-quality="ok"]').textContent()) ?? '')?.[1]);
  expect(probeDpi).toBeGreaterThan(200);
  const side = Math.round((4000 * 175) / probeDpi);
  await uploadImage(page, 'medium.png', solidPng(side, side, [20, 20, 230]));

  await expect(page.locator('[data-quality="soft"]')).toContainText(SOFT);
  await expect(page.getByTestId('quality-warn')).toContainText(SOFT);
});

test('слабая картинка на другой стороне: предупреждение у размеров называет сторону', async ({ page }) => {
  await openConstructor(page);
  await page.getByRole('button', { name: 'Спина', exact: true }).click();
  await uploadImage(page, 'small.png', solidPng(200, 200, [230, 20, 20]));
  await page.getByRole('button', { name: 'Перед', exact: true }).click();
  await uploadImage(page, 'large.png', solidPng(4000, 4000, [20, 160, 20]));

  await expect(page.locator('[data-quality="ok"]')).toBeVisible();
  await expect(page.getByTestId('quality-warn')).toContainText('Спина');
  await expect(page.getByTestId('quality-warn')).toContainText(LOW);
});

test('крупная картинка: предупреждения нет', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'large.png', solidPng(4000, 4000, [20, 160, 20]));

  await expect(page.locator('[data-quality="ok"]')).toContainText('Качество печати хорошее');
  await expect(page.getByTestId('quality-warn')).toHaveCount(0);
  await expect(page.getByText(LOW)).toHaveCount(0);
  await expect(page.getByText(SOFT)).toHaveCount(0);
});

test('оформление: при нечёткой картинке нужно выбрать, как печатать, без выбора заказ не уходит', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'small.png', solidPng(200, 200, [230, 20, 20]));
  await addToCart(page, { M: 1 });
  await fillCheckout(page);

  const group = page.getByRole('group', { name: 'Как печатать нечёткую картинку' });
  await expect(group).toContainText(/принта:\sперед\s—\s\d+\sdpi,/);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(group.getByText('Выбери, как печатать')).toBeVisible();
  await expect(page).toHaveURL(/\/checkout$/);

  await group.getByText(/^Печатать как\sесть$/).click();
  await expect(group.getByLabel(/Печатать как\sесть/)).toBeChecked();
  await expect(group.getByText('Выбери, как печатать')).toHaveCount(0);
});

test('оформление: крупная картинка — выбора, как печатать, нет', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'large.png', solidPng(4000, 4000, [20, 160, 20]));
  await addToCart(page, { M: 1 });
  await fillCheckout(page);

  await expect(page.getByLabel(/согласие\sна\sобработку/)).toBeChecked();
  await expect(page.getByRole('group', { name: 'Как печатать нечёткую картинку' })).toHaveCount(0);
});

import { expect, test } from './fixtures';
import { addToCart, fillCheckout, openConstructor, solidPng, tool, uploadImage } from './helpers';

const LOW = /Фото\sмаленькое:\sна\sтаком\sразмере/;

test('маленькая картинка: заметное предупреждение у настроек и рядом с размерами, заказ не блокируется', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'small.png', solidPng(200, 200, [230, 20, 20]));

  await expect(page.locator('[data-quality="low"]')).toContainText(LOW);
  // Телефон: второе предупреждение — в окне заказа, рядом с размерами.
  const next = page.getByRole('button', { name: /^Дальше:\sразмеры$/ });
  if (await next.isVisible()) await next.click();
  await expect(page.getByTestId('quality-warn')).toContainText(LOW);
  await expect(page.getByRole('button', { name: /Принт\sвне\sзоны/i })).toHaveCount(0);
});

test('картинка среднего размера: сразу после загрузки предупреждения нет', async ({ page }) => {
  await openConstructor(page);
  // 1080 точек (фото из соцсети) — 18 см при 150 dpi: такой размер конструктор и ставит сам.
  await uploadImage(page, 'medium.png', solidPng(1080, 1080, [20, 20, 230]));

  await expect(page.locator('[data-quality="ok"]')).toBeAttached();
  await expect(page.getByTestId('quality-warn')).toHaveCount(0);
});

test('слабая картинка на другой стороне: предупреждение у размеров называет сторону', async ({ page }) => {
  await openConstructor(page);
  // Телефон: стороны видны, когда панель «Вещь» закрыта.
  const garment = tool(page, 'Вещь');
  if (await garment.isVisible()) await garment.click();
  await page.getByRole('button', { name: 'Спина', exact: true }).click();
  await uploadImage(page, 'small.png', solidPng(200, 200, [230, 20, 20]));
  const back = tool(page, 'Назад');
  if (await back.isVisible()) await back.click();
  await page.getByRole('button', { name: 'Перед', exact: true }).click();
  await uploadImage(page, 'large.png', solidPng(4000, 4000, [20, 160, 20]));

  await expect(page.locator('[data-quality="ok"]')).toBeAttached();
  const next = page.getByRole('button', { name: /^Дальше:\sразмеры$/ });
  if (await next.isVisible()) await next.click();
  await expect(page.getByTestId('quality-warn')).toContainText('Спина');
  await expect(page.getByTestId('quality-warn')).toContainText(LOW);
});

test('крупная картинка: предупреждения нет', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'large.png', solidPng(4000, 4000, [20, 160, 20]));

  await expect(page.locator('[data-quality="ok"]')).toContainText('Качество печати хорошее');
  await expect(page.getByTestId('quality-warn')).toHaveCount(0);
  await expect(page.getByText(LOW)).toHaveCount(0);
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

import { expect, test } from '@playwright/test';
import { openConstructor, solidPng, uploadImage } from './helpers';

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
  // Принт 80% ширины зоны (около 24 см): 1700 пикселей — примерно 180 dpi.
  await uploadImage(page, 'medium.png', solidPng(1700, 1700, [20, 20, 230]));

  await expect(page.locator('[data-quality="soft"]')).toContainText(SOFT);
  await expect(page.getByTestId('quality-warn')).toContainText(SOFT);
});

test('крупная картинка: предупреждения нет', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'large.png', solidPng(4000, 4000, [20, 160, 20]));

  await expect(page.locator('[data-quality="ok"]')).toContainText('Качество печати хорошее');
  await expect(page.getByTestId('quality-warn')).toHaveCount(0);
  await expect(page.getByText(LOW)).toHaveCount(0);
  await expect(page.getByText(SOFT)).toHaveCount(0);
});

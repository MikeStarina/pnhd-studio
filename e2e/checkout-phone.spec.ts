import { expect, test } from './fixtures';

test('оформление: телефон стирается клавишей Backspace до конца', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.goto('/shop/futbolka-regular-chernaya');
  await page.getByRole('button', { name: 'Добавить M' }).click();
  await page.getByRole('button', { name: 'В корзину' }).click();
  await expect(page.getByRole('link', { name: 'Корзина, товаров: 1' })).toBeVisible();
  await page.goto('/checkout');
  const phone = page.getByLabel('Телефон');
  await phone.pressSequentially('9991');
  await expect(phone).toHaveValue('+7 (999) 1');
  await phone.press('Backspace');
  await phone.press('Backspace');
  await expect(phone).toHaveValue('+7 (99');
  await phone.press('Backspace');
  await phone.press('Backspace');
  await phone.press('Backspace');
  await expect(phone).toHaveValue('');
});

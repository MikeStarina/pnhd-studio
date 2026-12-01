import { test, expect } from '@playwright/test';

/** Блок «Цены на печать» на главной: цены по методу, цвету ткани и тиражу — из прайса студии */
test('блок цен показывает цену по методу, ткани и тиражу', async ({ page }) => {
  await page.goto('/#price');
  const block = page.locator('#price');
  const table = block.getByRole('tabpanel');
  const priceOf = (format: string) => table.getByRole('row').filter({ hasText: format }).getByRole('cell');

  await expect(block.getByRole('tab')).toHaveText(['DTG', 'DTF', 'Термотрансфер', 'Вышивка']);

  // DTF, 1–9 шт
  await block.getByRole('tab', { name: 'DTF' }).click();
  await expect(priceOf('Мини')).toHaveText('400 ₽');
  await expect(priceOf('А4')).toHaveText('750 ₽');
  await block.getByRole('radio', { name: 'от 50 шт' }).click();
  await expect(priceOf('А4')).toHaveText('500 ₽');
  await block.getByRole('radio', { name: 'от 120 шт' }).click();
  await expect(priceOf('А3+')).toHaveText('720 ₽');
  await expect(block).toContainText('2 200 ₽');

  // DTG: тираж сохраняется, цена зависит от цвета ткани
  await block.getByRole('tab', { name: 'DTG' }).click();
  await block.getByRole('radio', { name: 'от 25 шт' }).click();
  await expect(priceOf('А4')).toHaveText('550 ₽');
  await block.getByRole('button', { name: 'Цветная' }).click();
  await expect(priceOf('А4')).toHaveText('700 ₽');
  await expect(table.getByRole('row').filter({ hasText: 'Мини' })).toHaveCount(0);

  // Термотрансфер (флекс): ступени до 80 шт; выбранная «от 120» сжимается до последней
  await block.getByRole('radio', { name: 'от 80 шт' }).click();
  await block.getByRole('tab', { name: 'Термотрансфер' }).click();
  await expect(block.getByRole('radio', { name: 'от 120 шт' })).toHaveCount(0);
  await expect(block.getByRole('radio', { name: 'от 80 шт' })).toBeChecked();
  await expect(priceOf('А3+')).toHaveText('810 ₽');
  await block.getByRole('radio', { name: '1–9 шт' }).click();
  await expect(priceOf('Мини')).toHaveText('450 ₽');

  // Вышивка: одна цена от 20 шт
  await block.getByRole('tab', { name: 'Вышивка' }).click();
  await expect(block.getByRole('radio')).toHaveCount(0);
  await expect(table.getByRole('columnheader').last()).toHaveText(/от\s20\sшт/i);
  await expect(priceOf('А4')).toHaveText('1 600 ₽');
  await expect(block).toContainText('Тираж — от 20 штук');
});

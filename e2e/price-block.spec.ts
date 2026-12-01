import { test, expect } from '@playwright/test';

/** Блок «Цены на печать» на главной: цены по методу, цвету ткани и тиражу — из прайса студии */
test('блок цен показывает цену по методу, ткани и тиражу', async ({ page }) => {
  await page.goto('/#price');
  const block = page.locator('#price');
  const table = block.getByRole('tabpanel');
  const priceOf = (format: string) => table.getByRole('row').filter({ hasText: format }).getByRole('cell');
  const tier = block.getByRole('combobox', { name: 'Тираж' });

  await expect(block.getByRole('tab')).toHaveText(['DTG', 'DTF', 'Термотрансфер', 'Вышивка']);

  // DTF, 1–9 шт
  await block.getByRole('tab', { name: 'DTF' }).click();
  await expect(priceOf('Мини')).toHaveText('400 ₽');
  await expect(priceOf('А4')).toHaveText('750 ₽');
  await tier.selectOption('50');
  await expect(priceOf('А4')).toHaveText('500 ₽');
  await tier.selectOption('120');
  await expect(priceOf('А3+')).toHaveText('720 ₽');
  // Плёнка в метрах — раскрывается на месте, без перехода
  const meter = block.locator('#price-meter').getByText('до 20 м — 2 200 ₽/м');
  await expect(meter).toBeHidden();
  const meterToggle = block.getByRole('button', { name: 'Плёнка в метрах, без переноса' });
  await expect(meterToggle).toHaveAttribute('aria-expanded', 'false');
  await meterToggle.click();
  await expect(meterToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(meter).toBeVisible();
  await expect(block.getByText('от 100 м −10 %')).toBeVisible();
  await meterToggle.click();
  await expect(meter).toBeHidden();

  // DTG: тираж сохраняется, цена зависит от цвета ткани
  await block.getByRole('tab', { name: 'DTG' }).click();
  await tier.selectOption('25');
  await expect(priceOf('А4')).toHaveText('550 ₽');
  await block.getByRole('button', { name: 'Цветная' }).click();
  await expect(priceOf('А4')).toHaveText('700 ₽');
  await expect(table.getByRole('row').filter({ hasText: 'Мини' })).toHaveCount(0);

  // Термотрансфер (флекс): ступени до 80 шт; выбранная «от 120» сжимается до последней
  await tier.selectOption('80');
  await block.getByRole('tab', { name: 'Термотрансфер' }).click();
  await expect(tier.locator('option')).toHaveText(['1–9 шт', 'от 10 шт', 'от 25 шт', 'от 50 шт', 'от 80 шт, −10 %']);
  await expect(tier).toHaveValue('80');
  await expect(priceOf('А3+')).toHaveText('810 ₽');
  await tier.selectOption('1');
  await expect(priceOf('Мини')).toHaveText('450 ₽');

  // Вышивка: одна цена от 20 шт
  await block.getByRole('tab', { name: 'Вышивка' }).click();
  await expect(tier).toHaveCount(0);
  await expect(table.getByRole('columnheader').last()).toHaveText(/от\s20\sшт/i);
  await expect(priceOf('А4')).toHaveText('1 600 ₽');
  await expect(block).toContainText('Тираж — от 20 штук');
});

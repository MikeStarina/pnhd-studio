import { expect, test, type Page } from '@playwright/test';

/** Калькулятор DTF на странице метода: расчёт, ошибки ввода и принт шире плёнки. */
test.describe('калькулятор DTF', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/methods/dtf-pechat');
  });

  const calculator = (page: Page) => page.locator('#dtfcalculator');

  const fill = async (page: Page, width: string, height: string, qty: string) => {
    const block = calculator(page);
    await block.getByLabel('Ширина принта, см').fill(width);
    await block.getByLabel('Высота принта, см').fill(height);
    await block.getByLabel('Количество, шт').fill(qty);
    await block.getByRole('button', { name: 'Рассчитать' }).click();
  };

  test('считает стоимость и оставляет введённые числа', async ({ page }) => {
    await fill(page, '20', '30', '12');

    const block = calculator(page);
    await expect(block.getByRole('definition')).toHaveText(['1,86 м', '20 × 30 см', 'по ширине', '12 шт', '4 000 ₽', '1 800 ₽']);
    await expect(block.getByText('5 800 ₽')).toBeVisible();
    await expect(block.getByLabel('Ширина принта, см')).toHaveValue('20');
    await expect(block.getByLabel('Количество, шт')).toHaveValue('12');
  });

  test('при ошибке ввода убирает прежний результат', async ({ page }) => {
    await fill(page, '20', '30', '12');
    await expect(calculator(page).getByText('5 800 ₽')).toBeVisible();

    await calculator(page).getByLabel('Количество, шт').fill('0');
    await calculator(page).getByRole('button', { name: 'Рассчитать' }).click();

    await expect(calculator(page).getByText('Введи целое число больше нуля')).toBeVisible();
    await expect(calculator(page).getByText('5 800 ₽')).toHaveCount(0);
  });

  test('принт 50×50 см не помещается: обе стороны больше 49 см', async ({ page }) => {
    await fill(page, '50', '50', '1');
    await expect(calculator(page).getByText(/хотя\sбы\sодна\sсторона\sпринта\sдолжна\sбыть\sне\sбольше\s49\sсм/)).toBeVisible();
  });
});

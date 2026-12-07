import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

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
    await expect(block.getByRole('definition')).toHaveText(['1,86 м', '20 × 30 см', 'по ширине', '12 шт', '4 400 ₽', '1 800 ₽']);
    await expect(block.getByText('6 200 ₽')).toBeVisible();
    await expect(block.getByLabel('Ширина принта, см')).toHaveValue('20');
    await expect(block.getByLabel('Количество, шт')).toHaveValue('12');
  });

  // Принт 9×19 см занимает ряд 20 см по 5 штук: 500 шт = ровно 20 м плёнки
  const priceByLength: { qty: string; length: string; film: string; transfer: string; total: string; note: string }[] = [
    { qty: '500', length: '20 м', film: '44 000 ₽', transfer: '75 000 ₽', total: '119 000 ₽', note: '20 м: 20 × 2 200 ₽' },
    { qty: '1250', length: '50 м', film: '75 000 ₽', transfer: '187 500 ₽', total: '262 500 ₽', note: '50 м — вторая ступень цены метра' },
    { qty: '1255', length: '50,2 м', film: '45 900 ₽', transfer: '188 250 ₽', total: '234 150 ₽', note: '50,2 м округляется до 51: 51 × 900 ₽' },
    { qty: '2500', length: '100 м', film: '81 000 ₽', transfer: '375 000 ₽', total: '456 000 ₽', note: '100 м: 100 × 900 ₽ минус 10 %' },
  ];

  for (const { qty, length, film, transfer, total, note } of priceByLength) {
    test(`цена плёнки по длине заказа, ${note}`, async ({ page }) => {
      await fill(page, '9', '19', qty);
      const block = calculator(page);
      await expect(block.getByRole('definition')).toHaveText([length, '9 × 19 см', 'по ширине', `${Number(qty).toLocaleString('ru-RU')} шт`, film, transfer]);
      await expect(block.getByText(total)).toBeVisible();
    });
  }

  test('при ошибке ввода убирает прежний результат', async ({ page }) => {
    await fill(page, '20', '30', '12');
    await expect(calculator(page).getByText('6 200 ₽')).toBeVisible();

    await calculator(page).getByLabel('Количество, шт').fill('0');
    await calculator(page).getByRole('button', { name: 'Рассчитать' }).click();

    await expect(calculator(page).getByText('Введи целое число больше нуля')).toBeVisible();
    await expect(calculator(page).getByText('6 200 ₽')).toHaveCount(0);
  });

  test('принт 50×50 см не помещается: обе стороны больше 49 см', async ({ page }) => {
    await fill(page, '50', '50', '1');
    await expect(calculator(page).getByText(/хотя\sбы\sодна\sсторона\sпринта\sдолжна\sбыть\sне\sбольше\s49\sсм/)).toBeVisible();
  });
});

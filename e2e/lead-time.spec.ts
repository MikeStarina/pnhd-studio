import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { addToCart, openConstructor, openSizes, solidPng, uploadImage } from './helpers';

/** Свой каталог с известным остатком: M — пять штук, L — одна. */
const FAKE_CATALOG = [{
  _id: 'id-tee-black', slug: 'tee-black', name: 'Футболка REGULAR черная', type: 'tshirt', price: 1000, color: 'черная',
  stageColor: '#1c1c1c', isForPrinting: true, photos: [], editor_front_view: '', editor_back_view: '',
  sizes: [{ name: 'M', qty: 5 }, { name: 'L', qty: 1 }], description: '',
}];

async function openWithPrint(page: Page) {
  await page.route('**/api/products', (route) => route.fulfill({ json: { data: FAKE_CATALOG } }));
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(1200, 1200, [255, 0, 170]));
}

const plus = (page: Page, size: string) => page.getByRole('button', { name: `Больше ${size}`, exact: true });
const summaryRow = (page: Page) => page.getByRole('complementary', { name: 'Твой заказ' }).locator('dl > div').filter({ hasText: 'Изготовление' });

test('срок в конструкторе: до двух вещей — от 15 минут до 1 дня, от трёх называет менеджер', async ({ page }) => {
  await openWithPrint(page);
  await openSizes(page);
  await plus(page, 'M').click();
  await plus(page, 'M').click();
  await expect(page.getByText('От 15 минут до 1 дня')).toBeVisible();
  await expect(page.getByText('Примерный срок с момента оплаты, без доставки')).toBeVisible();

  await plus(page, 'M').click();
  await expect(page.getByText('Срок назовёт менеджер')).toBeVisible();
  await expect(page.getByText('От 3 шт он зависит от тиража')).toBeVisible();
  await expect(page.getByText('От 15 минут до 1 дня')).toHaveCount(0);
});

test('размера не хватает на складе: срок называет менеджер и для двух вещей', async ({ page }) => {
  await openWithPrint(page);
  await openSizes(page);
  await plus(page, 'L').click();
  await expect(page.getByText('От 15 минут до 1 дня')).toBeVisible();
  await plus(page, 'L').click();
  await expect(page.getByText('Срок назовёт менеджер')).toBeVisible();
  await expect(page.getByText('Часть вещей под заказ')).toBeVisible();
});

test('срок в корзине и оформлении идёт за количеством', async ({ page }) => {
  await openWithPrint(page);
  await addToCart(page, { M: 2 });
  await page.getByRole('button', { name: 'Перейти в корзину' }).click();
  await expect(summaryRow(page)).toContainText('от 15 минут до 1 дня');
  await expect(page.getByText('Срок примерный, с момента оплаты')).toBeVisible();

  await page.goto('/checkout');
  await expect(summaryRow(page)).toContainText('от 15 минут до 1 дня');
  await expect(page.getByText(/Срок примерный, считаем с\sмомента оплаты\. Доставка СДЭК\s— отдельно/)).toBeVisible();

  await page.goto('/cart');
  await page.getByRole('button', { name: /^Добавить .*M/ }).first().click();
  await expect(summaryRow(page)).toContainText('срок назовёт менеджер');
  await expect(page.getByText('Срок примерный, с момента оплаты')).toHaveCount(0);
});

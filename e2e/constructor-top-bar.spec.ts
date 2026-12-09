import { expect, test } from './fixtures';
import { openConstructor } from './helpers';

test.skip(({ isMobile }) => !isMobile, 'Шапка конструктора — только на телефоне; на компьютере шапка сайта');

/** Свой каталог: описания записаны по-разному, как в админке. */
const product = (slug: string, name: string, color: string, description: string) => ({
  _id: `id-${slug}`, slug, name, type: 'tshirt', price: 1000, color, stageColor: '#1c1c1c', isForPrinting: true, photos: [],
  editor_front_view: '', editor_back_view: '', sizes: [{ name: 'M', qty: 5 }], description,
});
const FAKE_CATALOG = [
  product('tee-reg-black', 'Футболка REGULAR черная', 'черный', 'Прямой крой нашего пошива (100% хлопок, 180г плотность, кулирка)'),
  product('tee-reg-grey', 'Футболка REGULAR графитовая 92/8', 'графитовый', 'Прямой крой (92% хлопок/8% лайкра, 200г плотность)'),
  product('tee-over-red', 'Футболка OVERSIZE красная', 'красный', 'Это 100% хит на несколько лет вперёд'),
];

test('шапка конструктора: модель, цвет и состав ткани из каталога, корзина и «назад»', async ({ page }) => {
  await page.route('**/api/products', (route) => route.fulfill({ json: { data: FAKE_CATALOG } }));
  await openConstructor(page);

  // Шапки сайта на телефоне в конструкторе нет — у конструктора своя строка.
  await expect(page.locator('[data-source="header"]')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Назад' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Корзина, товаров: 0' })).toBeVisible();
  await expect(page.getByText('Футболка REGULAR', { exact: true })).toBeVisible();
  await expect(page.getByText('черный, хлопок 100%', { exact: true })).toBeVisible();

  await page.goto('/constructor?product=tee-reg-grey');
  await expect(page.getByText('графитовый, хлопок 92%, лайкра 8%', { exact: true })).toBeVisible();
});

test('состава в описании нет — в шапке только цвет', async ({ page }) => {
  await page.route('**/api/products', (route) => route.fulfill({ json: { data: FAKE_CATALOG } }));
  await page.goto('/constructor?product=tee-over-red');
  await expect(page.getByText('Футболка OVERSIZE', { exact: true })).toBeVisible();
  await expect(page.getByText('красный', { exact: true })).toBeVisible();
});

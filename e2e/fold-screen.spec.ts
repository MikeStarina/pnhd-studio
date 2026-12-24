import { type Locator, type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { layerCount, mainButton, openConstructor, solidPng, tool, uploadImage } from './helpers';

/** Складной телефон (Galaxy Z Fold5, размеры из Chrome DevTools): сложен, раскрыт, раскрыт боком с панелями браузера. */
const FOLDED = { width: 344, height: 882 };
const OPEN = { width: 690, height: 829 };
const OPEN_SIDEWAYS = { width: 829, height: 560 };
const FOLDED_SIDEWAYS = { width: 882, height: 300 };

test.skip(({ isMobile }) => !isMobile, 'раскладка телефона');

test.beforeEach(async ({ page }) => {
  const sizes = [{ name: 'M', qty: 5 }];
  await page.route('**/api/products', (route) => route.fulfill({ json: { data: [{
    _id: 'id-tee', slug: 'tee', name: 'Футболка REGULAR черная', type: 'tshirt', price: 1000, color: 'черный', stageColor: '#1c1c1c',
    isForPrinting: true, photos: [], editor_front_view: '', editor_back_view: '', sizes, description: '100% хлопок',
  }] } }));
});

const box = async (target: Locator) => (await target.boundingBox())!;

/** Элемент целиком на экране. */
async function expectOnScreen(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  const { width, height } = page.viewportSize()!;
  await expect.poll(async () => {
    const b = await box(target);
    return b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= height;
  }).toBe(true);
}

test('подсказка — короткая плашка под шапкой, а не полоса на весь экран', async ({ page }) => {
  await page.setViewportSize(FOLDED);
  await openConstructor(page);
  await tool(page, 'Вещь').click();
  await mainButton(page, /Добавить\sпринт/i).click();
  const hint = page.getByText(/Сначала добавь принт/);
  await expect(hint).toBeVisible();
  expect((await box(hint)).height).toBeLessThan(80);
});

for (const [name, size] of [['сложенный', FOLDED_SIDEWAYS], ['раскрытый', OPEN_SIDEWAYS]] as const) {
  test(`телефон боком (${name}): изделие слева, инструменты справа и на экране`, async ({ page }) => {
    await page.setViewportSize(size);
    await openConstructor(page);
    await expectOnScreen(page, tool(page, 'Картинка'));
    const canvas = await box(page.locator('canvas').first());
    expect(canvas.x + canvas.width).toBeLessThanOrEqual(size.width / 2 + 1);
    expect((await box(tool(page, 'Вещь'))).x).toBeGreaterThanOrEqual(size.width / 2);
    await tool(page, 'Вещь').click();
    await expectOnScreen(page, mainButton(page, /Добавить\sпринт/i));
  });
}

test('раскрытый боком: кнопки кадрирования на экране', async ({ page }) => {
  await page.setViewportSize(OPEN_SIDEWAYS);
  await openConstructor(page);
  await uploadImage(page, 'photo.png', solidPng(800, 1000, [230, 50, 50]));
  await tool(page, 'Кадр').click();
  const ready = page.getByRole('dialog').getByRole('button', { name: 'Готово' });
  await expect(ready).toBeVisible();
  const { y, height } = await box(ready);
  // Окно обрезает содержимое: кнопка должна помещаться в него, а не только в экран.
  const dialog = await box(page.getByRole('dialog'));
  expect(y + height).toBeLessThanOrEqual(dialog.y + dialog.height);
});

test('сложили и раскрыли без перезагрузки — принт на месте', async ({ page }) => {
  await page.setViewportSize(FOLDED);
  await openConstructor(page);
  await uploadImage(page, 'photo.png', solidPng(800, 1000, [230, 50, 50]));
  for (const size of [OPEN, OPEN_SIDEWAYS, FOLDED]) {
    await page.setViewportSize(size);
    await expectOnScreen(page, tool(page, 'Удалить'));
    expect(await layerCount(page)).toBe(1);
  }
});

test('корзина: «Написать нам» не закрывает сумму и «Оформить заказ», ниже по странице возвращается', async ({ page }) => {
  await page.setViewportSize(OPEN);
  await page.goto('/cart');
  await page.evaluate(() => localStorage.setItem('order', JSON.stringify([{
    itemCartId: 'fold', item: { _id: 'id-tee', slug: 'tee', name: 'Футболка', type: 'tshirt', price: 1000, color: 'черный', sizes: [{ name: 'M', qty: 5, userQty: 1 }] },
  }])));
  await page.reload();
  const contact = page.getByRole('button', { name: 'Написать нам' });
  const checkout = page.getByRole('link', { name: 'Оформить заказ' });
  await expect(checkout).toBeVisible();
  // Кнопка оформления — на высоте круглой кнопки, у нижнего края экрана
  await checkout.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().bottom - window.innerHeight + 24));
  await expect(contact).toBeHidden();
  await checkout.evaluate((el) => window.scrollBy(0, el.closest('aside')!.getBoundingClientRect().bottom));
  await expect(contact).toBeVisible();
});

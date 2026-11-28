import { expect, test } from '@playwright/test';
import { mainButton, solidPng, uploadImage } from './helpers';

/** Окно «Подобрать размер» в карточке товара: таблица модели цифрами, а не картинкой. */
test('товар показывает таблицу размеров своей модели', async ({ page }) => {
  await page.goto('/shop/futbolka-freefit-black');
  await page.getByRole('button', { name: 'Подобрать размер' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Таблица размеров' })).toBeVisible();
  const table = dialog.getByRole('table', { name: 'Футболка FREEFIT, сантиметры' });
  await expect(table.getByRole('columnheader')).toHaveText(['см', 'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL']);
  await expect(table.getByRole('row', { name: /Длина/ }).getByRole('cell')).toHaveText(['66', '70', '73', '76', '80', '84', '86', '88']);
  await expect(table.getByRole('row', { name: /Ширина/ }).getByRole('cell')).toHaveText(['52', '55', '57', '61', '65', '69', '71', '73']);
  await expect(dialog.getByRole('img', { name: /Схема замеров/ })).toBeVisible();
});

/** Футболка OVERSIZE из каталога — размерный ряд XS–XXXL, а не «One size» (это SUPER OVERSIZE). */
test('футболка OVERSIZE показывает таблицу по размерам', async ({ page }) => {
  await page.goto('/shop/futbolka-classic-chernaya-man');
  await page.getByRole('button', { name: 'Подобрать размер' }).click();

  const table = page.getByRole('dialog').getByRole('table', { name: 'Футболка OVERSIZE, сантиметры' });
  await expect(table.getByRole('columnheader')).toHaveText(['см', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL']);
  await expect(table.getByRole('row', { name: /Длина/ }).getByRole('cell')).toHaveText(['69,5', '71,5', '73', '74,5', '76', '77,5', '79']);
  await expect(table.getByRole('row', { name: /Ширина/ }).getByRole('cell')).toHaveText(['50', '52', '54', '56', '58', '60', '62']);
});

/** Страница всех таблиц: модели называются как в каталоге, «Classic» нет, дробные замеры — с запятой. */
test('страница размеров показывает таблицы всех моделей', async ({ page }) => {
  await page.goto('/size_chart');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Таблица размеров');
  await expect(page.getByRole('table')).toHaveCount(6);
  await expect(page.getByText('Classic', { exact: false })).toHaveCount(0);

  const oversize = page.getByRole('table', { name: 'Футболки OVERSIZE, сантиметры' });
  await expect(oversize.getByRole('row', { name: /Длина/ }).getByRole('cell')).toHaveText(['69,5', '71,5', '73', '74,5', '76', '77,5', '79']);
  const superOversize = page.getByRole('table', { name: 'Футболки SUPER OVERSIZE, сантиметры' });
  await expect(superOversize.getByRole('columnheader')).toHaveText(['см', 'One size']);
  await expect(superOversize.getByRole('row', { name: /Ширина/ }).getByRole('cell')).toHaveText(['67,5']);
});

/** Страница размеров открыта поисковикам и есть в карте сайта. */
test('страница размеров не закрыта в robots.txt и есть в sitemap', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).not.toContain('/size_chart');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('<loc>https://studio.pnhd.ru/size_chart</loc>');
});

/** Каталог конструктора из двух моделей: у Freefit таблица размеров есть, у Regular — нет. */
const product = (slug: string, name: string, color: string, stageColor: string) => ({
  _id: `id-${slug}`, slug, name, type: 'tshirt', price: 1000, color, stageColor, isForPrinting: true, photos: [],
  editor_front_view: '', editor_back_view: '', sizes: [{ name: 'M', qty: 5 }, { name: 'L', qty: 5 }], description: '',
});
const FAKE_CATALOG = [
  product('tee-regular', 'Футболка REGULAR белая', 'белая', '#ffffff'),
  product('tee-freefit', 'Футболка FREEFIT черная', 'черная', '#1c1c1c'),
];

async function openConstructorSizes(page: import('@playwright/test').Page, slug: string) {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.route('**/api/products', (route) => route.fulfill({ json: { data: FAKE_CATALOG } }));
  await page.goto(`/constructor?product=${slug}`);
  await expect(page.getByRole('radiogroup', { name: 'Модель' }).getByRole('radio', { checked: true })).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('input[type=file]').first()).toBeAttached();
  // К размерам главная кнопка ведёт только с принтом на изделии.
  await uploadImage(page, 'print.png', solidPng(600, 600, [255, 0, 0]));
  await mainButton(page, /Выбрать\sразмеры/i).click({ force: true });
  await expect(page.getByRole('button', { name: 'Больше M', exact: true })).toBeVisible();
}

// Два теста ниже отложены: окно размеров конструктора переведём на таблицы каталога после актуальных обмеров.
/** Конструктор показывает замеры выбранной модели — те же, что в каталоге, а не типовую таблицу. */
test.fixme('конструктор показывает таблицу размеров выбранной модели', async ({ page }) => {
  await openConstructorSizes(page, 'tee-freefit');
  await page.getByRole('button', { name: 'Подобрать размер' }).click();

  const dialog = page.getByRole('dialog', { name: 'Таблица размеров' });
  const table = dialog.getByRole('table', { name: 'Футболка FREEFIT, сантиметры' });
  await expect(table.getByRole('row', { name: /Длина/ }).getByRole('cell')).toHaveText(['66', '70', '73', '76', '80', '84', '86', '88']);
  await expect(table.getByRole('row', { name: /Ширина/ }).getByRole('cell')).toHaveText(['52', '55', '57', '61', '65', '69', '71', '73']);

  await dialog.getByRole('button', { name: 'Понятно' }).click();
  await expect(dialog).toBeHidden();
});

/** У модели без таблицы выдуманных цифр нет: кнопки «Подобрать размер» не видно. */
test.fixme('конструктор не предлагает таблицу размеров модели, для которой её нет', async ({ page }) => {
  await openConstructorSizes(page, 'tee-regular');
  await expect(page.getByRole('button', { name: 'Подобрать размер' })).toHaveCount(0);
});

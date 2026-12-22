import { writeFile } from 'node:fs/promises';
import { expect, test } from './fixtures';
import { type Page, type Route } from '@playwright/test';
import ExcelJS from 'exceljs';

/**
 * Остатки в Excel: шахматка «товар × размер» → правка → загрузка с предпросмотром.
 * Запуск: E2E_PORT=3114 npx playwright test e2e/stock-xlsx.spec.ts --project=desktop-1440 (поднимает свой сервер).
 * Входа нет: «кто вошёл», список товаров и загрузка остатков подставные.
 */
const PRODUCTS = [
  { _id: 'p5', slug: 'kids-test', type: 'tshirt', name: 'Футболка KIDS TEST', color: 'черный', sizes: [{ name: '10-12 лет 128-134 см', qty: 3 }, { name: '3-4 года 92-98 см', qty: 2 }] },
  { _id: 'p3', slug: 'shopper-test', type: 'totebag', name: 'Шоппер TEST', color: 'хаки', oneCCode: 'НФ-3', sizes: [{ name: 'ONE SIZE', qty: 6 }] },
  { _id: 'p2', slug: 'futbolka-test-pink', type: 'tshirt', name: 'Футболка TEST розовая', color: 'Розовый', sizes: [{ name: 'M', qty: 10 }, { name: '2Xl', qty: 0 }] },
  { _id: 'p4', slug: 'hudi-test', type: 'hoodie', name: 'Худи TEST', color: 'черный', sizes: [{ name: 'XS', qty: 1 }, { name: 'XL', qty: 2 }] },
  { _id: 'p1', slug: 'futbolka-test-white', type: 'tshirt', name: 'Футболка TEST белая', color: 'белый', oneCCode: 'НФ-1', internal_id: '0012', order: 10, sizes: [{ name: 'L', qty: 5 }, { name: 'M', qty: 7 }, { name: 'S', qty: 3 }] },
].map((p) => ({ category: [], tags: [], photos: [], price: 1000, ...p }));

const cors = (origin: string) => ({
  'access-control-allow-origin': origin,
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
});

const json = (route: Route, origin: string, body: unknown) =>
  route.fulfill({ status: 200, contentType: 'application/json', headers: cors(origin), body: JSON.stringify(body) });

const mockAdmin = async (page: Page, origin: string, products: unknown[] = PRODUCTS) => {
  await page.route('**/api/auth/me', (route) =>
    json(route, origin, { user: { _id: 'e2e', email: 'e2e@example.com', name: 'E2E', role: 'admin' } }),
  );
  await page.route(/\/api\/products(\/admin)?$/, (route) =>
    route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: cors(origin) }) : json(route, origin, { data: products }),
  );
};

type Cell = string | number | null;

const plain = (value: ExcelJS.CellValue): Cell => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'object' && 'result' in value) return (value.result as number) ?? null;
  return value as string | number;
};

/** Строки листа под шапкой (строка, где в столбце A стоит «slug»), без скрытого столбца slug. */
const sheetTable = (sheet: ExcelJS.Worksheet) => {
  const table: { slug: Cell; cells: Cell[] }[] = [];
  let width = 0;
  let headerSeen = false;
  sheet.eachRow({ includeEmpty: false }, (row) => {
    if (!headerSeen) {
      if (row.getCell(1).value !== 'slug') return;
      headerSeen = true;
      width = row.cellCount;
    }
    const cells = Array.from({ length: width - 1 }, (_, i) => plain(row.getCell(i + 2).value));
    while (cells.length && cells[cells.length - 1] === null) cells.pop();
    table.push({ slug: plain(row.getCell(1).value), cells });
  });
  return table;
};

const findCell = (sheet: ExcelJS.Worksheet, slug: string, size: string) => {
  let header: ExcelJS.Row | undefined;
  let target: ExcelJS.Cell | undefined;
  sheet.eachRow((row) => {
    if (row.getCell(1).value === 'slug') header = row;
    if (row.getCell(1).value !== slug || !header) return;
    header.eachCell((cell, col) => {
      if (cell.value === size) target = row.getCell(col);
    });
  });
  if (!target) throw new Error(`Нет клетки ${slug} × ${size}`);
  return target;
};

test('остатки: Excel-шахматка с детским листом, правка и загрузка с предпросмотром', async ({ page, baseURL }, testInfo) => {
  const origin = baseURL!;
  await mockAdmin(page, origin);

  await page.goto('/profile/products');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать остатки' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^Остатки \d{2}\.\d{2}\.\d{4}\.xlsx$/);

  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile((await download.path())!);
  expect(book.worksheets.map((sheet) => sheet.name)).toEqual(['Остатки', 'Детские', 'Как пользоваться']);

  expect(sheetTable(book.getWorksheet('Остатки')!)).toEqual([
    { slug: 'slug', cells: ['Товар', 'Тип', 'Цвет', 'Артикул', 'Код 1С', 'Порядок', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'ONE SIZE', 'Всего'] },
    { slug: null, cells: ['Футболки'] },
    { slug: 'futbolka-test-white', cells: ['Футболка TEST белая', 'Футболка', 'белый', '0012', 'НФ-1', 10, null, 3, 7, 5, null, null, null, 15] },
    { slug: 'futbolka-test-pink', cells: ['Футболка TEST розовая', 'Футболка', 'Розовый', null, null, 0, null, null, 10, null, null, 0, null, 10] },
    { slug: null, cells: ['Худи'] },
    { slug: 'hudi-test', cells: ['Худи TEST', 'Худи', 'черный', null, null, 0, 1, null, null, null, 2, null, null, 3] },
    { slug: null, cells: ['Шопперы'] },
    { slug: 'shopper-test', cells: ['Шоппер TEST', 'Шоппер', 'хаки', null, 'НФ-3', 0, null, null, null, null, null, null, 6, 6] },
  ]);
  expect(sheetTable(book.getWorksheet('Детские')!)).toEqual([
    { slug: 'slug', cells: ['Товар', 'Тип', 'Цвет', 'Артикул', 'Код 1С', 'Порядок', '3-4 года 92-98 см', '10-12 лет 128-134 см', 'Всего'] },
    { slug: null, cells: ['Футболки'] },
    { slug: 'kids-test', cells: ['Футболка KIDS TEST', 'Футболка', 'черный', null, null, 0, 2, 3, 5] },
  ]);

  findCell(book.getWorksheet('Остатки')!, 'futbolka-test-white', 'M').value = 4;
  findCell(book.getWorksheet('Остатки')!, 'futbolka-test-pink', 'XXL').value = 9;
  findCell(book.getWorksheet('Детские')!, 'kids-test', '3-4 года 92-98 см').value = 1;
  const edited = testInfo.outputPath('edited.xlsx');
  await writeFile(edited, Buffer.from(await book.xlsx.writeBuffer()));

  const sent: { rows: { row: number; slug: string; size: string; qty: string }[]; dryRun: boolean }[] = [];
  await page.route('**/api/products/stock-import', (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(origin) });
    const body = route.request().postDataJSON();
    sent.push(body);
    const sizeCell = body.rows.find((r: { slug: string; size: string }) => r.slug === 'hudi-test' && r.size === 'XS');
    return json(route, origin, {
      data: {
        applied: !body.dryRun,
        changes: [
          { slug: 'futbolka-test-white', name: 'Футболка TEST белая', size: 'M', from: 7, to: 4 },
          { slug: 'futbolka-test-pink', name: 'Футболка TEST розовая', size: '2Xl', from: 0, to: 9 },
          { slug: 'kids-test', name: 'Футболка KIDS TEST', size: '3-4 года 92-98 см', from: 2, to: 1 },
        ],
        unchanged: 6,
        errors: body.dryRun && sent.length === 1 ? [{ row: sizeCell.row, slug: 'hudi-test', size: 'XS', message: 'Проверка места ошибки' }] : [],
      },
    });
  });

  await page.goto('/profile/products/stock');
  await page.locator('input[type="file"]').setInputFiles(edited);

  await expect(page.getByText('Проверка места ошибки')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Остатки, строка 8, XS' })).toBeVisible();
  const rows = sent[0].rows.map(({ slug, size, qty }) => [slug, size, qty]).sort((a, b) => a.join().localeCompare(b.join()));
  expect(rows).toEqual([
    ['futbolka-test-pink', '2Xl', '9'],
    ['futbolka-test-pink', 'M', '10'],
    ['futbolka-test-white', 'L', '5'],
    ['futbolka-test-white', 'M', '4'],
    ['futbolka-test-white', 'S', '3'],
    ['hudi-test', 'XL', '2'],
    ['hudi-test', 'XS', '1'],
    ['kids-test', '10-12 лет 128-134 см', '3'],
    ['kids-test', '3-4 года 92-98 см', '1'],
    ['shopper-test', 'ONE SIZE', '6'],
  ]);

  await page.getByRole('button', { name: 'Выбрать другой файл' }).click();
  await page.locator('input[type="file"]').setInputFiles(edited);
  await expect(page.getByRole('group', { name: 'Что изменится' })).toBeVisible();
  await expect(page.getByText('Футболка TEST розовая')).toBeVisible();
  await page.getByRole('button', { name: 'Применить' }).click();
  await expect(page.getByText(/Готово: обновлено 3/)).toBeVisible();
  expect(sent.map((body) => body.dryRun)).toEqual([true, true, false]);
});

const downloadStock = async (page: Page) => {
  await page.goto('/profile/products');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать остатки' }).click();
  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile((await (await downloading).path())!);
  return book;
};

test('остатки: размеры-синонимы у одного товара, формула, длинный текст и повтор', async ({ page, baseURL }, testInfo) => {
  const origin = baseURL!;
  await mockAdmin(page, origin, [
    { _id: 'd1', slug: 'dup-test', type: 'tshirt', name: 'Футболка DUP', color: 'белый', sizes: [{ name: 'XXL', qty: 4 }, { name: '2XL', qty: 9 }, { name: 'M', qty: 1 }] },
    { _id: 'd2', slug: 'noname-test', type: 'hoodie', color: 'черный', sizes: [{ name: 'M', qty: 2 }] },
  ]);

  const book = await downloadStock(page);
  const sheet = book.getWorksheet('Остатки')!;
  expect(sheetTable(sheet)).toEqual([
    { slug: 'slug', cells: ['Товар', 'Тип', 'Цвет', 'Артикул', 'Код 1С', 'Порядок', 'M', 'XXL', '2XL', 'Всего'] },
    { slug: null, cells: ['Футболки'] },
    { slug: 'dup-test', cells: ['Футболка DUP', 'Футболка', 'белый', null, null, 0, 1, 4, 9, 14] },
    { slug: null, cells: ['Худи'] },
    { slug: 'noname-test', cells: [null, 'Худи', 'черный', null, null, 0, 2, null, null, 2] },
  ]);

  findCell(sheet, 'dup-test', 'XXL').value = 5;
  findCell(sheet, 'dup-test', '2XL').value = 8;
  findCell(sheet, 'dup-test', 'M').value = 'уточнить у склада после инвентаризации 123';
  findCell(sheet, 'noname-test', 'M').value = { formula: '1+1' } as ExcelJS.CellFormulaValue;
  const edited = testInfo.outputPath('edited.xlsx');
  await writeFile(edited, Buffer.from(await book.xlsx.writeBuffer()));

  let sent: { row: number; slug: string; size: string; qty: string }[] = [];
  await page.route('**/api/products/stock-import', (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(origin) });
    sent = route.request().postDataJSON().rows;
    const first = sent.find((r) => r.size === 'XXL')!;
    const second = sent.find((r) => r.size === '2XL')!;
    return json(route, origin, {
      data: { applied: false, changes: [], unchanged: 0, errors: [{ row: second.row, slug: 'dup-test', size: '2XL', message: `Повтор строки ${first.row}` }] },
    });
  });
  await page.goto('/profile/products/stock');
  await page.locator('input[type="file"]').setInputFiles(edited);

  await expect(page.getByRole('cell', { name: 'Повтор: Остатки, строка 5, XXL' })).toBeVisible();
  expect(sent.map(({ slug, size, qty }) => [slug, size, qty]).sort((a, b) => a.join().localeCompare(b.join()))).toEqual([
    ['dup-test', '2XL', '8'],
    ['dup-test', 'M', 'уточнитьускладапослеинвентариз'],
    ['dup-test', 'XXL', '5'],
    ['noname-test', 'M', 'формула'],
  ]);
});

test('остатки: товар без размеров не ломает файл; сбой сети при выборе файла виден, второй файл выбрать нельзя', async ({ page, baseURL }, testInfo) => {
  const origin = baseURL!;
  await mockAdmin(page, origin, [
    { _id: 'n1', slug: 'nosize-test', type: 'tshirt', name: 'Без размеров', color: 'белый', sizes: [] },
    { _id: 'n2', slug: 'kids-only', type: 'tshirt', name: 'Футболка KIDS', color: 'черный', sizes: [{ name: '3-4 года 92-98 см', qty: 2 }] },
  ]);

  const book = await downloadStock(page);
  expect(book.worksheets.map((sheet) => sheet.name)).toEqual(['Остатки', 'Детские', 'Как пользоваться']);
  expect(sheetTable(book.getWorksheet('Остатки')!)).toEqual([
    { slug: 'slug', cells: ['Товар', 'Тип', 'Цвет', 'Артикул', 'Код 1С', 'Порядок', 'Всего'] },
    { slug: null, cells: ['Футболки'] },
    { slug: 'nosize-test', cells: ['Без размеров', 'Футболка', 'белый', null, null, 0, 0] },
  ]);
  expect(book.getWorksheet('Остатки')!.getCell('H5').value).toBe(0);
  const file = testInfo.outputPath('stock.xlsx');
  await writeFile(file, Buffer.from(await book.xlsx.writeBuffer()));

  await page.goto('/profile/products/stock');
  await page.unroute(/\/api\/products(\/admin)?$/);
  await page.route(/\/api\/products\/admin$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.abort();
  });
  await page.locator('input[type="file"]').setInputFiles(file);
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await expect(page.getByText(/Нет связи с.сервером/)).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(1);
});

test('остатки: файл, скачанный до новых столбцов, загружается как раньше', async ({ page, baseURL }, testInfo) => {
  const origin = baseURL!;
  await mockAdmin(page, origin);

  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Остатки');
  sheet.getRow(3).values = ['slug', 'Товар', 'Цвет', 'Код 1С', 'S', 'M', 'Всего'];
  sheet.getRow(4).values = [null, 'Футболки'];
  sheet.getRow(5).values = ['futbolka-test-white', 'Футболка TEST белая', 'белый', 'НФ-1', 2, 6, 8];
  const file = testInfo.outputPath('old.xlsx');
  await writeFile(file, Buffer.from(await book.xlsx.writeBuffer()));

  let sent: { slug: string; size: string; qty: string }[] = [];
  await page.route('**/api/products/stock-import', (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(origin) });
    sent = route.request().postDataJSON().rows;
    return json(route, origin, { data: { applied: false, changes: [], unchanged: 2, errors: [] } });
  });
  await page.goto('/profile/products/stock');
  await page.locator('input[type="file"]').setInputFiles(file);

  await expect.poll(() => sent.map(({ slug, size, qty }) => [slug, size, qty])).toEqual([
    ['futbolka-test-white', 'S', '2'],
    ['futbolka-test-white', 'M', '6'],
  ]);
});

test('остатки: тип, цвет, артикул и порядок из файла меняют карточку товара по скрытому коду', async ({ page, baseURL }, testInfo) => {
  const origin = baseURL!;
  await mockAdmin(page, origin);

  const book = await downloadStock(page);
  const sheet = book.getWorksheet('Остатки')!;
  // Текстовый формат: иначе Excel превратит вписанный артикул 0019 в число 19.
  expect(findCell(sheet, 'futbolka-test-white', 'Артикул').numFmt).toBe('@');
  expect(findCell(sheet, 'hudi-test', 'Артикул').numFmt).toBe('@');
  findCell(sheet, 'futbolka-test-white', 'Тип').value = 'худи';
  findCell(sheet, 'futbolka-test-white', 'Цвет').value = 'Черный';
  findCell(sheet, 'futbolka-test-white', 'Артикул').value = 99;
  findCell(sheet, 'futbolka-test-white', 'Порядок').value = 5;
  findCell(sheet, 'futbolka-test-pink', 'Цвет').value = 'розовый';
  findCell(sheet, 'hudi-test', 'Артикул').value = null;
  const clean = testInfo.outputPath('clean.xlsx');
  await writeFile(clean, Buffer.from(await book.xlsx.writeBuffer()));

  findCell(sheet, 'shopper-test', 'Тип').value = 'Самокат';
  findCell(sheet, 'hudi-test', 'Порядок').value = 'первый';
  const broken = testInfo.outputPath('broken.xlsx');
  await writeFile(broken, Buffer.from(await book.xlsx.writeBuffer()));

  const stockCalls: boolean[] = [];
  await page.route('**/api/products/stock-import', (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(origin) });
    const body = route.request().postDataJSON();
    stockCalls.push(body.dryRun);
    return json(route, origin, { data: { applied: !body.dryRun, changes: [], unchanged: body.rows.length, errors: [] } });
  });
  const patches: { url: string; body: unknown }[] = [];
  await page.route(/\/api\/products\/p\d$/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(origin) });
    patches.push({ url: route.request().url(), body: route.request().postDataJSON() });
    return json(route, origin, { data: {} });
  });

  await page.goto('/profile/products/stock');
  await page.locator('input[type="file"]').setInputFiles(broken);
  await expect(page.getByRole('cell', { name: 'Остатки, строка 10, Тип' })).toBeVisible();
  await expect(page.getByText('Такого типа нет: «Самокат»')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Остатки, строка 8, Порядок' })).toBeVisible();
  await expect(page.getByText('Порядок — целое число')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Применить' })).toBeDisabled();

  await page.getByRole('button', { name: 'Выбрать другой файл' }).click();
  await page.locator('input[type="file"]').setInputFiles(clean);
  const info = page.getByRole('group', { name: 'Сведения о товарах' });
  await expect(info.getByRole('row')).toHaveText([
    /Товар.*Что.*Было.*Станет/,
    /Футболка TEST белая.*Тип.*Футболка.*Худи/,
    /Футболка TEST белая.*Цвет.*белый.*черный/,
    /Футболка TEST белая.*Артикул.*0012.*99/,
    /Футболка TEST белая.*Порядок.*10.*5/,
    /Футболка TEST белая.*Название.*Футболка TEST белая.*Худи TEST черный/,
  ]);
  await page.getByRole('button', { name: 'Применить' }).click();
  await expect(page.getByText(/Готово: обновлено 5\sполей/)).toBeVisible();
  expect(patches).toEqual([
    { url: expect.stringMatching(/\/api\/products\/p1$/), body: { type: 'hoodie', color: 'черный', internal_id: '99', order: 5, name: 'Худи TEST черный' } },
  ]);
  expect(stockCalls).toEqual([true, true]);
});

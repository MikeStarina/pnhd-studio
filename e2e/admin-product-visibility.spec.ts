import { expect, test } from './fixtures';
import { type Page, type Route } from '@playwright/test';

/**
 * Показ товара на сайте и порядок размеров в админке.
 * Запуск: E2E_PORT=3116 npx playwright test e2e/admin-product-visibility.spec.ts (поднимает свой сервер).
 * Входа нет: «кто вошёл», товары, категории и сохранение подставные. Что скрытый товар не уходит покупателям,
 * проверяют HTTP-тесты бэкенда (tests/products-visibility.api.test.ts в studio_back_new).
 */
type Product = {
  _id: string;
  slug: string;
  name: string;
  isVisible?: boolean;
  sizes: { name: string; qty: number }[];
};

const base = {
  type: 'tshirt',
  color: 'белый',
  description: 'Описание',
  price: 1000,
  category: ['c1'],
  tags: [],
  photos: [],
  order: 0,
};

const cors = (origin: string) => ({
  'access-control-allow-origin': origin,
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
});

const json = (route: Route, origin: string, body: unknown) =>
  route.fulfill({ status: 200, contentType: 'application/json', headers: cors(origin), body: JSON.stringify(body) });

/** Подставной API админки: список, карточка и PATCH, который меняет товар и запоминает тело запроса. */
const mockAdmin = async (page: Page, origin: string, products: Product[]) => {
  const patches: { id: string; body: Record<string, unknown> }[] = [];
  await page.route('**/api/auth/me', (route) =>
    json(route, origin, { user: { _id: 'e2e', email: 'e2e@example.com', name: 'E2E', role: 'admin' } }),
  );
  await page.route('**/api/categories', (route) => json(route, origin, { data: [{ _id: 'c1', label: 'Футболки', slug: 'futbolki' }] }));
  await page.route('**/api/tags', (route) => json(route, origin, { data: [] }));
  await page.route('**/api/products/admin', (route) => json(route, origin, { data: products.map((p) => ({ ...base, ...p })) }));
  await page.route(/\/api\/products\/p\d$/, (route) => {
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(origin) });
    const id = route.request().url().split('/').pop()!;
    const product = products.find((p) => p._id === id)!;
    if (method === 'PATCH') {
      const body = route.request().postDataJSON();
      patches.push({ id, body });
      Object.assign(product, body);
    }
    return json(route, origin, { data: { ...base, ...product } });
  });
  return patches;
};

test('товары: переключатель «На сайте» выключает показ сразу из списка', async ({ page, baseURL }) => {
  const products: Product[] = [
    { _id: 'p1', slug: 'shown', name: 'Футболка показана', sizes: [{ name: 'M', qty: 1 }] },
    { _id: 'p2', slug: 'hidden', name: 'Футболка скрыта', isVisible: false, sizes: [{ name: 'M', qty: 1 }] },
  ];
  const patches = await mockAdmin(page, baseURL!, products);

  await page.goto('/profile/products');
  const shown = page.getByRole('switch', { name: 'Показывать «Футболка показана» на сайте' });
  const hidden = page.getByRole('switch', { name: 'Показывать «Футболка скрыта» на сайте' });
  await expect(shown).toBeChecked();
  await expect(hidden).not.toBeChecked();

  await shown.click({ force: true });
  await expect(shown).not.toBeChecked();
  await expect.poll(() => patches).toEqual([{ id: 'p1', body: { isVisible: false } }]);
  await expect(shown).toBeEnabled();
  await expect(shown).not.toBeChecked();

  await hidden.click({ force: true });
  await expect.poll(() => patches.at(-1)).toEqual({ id: 'p2', body: { isVisible: true } });
  await expect(hidden).toBeChecked();
});

test('карточка товара: размеры от меньшего к большему, показ на сайте сохраняется', async ({ page, baseURL }) => {
  const patches = await mockAdmin(page, baseURL!, [
    {
      _id: 'p1',
      slug: 'sizes',
      name: 'Футболка размеры',
      sizes: [
        { name: 'XL', qty: 1 },
        { name: 'XS', qty: 2 },
        { name: 'M', qty: 3 },
      ],
    },
  ]);

  await page.goto('/profile/products/p1');
  const sizes = page.getByRole('combobox', { name: 'Размер' });
  await expect(sizes).toHaveCount(3);
  expect(await sizes.evaluateAll((list) => list.map((el) => (el as HTMLSelectElement).value))).toEqual(['XS', 'M', 'XL']);

  await page.getByRole('button', { name: 'Добавить размер' }).click();
  await sizes.nth(3).selectOption('S');
  await page.getByRole('checkbox', { name: /Показывать на.сайте/ }).uncheck({ force: true });
  await page.getByRole('button', { name: 'Сохранить' }).click();

  await expect(page.getByText('Сохранено.')).toBeVisible();
  const body = patches.at(-1)!.body as { isVisible: boolean; sizes: { name: string }[] };
  expect(body.isVisible).toBe(false);
  expect(body.sizes.map((s) => s.name)).toEqual(['XS', 'S', 'M', 'XL']);
  expect(await sizes.evaluateAll((list) => list.map((el) => (el as HTMLSelectElement).value))).toEqual(['XS', 'S', 'M', 'XL']);
});

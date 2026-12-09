import { expect, test } from '@playwright/test';

/**
 * Slug нового товара заполняется сам из названия и перестаёт следовать за ним после ручной правки.
 * Запуск: E2E_PORT=3113 npx playwright test e2e/admin-product-slug.spec.ts --project=desktop-1440 (поднимает свой сервер).
 * Входа нет: ответ «кто вошёл» подставной.
 */
test('новый товар: slug из названия, ручная правка не перезаписывается', async ({ page, baseURL }) => {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': baseURL!, 'access-control-allow-credentials': 'true' },
      body: JSON.stringify({ user: { _id: 'e2e', email: 'e2e@example.com', name: 'E2E', role: 'admin' } }),
    }),
  );

  await page.goto('/profile/products/new');
  const name = page.getByRole('textbox', { name: 'Название' });
  const slug = page.getByRole('textbox', { name: 'Slug' });

  await name.fill('Худи Deza × Pinhead чёрное 92/8');
  await expect(slug).toHaveValue('hudi-deza-pinhead-chernoe');

  await slug.fill('deza-hoodie');
  await name.fill('Худи Deza × Pinhead белое');
  await expect(slug).toHaveValue('deza-hoodie');
});

test('новый товар в категории коллаба: slug с приставкой коллаба, чтобы не совпасть с обычной вещью', async ({ page, baseURL }) => {
  const cors = { 'access-control-allow-origin': baseURL!, 'access-control-allow-credentials': 'true' };
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ user: { _id: 'e2e', email: 'e2e@example.com', name: 'E2E', role: 'admin' } }) }),
  );
  await page.route('**/api/categories', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify({ data: [{ _id: 'c1', label: 'Мужское', slug: 'man', order: 0 }, { _id: 'c2', label: 'Deza × Pinhead', slug: 'deza', order: 10 }] }),
    }),
  );

  await page.goto('/profile/products/new');
  const slug = page.getByRole('textbox', { name: 'Slug' });
  await page.getByRole('textbox', { name: 'Название' }).fill('Футболка REGULAR черная');
  await expect(slug).toHaveValue('futbolka-regular-chernaya');

  await page.getByText('Deza × Pinhead', { exact: true }).click();
  await expect(slug).toHaveValue('deza-futbolka-regular-chernaya');
});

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

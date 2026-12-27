import { expect, test } from './fixtures';
import { layerCount } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
});

/** Витрина в тестовом режиме: в поиск не попадают ни она, ни страницы шаблонов. */
test('витрина и страница шаблона закрыты от поиска, чужого адреса нет', async ({ page }) => {
  for (const path of ['/shablony', '/shablony/polaroid']) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  }
  expect((await page.goto('/shablony/net-takogo'))?.status()).toBe(404);
});

test('повод остаётся выбранным после возврата со страницы шаблона', async ({ page }) => {
  await page.goto('/shablony');
  const chips = page.getByRole('group', { name: 'Кому и на какой повод' });
  await chips.getByRole('button', { name: 'Питомцы' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByRole('link', { name: 'Питомец' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Питомец' })).toBeVisible();
  await page.goBack();
  await expect(chips.getByRole('button', { name: 'Питомцы' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('article')).toHaveCount(1);
});

/** Вещь, цвет и вариант, выбранные на странице шаблона, доезжают до конструктора. */
test('страница шаблона открывает конструктор с выбранными вещью, цветом и вариантом', async ({ page }) => {
  await page.goto('/shablony/pair');
  await page.getByRole('button', { name: 'Игрок 2' }).click();
  await page.getByRole('button', { name: 'Худи', exact: true }).click();
  await page.getByRole('button', { name: /^ч[её]рный$/ }).click();
  const link = page.getByRole('link', { name: /Открыть в\sконструкторе/ });
  await expect(link).toHaveAttribute('href', /^\/constructor\?product=hudi-.+&template=pair-2$/);
  await link.click();
  await expect(page).toHaveURL(/\/constructor$/);
  await expect.poll(() => layerCount(page), { timeout: 15_000 }).toBeGreaterThan(0);
});

import { expect, test } from './fixtures';

// Плашка cookie на телефоне перекрывает низ панели фильтров — считаем, что согласие уже дано.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
});

test('каталог: карточки есть в HTML, размер меняет адрес и число моделей, «Сбросить» возвращает всё', async ({ page, request }) => {
  // Число моделей зависит от живого каталога: ожидания берём из HTML сервера, а не из чисел в тесте
  const html = await (await request.get('/shop')).text();
  expect(html.match(/<h1/g)).toHaveLength(1);
  const all = html.match(/<article/g)?.length ?? 0;
  const xs = (await (await request.get('/shop?size=XS')).text()).match(/<article/g)?.length ?? 0;
  expect(all).toBeGreaterThan(0);
  expect(xs).toBeGreaterThan(0);
  expect(xs).toBeLessThan(all);

  await page.goto('/shop');
  const cards = page.locator('#catalog-results article');
  await expect(cards).toHaveCount(all);

  const trigger = page.getByRole('button', { name: /Фильтры/ });
  await trigger.click();
  const panel = page.getByRole('dialog', { name: 'Фильтры' });
  await expect(panel).toBeVisible();

  await panel.getByRole('button', { name: 'XS', exact: true }).click();
  await expect(page).toHaveURL(/\/shop\?size=XS$/);
  await expect(cards).toHaveCount(xs);
  await expect(panel.getByRole('button', { name: new RegExp(`^Показать ${xs} модел`) })).toBeVisible();

  await panel.getByRole('button', { name: 'Сбросить' }).click();
  await expect(page).toHaveURL(/\/shop$/);
  await expect(cards).toHaveCount(all);

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('карточка каталога: кружок меняет цвет на месте, высота карточки не меняется', async ({ page }) => {
  await page.goto('/shop');
  const card = page.locator('#catalog-results article').filter({ has: page.getByRole('button', { name: 'бежевый' }) }).first();
  await card.scrollIntoViewIfNeeded();
  const height = (await card.boundingBox())?.height;

  await card.getByRole('button', { name: 'бежевый' }).click();
  await expect(page).toHaveURL(/\/shop$/);
  // Регистр цвета в названии в админке меняли («Бежевая» → «бежевая»): тест от него не зависит
  await expect(card.getByRole('heading')).toHaveText(/^Футболка REGULAR бежевая 92\/8$/i);
  await expect(card.getByRole('link', { name: /^Футболка REGULAR бежевая 92\/8$/i })).toHaveAttribute('href', '/shop/futbolka-regular-bezh');
  await expect(card.getByRole('button', { name: 'бежевый' })).toHaveAttribute('aria-pressed', 'true');

  await card.getByRole('button', { name: 'розовый' }).click();
  await expect(card.getByRole('heading')).toHaveText('Футболка REGULAR розовая 92/8');
  // Доли пикселя при перерисовке текста не считаются изменением высоты
  expect((await card.boundingBox())?.height).toBeCloseTo(height!, 1);
});

test('частые вопросы: на /shop их нет, у раздела — свои', async ({ page }) => {
  await page.goto('/shop');
  await expect(page.getByRole('heading', { name: /Частые\s*вопросы/ })).toHaveCount(0);

  await page.goto('/hudi');
  await expect(page.getByRole('heading', { name: /Частые\s*вопросы/ })).toBeVisible();
});

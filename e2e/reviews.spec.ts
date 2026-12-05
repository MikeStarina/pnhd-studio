import { expect, test } from '@playwright/test';

/** Отзывы на главной: Яндекс Карты и Авито из заглушки e2e/reviews-stub.mjs (Яндекс 5,0 и 396 отзывов, Авито 4,9 и 24). */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
});

test('блок показывает обе оценки, число отзывов каждой площадки и сумму', async ({ page }) => {
  await page.goto('/');
  const block = page.locator('#reviews');

  await expect(block).toContainText(/Всего отзывов\s*420\s*отзывов\sна\sЯндекс Картах и\sна\sАвито/);

  const yandex = block.getByRole('link', { name: /все отзывы на\sЯндекс Картах/ }).first();
  await expect(yandex).toContainText('5,0');
  await expect(yandex).toContainText('396 отзывов');

  const avito = block.getByRole('link', { name: /^4,9.*Авито.*все отзывы на\sАвито/ });
  await expect(avito).toContainText('24 отзыва');
  await expect(avito).toHaveAttribute('href', 'https://www.avito.ru/user/e2e-stub/profile');
  await expect(avito).toHaveAttribute('target', '_blank');
});

test('лента смешанная: свежие первыми, площадка подписана, автор — только имя', async ({ page }) => {
  await page.goto('/');
  const cards = page.locator('#reviews li a').filter({ hasText: /Отзыв на/ });

  await expect(cards).toHaveCount(4);
  await expect(cards.nth(0)).toContainText('Худи с вышивкой сделали за три дня');
  await expect(cards.nth(0)).toContainText('Отзыв на Авито');
  await expect(cards.nth(0)).toHaveAttribute('href', 'https://www.avito.ru/user/e2e-stub/profile');
  await expect(cards.nth(1)).toContainText('Футболки с принтом забрали в тот же день');
  await expect(cards.nth(1)).toContainText('Отзыв на Яндекс Картах');
  await expect(cards.nth(2)).toContainText('Сделка сорвалась, но отзыв хороший');
  await expect(cards.nth(3)).toContainText('Помогли с макетом');

  const block = page.locator('#reviews');
  await expect(block.getByText('Мария', { exact: true })).toBeVisible();
  await expect(block).not.toContainText('Иванова');
  await expect(block).not.toContainText('Ахтырский');
});

test('в ленту не попадают низкие оценки, «не общались», пустые отзывы и данные профиля', async ({ page }) => {
  await page.goto('/');
  const block = page.locator('#reviews');
  await expect(block).toContainText('Худи с вышивкой');

  await expect(block).not.toContainText('Низкая оценка');
  await expect(block).not.toContainText('Тройка');
  await expect(block).not.toContainText('Не общались');
  await expect(block).not.toContainText('Анна');
  await expect(page.locator('body')).not.toContainText('e2e-private@example.com');
  await expect(page.locator('body')).not.toContainText('79990000000');
});

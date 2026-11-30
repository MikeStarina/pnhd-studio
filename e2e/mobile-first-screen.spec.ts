import { expect, test } from '@playwright/test';

/** Телефон 375×812: плашка cookie компактная, на карточке товара название и цена видны без прокрутки. */
test.beforeEach(() => {
  test.skip(test.info().project.name !== 'mobile-375', 'первый экран телефона');
});

const PRODUCT = '/shop/futbolka-regular-chernaya';

test('плашка cookie не выше 140 px, кнопки не ниже 44 px', async ({ page }) => {
  await page.goto('/');
  const notice = page.getByRole('region', { name: 'Уведомление о cookie' });
  await expect(notice).toBeVisible();
  // Дожидаемся конца появления: плашка выезжает снизу.
  await page.waitForTimeout(600);
  expect((await notice.boundingBox())!.height).toBeLessThanOrEqual(140);
  for (const name of ['Отказаться', 'Хорошо']) {
    expect((await notice.getByRole('button', { name }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
});

test('на карточке товара название и цена на первом экране', async ({ page }) => {
  await page.goto(PRODUCT);
  await page.getByRole('button', { name: 'Отказаться' }).click();
  const title = page.getByRole('heading', { level: 1 });
  const price = page.getByText(/^1\s?200\s₽$/).first();
  for (const [target, limit] of [[title, 812], [price, 812]] as const) {
    await expect(target).toBeVisible();
    const box = (await target.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(limit);
  }
});

test('круглые кнопки соцсетей в подвале нажимаются в зоне 44 px', async ({ page }) => {
  await page.goto('/contacts');
  const social = page.locator('footer a[href*="vk.com"]').first();
  await social.scrollIntoViewIfNeeded();
  const box = (await social.boundingBox())!;
  // точка на 1 px левее круга 40 px: попадает только благодаря расширенной зоне
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('a')?.getAttribute('href') ?? null, [box.x - 1, box.y + box.height / 2]);
  expect(hit).toContain('vk.com');
});

import { expect, test } from '@playwright/test';

/** Ссылка с ?promocode=: код сохраняется для оформления заказа, посетитель видит уведомление и может его закрыть. */
test('ссылка с промокодом показывает уведомление, его можно закрыть', async ({ page }) => {
  await page.goto('/?promocode=WINTER10');

  const notice = page.getByRole('status').filter({ hasText: 'WINTER10' });
  await expect(notice).toContainText(/Промокод\sWINTER10\sсохранён/);
  await expect(notice).toContainText(/при\sоформлении\sзаказа/);

  await notice.getByRole('button', { name: 'Закрыть' }).click();
  await expect(notice).toHaveCount(0);
});

test('промокод с недопустимыми символами не показывается', async ({ page }) => {
  await page.goto('/?promocode=%3Cb%3Ex%3C%2Fb%3E');
  await expect(page.getByText(/Промокод.*сохран/)).toHaveCount(0);
});

test('открытое меню-бургер закрывает уведомление о промокоде', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'бургер — меню телефона');
  await page.goto('/?promocode=WINTER10');
  const text = page.getByRole('status').getByText(/Промокод\sWINTER10/);
  await expect(text).toBeVisible();

  await page.getByRole('button', { name: 'Открыть меню' }).click();
  await expect(page.getByRole('button', { name: 'Закрыть меню' })).toBeVisible();

  // В центре карточки теперь меню, а не карточка
  const box = (await text.boundingBox())!;
  const onTop = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[role="status"]') !== null, {
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
  });
  expect(onTop).toBe(false);
});

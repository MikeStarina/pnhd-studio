import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
});

const flat = (html: string) => html.replace(/[\s  ]/g, '');

const tabs = [
  { path: '/methods/dtf-pechat', tab: 'DTF', caption: 'Цены DTF' },
  { path: '/methods/pryamaya-dtg-pechat', tab: 'DTG', caption: 'Цены DTG' },
  { path: '/methods/termotransfernaya-pechat', tab: 'Флекс', caption: 'Цены Флекс' },
  { path: '/methods/dtf-pechat/dtf-pechat-logotipa', tab: 'DTF', caption: 'Цены DTF' },
  { path: '/methods/termotransfernaya-pechat/termotransfernaya-pechat-na-futbolkah', tab: 'Флекс', caption: 'Цены Флекс' },
];

for (const item of tabs) {
  test(`${item.path}: блок цен открыт на своей вкладке`, async ({ page }) => {
    await page.goto(item.path);
    await expect(page.getByRole('tab', { selected: true })).toHaveText(item.tab);
    await expect(page.getByRole('table', { name: new RegExp(item.caption, 'i') })).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(1);
  });
}

test('на главной блок цен по-прежнему открыт на DTG', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('tab', { selected: true })).toHaveText('DTG');
});

test('в HTML страницы метода есть цены всех методов, а форматы — обычным текстом', async ({ request }) => {
  const html = flat(await (await request.get('/methods/dtf-pechat')).text());
  // А3+ на 1–9 шт, белая ткань (выбор по умолчанию): DTF, DTG, флекс
  expect(html).toContain('1100₽');
  expect(html).toContain('950₽');
  expect(html).toContain('1400₽');
  // Подпись формата лежит в ячейке строки, а не только внутри кнопки
  expect(html).toMatch(/<thscope="row"[^>]*><span[^>]*>А3\+/);
});

test('вкладки переключаются стрелками, скрытые панели недоступны', async ({ page }) => {
  await page.goto('/methods/dtf-pechat');
  await page.getByRole('tab', { selected: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Флекс');
  await expect(page.getByRole('table')).toHaveCount(1);
  await expect(page.getByRole('table', { name: /Цены Флекс/ })).toBeVisible();
});

for (const path of ['/methods/shelkografiya', '/methods/shelkografiya/shelkografiya-na-futbolkah', '/methods/vishivka']) {
  test(`${path}: чужих цен нет, заявка есть`, async ({ page, request }) => {
    await page.goto(path);
    await expect(page.getByRole('table')).toHaveCount(0);
    await expect(page.getByRole('tab')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Передать менеджеру/ }).first()).toBeVisible();
    const html = flat(await (await request.get(path)).text());
    expect(html).not.toContain('1400₽');
  });
}

test('/methods/vishivka: своё пояснение вместо таблицы', async ({ page }) => {
  await page.goto('/methods/vishivka');
  await expect(page.getByRole('heading', { name: 'Цена на вышивку' })).toBeVisible();
});

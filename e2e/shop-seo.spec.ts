import { expect, test } from '@playwright/test';

/** Каталог в поиске: свой title и H1, не как у главной; в разметке ItemList — все товары каталога. */
test('каталог: свой title, H1 и полный ItemList', async ({ page, request }) => {
  await page.goto('/shop');
  await expect(page).toHaveTitle('Каталог одежды для печати в Санкт-Петербурге — Пинхэд Студия');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Каталог одежды для печати');

  const html = await (await request.get('/shop')).text();
  const collection = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
    .map((match) => JSON.parse(match[1]))
    .find((block) => block['@type'] === 'CollectionPage');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const products = sitemap.match(/\/shop\/[^<]+<\/loc>/g) ?? [];
  expect(collection.mainEntity.itemListElement).toHaveLength(products.length);
});

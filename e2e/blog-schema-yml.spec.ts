import { expect, test } from '@playwright/test';

const ldBlocks = (html: string): Array<Record<string, unknown>> =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

test('статья блога: BlogPosting с заголовком и издателем', async ({ request }) => {
  const res = await request.get('/blog/ne-delay-merch');
  expect(res.status()).toBe(200);
  const post = ldBlocks(await res.text()).find((block) => block['@type'] === 'BlogPosting');
  expect(post).toBeTruthy();
  expect(post?.headline).toBeTruthy();
  expect(post?.datePublished).toBe('2024-07-28');
  expect(post?.publisher).toEqual({ '@id': 'https://studio.pnhd.ru/#organization' });
  expect(post?.mainEntityOfPage).toBe('https://studio.pnhd.ru/blog/ne-delay-merch');
});

test('YML-фид: валидная структура и все товары каталога', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const products = [...sitemap.matchAll(/<loc>https:\/\/studio\.pnhd\.ru\/shop\/[^<]+<\/loc>/g)].length;
  expect(products).toBeGreaterThan(10);

  const res = await request.get('/yml.xml');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('application/xml');
  const xml = await res.text();
  expect(xml).toContain('<yml_catalog date="');
  expect(xml).toContain('<name>Пинхэд Студия</name>');
  const offers = xml.match(/<offer [\s\S]*?<\/offer>/g) ?? [];
  expect(offers.length).toBeGreaterThanOrEqual(products);
  for (const offer of offers) {
    expect(offer).toMatch(/<price>\d+<\/price>/);
    expect(offer).toContain('<url>https://studio.pnhd.ru/shop/');
    expect(offer).toMatch(/<picture>https:\/\//);
  }
});

test('карточка товара: itemCondition в разметке', async ({ request }) => {
  const html = await (await request.get('/shop/futbolka-regular-chernaya')).text();
  const product = ldBlocks(html).find((block) => block['@type'] === 'Product');
  expect((product?.offers as { itemCondition?: string } | undefined)?.itemCondition).toBe('https://schema.org/NewCondition');
  expect(product?.color).toBe('черный');
});

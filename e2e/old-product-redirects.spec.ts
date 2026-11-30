import { expect, test } from '@playwright/test';

/** Товары, которых больше нет в каталоге: старые адреса из поиска ведут постоянным редиректом на похожий товар
 *  или в каталог, а не на 404. */
const cases: [string, string][] = [
  ['/shop/futbolka-pinterest', '/shop'],
  ['/shop/hudi-regular-70-30-seryj', '/shop/hudi-classic-chernyj-man'],
  ['/shop/futbolka-kids-belaya', '/shop/futbolka-kids-chernaya'],
];

for (const [from, to] of cases) {
  test(`${from} → ${to}`, async ({ request }) => {
    const response = await request.get(from, { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers().location).toBe(to);
  });
}

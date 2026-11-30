import { expect, test } from '@playwright/test';

/** Служебные файлы для поисковиков и ИИ: sitemap без priority/changefreq, security.txt и llms.txt отдаются. */
test('sitemap без priority и changefreq', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  expect(xml).toContain('<loc>https://studio.pnhd.ru/</loc>');
  expect(xml).not.toContain('<priority>');
  expect(xml).not.toContain('<changefreq>');
});

test('security.txt с контактом и сроком', async ({ request }) => {
  const response = await request.get('/.well-known/security.txt');
  expect(response.status()).toBe(200);
  const text = await response.text();
  expect(text).toContain('Contact: mailto:studio@pnhd.ru');
  expect(text).toMatch(/^Expires: \d{4}-\d{2}-\d{2}T/m);
});

test('llms.txt со ссылками на главные разделы', async ({ request }) => {
  const response = await request.get('/llms.txt');
  expect(response.status()).toBe(200);
  const text = await response.text();
  expect(text.startsWith('# Пинхэд Студия')).toBe(true);
  expect(text).toContain('https://studio.pnhd.ru/methods');
});

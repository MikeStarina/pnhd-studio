import { request as playwrightRequest } from '@playwright/test';
import { expect, test } from './fixtures';

// Dev-сервер шлёт no-store на всё, поэтому проверяем только прод-сборку:
// NEXT_DIST_DIR=.next-check npx next build && NEXT_DIST_DIR=.next-check npx next start -p 3184
// CACHE_BASE_URL=http://localhost:3184 E2E_PORT=3174 npx playwright test cache-headers --project=desktop-1440
const baseURL = process.env.CACHE_BASE_URL;

test.skip(!baseURL, 'нужен прод-сервер: задай CACHE_BASE_URL');

test('сервер не раскрывает x-powered-by', async () => {
  const api = await playwrightRequest.newContext({ baseURL });
  expect((await api.get('/')).headers()['x-powered-by']).toBeUndefined();
});

test('картинки из public кэшируются на неделю', async () => {
  const api = await playwrightRequest.newContext({ baseURL });
  const response = await api.get('/brand/logo-ru.svg');
  expect(response.headers()['cache-control']).toContain('max-age=604800');
});

test('robots.txt без мусорных правил', async () => {
  const api = await playwrightRequest.newContext({ baseURL });
  const text = await (await api.get('/robots.txt')).text();
  expect(text).not.toContain('&&&');
  expect(text).not.toContain('/undefined');
  expect(text).toContain('Disallow: /tproduct/');
  expect(text).toContain('Sitemap: https://studio.pnhd.ru/sitemap.xml');
});

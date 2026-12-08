import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

// Метрика, Roistat и коллтрекинг UIS; карты и отзывы Яндекса не трогаем
const ANALYTICS_HOSTS = (url: URL) => /(^|\.)(mc\.yandex\.ru|mc\.yandex\.com|roistat\.com|uiscom\.ru)$/.test(url.hostname);

/**
 * Тесты идут на dev-сервере, а он при первой сборке страницы шлёт открытым вкладкам «Fast Refresh».
 * WebKit в этот момент уже уходит со страницы и обрывает её запросы; Next принимает обрыв за сбой обновления
 * и перезагружает прежнюю страницу — переход теста (page.goto, уход на «Спасибо») срывается.
 * На боевой сборке канала обновлений нет, поэтому в WebKit его глушим: страница его открывает, сообщения не приходят.
 */
export const test = base.extend<{ quietDevServer: void; noAnalytics: void }>({
  quietDevServer: [
    async ({ context, browserName }, use) => {
      if (browserName === 'webkit') await context.routeWebSocket(/\/_next\/webpack-hmr/, () => undefined);
      await use();
    },
    { auto: true },
  ],
  /**
   * Без этого тесты шлют визиты и цели в боевой счётчик Метрики: пустой NEXT_PUBLIC_YM_COUNTER_ID не выключает счётчик.
   * Перехваты самого теста (page.route) срабатывают раньше этого, поэтому тесты аналитики видят свои запросы.
   */
  noAnalytics: [
    async ({ context }, use) => {
      await context.route(ANALYTICS_HOSTS, (route) => route.abort());
      await use();
    },
    { auto: true },
  ],
});

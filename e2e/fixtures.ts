import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

/**
 * Тесты идут на dev-сервере, а он при первой сборке страницы шлёт открытым вкладкам «Fast Refresh».
 * WebKit в этот момент уже уходит со страницы и обрывает её запросы; Next принимает обрыв за сбой обновления
 * и перезагружает прежнюю страницу — переход теста (page.goto, уход на «Спасибо») срывается.
 * На боевой сборке канала обновлений нет, поэтому в WebKit его глушим: страница его открывает, сообщения не приходят.
 */
export const test = base.extend<{ quietDevServer: void }>({
  quietDevServer: [
    async ({ context, browserName }, use) => {
      if (browserName === 'webkit') await context.routeWebSocket(/\/_next\/webpack-hmr/, () => undefined);
      await use();
    },
    { auto: true },
  ],
});

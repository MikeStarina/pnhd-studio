import { defineConfig, devices } from '@playwright/test';

/**
 * Сквозные тесты конструктора: сценарий «изделие → принт → размеры → заявка» на десктопе (1440) и телефоне (375)
 * и проверка файла печати. Сервер поднимается отдельно от рабочего: свой порт, своя папка сборки и своё
 * хранилище заявок; каналы заявок выключены — тестовые заявки никуда не уходят.
 * Каталог — живой API (NEXT_PUBLIC_PNHD_API_URL): без сети тесты не пройдут.
 */
// E2E_PORT разводит параллельные прогоны: у каждого свой сервер, своя сборка и своё хранилище заявок.
export const PORT = Number(process.env.E2E_PORT ?? 3111);
const SUFFIX = process.env.E2E_PORT ? `-${PORT}` : '';
/** Папка сборки сервера тестов; прогон на своём порту удаляет её вместе с заявками и письмами (e2e/global-teardown.ts). */
export const DIST_DIR = `.next-e2e${SUFFIX}`;
export const ORDERS_DIR = `data/e2e-orders${SUFFIX}`;
/** Письма покупателю в тестах не уходят по SMTP, а ложатся сюда JSON-файлами (api/orders/_lib/mail/send.ts). */
export const MAIL_DIR = `data/e2e-mail${SUFFIX}`;
/** Заглушка проверки промокодов (e2e/promocode-stub.mjs): сервер сайта сверяет код заявки с ней, а не с боевым API. */
const PROMOCODE_STUB_PORT = PORT + 1000;
/** Заглушка площадок отзывов (e2e/reviews-stub.mjs): API Авито и виджет Яндекс Карт с известными цифрами. */
const REVIEWS_STUB_PORT = PORT + 1001;
/** Заглушка приёма заявок бэкенда (e2e/ingest-stub.mjs): копия заявки уходит в неё, а не на боевой API. */
export const INGEST_STUB_PORT = PORT + 1002;

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  globalTeardown: './e2e/global-teardown.ts',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure', locale: 'ru-RU' },
  projects: [
    { name: 'desktop-1440', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    {
      name: 'mobile-375',
      use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
      testIgnore: /print-file/,
    },
    { name: 'safari-1440', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } }, testIgnore: /print-file/ },
  ],
  webServer: [
    { command: `node e2e/promocode-stub.mjs ${PROMOCODE_STUB_PORT}`, port: PROMOCODE_STUB_PORT, reuseExistingServer: false },
    { command: `node e2e/reviews-stub.mjs ${REVIEWS_STUB_PORT}`, port: REVIEWS_STUB_PORT, reuseExistingServer: false },
    { command: `node e2e/ingest-stub.mjs ${INGEST_STUB_PORT}`, port: INGEST_STUB_PORT, reuseExistingServer: false },
    {
      command: `npx next dev -p ${PORT}`,
      url: `http://localhost:${PORT}/constructor`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        NEXT_DIST_DIR: DIST_DIR,
        ORDER_STORE_DIR: ORDERS_DIR,
        MAIL_TEST_DIR: MAIL_DIR,
        MAIL_LOGIN: '',
        MAIL_PASS: '',
        // Пустые значения перекрывают .env.local: заявки из тестов не должны попасть в настоящий канал.
        ORDER_BITRIX_WEBHOOK: '',
        // Канал — заглушка Telegram (e2e/ingest-stub.mjs): по умолчанию отказывает, заявки остаются на диске целиком.
        ORDER_TELEGRAM_BOT_TOKEN: 'e2e-bot',
        ORDER_TELEGRAM_CHAT_ID: 'e2e-chat',
        ORDER_TELEGRAM_API_URL: `http://localhost:${INGEST_STUB_PORT}`,
        NEXT_PUBLIC_YM_COUNTER_ID: '',
        ORDER_LEDGER_TOKEN: 'e2e-ledger-password',
        ORDERS_INGEST_TOKEN: 'e2e-ingest',
        ORDERS_INGEST_URL: `http://localhost:${INGEST_STUB_PORT}/api/orders/site`,
        ORDERS_INGEST_RETRY_MS: '300',
        // Фоновый повтор раз в секунду: тест «бэкенд лежал и поднялся» ждёт его, а не 5 минут.
        ORDER_RETRY_EVERY_MS: '1000',
        // Письмо студии о сорванном заказе — через 8 с после неудачи, а не через 10 минут.
        FAILED_ORDER_DELAY_MS: '8000',
        ORDER_PROMOCODE_API_URL: `http://localhost:${PROMOCODE_STUB_PORT}`,
        AVITO_API_URL: `http://localhost:${REVIEWS_STUB_PORT}`,
        AVITO_CLIENT_ID: 'e2e-client',
        AVITO_CLIENT_SECRET: 'e2e-secret',
        YANDEX_REVIEWS_URL: `http://localhost:${REVIEWS_STUB_PORT}`,
      },
    },
  ],
});

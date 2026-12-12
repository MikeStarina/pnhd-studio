import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';

/**
 * «Забыл пароль?»: форма говорит, почему код не придёт, и ведёт к следующему шагу.
 * Запуск: E2E_PORT=3114 npx playwright test e2e/forgot-password.spec.ts (поднимает свой сервер).
 * Все запросы /api/auth/* подставные: тест не ходит в API и не шлёт писем.
 */
type TReply = { status: number; body: Record<string, unknown> };
type TReplies = Partial<Record<string, TReply | ((body: Record<string, unknown>) => TReply)>>;

/** Ответы API по последнему сегменту адреса (forgot-password, resend-otp…); тела запросов записываются. */
const stubAuth = async (page: Page, origin: string, replies: TReplies) => {
  const sent: { path: string; body: Record<string, unknown> }[] = [];
  const cors = {
    'access-control-allow-origin': origin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'POST, GET, OPTIONS',
  };
  await page.route('**/api/auth/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const path = new URL(request.url()).pathname.replace(/^.*\/api\/auth\//, '');
    const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
    sent.push({ path, body });
    const reply = replies[path];
    const { status, body: answer } =
      typeof reply === 'function' ? reply(body) : reply ?? { status: 401, body: { message: 'Не авторизован' } };
    return route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(answer) });
  });
  return sent;
};

const EMAIL = 'e2e-forgot@example.com';

const requestCode = async (page: Page) => {
  await page.goto('/auth/forgot');
  await page.getByLabel('Почта').fill(EMAIL);
  await page.getByRole('button', { name: 'Отправить код' }).click();
};

test('почты нет: сообщение и регистрация с подставленной почтой', async ({ page, baseURL }) => {
  await stubAuth(page, baseURL!, {
    'forgot-password': { status: 404, body: { code: 'not_registered', message: 'Аккаунта с такой почтой нет' } },
  });
  await requestCode(page);

  await expect(page.getByText(/Аккаунта\sс\sтакой\sпочтой\sнет/)).toBeVisible();
  await expect(page.getByLabel('Почта')).toHaveValue(EMAIL);
  await page.getByRole('link', { name: 'Зарегистрироваться' }).click();
  await expect(page).toHaveURL(/\/auth\/register\?email=e2e-forgot%40example\.com$/);
  await expect(page.getByLabel('Почта')).toHaveValue(EMAIL);
});

test('почта не подтверждена: код подтверждения, его ввод и вход', async ({ page, baseURL }) => {
  const sent = await stubAuth(page, baseURL!, {
    'forgot-password': { status: 409, body: { code: 'not_verified', message: 'Почта не подтверждена' } },
    'resend-otp': { status: 200, body: { message: 'Код отправлен' } },
    'verify-otp': { status: 200, body: { message: 'Почта подтверждена' } },
  });
  await requestCode(page);

  await expect(page.getByText(/Почта\sне\sподтверждена/)).toBeVisible();
  await page.getByRole('button', { name: 'Подтвердить почту' }).click();
  await expect(page).toHaveURL(/\/auth\/verify$/);
  expect(sent.find((r) => r.path === 'resend-otp')?.body).toEqual({ email: EMAIL, purpose: 'register' });

  await page.getByLabel('Код из письма').fill('123456');
  await page.getByRole('button', { name: 'Подтвердить' }).click();
  await expect(page).toHaveURL(/\/auth\/login\?done=verified$/);
  await expect(page.getByText(/Почта\sподтверждена/)).toBeVisible();
});

test('почта не подтверждена, код подтверждения уже отправлен: экран ввода открывается', async ({ page, baseURL }) => {
  await stubAuth(page, baseURL!, {
    'forgot-password': { status: 409, body: { code: 'not_verified', message: 'Почта не подтверждена' } },
    'resend-otp': { status: 400, body: { code: 'cooldown', retryAfter: 30, message: 'Повторная отправка возможна через 30 с' } },
  });
  await requestCode(page);
  await page.getByRole('button', { name: 'Подтвердить почту' }).click();
  await expect(page).toHaveURL(/\/auth\/verify$/);
});

test('почта не подтверждена, отправка не удалась: ошибка на месте, переход нет', async ({ page, baseURL }) => {
  await stubAuth(page, baseURL!, {
    'forgot-password': { status: 409, body: { code: 'not_verified', message: 'Почта не подтверждена' } },
    'resend-otp': { status: 400, body: { message: 'Некорректный запрос' } },
  });
  await requestCode(page);
  await page.getByRole('button', { name: 'Подтвердить почту' }).click();
  await expect(page.getByText('Некорректный запрос')).toBeVisible();
  await expect(page).toHaveURL(/\/auth\/forgot$/);

  // Другая почта: прежняя ошибка отправки не остаётся
  await page.getByLabel('Почта').fill('e2e-forgot-2@example.com');
  await page.getByRole('button', { name: 'Отправить код' }).click();
  await expect(page.getByText(/Почта\sне\sподтверждена/)).toBeVisible();
  await expect(page.getByText('Некорректный запрос')).toHaveCount(0);
});

test('код уже отправлен: отсчёт паузы и ввод кода с тем же отсчётом', async ({ page, baseURL }) => {
  await stubAuth(page, baseURL!, {
    'forgot-password': {
      status: 429,
      body: { code: 'cooldown', retryAfter: 40, message: 'Код уже отправлен, новый можно запросить через 40 с' },
    },
  });
  await requestCode(page);

  await expect(page.getByText(/Код\sуже\sотправлен,\sновый\sможно\sзапросить\sчерез\s(40|39|38)\sс/)).toBeVisible();
  await page.getByRole('button', { name: 'Ввести код' }).click();
  await expect(page).toHaveURL(/\/auth\/reset\?wait=(40|39|38|37)$/);
  await expect(page.getByRole('button', { name: /Новый код через (3\d|40) с/ })).toBeVisible();
});

test('всё в порядке: код, новый пароль и вход', async ({ page, baseURL }) => {
  await stubAuth(page, baseURL!, {
    'forgot-password': { status: 200, body: { message: 'Код восстановления отправлен на почту' } },
    'reset-password': { status: 200, body: { message: 'Пароль обновлён' } },
  });
  await requestCode(page);

  await expect(page).toHaveURL(/\/auth\/reset$/);
  await page.getByLabel('Код из письма').fill('123456');
  await page.getByLabel('Новый пароль').fill('e2e-new-password');
  await page.getByRole('button', { name: 'Сохранить пароль' }).click();
  await expect(page).toHaveURL(/\/auth\/login\?done=reset$/);
  await expect(page.getByText(/Пароль\sсменён/)).toBeVisible();
});

test('прежний API (всегда 200): переход к вводу кода, как раньше', async ({ page, baseURL }) => {
  await stubAuth(page, baseURL!, {
    'forgot-password': { status: 200, body: { message: 'Если аккаунт существует, код восстановления отправлен на почту' } },
  });
  await requestCode(page);
  await expect(page).toHaveURL(/\/auth\/reset$/);
});

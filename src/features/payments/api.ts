import { apiBaseUrl } from '@/app/utils/constants';

/** Состояния платежа, как их отдаёт бэкенд (`GET /api/payments/{id}`). */
export type PaymentStatus = 'awaiting' | 'paid' | 'failed' | 'expired' | 'canceled' | 'refunded' | 'partially_refunded';

export interface PaymentInfo {
  status: PaymentStatus;
  amount: number;
  numbers: string[];
  paymentUrl?: string;
}

/** Куда вести покупателя после оформления. */
export type PaymentStart =
  | { kind: 'bank'; url: string }
  | { kind: 'page'; path: string }
  | { kind: 'none' };

export type PaymentLoad =
  | { kind: 'ok'; info: PaymentInfo }
  | { kind: 'notFound' }
  | { kind: 'error' };

export type PaymentRetry =
  | { kind: 'bank'; url: string }
  | { kind: 'paid' }
  | { kind: 'unavailable' }
  | { kind: 'notFound' }
  | { kind: 'error' };

const REQUEST_TIMEOUT_MS = 8000;
const NOT_READY_RETRIES = 4;
const NOT_READY_PAUSE_MS = 1500;

const request = (path: string, init?: RequestInit) =>
  fetch(`${apiBaseUrl}/api/payments${path}`, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), cache: 'no-store' });

const paymentPath = (id: string, key: string, tail = '') => `/${encodeURIComponent(id)}${tail}?k=${encodeURIComponent(key)}`;

/** Только http(s): адрес банка приходит из бэкенда, но переход на чужую схему (javascript:) не нужен никому. */
const bankUrl = (value: unknown) => {
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
};

/** Включена ли онлайн-оплата. Любая ошибка и таймаут — выключена: оформление идёт как прежде. */
export const fetchPaymentsEnabled = async (): Promise<boolean> => {
  try {
    const response = await request('/config');
    return response.ok && (await response.json() as { enabled?: unknown }).enabled === true;
  } catch {
    return false;
  }
};

/**
 * Просит бэкенд создать платёж по принятым заказам. Заказ уже принят, поэтому любой сбой — `none`:
 * покупатель уходит на «Спасибо», а менеджер выставит счёт. 409 `not_ready` — копия заявки с принтом ещё не дошла до бэкенда.
 */
export async function startPayment(orders: string[]): Promise<PaymentStart> {
  for (let attempt = 0; attempt <= NOT_READY_RETRIES; attempt += 1) {
    try {
      const response = await request('', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orders }) });
      if (response.status === 409 && (await response.json().catch(() => null) as { reason?: string } | null)?.reason === 'not_ready') {
        if (attempt < NOT_READY_RETRIES) await new Promise((resolve) => setTimeout(resolve, NOT_READY_PAUSE_MS));
        continue;
      }
      if (!response.ok) return { kind: 'none' };
      const body = await response.json() as { status?: string; id?: string; key?: string; paymentUrl?: string };
      if (body.status === 'awaiting') {
        const url = bankUrl(body.paymentUrl);
        return url ? { kind: 'bank', url } : { kind: 'none' };
      }
      if (body.status === 'paid' && body.id && body.key) return { kind: 'page', path: `/pay/${encodeURIComponent(body.id)}?k=${encodeURIComponent(body.key)}` };
      return { kind: 'none' };
    } catch {
      return { kind: 'none' };
    }
  }
  return { kind: 'none' };
}

export async function loadPayment(id: string, key: string): Promise<PaymentLoad> {
  try {
    const response = await request(paymentPath(id, key));
    if (response.status === 404) return { kind: 'notFound' };
    if (!response.ok) return { kind: 'error' };
    const body = await response.json() as Partial<PaymentInfo>;
    if (!body.status) return { kind: 'error' };
    return {
      kind: 'ok',
      info: { status: body.status, amount: Number(body.amount) || 0, numbers: body.numbers ?? [], paymentUrl: bankUrl(body.paymentUrl) },
    };
  } catch {
    return { kind: 'error' };
  }
}

/** Новая попытка оплаты. 409 — повтор сейчас невозможен (например, платёж отменён). */
export async function retryPayment(id: string, key: string): Promise<PaymentRetry> {
  try {
    const response = await request(paymentPath(id, key, '/retry'), { method: 'POST' });
    if (response.status === 404) return { kind: 'notFound' };
    if (response.status === 409) return { kind: 'unavailable' };
    if (!response.ok) return { kind: 'error' };
    const body = await response.json() as { status?: string; paymentUrl?: string };
    if (body.status === 'paid') return { kind: 'paid' };
    const url = bankUrl(body.paymentUrl);
    return body.status === 'awaiting' && url ? { kind: 'bank', url } : { kind: 'error' };
  } catch {
    return { kind: 'error' };
  }
}

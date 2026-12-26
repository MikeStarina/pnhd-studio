'use client';

/**
 * Сигнал студии о сорванном заказе (api/orders/failed): контакты и состав уходят на сервер после неудачной попытки,
 * удачная их стирает. Письмо студии сервер шлёт, только если покупатель так и не оформил заказ.
 * Контакты отправляются после согласия на обработку данных: без него оформление до отправки не доходит.
 */
export interface FailedOrderSignal {
  name: string;
  phone: string;
  email: string;
  telegram: string;
  delivery: string;
  items: string[];
  total: number;
  reason: string;
  code: string;
  accepted: string[];
}

const KEY = 'checkout_failed_order';
/** Дольше суток — уже другой заказ: о нём студия должна узнать отдельно. */
const SAME_ORDER_MS = 24 * 3600_000;
/** Позиций в письме; остальное — строкой «и ещё N». */
const ITEMS_MAX = 20;

/** id сорванного оформления; хранится в браузере, чтобы удача после перезагрузки страницы сняла тот же сигнал. */
let current: { id: string; at: number } | null = null;
const load = () => {
  try {
    current ??= JSON.parse(localStorage.getItem(KEY) ?? 'null') as typeof current;
  } catch {
    // Хранилище недоступно или запись битая: id остаётся в памяти страницы.
  }
  return current && Date.now() - current.at < SAME_ORDER_MS ? current : null;
};

/** crypto.randomUUID есть только на https, getRandomValues — везде. */
const newId = () => {
  const hex = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
};

let unsent: (FailedOrderSignal & { id: string }) | null = null;
/** Запросы идут по очереди: удача не должна обогнать на сервере прошлую неудачу. */
let queue: Promise<unknown> = Promise.resolve();
const post = (body: object) => fetch('/api/orders/failed', {
  method: 'POST',
  keepalive: true,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

/** Отправляет сигнал, который ещё не ушёл: сразу после сбоя и когда вернулась связь. */
export function flushFailedOrder(): void {
  queue = queue.then(async () => {
    const signal = unsent;
    if (!signal) return;
    const res = await post(signal);
    if (res.status !== 429 && res.status < 500 && unsent === signal) unsent = null;
  }).catch(() => undefined);
}

export function signalFailedOrder(signal: FailedOrderSignal): void {
  current = load() ?? { id: newId(), at: Date.now() };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Хранилище недоступно: id остаётся в памяти страницы.
  }
  const rest = signal.items.length - ITEMS_MAX;
  unsent = { ...signal, id: current.id, items: rest > 0 ? [...signal.items.slice(0, ITEMS_MAX), `и ещё ${rest}`] : signal.items };
  flushFailedOrder();
}

/**
 * Заказ прошёл: сигнал о прежних неудачах снимается. Уход со страницы ждёт ответа, но не дольше двух секунд:
 * оборванный запрос оставил бы студии ложный сигнал. Неудач не было — ждать нечего.
 */
export async function resolveFailedOrder(): Promise<void> {
  const failed = load();
  unsent = null;
  current = null;
  if (!failed) return;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Хранилище недоступно — и записи в нём нет.
  }
  queue = queue.then(() => post({ id: failed.id, resolved: true })).catch(() => undefined);
  await Promise.race([queue, new Promise((resolve) => setTimeout(resolve, 2000))]);
}

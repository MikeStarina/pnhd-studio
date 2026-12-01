'use client';

/**
 * Отчёт серверу сайта о сбое оформления (api/orders/client-error): на каком шаге и что ответил сервер.
 * Без него сбой, который видит только браузер (ответ api.pnhd.ru, обрыв связи), нигде не остаётся.
 * Без контактов покупателя. Отчёт, который не ушёл (связи нет), ждёт в localStorage и досылается, когда связь
 * вернулась, при следующем сбое или при следующем открытии оформления.
 */
export type FailureStage = 'catalog' | 'number' | 'build' | 'send';

export interface Failure {
  stage: FailureStage;
  code: string;
  status?: number;
  detail?: string;
  number?: string;
}

const KEY = 'checkout_failures';
/** Больше не копим: по нескольким последним сбоям причина уже видна. */
const QUEUE_MAX = 5;

type Queued = Failure & { at: string };

const read = (): Queued[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as Queued[]) : [];
  } catch {
    return [];
  }
};

const write = (queue: Queued[]) => {
  try {
    if (queue.length) localStorage.setItem(KEY, JSON.stringify(queue));
    else localStorage.removeItem(KEY);
  } catch {
    // Хранилище недоступно (приватный режим, квота): отчёт уйдёт только сразу.
  }
};

let flushing = false;

/**
 * Досылает отчёты из очереди по одному. Сервер принял или отклонил как неверный (4xx) — отчёт из очереди уходит;
 * при лимите (429) и сбое сервера (5xx) остаётся до следующей попытки.
 */
export async function flushFailures(): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    for (const failure of read()) {
      const sent = JSON.stringify(failure);
      const res = await fetch('/api/orders/client-error', {
        method: 'POST',
        keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: sent,
      });
      if (res.status === 429 || res.status >= 500) return;
      // Убираем ровно отправленный отчёт: за время запроса в очередь мог встать новый.
      const queue = read();
      const index = queue.findIndex((q) => JSON.stringify(q) === sent);
      write(queue.filter((_, i) => i !== index));
    }
  } catch {
    // Связи всё ещё нет: очередь остаётся до следующей попытки.
  } finally {
    flushing = false;
  }
}

export function reportFailure(failure: Failure): void {
  write([...read(), { ...failure, at: new Date().toISOString() }].slice(-QUEUE_MAX));
  void flushFailures();
}

/**
 * Ограничение частоты заявок с одного адреса: заявка до 300 МБ пишется на диск, поток таких запросов забил бы его.
 * 20 за 10 минут хватает живому клиенту: корзина из нескольких изделий шлёт по заявке на каждое, плюс повторы.
 * Счётчики — в памяти процесса: сервер один, после перезапуска счёт начинается заново.
 * Адрес — из X-Forwarded-For: Caddy ставит туда адрес клиента и не пропускает подделанный.
 * Без заголовка или с адресом самой машины (127.0.0.1, ::1) запрос пришёл в обход Caddy — его не ограничиваем.
 * Адрес машины Next ставит в заголовок сам, если его нет. Подделать его снаружи нельзя: Caddy без trusted_proxies
 * пришедший X-Forwarded-For отбрасывает и ставит настоящий адрес клиента.
 */
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const WINDOW_MS = 10 * 60_000;

/** Отказ по лимиту: через сколько секунд освободится место; `first` — первый отказ этому адресу за окно. */
export interface Limited { wait: number; first: boolean }

/**
 * Лимит `limit` запросов за 10 минут с адреса. Функция отвечает null — можно принимать.
 * По `first` отказ пишут в журнал один раз за окно: поток запросов сверх лимита не должен его раздувать.
 */
export function rateLimit(limit: number): (req: Request) => Limited | null {
  const hits = new Map<string, number[]>();
  const blocked = new Map<string, number>();
  return (req) => {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim();
    if (!ip || LOOPBACK.has(ip)) return null;
    const now = Date.now();
    if (hits.size > 10_000) {
      for (const [key, times] of hits) {
        if (times.every((t) => now - t >= WINDOW_MS)) {
          hits.delete(key);
          blocked.delete(key);
        }
      }
    }
    const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
    if (recent.length >= limit) {
      hits.set(ip, recent);
      const first = now - (blocked.get(ip) ?? -WINDOW_MS) >= WINDOW_MS;
      if (first) blocked.set(ip, now);
      return { wait: Math.ceil((recent[0] + WINDOW_MS - now) / 1000), first };
    }
    hits.set(ip, [...recent, now]);
    return null;
  };
}

export const retryAfter = rateLimit(20);

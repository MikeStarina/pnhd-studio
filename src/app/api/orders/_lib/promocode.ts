import { PNHD_API_URL } from '@/features/constructor/api/catalog';
import type { Promocode } from '@/features/constructor/cart/promocode';

/** Где сервер проверяет промокод заявки. В e2e — заглушка (e2e/promocode-stub.mjs), а не боевой бэкенд. */
const API_URL = process.env.ORDER_PROMOCODE_API_URL || PNHD_API_URL;

/**
 * Промокод из бэкенда каталога: тот же ответ, что видит оформление. null — кода нет, он выключен или истёк.
 * Бросает ошибку, если бэкенд не ответил.
 */
export async function findPromocode(name: string): Promise<Promocode | null> {
  const res = await fetch(`${API_URL}/api/promocodes/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_promocode: name }),
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`promocode_${res.status}`);
  const found = (await res.json())?.promocode?.[0];
  if (!found) return null;
  return {
    name: String(found.name ?? ''),
    mechanic: String(found.mechanic ?? ''),
    discount_ratio: Number(found.discount_ratio),
    discounted_item: String(found.discounted_item ?? ''),
  };
}

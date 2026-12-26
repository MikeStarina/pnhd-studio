import { QUICK_MAX_QTY, type LeadTime } from '../config/lead-time';
import { STOCK_HINTS } from '../config/stock';
import type { GarmentVariant, SizeQuantities } from './types';

/**
 * Срок изготовления по количеству и остаткам. Размера не хватает на складе — вещь под заказ, и быстрый срок обещать нельзя.
 * Остаток неизвестен (размера нет в словаре или каталог ещё не загружен) — считаем, что хватает, как и подпись у размера.
 */
export function leadTimeFor(variants: GarmentVariant[], quantities: Record<string, SizeQuantities>, qty: number): LeadTime {
  const short = STOCK_HINTS && variants.some((v) =>
    Object.entries(quantities[v.productId] ?? {}).some(([size, want]) => want > (v.stock[size] ?? Infinity)));
  return short ? 'stock' : qty > QUICK_MAX_QTY ? 'volume' : 'quick';
}

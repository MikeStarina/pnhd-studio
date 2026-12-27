import { calcPrice, priceVariants, type SidePrice, type SideBounds } from '@/features/constructor/model/pricing';
import type { Garment, PrintMethod, Side, SizeQuantities } from '@/features/constructor/model/types';
import type { PrintRuns } from '@/features/constructor/model/printRun';
import type { OrderLine } from './parse';

/** Файл печати выгружается в 300 dpi; если холст не потянул — в меньшем, и тогда принт на деле крупнее. */
const PRINT_DPI = 300;

export interface RequestedLine { productId: string; sizes: SizeQuantities }

/** Сколько вещей попадёт в заказ: размеры, которых у цвета в каталоге нет, расчёт отбрасывает — и в тираж они не входят. */
export const requestedQty = (catalog: Garment[], requested: RequestedLine[]): number => {
  const variants = new Map(catalog.flatMap((g) => g.variants.map((v) => [v.productId, v.sizes] as const)));
  return requested.reduce((sum, l) => sum + (variants.get(l.productId) ?? []).reduce((n, size) => n + (l.sizes[size] ?? 0), 0), 0);
};

export interface PricedOrder {
  garmentName: string;
  garmentType: Garment['type'];
  lines: OrderLine[];
  qty: number;
  total: number;
  /** Печать по сторонам (формат, габарит) — по первому цвету, у всех цветов она одна. */
  sides: SidePrice[];
  /** Хотя бы у одного цвета цена изделия снижена по акции */
  promo: boolean;
}

/**
 * Цена заявки на сервере: изделия и цены — из каталога, прайс и расчёт — те же, что в конструкторе.
 * Цене от клиента не верим. Габарит принта — больший из присланного конструктором и посчитанного
 * по пикселям файла печати при 300 dpi: занизить его нельзя, файл печати и есть то, что напечатают.
 * `runs` — тиражи принтов по всей заявке (model/printRun.ts).
 * @returns null — изделия нет в каталоге или цвета из разных моделей.
 */
export function priceOrder(
  catalog: Garment[],
  method: PrintMethod,
  requested: RequestedLine[],
  printPx: Partial<Record<Side, { w: number; h: number }>>,
  claimed: SideBounds,
  runs: PrintRuns,
): PricedOrder | null {
  const garment = catalog.find((g) => g.variants.some((v) => v.productId === requested[0]?.productId));
  if (!garment) return null;
  const quantities: Record<string, SizeQuantities> = {};
  for (const l of requested) {
    if (!garment.variants.some((v) => v.productId === l.productId) || quantities[l.productId]) return null;
    quantities[l.productId] = l.sizes;
  }

  const bounds: SideBounds = {};
  for (const [side, px] of Object.entries(printPx) as Array<[Side, { w: number; h: number }]>) {
    const c = claimed[side];
    const cm = (n: number) => (n * 2.54) / PRINT_DPI;
    bounds[side] = { wCm: Math.max(cm(px.w), c?.wCm ?? 0), hCm: Math.max(cm(px.h), c?.hCm ?? 0) };
  }

  const price = calcPrice({ method, bounds, variants: priceVariants(garment, quantities), currentId: null, runs });
  if (!price.qty || !Number.isFinite(price.total)) return null;
  return {
    garmentName: garment.name,
    garmentType: garment.type,
    lines: price.lines.map((l) => ({
      color: l.color, sizes: l.sizes, qty: l.qty, garment: l.garment, garmentFull: l.garmentFull,
      sides: l.sides.map((x) => ({ side: x.side, price: x.price, ...(x.tierFrom > 1 ? { run: x.run } : {}) })), perItem: l.perItem, total: l.total,
    })),
    qty: price.qty,
    total: price.total,
    sides: price.lines[0]?.sides ?? [],
    promo: price.lines.some((l) => l.garment < l.garmentFull),
  };
}

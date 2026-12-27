'use client';
import { useEffect, useMemo, useState } from 'react';
import { fetchCatalog } from '../api/catalog';
import type { LeadTime } from '../config/lead-time';
import { leadTimeFor } from '../model/leadTime';
import { calcPrice, priceVariants, type PriceBreakdown } from '../model/pricing';
import { printRuns, type PrintRuns } from '../model/printRun';
import type { Garment } from '../model/types';
import type { CartDesign } from './types';

type Price = CartDesign['price'];

/** Каталог грузится один раз на страницу; после ошибки следующая попытка начнёт заново. */
let catalogPromise: Promise<Garment[]> | null = null;
const loadCatalog = () => {
  catalogPromise ??= fetchCatalog().catch((error) => {
    catalogPromise = null;
    throw error;
  });
  return catalogPromise;
};

/** Пауза перед повтором после сбоя (мс): растёт вдвое до предела. */
const RETRY_MS = 5_000;
const RETRY_MAX_MS = 60_000;

/** Каталог для пересчёта цен; не загрузился — повторяет сам: с паузой, при возвращении сети и при возврате на вкладку. */
function useCatalog(): Garment[] | null {
  const [catalog, setCatalog] = useState<Garment[] | null>(null);
  useEffect(() => {
    let alive = true;
    let pause = RETRY_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      clearTimeout(timer);
      window.removeEventListener('online', load);
      window.removeEventListener('focus', load);
    };
    function load() {
      clearTimeout(timer);
      loadCatalog().then(
        (garments) => {
          stop();
          if (alive) setCatalog(garments);
        },
        () => {
          if (!alive) return;
          timer = setTimeout(load, pause);
          pause = Math.min(pause * 2, RETRY_MAX_MS);
        },
      );
    }
    window.addEventListener('online', load);
    window.addEventListener('focus', load);
    load();
    return () => {
      alive = false;
      stop();
    };
  }, []);
  return catalog;
}

/**
 * Модель позиции в свежем каталоге. Её id собирается из названия, поэтому после переименования в админке
 * ищем по цветам позиции: productId у товара постоянный.
 */
export const designGarment = (catalog: Garment[], design: CartDesign): Garment | undefined =>
  catalog.find((g) => g.id === design.garment.id)
  ?? catalog.find((g) => design.previews.length > 0 && design.previews.every((p) => g.variants.some((v) => v.productId === p.productId)));

/**
 * Штук по цветам самой позиции (у каждого есть превью). В количестве позиций, добавленных до 25.11, лежат и размеры
 * других моделей — их не считаем; а цвет позиции, пропавший из каталога, считаем: пересчёт без него — неверная цена.
 */
export const designQty = (design: CartDesign, quantities: CartDesign['quantities']): number =>
  [...new Set(design.previews.map((p) => p.productId))].reduce(
    (sum, productId) => sum + Object.values(quantities[productId] ?? {}).reduce((s, n) => s + n, 0),
    0,
  );

/** Тиражи принтов всех позиций корзины: вещи с одинаковым принтом складываются. */
export const cartRuns = (designs: CartDesign[]): PrintRuns[] =>
  printRuns(designs.map((d) => ({ method: d.method, keys: d.printKeys ?? {}, qty: designQty(d, d.quantities) })));

/** Расчёт для корзины: без разбивки по сторонам, но с тиражами, из-за которых печать дешевле. */
export const cartPrice = ({ qty, total, lines }: PriceBreakdown): Price => ({
  qty,
  total,
  lines: lines.map(({ productId, color, hex, sizes, qty, perItem, total }) => ({ productId, color, hex, sizes, qty, perItem, total })),
  runs: (lines[0]?.sides ?? []).filter((x) => x.tierFrom > 1).map(({ side, run }) => ({ side, run })),
});

/**
 * Цена позиции по свежему каталогу той же функцией, что в конструкторе и на сервере.
 * null — модели нет в каталоге или пересчёт потерял штуки (цвета или размера больше нет).
 */
function priceFor(catalog: Garment[], design: CartDesign, runs: PrintRuns): Price | null {
  const garment = designGarment(catalog, design);
  if (!garment) return null;
  const fresh = calcPrice({ method: design.method, bounds: design.bounds, variants: priceVariants(garment, design.quantities), currentId: null, runs });
  if (fresh.qty !== designQty(design, design.quantities)) return null;
  return cartPrice(fresh);
}

/** Цена по свежему каталогу; без каталога или при расхождении — сохранённая на момент добавления. */
export function useDesignPrices(designs: CartDesign[]): Price[] {
  const catalog = useCatalog();
  return useMemo(
    () => {
      const runs = cartRuns(designs);
      return designs.map((design, i) => (catalog && priceFor(catalog, design, runs[i])) || design.price);
    },
    [catalog, designs],
  );
}

/** Срок изготовления всех изделий с принтом вместе; null — таких изделий нет. */
export function useLeadTime(designs: CartDesign[]): LeadTime | null {
  const catalog = useCatalog();
  return useMemo(() => {
    if (!designs.length) return null;
    // Одна вещь с разными принтами — разные позиции корзины, а остаток на складе у них общий.
    const wanted: Record<string, Record<string, number>> = {};
    for (const design of designs) {
      for (const productId of new Set(design.previews.map((p) => p.productId))) {
        const sizes = (wanted[productId] ??= {});
        for (const [size, n] of Object.entries(design.quantities[productId] ?? {})) sizes[size] = (sizes[size] ?? 0) + n;
      }
    }
    const qty = designs.reduce((sum, design) => sum + designQty(design, design.quantities), 0);
    return leadTimeFor(catalog?.flatMap((g) => g.variants) ?? [], wanted, qty);
  }, [catalog, designs]);
}

/**
 * Пересчёт под новое количество (правка в корзине), вместе с остальными позициями: тираж у одинаковых принтов общий.
 * null, пока каталог не загружен: без свежих цен корзина показала бы сохранённую сумму для старого количества —
 * поэтому степперы ждут каталог.
 */
export function useDesignRepricer(designs: CartDesign[]): ((design: CartDesign, quantities: CartDesign['quantities']) => Price | null) | null {
  const catalog = useCatalog();
  return useMemo(() => (catalog ? (design, quantities) => {
    const changed = { ...design, quantities };
    const next = designs.map((d) => (d.id === design.id ? changed : d));
    return priceFor(catalog, changed, cartRuns(next)[next.indexOf(changed)] ?? {});
  } : null), [catalog, designs]);
}

import { sideMethod, type DesignLayer, type PrintMethod, type Side } from './types';
import { visibleLayers } from './visibility';

/** Отпечаток принта по сторонам: у одинаковых картинок он одинаковый. Нет стороны — принт не узнан и считается отдельно. */
export type PrintKeys = Partial<Record<Side, string>>;
/** Сколько вещей с таким же принтом: по сторонам вещи. */
export type PrintRuns = Partial<Record<Side, number>>;

/** Вещь в расчёте тиража. */
export interface RunItem { method: PrintMethod; keys: PrintKeys; qty: number }

/** Что видно на слое. Место, размер и поворот не входят: у разных вещей зоны печати разные, а принт тот же. */
function layerLook(l: DesignLayer, imageId: string): unknown[] {
  const flips = [!!l.flipX, !!l.flipY];
  return l.kind === 'image'
    ? ['image', imageId, l.mask ?? null, l.cropped ? l.crop ?? null : null, ...flips]
    : ['text', l.text, l.fontFamily, l.fill, !!l.bold, !!l.italic, l.strokeWidth ? [l.strokeWidth, l.strokeColor] : null, l.arc || 0, !!l.hollow, l.repeat || 1,
      // У надписи в одну строку выравнивание и межстрочный шаг не видны.
      l.text.includes('\n') || (l.repeat || 1) > 1 ? [l.align, l.lineHeight] : null, ...flips];
}

/**
 * Отпечатки принтов вещи. `imageId` узнаёт картинку по содержимому файла, а не по имени;
 * null — картинку не узнать, тогда у этой стороны отпечатка нет.
 */
export function printKeys(layers: DesignLayer[], imageId: (layer: DesignLayer & { kind: 'image' }) => string | null): PrintKeys {
  const bySide = new Map<Side, Array<string | null>>();
  for (const l of visibleLayers(layers)) {
    const id = l.kind === 'image' ? imageId(l) : '';
    bySide.set(l.side, [...(bySide.get(l.side) ?? []), id === null ? null : JSON.stringify(layerLook(l, id))]);
  }
  return Object.fromEntries([...bySide].flatMap(([side, looks]) =>
    looks.includes(null) ? [] : [[side, looks.sort().join('\n')]]));
}

/**
 * Тираж — все вещи с одинаковым принтом: та же картинка и тот же способ печати. Вещь, цвет и размер могут отличаться.
 * У вещи с несколькими принтами каждый считается по своему тиражу; один принт на двух сторонах вещи — одна вещь.
 * Единственное место с этим правилом: по нему считают конструктор, корзина, оформление и сервер.
 */
export function printRuns(items: RunItem[]): PrintRuns[] {
  const keyed = items.map(({ method, keys, qty }) => ({
    qty,
    sides: (Object.entries(keys) as Array<[Side, string]>).map(([side, key]) => ({ side, key: `${sideMethod(method, side)}\n${key}` })),
  }));
  const totals = new Map<string, number>();
  for (const { qty, sides } of keyed) {
    for (const key of new Set(sides.map((s) => s.key))) totals.set(key, (totals.get(key) ?? 0) + qty);
  }
  return keyed.map(({ sides }) => Object.fromEntries(sides.map(({ side, key }) => [side, totals.get(key)!])));
}

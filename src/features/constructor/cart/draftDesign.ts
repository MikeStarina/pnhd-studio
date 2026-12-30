import { sidesFor } from '../config/print-areas';
import { newDesignId, putAssets } from '../cart/assets';
import { layersPrintKeys } from '../cart/printKeys';
import type { CartDesign } from '../cart/types';
import { cartPrice } from '../cart/useDesignPrice';
import { designBounds } from '../model/bounds';
import type { PriceBreakdown } from '../model/pricing';
import type { DesignLayer, Garment, PrintMethod, SizeQuantities } from '../model/types';
import { sideHasLayers, visibleLayers } from '../model/visibility';

/**
 * Макет → позиция корзины, сразу по нажатию «В корзину». Сохраняются слои и исходники клиента: по ним файлы позиции
 * (превью и файлы печати) собираются в фоне (export/DesignRenderer), даже если страницу перезагрузили.
 */
export async function draftDesign(
  { layers, method, quantities }: { layers: DesignLayer[]; method: PrintMethod; quantities: Record<string, SizeQuantities> },
  garment: Garment, price: PriceBreakdown,
): Promise<CartDesign> {
  const id = newDesignId();
  const key = (name: string) => `${id}/${name}`;
  const modelSides = sidesFor(garment);
  const sides = modelSides.filter((side) => sideHasLayers(layers, side));

  // Исходники клиента — как загружены, без пересжатия; один файл — один раз, даже если слоёв несколько.
  // Сохраняем и скрытые слои: при правке из корзины они нужны. В заказ (originals) идут только напечатанные.
  // Картинки по http (готовые принты) остаются ссылками.
  const kept = layers.filter((l) => modelSides.includes(l.side));
  const printed = new Set(visibleLayers(layers).filter((l) => sides.includes(l.side)).map((l) => l.id));
  const local = new Map<string, { name: string; file: string; printed: boolean }>();
  for (const l of kept) {
    if (l.kind !== 'image' || !/^(data|blob):/.test(l.src)) continue;
    const hit = local.get(l.src);
    if (hit) hit.printed ||= printed.has(l.id);
    else local.set(l.src, { name: l.fileName, file: `original_${local.size}_${l.fileName}`, printed: printed.has(l.id) });
  }
  await putAssets(id, await Promise.all([...local].map(async ([src, { file }]): Promise<[string, Blob]> => [file, await (await fetch(src)).blob()])));

  return {
    id,
    addedAt: Date.now(),
    garment: { id: garment.id, name: garment.name, type: garment.type, shapeId: garment.shapeId },
    method,
    bounds: designBounds(garment, layers),
    // Конструктор хранит количества по всем моделям, которые трогали; в позицию — только по цветам этой
    quantities: Object.fromEntries(Object.entries(quantities).filter(([productId]) => garment.variants.some((v) => v.productId === productId))),
    sides,
    layers: kept.map((l) => (l.kind === 'image' && local.has(l.src) ? { ...l, src: key(local.get(l.src)!.file) } : l)),
    previews: price.lines.flatMap(({ productId, color, hex }, i) =>
      sides.map((side) => ({ productId, color, hex, side, asset: key(`preview_${i}_${side}.png`) }))),
    prints: [],
    files: 'pending',
    originals: [...local.values()].filter((o) => o.printed).map(({ name, file }) => ({ name, asset: key(file) })),
    printKeys: (await layersPrintKeys(layers.filter((l) => sides.includes(l.side)))) ?? undefined,
    price: cartPrice(price),
  };
}

import { FRAME } from '../config/garment-shapes';
import { printAreaFor, sidesFor } from '../config/print-areas';
import { areaAspect } from './crop';
import { fitInOutline } from './outline';
import { START_MAX_CM, startPlace, startTop } from './placement';
import { MAX_PRINT_CM } from './pricing';
import { imageDpi, MIN_DPI } from './quality';
import { coverCrop } from './slot';
import type { CropRect } from './trim';
import { isSleeve, type Garment, type ImageLayer, type PrintArea, type Side } from './types';

/** Готовое место для своего фото: одно нажатие ставит сторону, размер и положение. */
export type PhotoPreset = 'small' | 'large' | 'back';

export const PRESET_LABEL: Record<PhotoPreset, string> = {
  small: 'Маленький на\u00a0груди', large: 'Крупно спереди', back: 'На\u00a0спине',
};

const SMALL_CM = { w: 9, h: 12, fromCenter: 10 };
/** Мельче этого «чёткий размер» не предлагаем: такой принт уже не похож на задуманный. */
const MIN_SHARP_CM = 5;
/** Пропорции (высота к ширине), среди которых ищем самый большой прямоугольник в зоне-контуре. */
const OUTLINE_ASPECTS = [0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4];

type Picture = Pick<ImageLayer, 'naturalWidth' | 'naturalHeight' | 'isVector'>;

/** Ширина, при которой картинка печатается ровно с MIN_DPI, см. */
const sharpCm = (img: Picture) => (img.isVector ? Infinity : (img.naturalWidth / MIN_DPI) * 2.54);

/**
 * Ширина новой картинки в долях зоны: 80% ширины, но не выше 80% высоты зоны и не крупнее, чем позволяет
 * разрешение снимка (MIN_DPI) — чтобы сразу после загрузки не было предупреждения о качестве.
 * Совсем маленькую картинку всё же ставим заметной (четверть зоны): предупреждение тогда честное.
 */
export function startWidth(garment: Garment, side: Side, img: Picture): number {
  const pa = printAreaFor(garment, side);
  const byHeight = (0.8 * areaAspect(garment, { side }) * img.naturalWidth) / img.naturalHeight;
  return Math.min(0.8, START_MAX_CM / pa.widthCm, byHeight, Math.max(0.25, sharpCm(img) / pa.widthCm));
}

/** Места, доступные на открытой стороне: на рукаве и кармане их нет — там фото остаётся на своей стороне. */
export function presetsFor(garment: Garment, side: Side): PhotoPreset[] {
  if (isSleeve(side) || side === 'pocket') return [];
  const front = printAreaFor(garment, 'front');
  const places = front.collar ? front.places ?? [] : null;
  return [
    ...(places?.includes('heart') ? ['small' as const] : []),
    ...(!places || places.includes('chest') ? ['large' as const] : []),
    ...(sidesFor(garment).includes('back') ? ['back' as const] : []),
  ];
}

/** Кадр до «Заполнить зону»: готовые места ставят снимок целиком. */
function unfilled(layer: ImageLayer): Pick<ImageLayer, 'naturalWidth' | 'naturalHeight' | 'crop' | 'beforeFill'> {
  const { naturalWidth, naturalHeight, crop, beforeFill, srcSize } = layer;
  if (beforeFill === undefined || !srcSize) return { naturalWidth, naturalHeight, crop, beforeFill };
  const size = beforeFill ?? { width: srcSize.w, height: srcSize.h };
  return { naturalWidth: size.width, naturalHeight: size.height, crop: beforeFill ?? undefined, beforeFill: undefined };
}

/** Поля слоя для готового места. */
export function presetPatch(garment: Garment, layer: ImageLayer, preset: PhotoPreset): Partial<ImageLayer> & Pick<ImageLayer, 'side' | 'x' | 'y' | 'width'> {
  const view = unfilled(layer);
  const img = { ...view, isVector: layer.isVector };
  const side: Side = preset === 'back' ? 'back' : 'front';
  const pa = printAreaFor(garment, side);
  if (preset !== 'small') {
    return { ...view, side, rotation: 0, ...startPlace(pa, side, { ...img, width: startWidth(garment, side, img) }) };
  }
  const byHeight = (SMALL_CM.h * img.naturalWidth) / img.naturalHeight;
  const width = Math.min(SMALL_CM.w, byHeight, Math.max(MIN_SHARP_CM, sharpCm(img))) / pa.widthCm;
  const center = (pa.collar!.x - pa.x) / pa.width + SMALL_CM.fromCenter / pa.widthCm;
  return { ...view, side, rotation: 0, width, x: Math.min(1 - width, center - width / 2), y: startTop(pa, side) };
}

/** Стоит ли фото сейчас на этом месте (с допуском на округление). */
export function atPreset(garment: Garment, layer: ImageLayer, preset: PhotoPreset): boolean {
  if (layer.beforeFill !== undefined || layer.rotation % 360 || layer.side !== (preset === 'back' ? 'back' : 'front')) return false;
  const to = presetPatch(garment, layer, preset);
  return [layer.x - to.x, layer.y - to.y, layer.width - to.width].every((d) => Math.abs(d) < 0.004);
}

/** Самый большой прямоугольник под фото: x и ширина — в долях ширины зоны, y — в долях её высоты. */
function fillRect(pa: PrintArea, side: Side) {
  const aspect = (pa.height * FRAME.h) / (pa.width * FRAME.w);
  if (pa.outline && pa.outline.length >= 3) {
    const W = 1000;
    const H = W * aspect;
    const outline = pa.outline.map(([x, y]): [number, number] => [x * W, y * H]);
    const best = OUTLINE_ASPECTS.flatMap((a) => {
      const to = fitInOutline({ x: 0, y: 0, width: W, height: W * a }, { w: W, h: H }, outline);
      return to ? [{ x: to.left / W, y: to.top / H, width: to.k, aspect: a }] : [];
    }).sort((a, b) => b.width ** 2 * b.aspect - a.width ** 2 * a.aspect);
    return best[0] ?? null;
  }
  // Прямоугольная зона бывает больше листа печати: лист можно положить и поперёк.
  const y = pa.collar ? startTop(pa, side) : 0;
  const freeCm = pa.widthCm * aspect * (1 - y);
  const wCm = Math.min(pa.widthCm, freeCm <= MAX_PRINT_CM.short ? MAX_PRINT_CM.long : MAX_PRINT_CM.short);
  const hCm = Math.min(freeCm, MAX_PRINT_CM.long);
  const width = wCm / pa.widthCm;
  return { x: (1 - width) / 2, y, width, aspect: hCm / wCm };
}

/** Поля слоя для «Заполнить зону»: снимок обрезается по центру под прямоугольник печати своей стороны. src — размер исходного снимка. */
export function fillPatch(garment: Garment, layer: ImageLayer, src: { w: number; h: number }): Partial<ImageLayer> | null {
  const rect = fillRect(printAreaFor(garment, layer.side), layer.side);
  if (!rect) return null;
  const before = layer.beforeFill !== undefined ? layer.beforeFill : layer.crop ?? null;
  const base: CropRect = before ?? { x: 0, y: 0, width: src.w, height: src.h };
  const cc = coverCrop(base.width, base.height, rect.aspect);
  return {
    crop: { x: base.x + cc.x, y: base.y + cc.y, width: cc.width, height: cc.height },
    naturalWidth: cc.width, naturalHeight: cc.height, srcSize: src, beforeFill: before,
    x: rect.x, y: rect.y, width: rect.width, rotation: 0,
  };
}

/** Поля слоя для «Уменьшить до N × M см»: размер под MIN_DPI вокруг той же середины. null — уменьшать некуда. */
export function sharpenPatch(garment: Garment, layer: ImageLayer): Partial<ImageLayer> | null {
  const pa = printAreaFor(garment, layer.side);
  const cm = sharpCm(layer);
  if (cm < MIN_SHARP_CM || imageDpi(layer, pa.widthCm, layer.isVector) >= MIN_DPI) return null;
  const width = cm / pa.widthCm;
  const ratio = layer.naturalHeight / layer.naturalWidth;
  const a = (layer.rotation * Math.PI) / 180;
  // Половина разницы размеров, повёрнутая вместе со слоем: на столько сдвигается его левый верхний угол.
  const [dx, dy] = [(layer.width - width) / 2, ((layer.width - width) * ratio) / 2];
  return {
    width,
    help: undefined,
    x: layer.x + dx * Math.cos(a) - dy * Math.sin(a),
    y: layer.y + (dx * Math.sin(a) + dy * Math.cos(a)) / areaAspect(garment, layer),
  };
}

import type { CropRect } from '../model/trim';

/** Предел площади холста, px: больше Safari на iPhone не выделяет. */
const MAX_AREA = 16_000_000;
/** Предел стороны копии для экрана, px: мест под фото бывает больше десяти, и каждая копия остаётся в памяти. */
const SCREEN_SIDE = 1024;
/** Сколько строк пикселей обрабатывать за раз: у файла печати все сразу заняли бы ещё 64 МБ. */
const BAND = 256;
/** Яркость → яркость с чуть поднятым контрастом: 60 % мягкого света поверх самого снимка. */
const TONE = Uint8ClampedArray.from({ length: 256 }, (_, v) => {
  const x = v / 255;
  const curve = x <= 0.25 ? ((16 * x - 12) * x + 4) * x : Math.sqrt(x);
  const soft = x <= 0.5 ? x - (1 - 2 * x) * x * (1 - x) : x + (2 * x - 1) * (curve - x);
  return (0.4 * x + 0.6 * soft) * 255;
});
const screenCopies = new WeakMap<HTMLImageElement, { key: string; canvas: HTMLCanvasElement }>();

/** Кадр снимка в размере bw×bh, чёрно-белый. По пикселям, а не через ctx.filter: его Safari не умеет. Прозрачность не меняется. */
function monoCopy(img: HTMLImageElement, src: CropRect, bw: number, bh: number) {
  const canvas = document.createElement('canvas');
  canvas.width = bw;
  canvas.height = bh;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, src.x, src.y, src.width, src.height, 0, 0, bw, bh);
  for (let y = 0; y < bh; y += BAND) {
    const band = c.getImageData(0, y, bw, Math.min(BAND, bh - y));
    const px = band.data;
    for (let i = 0; i < px.length; i += 4) {
      px[i] = px[i + 1] = px[i + 2] = TONE[Math.round(0.3 * px[i]! + 0.59 * px[i + 1]! + 0.11 * px[i + 2]!)]!;
    }
    c.putImageData(band, 0, y);
  }
  return canvas;
}

/**
 * Рисует кадр снимка чёрно-белым в прямоугольнике w×h: paint получает готовую картинку и её кадр.
 * Копия делается под масштаб холста. Для экрана она небольшая и хранится; для снимка (файл печати, превью заказа) —
 * в полном размере печати и сразу освобождается. Вектор растрируется в этом же размере и остаётся резким.
 */
export function drawMono(
  c: CanvasRenderingContext2D, img: HTMLImageElement, src: CropRect, w: number, h: number, isVector: boolean,
  paint: (pic: CanvasImageSource, src: CropRect) => void,
) {
  if (w <= 0 || h <= 0) return;
  // Холст экрана стоит на странице, холст снимка — нет.
  const onScreen = c.canvas.isConnected;
  const t = c.getTransform();
  const need = Math.hypot(t.a, t.b) || 1;
  const k = Math.min(
    // Шаг масштаба вдвое: пока изделие плавно приближают, копия не пересчитывается на каждый кадр.
    onScreen ? 2 ** Math.ceil(Math.log2(need)) : need,
    onScreen ? SCREEN_SIDE / Math.max(w, h) : Math.sqrt(MAX_AREA / (w * h)),
    isVector ? Infinity : src.width / w,
  );
  const [bw, bh] = [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
  const frame = { x: 0, y: 0, width: bw, height: bh };
  if (!onScreen) {
    const canvas = monoCopy(img, src, bw, bh);
    paint(canvas, frame);
    // Safari держит память холста до сборки мусора: разовую копию освобождаем сразу.
    canvas.width = canvas.height = 0;
    return;
  }
  const key = [bw, bh, src.x, src.y, src.width, src.height].join();
  const hit = screenCopies.get(img);
  if (hit?.key === key) return paint(hit.canvas, frame);
  if (hit) hit.canvas.width = hit.canvas.height = 0;
  const canvas = monoCopy(img, src, bw, bh);
  screenCopies.set(img, { key, canvas });
  paint(canvas, frame);
}

/** Предел площади холста, px: больше Safari на iPhone не выделяет. */
const MAX_AREA = 16_000_000;
const cache = new WeakMap<HTMLImageElement, { image: HTMLCanvasElement; scale: number }>();

/**
 * Чёрно-белый снимок с чуть поднятым контрастом. Через режимы наложения, а не ctx.filter: его Safari не умеет.
 * scale — во сколько раз холст меньше снимка: на столько же уменьшается и кадр.
 */
export function monoImage(img: HTMLImageElement) {
  const hit = cache.get(img);
  if (hit) return hit;
  const scale = Math.min(1, Math.sqrt(MAX_AREA / (img.naturalWidth * img.naturalHeight)));
  const image = document.createElement('canvas');
  image.width = Math.round(img.naturalWidth * scale);
  image.height = Math.round(img.naturalHeight * scale);
  const c = image.getContext('2d')!;
  c.drawImage(img, 0, 0, image.width, image.height);
  c.globalCompositeOperation = 'saturation';
  c.fillStyle = '#808080';
  c.fillRect(0, 0, image.width, image.height);
  c.globalCompositeOperation = 'soft-light';
  c.globalAlpha = 0.6;
  c.drawImage(image, 0, 0);
  const made = { image, scale };
  cache.set(img, made);
  return made;
}

let scratch: HTMLCanvasElement | null = null;

/**
 * Контурная надпись без стыков внутри букв. У многих шрифтов буква собрана из наложенных деталей,
 * и обводка по контуру рисует их границы. Поэтому обводим вдвое толще и вырезаем сами буквы:
 * остаётся линия толщиной `line` снаружи. Рисуем на отдельном холсте, чтобы вырезание не задело
 * то, что уже нарисовано под надписью.
 *
 * @param box   рамка надписи в текущих координатах `c`: копируется только она
 * @param paint рисует надпись в переданном контексте обводкой или заливкой
 */
export function drawHollowText(
  c: CanvasRenderingContext2D,
  line: number,
  box: { width: number; height: number },
  paint: (o: CanvasRenderingContext2D, mode: 'stroke' | 'fill') => void,
) {
  scratch ??= document.createElement('canvas');
  const { width, height } = c.canvas;
  // Рамка надписи с запасом на обводку — в пикселях холста.
  const m = c.getTransform();
  const pad = line * 2;
  const corners = [[-pad, -pad], [box.width + pad, -pad], [-pad, box.height + pad], [box.width + pad, box.height + pad]]
    .map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
  const x0 = Math.max(0, Math.floor(Math.min(...corners.map((p) => p[0]))));
  const y0 = Math.max(0, Math.floor(Math.min(...corners.map((p) => p[1]))));
  const x1 = Math.min(width, Math.ceil(Math.max(...corners.map((p) => p[0]))));
  const y1 = Math.min(height, Math.ceil(Math.max(...corners.map((p) => p[1]))));
  if (x1 <= x0 || y1 <= y0) return;

  // Временный холст — в размер рамки надписи, а не всего холста: файл печати бывает в десятки мегапикселей.
  const [w, h] = [x1 - x0, y1 - y0];
  if (scratch.width !== w || scratch.height !== h) [scratch.width, scratch.height] = [w, h];
  const o = scratch.getContext('2d');
  if (!o) return;
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.globalCompositeOperation = 'source-over';
  o.clearRect(0, 0, w, h);
  o.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0);
  o.font = c.font;
  o.textAlign = c.textAlign;
  o.textBaseline = c.textBaseline;
  o.lineJoin = 'round';
  o.strokeStyle = c.strokeStyle;
  o.lineWidth = line * 2;
  paint(o, 'stroke');
  o.globalCompositeOperation = 'destination-out';
  paint(o, 'fill');

  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(scratch, 0, 0, w, h, x0, y0, w, h);
  c.restore();
}

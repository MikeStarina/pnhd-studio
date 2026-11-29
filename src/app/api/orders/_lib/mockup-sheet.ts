import type { Side } from '@/features/constructor/model/types';
import type { OrderFile } from './parse';

const SIDES: Array<[Side, string]> = [
  ['front', 'Перед'], ['back', 'Спина'], ['pocket', 'Карман'], ['sleeve_left', 'Левый рукав'], ['sleeve_right', 'Правый рукав'],
];
/** Клетка одной стороны — в пропорции превью конструктора (1090×1254). */
const TILE_W = 360;
const TILE_H = 414;
const GAP = 24;
const HEAD = 64;
const ROW_TITLE = 40;
const CAPTION = 40;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Превью всех цветов и сторон заявки на одной картинке: строка на цвет, стороны в ряд с подписями.
 * Подписи рисует librsvg шрифтом системы — в образе сервера для этого стоит шрифт с кириллицей (Dockerfile).
 */
export async function mockupSheet(number: string, garment: string, previews: OrderFile[]): Promise<File> {
  const { default: sharp } = await import('sharp');
  const colors = [...new Set(previews.map((p) => p.color ?? ''))];
  const rows = colors.map((color) => ({
    color,
    tiles: SIDES.flatMap(([side, label]) => previews.filter((p) => (p.color ?? '') === color && p.side === side).map((p) => ({ label, file: p.file }))),
  }));
  const cols = Math.max(...rows.map((r) => r.tiles.length));
  const rowH = ROW_TITLE + TILE_H + CAPTION;
  const width = GAP + cols * (TILE_W + GAP);
  const height = HEAD + rows.length * (rowH + GAP);

  const text = (x: number, y: number, size: number, s: string, extra = '') =>
    `<text x="${x}" y="${y}" font-size="${size}" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" ${extra}>${esc(s)}</text>`;
  const labels: string[] = [text(GAP, 42, 26, `${number} · ${garment}`, 'font-weight="bold" fill="#111"')];
  // По одной: раскрытое превью весит ~5 МБ в памяти, а у заявки их может быть до сотни (20 цветов × 5 сторон).
  const tiles: Array<{ input: Buffer; left: number; top: number }> = [];
  for (const [ri, r] of rows.entries()) {
    const top = HEAD + ri * (rowH + GAP);
    if (r.color) labels.push(text(GAP, top + 28, 22, r.color[0].toUpperCase() + r.color.slice(1), 'font-weight="bold" fill="#111"'));
    for (const [ci, t] of r.tiles.entries()) {
      const left = GAP + ci * (TILE_W + GAP);
      labels.push(text(left + TILE_W / 2, top + ROW_TITLE + TILE_H + 28, 20, t.label, 'fill="#444" text-anchor="middle"'));
      const input = await sharp(Buffer.from(await t.file.arrayBuffer()))
        .resize(TILE_W, TILE_H, { fit: 'contain', background: '#ffffff' })
        .flatten({ background: '#ffffff' })
        .toBuffer();
      tiles.push({ input, left, top: top + ROW_TITLE });
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${labels.join('')}</svg>`;
  const jpg = await sharp({ create: { width, height, channels: 3, background: '#ffffff' } })
    .composite([...tiles, { input: Buffer.from(svg), left: 0, top: 0 }])
    .jpeg({ quality: 85 })
    .toBuffer();
  const name = `${number}_maket.jpg`;
  return new File([new Uint8Array(jpg)], name, { type: 'image/jpeg' });
}

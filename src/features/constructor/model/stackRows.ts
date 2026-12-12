import { measureText } from './trim';
import type { TextLayer } from './types';

/** Зазор между связанными строками, доля средней высоты строки. */
const GAP = 0.12;

export type StackRow = Pick<TextLayer, 'text' | 'fontFamily' | 'bold' | 'italic' | 'align' | 'lineHeight' | 'strokeWidth' | 'arc' | 'repeat'>;

/**
 * Связанные строки (отчество в несколько рядов) — столбиком в рамке: один кегль на все, ровные зазоры,
 * ни одна строка не шире рамки. Высота строки — по самим буквам этого шрифта, поэтому строки не наезжают
 * друг на друга ни в каком шрифте. Единицы любые, но одни на всё; centers — середины строк сверху вниз.
 * Шрифт должен быть загружен. null — мерить нечего (пустой текст): раскладку не трогаем.
 */
export function stackRows(rows: StackRow[], box: { top: number; bottom: number; width: number }) {
  const m = rows.map((r) => measureText(r.text, r, 100));
  const widest = Math.max(...m.map((x) => x.width)) / 100;
  const tall = m.reduce((sum, x) => sum + x.height, 0) / 100;
  if (!(widest > 0 && tall > 0)) return null;
  const gap = (GAP * tall) / rows.length;
  const size = Math.min(box.width / widest, (box.bottom - box.top) / (tall + gap * (rows.length - 1)));
  let y = box.top;
  const centers = m.map((x) => {
    const h = (x.height / 100) * size;
    const c = y + h / 2;
    y += h + gap * size;
    return c;
  });
  return { size, centers };
}

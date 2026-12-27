/**
 * Шрифты для текста. Все с кириллицей; файлы лежат в проекте (config/font-files.ts), грузятся по требованию (model/fonts.ts).
 * bold / italic — есть ли у семейства настоящее начертание; без него кнопка в панели неактивна
 * (подделанное браузером начертание в файле печати выглядит иначе, чем задумано).
 */
export type FontGroup = 'simple' | 'display' | 'serif' | 'script';

export interface FontDef {
  family: string;
  group: FontGroup;
  bold: boolean;
  italic: boolean;
}

export const FONT_GROUPS: Array<[FontGroup, string]> = [
  ['simple', 'Простые'], ['display', 'Плакатные'], ['serif', 'С засечками'], ['script', 'Рукописные'],
];

export const FONTS: FontDef[] = [
  { family: 'Roboto', group: 'simple', bold: true, italic: true },
  { family: 'Montserrat', group: 'simple', bold: true, italic: true },
  { family: 'Oswald', group: 'simple', bold: true, italic: false },
  { family: 'Russo One', group: 'display', bold: false, italic: false },
  { family: 'Rubik Mono One', group: 'display', bold: false, italic: false },
  { family: 'Unbounded', group: 'display', bold: true, italic: false },
  { family: 'Sofia Sans Extra Condensed', group: 'display', bold: false, italic: false },
  { family: 'Ruslan Display', group: 'display', bold: false, italic: false },
  { family: 'PT Serif', group: 'serif', bold: true, italic: true },
  { family: 'Playfair Display', group: 'serif', bold: true, italic: true },
  { family: 'Shantell Sans', group: 'script', bold: false, italic: false },
  { family: 'Caveat', group: 'script', bold: true, italic: false },
  { family: 'Lobster', group: 'script', bold: false, italic: false },
  { family: 'Marck Script', group: 'script', bold: false, italic: false },
];

export const DEFAULT_FONT = 'Montserrat';

export const fontDef = (family: string) => FONTS.find((f) => f.family === family);

/** Цвета текста — быстрый выбор; свой цвет задаётся отдельным полем. */
export const TEXT_COLORS = [
  { hex: '#ffffff', name: 'Белый' }, { hex: '#111111', name: 'Чёрный' }, { hex: '#d32f2f', name: 'Красный' },
  { hex: '#ff7a00', name: 'Оранжевый' }, { hex: '#ffd400', name: 'Жёлтый' }, { hex: '#99ff00', name: 'Салатовый' },
  { hex: '#1faa59', name: 'Зелёный' }, { hex: '#00b8d9', name: 'Бирюзовый' }, { hex: '#1f4fd8', name: 'Синий' },
  { hex: '#7a3cff', name: 'Фиолетовый' }, { hex: '#ff4fa3', name: 'Розовый' }, { hex: '#8a8a8a', name: 'Серый' },
];

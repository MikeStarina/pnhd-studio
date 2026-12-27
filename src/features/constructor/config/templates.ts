import { letterBoxes, maskAspect } from '../model/slot';
import { stackRows } from '../model/stackRows';
import { measureText } from '../model/trim';
import type { ImageLayer, ImageMask, TextLayer } from '../model/types';
import { artAspect, artImage, festive, photoPlaceholder, type ArtColors, type ArtId } from './template-art';

/**
 * Готовые принты: композиции из надписей, графики и мест под фото, которые одним нажатием
 * заменяют дизайн текущей стороны.
 *
 * Координаты шаблона — в долях ШИРИНЫ композиции (ширина = 1, высота = height): так взаимное положение
 * элементов не зависит от пропорций зоны печати. В доли зоны их переводит buildTemplate.
 * Шаблоны по макетам с пиксельной сеткой записаны в пикселях и переводятся в доли через px().
 * Цвета в шаблоне не хранятся: элемент помечен тоном, цвет выбирается по ткани.
 */
export type TemplateTone = 'main' | 'accent' | 'dark' | 'white' | 'festive' | 'marker';

/** Наклон элемента вместе с группой: поворот на deg вокруг точки (px, py). */
type Tilt = { deg: number; px: number; py: number };

interface TplText {
  kind: 'text';
  text: string;
  font: string;
  /** Кегль в долях ширины композиции. */
  size: number;
  /** Опорная точка по горизонтали: центр надписи, а при align — её левый или правый край. */
  cx: number;
  cy: number;
  align?: 'left' | 'right';
  /** Предельная ширина: длинная надпись уменьшается, чтобы влезть. */
  fit?: number;
  bold?: boolean;
  italic?: boolean;
  arc?: number;
  lineHeight?: number;
  /** Повтор надписи столбиком. */
  repeat?: number;
  /** Буквы контуром, без заливки. */
  hollow?: boolean;
  /** Строки с одним link правятся вместе: меняешь текст одной — меняются все. */
  link?: string;
  /**
   * Рамка столбика связанных строк по вертикали. Кегль и место каждой строки тогда считаются по буквам
   * шрифта (stackRows): строки заполняют рамку по высоте с ровными зазорами и не шире fit; size и cy не нужны.
   */
  block?: { top: number; bottom: number };
  tone?: TemplateTone;
  tilt?: Tilt;
}
interface TplArt { kind: 'art'; art: ArtId; x: number; y: number; w: number; tilt?: Tilt }
/** Место под фото клиента: aspect — высота в долях ширины. */
/** С маской-словом пропорции окна считаются по буквам, aspect — только ориентир для раскладки. */
interface TplPhoto { kind: 'photo'; x: number; y: number; w: number; aspect: number; mask?: ImageMask; tilt?: Tilt }
/** Слово, в каждой букве которого — своё место под фото (буква — отдельный слой, все вместе — группа принта). */
interface TplLetters { kind: 'letters'; text: string; font: string; bold?: boolean; x: number; y: number; w: number }
type TplItem = TplText | TplArt | TplPhoto | TplLetters;

/** Поводы витрины, как в приложении студии: один шаблон подходит к нескольким. */
export const TEMPLATE_CATEGORIES = ['Новый год', 'Папе', 'Маме', 'Паре', 'Друзьям', 'Питомцы', 'Выпускной', 'Праздник', 'Хобби и работа', 'Команда'] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export interface PrintTemplate {
  id: string;
  title: string;
  categories: TemplateCategory[];
  /** Шаблон для спины: со страницы шаблонов конструктор ставит его на спину. */
  side?: 'back';
  /** Предельная ширина принта на изделии, см: небольшой принт на груди. */
  maxCm?: number;
  /** Вариант общей карточки на странице шаблонов: шаблоны с одним id группы показываются одной карточкой с переключателем. */
  group?: { id: string; title: string; variant: string };
  /** Высота композиции в долях её ширины. */
  height: number;
  /** Габарит самого рисунка в долях ширины композиции, если он заметно меньше рамки: по нему цена на витрине. */
  ink?: { w: number; h: number };
  /** Элементы снизу вверх. */
  items: TplItem[];
}

/** Слой, готовый к добавлению в дизайн: без id и стороны. */
export type BuiltLayer = Omit<TextLayer, 'id' | 'side'> | Omit<ImageLayer, 'id' | 'side'>;

const colors = (light: boolean): ArtColors => ({ ink: light ? '#111111' : '#ffffff', accent: light ? '#2f6b00' : '#99ff00', light });
/** Синий маркер: подписи от руки на детских фото. */
const marker = (c: ArtColors) => (c.light ? '#1f3aa8' : '#b4c4ff');
const fill = (tone: TemplateTone, c: ArtColors) =>
  tone === 'accent' ? c.accent : tone === 'dark' ? '#111111' : tone === 'white' ? '#ffffff'
    : tone === 'festive' ? festive(c) : tone === 'marker' ? marker(c) : c.ink;

/** Толщина линии контурных букв в долях кегля. */
const HOLLOW_LINE = 0.03;

/** Доля высоты зоны, которую может занять композиция, и отступ сверху у высокой зоны (в долях ширины). */
const FILL = 0.9;
const TOP = 0.1;

/** Ширина композиции в долях ширины зоны: вписана в зону целиком и не шире maxWidth. */
export const compositionWidth = (tpl: Pick<PrintTemplate, 'height'>, aspect: number, maxWidth = Infinity) =>
  Math.min(FILL, (aspect * FILL) / tpl.height, maxWidth);

/**
 * Переводит шаблон в слои для зоны печати.
 * aspect — высота зоны в долях её ширины; light — ткань светлая.
 * Композиция вписывается в зону целиком: в низкой зоне (рукав, шоппер) уменьшается и встаёт по центру,
 * в высокой — стоит сверху, на уровне груди.
 * fit — для зоны на всё изделие: предельная ширина и верх композиции (доли ширины и высоты зоны).
 * Ширина надписей меряется шрифтом: шрифты шаблона должны быть уже загружены (templateFonts).
 */
export function buildTemplate(tpl: PrintTemplate, aspect: number, light: boolean, fit?: { maxWidth: number; top: number }): BuiltLayer[] {
  const c = colors(light);
  const s = compositionWidth(tpl, aspect, fit?.maxWidth);
  const x0 = (1 - s) / 2;
  const y0 = fit ? Math.min(fit.top * aspect, aspect - tpl.height * s) : Math.min(TOP, (aspect - tpl.height * s) / 2);
  /** Точка композиции → доли зоны; с наклоном — после поворота вокруг опорной точки. */
  const place = (x: number, y: number, tilt?: Tilt) => {
    let [px, py] = [x, y];
    if (tilt) {
      const a = (tilt.deg * Math.PI) / 180;
      const [dx, dy] = [x - tilt.px, y - tilt.py];
      px = tilt.px + dx * Math.cos(a) - dy * Math.sin(a);
      py = tilt.py + dx * Math.sin(a) + dy * Math.cos(a);
    }
    return { x: x0 + px * s, y: (y0 + py * s) / aspect };
  };

  const styleOf = (it: TplText) => ({
    fontFamily: it.font, bold: !!it.bold, italic: !!it.italic, align: it.align ?? 'center', lineHeight: it.lineHeight ?? 1.1,
    strokeWidth: it.hollow ? HOLLOW_LINE : 0, arc: it.arc ?? 0, ...(it.repeat ? { repeat: it.repeat } : null),
  } as const);
  // Столбики связанных строк: кегль и середины строк — по буквам шрифта.
  const stacked = new Map<TplText, { size: number; cy: number; frame: { w: number; h: number } }>();
  const blocks = tpl.items.filter((it): it is TplText & { block: { top: number; bottom: number } } => it.kind === 'text' && !!it.block);
  for (const link of new Set(blocks.map((it) => it.link))) {
    const rows = blocks.filter((it) => it.link === link);
    const { block } = rows[0];
    const stack = stackRows(rows.map((it) => ({ text: it.text, ...styleOf(it) })), { ...block, width: rows[0].fit ?? 1 });
    if (!stack) continue;
    const { size, centers } = stack;
    const frame = { w: (rows[0].fit ?? 1) / size, h: (block.bottom - block.top) / size };
    rows.forEach((it, i) => stacked.set(it, { size, cy: centers[i], frame }));
  }

  return tpl.items.flatMap((it): BuiltLayer | BuiltLayer[] => {
    if (it.kind === 'letters') return letterSlots(it.text, { fontFamily: it.font, bold: !!it.bold }, place(it.x, it.y).x, place(it.x, it.y).y * aspect, it.w * s, aspect);
    const rotation = it.tilt?.deg ?? 0;
    if (it.kind === 'text') {
      const color = fill(it.tone ?? 'main', c);
      const style = styleOf(it);
      const row = stacked.get(it);
      const t = row ? { ...it, size: row.size, cy: row.cy } : it;
      // Ширина надписи на единицу кегля — для подгонки под fit и для привязки к краю.
      const perSize = t.fit || t.align ? measureText(t.text, style, 100).width / 100 : 0;
      const size = t.fit && perSize * t.size > t.fit ? t.fit / perSize : t.size;
      const half = (perSize * size) / 2;
      const cx = t.align === 'left' ? t.cx + half : t.align === 'right' ? t.cx - half : t.cx;
      return {
        kind: 'text', text: t.text, fill: color, ...style, fontSize: size * s,
        strokeColor: color === '#ffffff' ? '#111111' : '#ffffff', rotation, ...place(cx, t.cy, t.tilt),
        ...(t.hollow ? { hollow: true } : null), ...(t.link ? { link: t.link } : null), ...(row ? { frame: row.frame } : null),
      };
    }
    // У картинки точка (x, y) — левый верхний угол, вокруг него она и поворачивается.
    const pos = place(it.x, it.y, it.tilt);
    if (it.kind === 'art') {
      return { kind: 'image', ...artImage(it.art, c), fileName: 'Графика шаблона.svg', isVector: true, width: it.w * s, rotation, ...pos };
    }
    const slotAspect = it.mask?.kind === 'text' ? maskAspect(it.mask) : it.aspect;
    return {
      kind: 'image', ...photoPlaceholder(slotAspect, !!it.mask), fileName: 'Место под фото', isVector: true, width: it.w * s, rotation, ...pos,
      slot: slotAspect, placeholder: true, ...(it.mask ? { mask: it.mask } : null),
    };
  });
}

/** Шрифты шаблона с текстом, который ими набран: их грузят до buildTemplate. */
export function templateFonts(tpl: PrintTemplate) {
  return tpl.items.flatMap((it) => {
    if (it.kind === 'text' || it.kind === 'letters') return [{ family: it.font, bold: !!it.bold, italic: it.kind === 'text' && !!it.italic, text: it.text }];
    if (it.kind === 'photo' && it.mask?.kind === 'text') return [{ family: it.mask.fontFamily, bold: it.mask.bold, italic: false, text: it.mask.text }];
    return [];
  });
}

/** Перевод элементов из пикселей макета шириной W в доли ширины. */
const px = (W: number, items: TplItem[]): TplItem[] => items.map((it): TplItem => {
  const k = (v: number) => v / W;
  const tilt = 'tilt' in it && it.tilt ? { tilt: { ...it.tilt, px: k(it.tilt.px), py: k(it.tilt.py) } } : null;
  if (it.kind === 'text') {
    return {
      ...it, ...tilt, size: k(it.size), cx: k(it.cx), cy: k(it.cy), ...(it.fit ? { fit: k(it.fit) } : null),
      ...(it.block ? { block: { top: k(it.block.top), bottom: k(it.block.bottom) } } : null),
    };
  }
  return { ...it, ...tilt, x: k(it.x), y: k(it.y), w: k(it.w) };
});

/** Карточка моментального фото: рамка, место под снимок и подпись от руки. Ширина рамки — w. */
const polaroid = (x: number, y: number, w: number, caption: string, deg = 0): TplItem[] => {
  const tilt: Tilt = { deg, px: x + w / 2, py: y + (w * artAspect('polaroid')) / 2 };
  return [
    { kind: 'art', art: 'polaroid', x, y, w, tilt },
    { kind: 'photo', x: x + w * 0.07, y: y + w * 0.07, w: w * 0.86, aspect: 1, tilt },
    { kind: 'text', text: caption, font: 'Caveat', bold: true, size: w * 0.13, cx: x + w / 2, cy: y + w * 1.065, tone: 'dark', tilt },
  ];
};

/** Сетка фото cols × rows: квадратные окна шириной w с просветом gap, первое — в (x, y). */
const grid = (cols: number, rows: number, x: number, y: number, w: number, gap: number): TplItem[] =>
  Array.from({ length: cols * rows }, (_, i): TplItem => ({
    kind: 'photo', x: x + (i % cols) * (w + gap), y: y + Math.floor(i / cols) * (w + gap), w, aspect: 1, mask: { kind: 'shape', shape: 'rounded' },
  }));

/** Круглые фото диаметром d с центрами в точках. */
const circles = (centers: Array<[number, number]>, d: number): TplItem[] =>
  centers.map(([cx, cy]): TplItem => ({ kind: 'photo', x: cx - d / 2, y: cy - d / 2, w: d, aspect: 1, mask: { kind: 'shape', shape: 'circle' } }));

/** n точек, равномерно расставленных по контуру сердца: ширина контура 0.8, верх — top. */
const heartPoints = (n: number, top: number): Array<[number, number]> => {
  const at = (t: number): [number, number] => {
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    return [0.5 + (x / 16) * 0.4, top + ((12 - y) / 16) * 0.4];
  };
  // Параметр t идёт по контуру неравномерно: точки берём через равные отрезки длины.
  const dense = Array.from({ length: 721 }, (_, i) => at((2 * Math.PI * i) / 720));
  const acc = dense.reduce<number[]>((a, p, i) => [...a, i ? a[i - 1]! + Math.hypot(p[0] - dense[i - 1]![0], p[1] - dense[i - 1]![1]) : 0], []);
  const total = acc[acc.length - 1]!;
  return Array.from({ length: n }, (_, k) => dense[acc.findIndex((d) => d >= (total * k) / n)]!);
};

/**
 * Этикетка «Состав» (макет 600 × 820): заголовок, подзаголовок, четыре строки «название — доля»
 * под линейками, предупреждение и штрихкод. rows — «Логика — 40%».
 */
const nutritionLabel = (title: string, subtitle: string, rows: [string, string, string, string], warning: string): TplItem[] => px(600, [
  { kind: 'art', art: 'nutrition', x: 0, y: 0, w: 600 },
  { kind: 'text', text: title, font: 'Russo One', size: 110, cx: 44, cy: 103, align: 'left', fit: 512 },
  { kind: 'text', text: subtitle, font: 'Roboto', size: 26, cx: 44, cy: 187, align: 'left', fit: 512 },
  { kind: 'text', text: 'СОСТАВ', font: 'Montserrat', bold: true, size: 24, cx: 44, cy: 261, align: 'left' },
  ...rows.flatMap((row, i): TplItem[] => {
    const [name = row, value] = row.split(' — ');
    const cy = 325 + i * 56;
    return [
      { kind: 'text', text: name, font: 'Roboto', size: 26, cx: 44, cy, align: 'left', fit: 380 },
      ...(value ? [{ kind: 'text', text: value, font: 'Montserrat', bold: true, size: 26, cx: 556, cy, align: 'right' } as TplItem] : []),
    ];
  }),
  { kind: 'text', text: warning, font: 'Roboto', size: 20, cx: 44, cy: 584, align: 'left', fit: 512, lineHeight: 1.4 },
]);

/** Имя или отчество в несколько строк: верхняя залита, следующие контуром (формат с Pinterest). */
const echoRows = (text: string, rows: number, top: number, bottom: number, width: number, filledLast = false): TplItem[] =>
  Array.from({ length: rows }, (_, i): TplItem => ({
    kind: 'text', text, font: 'Russo One', size: 0, cx: width / 2, cy: 0, fit: width - 40, link: 'echo', block: { top, bottom },
    ...(i === 0 || (filledLast && i === rows - 1) ? null : { hollow: true }),
  }));

/** Парная надпись: сердце, слово в две строки и дата. */
const pairPrint = (text: string): TplItem[] => [
  { kind: 'art', art: 'heart', x: 0.42, y: 0, w: 0.16 },
  { kind: 'text', text, font: 'Russo One', size: 0.17, cx: 0.5, cy: 0.37, lineHeight: 1.05 },
  { kind: 'text', text: 'вместе с 2019 года', font: 'Caveat', bold: true, size: 0.085, cx: 0.5, cy: 0.64, tone: 'accent' },
];

/** Новогодний рисунок и имя прописью под ним: принт на грудь для семейного набора. */
const nameBadge = (id: string, variant: string, art: ArtId, name: string): PrintTemplate => ({
  id, title: `${variant} с именем`, group: { id: 'ny-badge', title: 'Новогодний рисунок с именем', variant }, categories: ['Новый год'], maxCm: 16, height: 0.78, ink: { w: 0.61, h: 0.74 },
  items: [
    { kind: 'art', art, x: 0.24, y: 0, w: 0.52 },
    { kind: 'text', text: name, font: 'Marck Script', size: 0.24, cx: 0.5, cy: 0.64, fit: 1, tone: 'festive' },
  ],
});

/** Детское фото и подпись маркером: строка над фото и крупная строка под ним. */
const kidPhoto = (id: string, variant: string, top: string, bottom: string): PrintTemplate => ({
  id, title: `Детское фото: ${variant.toLowerCase()}`, group: { id: 'kid-photo', title: 'Детское фото с подписью', variant }, categories: ['Друзьям', 'Праздник'], height: 1.08, ink: { w: 0.83, h: 1.05 },
  items: [
    { kind: 'text', text: top, font: 'Caveat', bold: true, size: 0.085, cx: 0.22, cy: 0.12, align: 'left', fit: 0.7, lineHeight: 1.05, tone: 'marker', tilt: { deg: -2, px: 0.5, py: 0.12 } },
    { kind: 'photo', x: 0.1, y: 0.27, w: 0.8, aspect: 0.66, tilt: { deg: 2, px: 0.5, py: 0.53 } },
    { kind: 'text', text: bottom, font: 'Caveat', bold: true, size: 0.12, cx: 0.1, cy: 0.95, align: 'left', fit: 0.8, lineHeight: 1, tone: 'marker', tilt: { deg: -2, px: 0.5, py: 0.95 } },
  ],
});

/** Два детских фото рядом, у каждого своя подпись маркером. */
const kidPhotoPair = (id: string, variant: string, left: string, right: string): PrintTemplate => ({
  id, title: `Два фото: ${variant.toLowerCase()}`, group: { id: 'kid-photo-pair', title: 'Два детских фото с подписями', variant }, categories: ['Друзьям', 'Праздник'], height: 0.86,
  items: ([[0.02, left, -3], [0.54, right, 3]] as const).flatMap(([x, caption, deg]): TplItem[] => {
    const tilt: Tilt = { deg, px: x + 0.22, py: 0.26 };
    return [
      { kind: 'photo', x, y: 0, w: 0.44, aspect: 1.2, tilt },
      { kind: 'text', text: caption, font: 'Caveat', bold: true, size: 0.085, cx: x + 0.22, cy: 0.72, fit: 0.42, lineHeight: 1, tone: 'marker' },
    ];
  }),
});

const pairGroup = (variant: string) => ({ id: 'pair', title: 'Парные надписи', variant });

export const TEMPLATES: PrintTemplate[] = [
  // ─── Новый год семьёй: у каждого рисунок и имя на груди, на спине общая надпись в рамке ───
  nameBadge('ny-gingerbread', 'Пряник', 'gingerbread', 'Мама'),
  nameBadge('ny-deer', 'Олень', 'deer', 'Папа'),
  nameBadge('ny-tree', 'Ёлка', 'tree', 'Маша'),
  nameBadge('ny-mitten', 'Варежка', 'mitten', 'Ваня'),
  {
    id: 'ny-family-back', title: 'Семья, Новый год 2027: на спину', categories: ['Новый год'], side: 'back', height: 0.95,
    items: [
      { kind: 'art', art: 'checker', x: 0, y: 0, w: 1 },
      { kind: 'text', text: 'СЕМЬЯ ИВАНОВЫХ', font: 'Montserrat', bold: true, size: 0.07, cx: 0.5, cy: 0.2, fit: 0.72, tone: 'festive' },
      { kind: 'text', text: 'Новый год', font: 'Lobster', size: 0.16, cx: 0.5, cy: 0.35, fit: 0.72, tone: 'festive' },
      ...(['gingerbread', 'deer', 'tree', 'mitten'] as const).map((art, i): TplItem => ({ kind: 'art', art, x: 0.18 + i * 0.165, y: 0.47, w: 0.15 })),
      { kind: 'art', art: 'snowflake', x: 0.33, y: 0.705, w: 0.05 },
      { kind: 'text', text: '2027', font: 'Montserrat', bold: true, size: 0.08, cx: 0.5, cy: 0.73, tone: 'festive' },
      { kind: 'art', art: 'snowflake', x: 0.62, y: 0.705, w: 0.05 },
    ],
  },

  // ─── Детское фото с подписью ───
  kidPhoto('kid-coffee', 'До кофе', 'ЭТО Я ДО КОФЕ.\nМНОГО ЛЕТ НАЗАД', 'С ТЕХ ПОР НИЧЕГО\nНЕ ИЗМЕНИЛОСЬ'),
  kidPhoto('kid-character', 'Характер', 'ХАРАКТЕР\nСФОРМИРОВАН', 'В ПЕСОЧНИЦЕ.\nПРЕТЕНЗИИ ТУДА'),
  kidPhoto('kid-monday', 'Понедельник', 'ТУТ Я ЕЩЁ\nНЕ ЗНАЮ,', 'ЧТО ТАКОЕ\nПОНЕДЕЛЬНИК'),
  kidPhoto('kid-plan', 'План на день', 'МОЙ ПЛАН\nНА ДЕНЬ:', 'КАША, МУЛЬТИК,\nТИХИЙ ЧАС'),
  kidPhotoPair('kid-nap', 'Тихий час', 'ТИХИЙ ЧАС —\nНАКАЗАНИЕ', 'ТИХИЙ ЧАС —\nМЕЧТА'),
  kidPhotoPair('kid-grow-up', 'Скорее вырасти', 'ХОЧУ СКОРЕЕ\nВЫРАСТИ', 'МОЖНО\nОБРАТНО?'),

  // ─── Фото и буквы ───
  {
    id: 'papa-letters', title: 'Папа из фото', categories: ['Папе'], height: 0.25,
    items: [{ kind: 'letters', text: 'ПАПА', font: 'Unbounded', bold: true, x: 0.02, y: 0, w: 0.96 }],
  },
  {
    id: 'photo-each-letter', title: 'Мама из фото', categories: ['Маме'], height: 0.25,
    items: [{ kind: 'letters', text: 'МАМА', font: 'Unbounded', bold: true, x: 0.02, y: 0, w: 0.96 }],
  },
  {
    // Макет 712 × 994: отчество в три строки, под ним детское фото, слева имя, штрихкод и дата, справа фраза.
    id: 'patronymic-photo', title: 'Отчество с детским фото', categories: ['Папе', 'Маме', 'Выпускной'], height: 994 / 712,
    items: px(712, [
      ...echoRows('СЕРГЕЕВИЧ', 3, 4, 240, 712),
      { kind: 'photo', x: 20, y: 253, w: 672, aspect: 564 / 672 },
      { kind: 'text', text: 'НИКИТА', font: 'Montserrat', bold: true, size: 45, cx: 20, cy: 843, align: 'left', fit: 230 },
      { kind: 'art', art: 'barcode', x: 20, y: 875, w: 210 },
      { kind: 'text', text: 'С 07.11.2003', font: 'Montserrat', bold: true, size: 18, cx: 20, cy: 960, align: 'left', fit: 230 },
      { kind: 'text', text: 'РОЖДЁН\nТВОРИТЬ\nИ МЕЧТАТЬ', font: 'Montserrat', bold: true, size: 28, cx: 692, cy: 896, align: 'right', lineHeight: 1.25 },
    ]),
  },
  {
    id: 'polaroid', title: 'Полароид', categories: ['Паре', 'Друзьям', 'Маме'], height: 1.02,
    items: polaroid(0.1, 0.03, 0.8, 'лучший день', -4),
  },
  {
    id: 'polaroid-duo', title: 'Полароид для двоих', categories: ['Паре', 'Друзьям'], height: 0.6,
    items: [...polaroid(0.02, 0.01, 0.46, 'мы'), ...polaroid(0.52, 0.01, 0.46, 'навсегда')],
  },
  {
    // Макет 600 × 900: обложка, название и сердце, исполнитель, полоса со временем, кнопки.
    id: 'player', title: 'Плеер', categories: ['Паре', 'Маме', 'Папе', 'Друзьям'], height: 1.5,
    items: px(600, [
      { kind: 'photo', x: 40, y: 40, w: 520, aspect: 1, mask: { kind: 'shape', shape: 'rounded' } },
      { kind: 'text', text: 'Наша песня', font: 'Montserrat', bold: true, size: 44, cx: 40, cy: 623, align: 'left', fit: 430 },
      { kind: 'art', art: 'heart', x: 486, y: 594, w: 54 },
      { kind: 'text', text: 'Мама и папа', font: 'Roboto', size: 28, cx: 40, cy: 678, align: 'left', fit: 460 },
      { kind: 'art', art: 'progress', x: 40, y: 722, w: 520 },
      { kind: 'text', text: '1:24', font: 'Roboto', size: 20, cx: 40, cy: 763, align: 'left' },
      { kind: 'text', text: '-2:31', font: 'Roboto', size: 20, cx: 560, cy: 763, align: 'right' },
      { kind: 'art', art: 'controls', x: 148, y: 800, w: 304 },
    ]),
  },
  {
    // Макет 600 × 780: круглое фото, кличка, подпись и лапка.
    id: 'pet', title: 'Питомец', categories: ['Питомцы', 'Друзьям'], height: 780 / 600,
    items: px(600, [
      { kind: 'photo', x: 60, y: 30, w: 480, aspect: 1, mask: { kind: 'shape', shape: 'circle' } },
      { kind: 'text', text: 'БАРСИК', font: 'Russo One', size: 96, cx: 300, cy: 590, fit: 540 },
      { kind: 'text', text: 'Главный в доме', font: 'Roboto', size: 30, cx: 300, cy: 678, fit: 520 },
      { kind: 'art', art: 'paw', x: 270, y: 708, w: 60 },
    ]),
  },
  {
    id: 'photo-letters', title: 'Фото сквозь слово', categories: ['Маме', 'Паре'], height: 0.46,
    items: [
      { kind: 'photo', x: 0.02, y: 0, w: 0.96, aspect: 0.24, mask: { kind: 'text', text: 'МАМА', fontFamily: 'Rubik Mono One', bold: false } },
      { kind: 'text', text: 'самая любимая', font: 'Caveat', bold: true, size: 0.1, cx: 0.5, cy: 0.37, tone: 'accent' },
    ],
  },
  {
    id: 'photo-heart', title: 'Фото с сердцем', categories: ['Паре', 'Маме'], height: 1.1, ink: { w: 0.76, h: 0.97 },
    items: [
      { kind: 'photo', x: 0.12, y: 0, w: 0.76, aspect: 0.82, mask: { kind: 'shape', shape: 'rounded' } },
      { kind: 'text', text: 'люблю тебя', font: 'Caveat', bold: true, size: 0.12, cx: 0.5, cy: 0.74 },
      { kind: 'art', art: 'heart', x: 0.44, y: 0.86, w: 0.12 },
    ],
  },
  {
    id: 'best-dad', title: 'Лучший папа', categories: ['Папе'], height: 1.3,
    items: [
      { kind: 'text', text: 'ЛУЧШИЙ ПАПА', font: 'Russo One', size: 0.1, cx: 0.5, cy: 0.12, arc: 55 },
      { kind: 'photo', x: 0.18, y: 0.24, w: 0.64, aspect: 1.2 },
      { kind: 'text', text: 'на свете с 2015 года', font: 'Caveat', bold: true, size: 0.08, cx: 0.5, cy: 1.12, tone: 'accent' },
    ],
  },
  {
    id: 'polaroid-trio', title: 'Три снимка', categories: ['Друзьям'], height: 0.72,
    items: [...polaroid(0.02, 0.14, 0.4, 'лето', -9), ...polaroid(0.58, 0.14, 0.4, 'мы', 9), ...polaroid(0.3, 0.06, 0.4, 'море', 2)],
  },
  {
    id: 'film', title: 'Фотоплёнка', categories: ['Друзьям', 'Паре'], height: 1.56,
    items: [
      { kind: 'art', art: 'film', x: 0.25, y: 0, w: 0.5 },
      ...[12, 70, 128].map((y): TplItem => ({ kind: 'photo', x: 0.25 + (0.5 * 8) / 60, y: (0.5 * y) / 60, w: (0.5 * 44) / 60, aspect: 46 / 44 })),
    ],
  },
  {
    id: 'photo-strips', title: 'Фото-полосы', categories: ['Друзьям', 'Паре'], height: 1.14, ink: { w: 0.8, h: 1.1 },
    items: [
      { kind: 'photo', x: 0.1, y: 0, w: 0.8, aspect: 1.2, mask: { kind: 'strips', count: 5, gap: 0.035 } },
      { kind: 'text', text: 'лучшие моменты', font: 'Montserrat', bold: true, size: 0.055, cx: 0.5, cy: 1.07 },
    ],
  },
  {
    id: 'poster', title: 'Афиша', categories: ['Друзьям', 'Праздник'], height: 1.42,
    items: [
      { kind: 'photo', x: 0.08, y: 0, w: 0.84, aspect: 1.15 },
      { kind: 'text', text: 'ЛЕГЕНДА', font: 'Unbounded', bold: true, size: 0.125, cx: 0.5, cy: 1.09 },
      { kind: 'art', art: 'rule', x: 0.08, y: 1.19, w: 0.84 },
      { kind: 'text', text: 'ограниченный выпуск, 1 из 1', font: 'Montserrat', size: 0.042, cx: 0.5, cy: 1.26, tone: 'accent' },
      { kind: 'art', art: 'barcode', x: 0.33, y: 1.32, w: 0.34 },
    ],
  },

  // ─── Коллажи ───
  {
    id: 'collage-4', title: 'Коллаж из 4 фото', categories: ['Друзьям', 'Паре'], height: 1.18, ink: { w: 0.9, h: 1.14 },
    items: [
      ...grid(2, 2, 0.05, 0, 0.43, 0.04),
      { kind: 'text', text: 'ЛЕТО 2026', font: 'Russo One', size: 0.1, cx: 0.5, cy: 1.0 },
      { kind: 'text', text: 'лучшая компания', font: 'Caveat', bold: true, size: 0.075, cx: 0.5, cy: 1.11, tone: 'accent' },
    ],
  },
  {
    id: 'collage-9', title: 'Коллаж из 9 фото', categories: ['Друзьям', 'Выпускной', 'Команда'], height: 1.15,
    items: [
      ...grid(3, 3, 0.04, 0, 0.29, 0.025),
      { kind: 'text', text: 'НАША КОМАНДА', font: 'Oswald', bold: true, size: 0.09, cx: 0.5, cy: 1.0 },
      { kind: 'text', text: 'сезон 2026', font: 'Montserrat', size: 0.045, cx: 0.5, cy: 1.1, tone: 'accent' },
    ],
  },
  {
    id: 'collage-heart', title: 'Сердце из фото', categories: ['Паре', 'Маме'], height: 1.02,
    items: [
      ...circles(heartPoints(14, 0.1), 0.15),
      { kind: 'text', text: 'мы', font: 'Caveat', bold: true, size: 0.16, cx: 0.5, cy: 0.42, tone: 'accent' },
      { kind: 'text', text: 'с 2019 года', font: 'Montserrat', bold: true, size: 0.045, cx: 0.5, cy: 0.98 },
    ],
  },
  {
    id: 'collage-circle', title: 'Круг из фото', categories: ['Друзьям', 'Праздник'], height: 1,
    items: [
      { kind: 'photo', x: 0.3, y: 0.3, w: 0.4, aspect: 1, mask: { kind: 'shape', shape: 'circle' } },
      ...circles(Array.from({ length: 8 }, (_, i): [number, number] => [0.5 + 0.39 * Math.sin((i * Math.PI) / 4), 0.5 - 0.39 * Math.cos((i * Math.PI) / 4)]), 0.18),
    ],
  },
  {
    id: 'collage-digits', title: 'Цифры из фото', categories: ['Праздник'], height: 0.72,
    items: [
      { kind: 'letters', text: '30', font: 'Rubik Mono One', x: 0.08, y: 0, w: 0.84 },
      { kind: 'text', text: 'с днём рождения', font: 'Lobster', size: 0.09, cx: 0.5, cy: 0.65, tone: 'accent' },
    ],
  },

  // ─── Этикетки «Состав» ───
  {
    id: 'label', title: 'Выпускник', categories: ['Выпускной'], height: 820 / 600,
    items: nutritionLabel('ВЫПУСКНИК', 'Лимитированная серия 2026', ['Знания — 30%', 'Нервы — 25%', 'Кофе — 25%', 'Удача — 20%'],
      'Хранить вдали от экзаменов.\nГоден до сентября.'),
  },
  {
    id: 'label-coder', title: 'Программист', categories: ['Хобби и работа'], height: 820 / 600,
    items: nutritionLabel('ПРОГРАММИСТ', 'Работает на кофе и дедлайнах', ['Логика — 40%', 'Кофе — 30%', 'Терпение — 20%', 'Магия — 10%'],
      'Не беспокоить во время сборки проекта.'),
  },
  {
    id: 'label-doctor', title: 'Доктор', categories: ['Хобби и работа'], height: 820 / 600,
    items: nutritionLabel('ДОКТОР', 'Лечит словом и делом', ['Знания — 40%', 'Терпение — 30%', 'Кофе — 20%', 'Почерк — 10%'],
      'Принимать по назначению.'),
  },
  {
    id: 'label-runner', title: 'Бегун', categories: ['Хобби и работа'], height: 820 / 600,
    items: nutritionLabel('БЕГУН', 'Километры вместо выходных', ['Выносливость — 40%', 'Упрямство — 30%', 'Кроссовки — 20%', 'Музыка — 10%'],
      'Не останавливать на дистанции.'),
  },
  {
    id: 'label-introvert', title: 'Интроверт', categories: ['Друзьям', 'Хобби и работа'], height: 820 / 600,
    items: nutritionLabel('ИНТРОВЕРТ', 'Заряжается в тишине', ['Мысли — 40%', 'Книги — 30%', 'Плед — 20%', 'Люди — 10%'],
      'Беспокоить только по переписке.'),
  },
  {
    id: 'zodiac', title: 'Знак зодиака', categories: ['Друзьям', 'Хобби и работа'], height: 820 / 600,
    items: nutritionLabel('ЛЕВ', '23 июля — 22 августа', ['Харизма — 40%', 'Уверенность — 30%', 'Щедрость — 20%', 'Драма — 10%'],
      'Требует восхищения ежедневно.'),
  },
  {
    // Макет 600 × 660: фото машины, модель крупно и три строки характеристик под линейками.
    id: 'car', title: 'Автомобильный', categories: ['Хобби и работа', 'Папе'], height: 660 / 600,
    items: px(600, [
      { kind: 'photo', x: 40, y: 20, w: 520, aspect: 0.62, mask: { kind: 'shape', shape: 'rounded' } },
      { kind: 'text', text: 'ВАЗ 2101', font: 'Russo One', size: 90, cx: 40, cy: 410, align: 'left', fit: 520 },
      ...[['Год выпуска', '1978'], ['Пробег', '300 000 км'], ['Любовь', '100%']].flatMap(([name, value], i): TplItem[] => [
        { kind: 'text', text: name!, font: 'Roboto', size: 26, cx: 40, cy: 490 + i * 56, align: 'left' },
        { kind: 'text', text: value!, font: 'Montserrat', bold: true, size: 26, cx: 560, cy: 490 + i * 56, align: 'right' },
        { kind: 'art', art: 'rule', x: 40, y: 516 + i * 56, w: 520 },
      ]),
    ]),
  },

  // ─── Надписи ───
  {
    id: 'patronymic', title: 'Имя эхом', categories: ['Друзьям', 'Папе', 'Маме'], height: 0.95,
    items: px(600, echoRows('СОФИЯ', 5, 10, 560, 600, true)),
  },
  {
    id: 'established', title: 'Год основания', categories: ['Праздник', 'Папе'], height: 0.66,
    items: [
      { kind: 'art', art: 'rule', x: 0.1, y: 0.02, w: 0.8 },
      { kind: 'text', text: 'ОСНОВАНО В', font: 'Oswald', bold: true, size: 0.065, cx: 0.5, cy: 0.12 },
      { kind: 'text', text: '1996', font: 'Playfair Display', bold: true, size: 0.3, cx: 0.5, cy: 0.35, tone: 'accent' },
      { kind: 'text', text: 'САНКТ-ПЕТЕРБУРГ', font: 'Oswald', size: 0.055, cx: 0.5, cy: 0.56 },
      { kind: 'art', art: 'rule', x: 0.1, y: 0.63, w: 0.8 },
    ],
  },
  {
    id: 'with-love', title: 'Сделано с любовью', categories: ['Паре', 'Маме'], height: 0.5, ink: { w: 0.64, h: 0.42 },
    items: [
      { kind: 'text', text: 'сделано\nс любовью', font: 'Marck Script', size: 0.16, cx: 0.5, cy: 0.2, lineHeight: 1 },
      { kind: 'art', art: 'heart', x: 0.44, y: 0.4, w: 0.12 },
    ],
  },
  { id: 'pair-he', title: 'Парные: он', group: pairGroup('Он'), categories: ['Паре'], height: 0.68, items: pairPrint('ОН\nМОЙ') },
  { id: 'pair-she', title: 'Парные: она', group: pairGroup('Она'), categories: ['Паре'], height: 0.68, items: pairPrint('ОНА\nМОЯ') },

  // ─── Команда и праздник ───
  {
    id: 'emblem', title: 'Эмблема', categories: ['Команда'], height: 0.84,
    items: [
      { kind: 'art', art: 'ring', x: 0.08, y: 0, w: 0.84 },
      { kind: 'text', text: 'НАША КОМАНДА', font: 'Oswald', bold: true, size: 0.075, cx: 0.5, cy: 0.155, arc: 78 },
      { kind: 'art', art: 'star', x: 0.43, y: 0.28, w: 0.14 },
      { kind: 'text', text: 'НК', font: 'Unbounded', bold: true, size: 0.15, cx: 0.5, cy: 0.5 },
      { kind: 'text', text: 'С 2026 ГОДА', font: 'Oswald', bold: true, size: 0.06, cx: 0.5, cy: 0.69, arc: -62 },
    ],
  },
  {
    id: 'player-number', title: 'Игрок и номер', categories: ['Команда'], height: 0.86, ink: { w: 0.6, h: 0.83 },
    items: [
      { kind: 'text', text: 'ИВАНОВ', font: 'Oswald', bold: true, size: 0.13, cx: 0.5, cy: 0.1, arc: 40 },
      { kind: 'text', text: '10', font: 'Russo One', size: 0.5, cx: 0.5, cy: 0.47 },
      { kind: 'art', art: 'stripes', x: 0.2, y: 0.78, w: 0.6 },
    ],
  },
  {
    id: 'crew', title: 'Свои люди', categories: ['Команда', 'Друзьям'], height: 0.46,
    items: [
      { kind: 'art', art: 'stripes', x: 0.3, y: 0, w: 0.4 },
      { kind: 'text', text: 'СВОИ ЛЮДИ', font: 'Rubik Mono One', size: 0.105, cx: 0.5, cy: 0.19 },
      { kind: 'text', text: 'команда, сезон 2026', font: 'Montserrat', size: 0.048, cx: 0.5, cy: 0.34, tone: 'accent' },
    ],
  },
  {
    id: 'birthday-number', title: 'Юбилей', categories: ['Праздник'], height: 0.82, ink: { w: 0.72, h: 0.71 },
    items: [
      { kind: 'text', text: 'с днём рождения', font: 'Lobster', size: 0.095, cx: 0.5, cy: 0.07 },
      { kind: 'text', text: '30', font: 'Unbounded', bold: true, size: 0.42, cx: 0.5, cy: 0.39, tone: 'accent' },
      { kind: 'art', art: 'rule', x: 0.2, y: 0.63, w: 0.6 },
      { kind: 'text', text: 'и это только начало', font: 'Montserrat', bold: true, size: 0.05, cx: 0.5, cy: 0.72 },
    ],
  },
  {
    id: 'graduate', title: 'Выпуск', categories: ['Выпускной'], height: 0.7,
    items: [
      { kind: 'art', art: 'star', x: 0.44, y: 0, w: 0.12 },
      { kind: 'text', text: 'ВЫПУСК', font: 'Russo One', size: 0.17, cx: 0.5, cy: 0.25 },
      { kind: 'text', text: '2026', font: 'Russo One', size: 0.17, cx: 0.5, cy: 0.44, tone: 'accent' },
      { kind: 'text', text: '11 «А», мы это сделали', font: 'Caveat', bold: true, size: 0.075, cx: 0.5, cy: 0.62 },
    ],
  },
];

/**
 * Места под фото по буквам слова. x, y — левый верхний угол слова, w — его ширина, всё в долях ШИРИНЫ зоны
 * (y переводится в доли высоты через aspect зоны). Каждая буква — фото с маской из одной буквы.
 */
export function letterSlots(
  text: string, font: { fontFamily: string; bold: boolean }, x: number, y: number, w: number, aspect: number,
): Array<Omit<ImageLayer, 'id' | 'side'>> {
  return letterBoxes(text, font).map((b) => {
    const mask: ImageMask = { kind: 'text', text: b.ch, fontFamily: font.fontFamily, bold: font.bold };
    const slot = maskAspect(mask);
    return {
      kind: 'image', ...photoPlaceholder(slot, true), fileName: 'Место под фото', isVector: true,
      width: w * b.w, rotation: 0, x: x + w * b.x, y: (y + w * b.y) / aspect, slot, placeholder: true, mask,
    };
  });
}

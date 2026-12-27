/**
 * Графика готовых принтов: рамки, плёнка, штрихкод, кнопки плеера и т.п.
 * Каждая картинка — функция от цветов: SVG собирается под цвет ткани в момент применения шаблона
 * и кладётся в слой как data-URL, поэтому отдельных файлов и запросов нет.
 */
export interface ArtColors {
  /** Основной цвет линий: тёмный на светлой ткани, светлый на тёмной. */
  ink: string;
  /** Акцент. */
  accent: string;
  /** Ткань светлая — белым деталям нужен контур. */
  light: boolean;
}

interface ArtDef {
  /** Размер в условных единицах (viewBox). */
  w: number;
  h: number;
  body: (c: ArtColors) => string;
}

/** Ширина растра SVG в пикселях: Safari рисует SVG на canvas в собственном размере, а не в размере вывода. */
const RASTER_W = 2000;

const bars = (x0: number, y: number, h: number, widths: number[], fill: string) => {
  let x = x0;
  let out = '';
  widths.forEach((w, i) => {
    if (i % 2 === 0) out += `<rect x="${x.toFixed(2)}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
    x += w;
  });
  return out;
};

/** Праздничный цвет новогодних рисунков и надписей: красный на светлой ткани, белый на тёмной. */
export const festive = (c: { light: boolean }) => (c.light ? '#c4262e' : '#ffffff');
/** Рисунок линией: контуры без заливки, скруглённые концы. */
const line = (color: string, width: number, paths: string) =>
  `<g fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`;
const dots = (color: string, at: Array<[number, number]>, r: number) =>
  at.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`).join('');

const ART = {
  /** Карточка моментального фото: белое поле, окно под снимок сверху, место под подпись снизу. */
  polaroid: {
    w: 100, h: 120,
    body: (c) => `<rect x="0.5" y="0.5" width="99" height="119" rx="1.5" fill="#ffffff" stroke="${c.light ? '#cfcfcf' : '#ffffff'}" stroke-width="1"/>`
      + '<rect x="7" y="7" width="86" height="86" fill="#e9e9e9"/>',
  },
  /** Кадры фотоплёнки: три окна и перфорация по краям. */
  film: {
    w: 60, h: 186,
    body: (c) => {
      const stroke = c.light ? 'none' : '#6a6a6a';
      let holes = '';
      for (let y = 5; y < 182; y += 8) holes += `<rect x="2" y="${y}" width="3.2" height="4.4" rx="0.8" fill="#f2f2f2"/><rect x="54.8" y="${y}" width="3.2" height="4.4" rx="0.8" fill="#f2f2f2"/>`;
      const windows = [12, 70, 128].map((y) => `<rect x="8" y="${y}" width="44" height="46" fill="#3a3a3a"/>`).join('');
      return `<rect x="0.4" y="0.4" width="59.2" height="185.2" rx="1.5" fill="#161616" stroke="${stroke}" stroke-width="0.8"/>${holes}${windows}`;
    },
  },
  /** Штрихкод. */
  barcode: {
    w: 100, h: 22,
    body: (c) => bars(0, 0, 22, [2, 1, 1, 2, 3, 1, 1, 1, 2, 2, 1, 3, 2, 1, 1, 1, 3, 2, 1, 2, 2, 1, 1, 3, 1, 1, 2, 2, 3, 1, 1, 2, 1, 1, 3, 1, 2, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 1, 1, 2, 3, 1, 2, 1, 1, 2], c.ink),
  },
  /** Полоса прогресса плеера с ползунком на трети. */
  // label и player — графика прежних шаблонов окна «Готовые принты» (templates-legacy.ts).
  label: {
    w: 100, h: 132,
    body: (c) => `<rect x="1" y="1" width="98" height="130" fill="none" stroke="${c.ink}" stroke-width="2"/>`
      + `<path d="M1 30h98M1 96h98" stroke="${c.ink}" stroke-width="1.4"/>`,
  },
  /** Плеер: полоса прогресса и кнопки. */
  player: {
    w: 100, h: 26,
    body: (c) => `<rect x="0" y="2.2" width="100" height="1.6" rx="0.8" fill="${c.ink}" opacity="0.35"/>`
      + `<rect x="0" y="2.2" width="42" height="1.6" rx="0.8" fill="${c.ink}"/><circle cx="42" cy="3" r="2.6" fill="${c.ink}"/>`
      + `<circle cx="50" cy="17" r="8" fill="${c.ink}"/><path d="M47.6 12.8v8.4l7-4.2z" fill="${c.light ? '#ffffff' : '#111111'}"/>`
      + `<path d="M30 12.5v9M32.5 17l7-4.5v9z" fill="${c.ink}" stroke="${c.ink}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`
      + `<path d="M70 12.5v9M67.5 17l-7-4.5v9z" fill="${c.ink}" stroke="${c.ink}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`,
  },
  progress: {
    w: 520, h: 18,
    body: (c) => `<rect y="6" width="520" height="6" rx="3" fill="${c.ink}" opacity="0.22"/><rect y="6" width="200" height="6" rx="3" fill="${c.ink}"/>`
      + `<circle cx="200" cy="9" r="9" fill="${c.ink}"/>`,
  },
  /** Кнопки плеера: назад, пауза, вперёд. */
  controls: {
    w: 304, h: 60,
    body: (c) => `<path d="M48 6L12 30l36 24z" fill="${c.ink}"/><rect y="6" width="8" height="48" rx="2" fill="${c.ink}"/>`
      + `<rect x="130" width="16" height="60" rx="4" fill="${c.ink}"/><rect x="158" width="16" height="60" rx="4" fill="${c.ink}"/>`
      + `<path d="M256 6l36 24-36 24z" fill="${c.ink}"/><rect x="296" y="6" width="8" height="48" rx="2" fill="${c.ink}"/>`,
  },
  /** Этикетка «Состав»: рамка, жирная и тонкая линии под шапкой, линейки четырёх строк и штрихкод в углу. */
  nutrition: {
    w: 600, h: 820,
    body: (c) => {
      const rows = [0, 1, 2, 3].map((i) => `<rect x="44" y="${352 + i * 56}" width="512" height="1.5" fill="${c.ink}" opacity="0.5"/>`).join('');
      return `<path d="M20 20H580V800H20Z" fill="none" stroke="${c.ink}" stroke-width="4"/>`
        + `<rect x="44" y="220" width="512" height="10" fill="${c.ink}"/><rect x="44" y="286" width="512" height="2" fill="${c.ink}"/>${rows}`
        + bars(396, 730, 50, [6, 2, 4, 2, 8, 2, 2, 6, 4, 2, 2, 4, 6, 2, 4, 8, 2, 2, 4, 2, 6, 4, 2, 4, 2, 6, 2, 4].map((w, i) => (i % 2 ? w + 2 : w)), c.ink);
    },
  },
  /** Лапка: подушечка и четыре пальца. */
  paw: {
    w: 60, h: 56,
    body: (c) => `<rect x="12" y="28" width="36" height="28" rx="14" fill="${c.ink}"/>`
      + [[0, 10], [15, 0], [32, 0], [47, 10]].map(([x, y]) => `<rect x="${x}" y="${y}" width="13" height="16" rx="6.5" fill="${c.ink}"/>`).join(''),
  },
  /** Двойное кольцо эмблемы. */
  ring: {
    w: 100, h: 100,
    body: (c) => `<circle cx="50" cy="50" r="48.6" fill="none" stroke="${c.ink}" stroke-width="2"/>`
      + `<circle cx="50" cy="50" r="30" fill="none" stroke="${c.ink}" stroke-width="1"/>`,
  },
  /** Тонкая линия-разделитель. */
  rule: { w: 100, h: 1.6, body: (c) => `<rect width="100" height="1.6" fill="${c.ink}"/>` },
  /** Две полосы акцентом. */
  stripes: {
    w: 100, h: 9,
    body: (c) => `<rect width="100" height="3.4" fill="${c.accent}"/><rect y="5.6" width="100" height="3.4" fill="${c.accent}"/>`,
  },
  star: {
    w: 24, h: 23,
    body: (c) => `<path d="M12 0l3.5 7.6 8.5 1-6.3 5.7 1.7 8.2L12 18.4 4.6 22.5l1.7-8.2L0 8.6l8.5-1z" fill="${c.accent}"/>`,
  },
  heart: {
    w: 24, h: 21,
    body: (c) => `<path d="M12 21C4 15 0 11 0 6.3 0 2.8 2.7 0 6.2 0 8.5 0 10.7 1.2 12 3.2 13.300 1.2 15.5 0 17.8 0 21.3 0 24 2.8 24 6.300c0 4.700-4 8.700-12 14.700z" fill="${c.accent}"/>`,
  },
  // ─── Новый год: рисунки одной линией в праздничный цвет (красный на светлой ткани, белый на тёмной) ───
  /** Пряничный человечек: контур, глазурь, пуговицы. */
  gingerbread: {
    w: 100, h: 100,
    body: (c) => line(festive(c), 3,
      '<path d="M42 30A12 12 0 1 1 58 30L74 38A7 7 0 0 1 72 52L62 50L64 68L72 86A7 7 0 0 1 60 92L50 76L40 92A7 7 0 0 1 28 86L36 68L38 50L28 52A7 7 0 0 1 26 38Z"/>'
      + '<path d="M45 24.5q5 4 10 0M68 41l2 4-2 4M32 41l-2 4 2 4M63 84l3 3 3-3M31 84l3 3 3-3"/>'
      + '<circle cx="50" cy="44" r="2.4"/><circle cx="50" cy="55" r="2.4"/>')
      + dots(festive(c), [[45.5, 18], [54.5, 18]], 2.1),
  },
  /** Олень: мордочка, уши, ветвистые рога, нос. */
  deer: {
    w: 100, h: 100,
    body: (c) => {
      const horn = 'M42 38C36 30 33 22 35 12M37 26C30 25 26 21 24 15M35 18C39 15 41 11 41 7';
      const ear = 'M38 46C30 42 21 43 17 49C24 54 32 54 38 51';
      return line(festive(c), 3,
        `<path d="${horn}"/><path d="${horn}" transform="matrix(-1 0 0 1 100 0)"/>`
        + `<path d="${ear}"/><path d="${ear}" transform="matrix(-1 0 0 1 100 0)"/>`
        + '<path d="M38 42C31 47 31 62 36 74C40 84 45 90 50 90C55 90 60 84 64 74C69 62 69 47 62 42C56 38 44 38 38 42Z"/>'
        + '<path d="M44 85q6 3 12 0"/>')
        + dots(festive(c), [[43.5, 60], [56.5, 60]], 2.3) + dots(festive(c), [[50, 77]], 5.2);
    },
  },
  /** Ёлка: ярусы, звезда, гирлянда и шары. */
  tree: {
    w: 100, h: 100,
    body: (c) => line(festive(c), 3,
      '<path d="M50 16L63 33H57L70 51H63L78 72H22L37 51H30L43 33H37Z"/><path d="M45 72V84H55V72"/>'
      + '<path d="M50 3l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>'
      + '<path d="M40 40q10 6 18-2M34 58q16 8 32-3"/>')
      + dots(festive(c), [[46, 46], [60, 63], [38, 65], [53, 30]], 2.3),
  },
  /** Варежка: вязаная резинка, снежинка, зигзаг. */
  mitten: {
    w: 100, h: 100,
    body: (c) => line(festive(c), 3,
      '<path d="M31 78V40C31 21 42 10 54 10C67 10 75 21 74 37L73 48C77 43 85 43 87 50C89 58 82 67 74 71L72 78Z"/>'
      + '<rect x="27" y="78" width="49" height="15" rx="4"/><path d="M35 81v9M43 81v9M51 81v9M59 81v9M67 81v9"/>'
      + '<path d="M36 66l5-4 5 4 5-4 5 4 5-4 5 4"/>'
      + [0, 60, 120].map((a) => `<path d="M52 28V50M52 31l-3-3M52 31l3-3M52 47l-3 3M52 47l3 3" transform="rotate(${a} 52 39)"/>`).join('')),
  },
  /** Снежинка. */
  snowflake: {
    w: 40, h: 40,
    body: (c) => line(festive(c), 2.6,
      [0, 60, 120].map((a) => `<path d="M20 3V37M20 9l-4.5-4.5M20 9l4.5-4.5M20 31l-4.5 4.5M20 31l4.5 4.5" transform="rotate(${a} 20 20)"/>`).join('')),
  },
  /** Рамка в два ряда шахматных клеток. */
  checker: {
    w: 100, h: 95,
    body: (c) => {
      const cells = Array.from({ length: 20 * 19 }, (_, k) => [k % 20, Math.floor(k / 20)] as const)
        .filter(([i, j]) => (i < 2 || i > 17 || j < 2 || j > 16) && (i + j) % 2 === 0)
        .map(([i, j]) => `<rect x="${i * 5}" y="${j * 5}" width="5" height="5"/>`).join('');
      return `<g fill="${festive(c)}">${cells}</g>`;
    },
  },
} satisfies Record<string, ArtDef>;

export type ArtId = keyof typeof ART;

/** Высота картинки в долях её ширины. */
export const artAspect = (id: ArtId) => ART[id].h / ART[id].w;

const toUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const wrap = (w: number, h: number, body: string) => {
  const pxH = Math.round((RASTER_W * h) / w);
  return {
    src: toUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${RASTER_W}" height="${pxH}" viewBox="0 0 ${w} ${h}">${body}</svg>`),
    naturalWidth: RASTER_W,
    naturalHeight: pxH,
  };
};

/** Готовая картинка под цвета ткани: data-URL и размер растра. */
export function artImage(id: ArtId, c: ArtColors) {
  const a: ArtDef = ART[id];
  return wrap(a.w, a.h, a.body(c));
}

/** Заглушка «место под фото» с заданными пропорциями (высота в долях ширины). */
export function photoPlaceholder(aspect: number, plain = false) {
  const h = 100 * aspect;
  const cy = h / 2;
  // Для фото, обрезанного по буквам или полосам, — ровная заливка: значок сквозь маску выглядел бы обрывками.
  if (plain) return wrap(100, h, `<rect width="100" height="${h}" fill="#c4c4c4"/>`);
  const body = `<rect width="100" height="${h}" fill="#bdbdbd"/>`
    + `<circle cx="38" cy="${cy - 9}" r="5.5" fill="#f4f4f4"/>`
    + `<path d="M22 ${cy + 16}l16-18 9 9 9-13 22 22z" fill="#f4f4f4"/>`
    + `<rect x="2" y="2" width="96" height="${h - 4}" fill="none" stroke="#f4f4f4" stroke-width="1.2" stroke-dasharray="4 3"/>`;
  return wrap(100, h, body);
}

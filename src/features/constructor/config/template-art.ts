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
/** Красная краска новогодних принтов: на тёмной ткани светлее, чтобы читалась. */
const xmas = (c: { light: boolean }) => (c.light ? '#c4262e' : '#ff8a80');
const card = (color: string) => `<rect width="100" height="120" rx="1.5" fill="${color}"/><rect x="7" y="7" width="86" height="86" fill="#e9e9e9"/>`;
/** Первый замкнутый контур рисунка с заливкой, чуть сдвинутый из-под линии — как в печати с приводкой «на глаз». */
const filled = (color: string, paths: string, shift = 3) =>
  `<path d="${paths.match(/d="([^"Z]+Z?)/)![1]}" fill="${color}" transform="translate(${shift} ${shift})"/>`;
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
  /** Та же карточка цветная: для новогодней ёлки из снимков. */
  cardRed: { w: 100, h: 120, body: () => card('#e0262b') },
  cardGreen: { w: 100, h: 120, body: () => card('#1f8a4c') },
  cardGold: { w: 100, h: 120, body: () => card('#ffb800') },
  cardBlue: { w: 100, h: 120, body: () => card('#2f7de1') },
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
    w: 600, h: 720,
    body: (c) => {
      const rows = [0, 1, 2, 3].map((i) => `<rect x="44" y="${352 + i * 56}" width="512" height="1.5" fill="${c.ink}" opacity="0.5"/>`).join('');
      return `<path d="M20 20H580V700H20Z" fill="none" stroke="${c.ink}" stroke-width="4"/>`
        + `<rect x="44" y="220" width="512" height="10" fill="${c.ink}"/><rect x="44" y="286" width="512" height="2" fill="${c.ink}"/>${rows}`
        + bars(396, 626, 50, [6, 2, 4, 2, 8, 2, 2, 6, 4, 2, 2, 4, 6, 2, 4, 8, 2, 2, 4, 2, 6, 4, 2, 4, 2, 6, 2, 4].map((w, i) => (i % 2 ? w + 2 : w)), c.ink);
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
  hairline: { w: 100, h: 0.6, body: (c) => `<rect width="100" height="0.6" fill="${c.ink}"/>` },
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
    body: (c) => filled('#e08a3c', '<path d="M42 30A12 12 0 1 1 58 30L74 38A7 7 0 0 1 72 52L62 50L64 68L72 86A7 7 0 0 1 60 92L50 76L40 92A7 7 0 0 1 28 86L36 68L38 50L28 52A7 7 0 0 1 26 38Z"/>', 0) + line(c.light ? '#3a1d12' : '#ffffff', 3,
      '<path d="M42 30A12 12 0 1 1 58 30L74 38A7 7 0 0 1 72 52L62 50L64 68L72 86A7 7 0 0 1 60 92L50 76L40 92A7 7 0 0 1 28 86L36 68L38 50L28 52A7 7 0 0 1 26 38Z"/>'
      + '<path d="M45 24.5q5 4 10 0M68 41l2 4-2 4M32 41l-2 4 2 4M63 84l3 3 3-3M31 84l3 3 3-3"/>'
      + '<circle cx="50" cy="44" r="2.4"/><circle cx="50" cy="55" r="2.4"/>')
      + dots(c.light ? '#3a1d12' : '#ffffff', [[45.5, 18], [54.5, 18]], 2.1),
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
    body: (c) => filled('#2f9e57', '<path d="M50 16L63 33H57L70 51H63L78 72H22L37 51H30L43 33H37Z"/>', 0) + line(c.light ? '#3a1d12' : '#ffffff', 3,
      '<path d="M50 16L63 33H57L70 51H63L78 72H22L37 51H30L43 33H37Z"/><path d="M45 72V84H55V72"/>'
      + '<path d="M50 3l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>'
      + '<path d="M40 40q10 6 18-2M34 58q16 8 32-3"/>')
      + dots(c.light ? '#3a1d12' : '#ffffff', [[46, 46], [60, 63], [38, 65], [53, 30]], 2.3),
  },
  /** Варежка: вязаная резинка, снежинка, зигзаг. */
  mitten: {
    w: 100, h: 100,
    body: (c) => filled('#e0262b', '<path d="M31 78V40C31 21 42 10 54 10C67 10 75 21 74 37L73 48C77 43 85 43 87 50C89 58 82 67 74 71L72 78Z"/>', 0) + line(c.light ? '#3a1d12' : '#ffffff', 3,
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
  /** Бумажная карточка-подложка под снимок. */
  print: {
    w: 100, h: 100,
    body: (c) => `<rect x="0.4" y="0.4" width="99.2" height="99.2" fill="#f4efe4" stroke="${c.light ? '#d9d2c3' : '#f4efe4'}" stroke-width="0.8"/>`,
  },
  /** Полоска малярного скотча с рваными краями. */
  tape: {
    w: 100, h: 30,
    body: () => '<path d="M2 3 5 7 1 11 4 15 1 19 5 23 2 28 98 27 95 23 99 19 96 15 99 11 95 7 98 2Z" fill="#e3b341" fill-opacity="0.92"/>'
      + '<path d="M14 3V28M31 3V28M52 2V28M73 2V28M88 2V27" stroke="#c9972a" stroke-opacity="0.35" stroke-width="1.6"/>',
  },
  /** Каракули мелком: солнце, звезда, корона, сердце. */
  sun: {
    w: 100, h: 100,
    body: () => line('#e8a317', 5, '<path d="M50 30C38 29 30 39 31 51C32 63 41 70 52 69C63 68 70 60 69 49C68 38 61 30 48 31"/>'
      + '<path d="M50 5 49 19M80 16 72 27M95 47 81 49M85 79 74 71M54 95 52 81M21 84 29 73M5 55 19 53M16 21 27 30"/>'),
  },
  scribbleStar: { w: 100, h: 100, body: () => line('#e8a317', 5, '<path d="M22 90 48 9 74 91 7 38 94 35 20 92"/>') },
  crown: { w: 100, h: 74, body: () => line('#e8a317', 5, '<path d="M10 66 5 20 29 43 48 6 68 42 95 17 89 67C62 62 36 62 10 66M12 55C38 51 62 51 90 56"/>') },
  scribbleHeart: { w: 100, h: 92, body: () => line('#d11f2d', 6, '<path d="M50 86C28 68 6 50 8 28C10 8 36 4 49 27C60 3 90 5 92 27C94 50 70 68 48 88M24 34C30 42 40 54 50 64M34 24C42 36 52 46 60 54M66 22C66 30 70 36 76 40"/>') },
  /** Полый контур звезды-искры для новогодних принтов. */
  spark: { w: 60, h: 100, body: (c) => `<path d="M30 0C31.500 36 35 45 60 50C35 55 31.500 64 30 100C28.500 64 25 55 0 50C25 45 28.500 36 30 0Z" fill="${c.light ? '#ffb800' : '#ffd23f'}"/>` },
  /** Бант-верхушка для ёлки из снимков. */
  bow: {
    w: 100, h: 74,
    body: () => line('#e0262b', 5, '<path d="M48 26C34 4 8 2 7 18C6 36 32 36 48 28C62 38 92 36 93 17C93 1 66 4 52 26"/><path d="M45 24C42 30 45 35 51 34C57 33 58 26 53 23C50 21 46 21 45 24"/><path d="M45 34C40 48 32 60 20 69M54 34C58 48 68 60 79 67"/><path d="M20 14C28 16 36 20 42 25M80 13C72 15 64 20 58 25"/>'),
  },
  /** Лист новогодних рисунков двумя красками: место под надпись — посередине. */
  xmasSheet: {
    w: 200, h: 236,
    body: (c) => {
      const red = c.light ? '#d1202a' : '#ff8a80';
      const green = c.light ? '#17733c' : '#a9dcb6';
      // Заливки под рисунки по порядку листа; снежинки рисуются после и своих заливок не имеют.
      const fills = ['#ffd23f', '#ff9aa8', '#ffffff', '#f2a65a', '#7fd08f', '#ff9aa8', '#8fd0ff', '#ffd23f', '#ff9aa8', '#f2a65a', '#ff9aa8', '#8fd0ff'];
      let n = 0;
      const at = (x: number, y: number, k: number, deg: number, body: string) => `<g transform="translate(${x} ${y}) rotate(${deg}) scale(${k}) translate(-50 -50)">${body}</g>`;
      const art = (color: string, x: number, y: number, k: number, deg: number, paths: string, points = '') =>
        at(x, y, k, deg, (c.light ? filled(fills[n++ % fills.length]!, paths) : '') + line(color, 3.6, paths) + (points ? `<g fill="${color}">${points}</g>` : ''));
      const dot = (x: number, y: number, r = 2.6) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
      const flake = (x: number, y: number, k: number, color: string) => at(x, y, k, 8, line(color, 3.4,
        [0, 60, 120].map((a) => `<path d="M50 8V92M50 24 38 13M50 24 62 13M50 76 38 87M50 76 62 87" transform="rotate(${a} 50 50)"/>`).join('')));
      const star = (x: number, y: number, k: number, color: string) => at(x, y, k, 0, `<path d="M50 4C53 40 60 47 96 50C60 53 53 60 50 96C47 60 40 53 4 50C40 47 47 40 50 4Z" fill="${color}"/>`);
      return [
        // колокольчики
        art(red, 27, 28, 0.44, -10, '<path d="M14 66C24 56 22 34 34 27C46 21 58 28 60 42C61 54 64 60 74 64C56 74 32 75 14 66ZM36 26C34 18 44 14 47 24M14 66C24 62 62 58 74 64"/><path d="M52 14C40 4 22 6 26 14C30 20 44 20 52 14C62 22 82 18 80 9C76 2 60 6 52 14ZM50 18 40 33M55 18 68 32"/>', dot(44, 77, 5)),
        // сани
        art(green, 78, 26, 0.46, 0, '<path d="M8 30C18 24 24 32 22 42C21 50 28 54 40 52C54 50 66 48 70 30C78 28 86 32 88 40C84 60 74 70 52 70H34C20 70 12 58 12 44C12 38 10 34 8 30Z"/><path d="M4 86H78C90 86 96 78 92 70M30 70 26 86M62 70 66 86M16 48C30 60 60 60 80 46"/>', dot(36, 61, 2) + dot(50, 62, 2) + dot(64, 58, 2)),
        // снеговик
        art(red, 125, 28, 0.5, 4, '<path d="M50 48C34 48 24 58 25 71C26 86 38 93 51 93C66 93 76 84 75 70C74 58 65 48 50 48ZM36 47C28 38 32 24 48 23C64 22 71 36 64 47M34 26C46 22 56 22 66 25M39 24 41 6 60 7 61 23M32 48C44 54 56 54 68 47M60 51 66 66 73 62M25 62 8 48M12 51 8 58M75 62 92 50M90 51 93 58"/><path d="M50 35 60 38 50 39"/>', dot(43, 32, 2) + dot(56, 32, 2) + dot(50, 64) + dot(50, 74) + dot(50, 84)),
        // пряник
        art(green, 173, 30, 0.46, 8, '<path d="M38 30C32 16 40 5 51 6C63 7 68 18 61 30C74 28 90 26 92 36C93 46 78 47 66 48C68 62 80 74 78 86C74 95 62 92 57 82C54 76 51 70 49 70C46 70 44 76 41 83C36 93 23 94 21 85C20 74 32 62 34 48C22 47 8 45 9 35C11 26 26 29 38 30ZM44 24C48 28 53 28 57 23M80 30 82 44M19 30 17 43M26 78 38 84M61 84 73 77"/>', dot(46, 17, 2) + dot(55, 17, 2) + dot(50, 40) + dot(50, 51)),
        // ёлка
        art(green, 24, 88, 0.56, -4, '<path d="M50 14C46 24 38 32 30 38C35 40 39 39 42 38C36 50 28 58 18 64C25 67 32 66 37 64C30 74 20 82 10 86C36 92 64 92 90 85C80 80 70 73 64 63C70 65 76 65 82 62C72 56 64 48 58 37C62 38 66 38 70 36C62 30 54 24 50 14ZM44 89 43 98H58L57 89M36 48C44 54 56 53 63 46M26 74C42 82 60 80 74 70"/><path d="M50 14 44 8M50 14 56 7M50 14V3"/>', dot(48, 34) + dot(40, 62) + dot(60, 60) + dot(52, 74)),
        // чулок
        art(red, 178, 88, 0.5, 8, '<path d="M30 10C44 7 60 7 72 10L70 28C56 31 44 31 31 28ZM33 29C35 42 34 52 28 60C18 70 6 74 9 86C13 98 32 96 44 88C58 78 68 68 69 50L69 28M9 80C18 78 26 84 28 94M42 90C38 80 46 70 58 74"/><path d="M50 40C46 36 41 40 43 45C45 49 50 52 50 52C50 52 56 48 57 44C58 39 53 36 50 40Z"/>'),
        // варежки
        art(red, 25, 148, 0.48, -8, '<path d="M30 74 27 40C27 20 38 10 52 11C67 12 74 24 73 40L72 48C78 42 88 44 88 53C87 64 78 70 70 74ZM28 75C42 72 58 72 72 75L72 92C58 95 42 95 28 92ZM40 76V92M50 75V93M60 76V92M34 58 41 51 48 58 55 51 62 58"/>', dot(50, 34, 3) + dot(42, 28, 2) + dot(58, 28, 2) + dot(42, 41, 2) + dot(58, 41, 2)),
        // подарок
        art(green, 177, 148, 0.5, 5, '<path d="M14 44C38 41 62 41 86 44L84 90C60 94 38 94 16 90ZM9 30C36 26 64 26 91 30L90 45C62 42 36 42 10 45ZM42 28 43 92M57 28 57 92M50 27C38 6 18 4 19 16C20 26 38 28 50 27C62 28 82 24 81 13C79 3 60 8 50 27Z"/>'),
        // леденец
        art(red, 28, 205, 0.48, -14, '<path d="M66 94 66 38C66 26 58 20 50 20C41 20 35 27 35 37C34 45 20 45 20 36C20 16 34 5 50 5C68 5 81 18 81 37L80 94C76 97 70 97 66 94ZM66 80 80 70M66 62 81 52M65 34 80 26M54 20 62 7M37 28 27 17"/>'),
        // домик
        art(green, 75, 206, 0.52, 0, '<path d="M8 48C24 36 38 22 50 8C62 22 78 36 93 48C90 56 84 54 80 50C76 58 70 56 66 50C62 58 56 57 52 50C46 58 40 56 36 50C30 58 24 56 21 50C16 56 10 55 8 48ZM17 56 18 92H83L83 56M42 92 42 72C44 62 57 62 59 72L59 92M25 66H35V77H25ZM66 66H76V77H66ZM68 18 68 8 78 8 78 28"/>', dot(50, 30, 4) + dot(54, 80, 1.8)),
        // шапка
        art(red, 125, 206, 0.52, -6, '<path d="M18 68C18 40 34 18 56 17C72 17 82 30 88 46C82 42 76 40 70 40C74 50 78 58 80 67M12 70C34 62 64 62 86 68C94 74 92 86 84 88C62 82 36 83 16 90C6 86 5 75 12 70Z"/><path d="M88 46C80 48 80 60 89 61C98 61 99 48 88 46Z"/>'),
        // кружка
        art(green, 173, 206, 0.5, 6, '<path d="M16 38C36 34 56 34 74 38L70 84C54 92 36 92 21 84ZM74 48C92 42 96 68 71 72M16 38C20 28 30 32 32 27C36 18 48 20 50 27C56 20 70 26 74 38M34 14C30 8 38 6 34 0M52 14C48 8 56 6 52 0"/><path d="M45 56C40 51 34 56 37 62C39 67 45 71 45 71C45 71 52 67 53 61C54 55 48 52 45 56Z"/>'),
        flake(52, 58, 0.17, red), flake(150, 60, 0.17, green), flake(100, 232, 0.13, red), flake(52, 178, 0.15, green), flake(150, 176, 0.17, red),
        star(101, 54, 0.12, green), star(51, 22, 0.1, red), star(150, 14, 0.1, red), star(100, 10, 0.12, green), star(52, 124, 0.1, red), star(148, 122, 0.1, green),
        star(101, 184, 0.12, red), star(150, 226, 0.1, green), star(50, 230, 0.1, red),
      ].join('');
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

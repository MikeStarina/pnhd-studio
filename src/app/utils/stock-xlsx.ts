import type { CellValue, Worksheet } from "exceljs";
import { IProduct, IStockRow } from "@/app/utils/types";
import { MAX_STOCK_ROWS } from "@/app/utils/stock-csv";
import {
  buildProductName,
  isStandardColor,
  parseProductName,
  PRODUCT_TYPE_LABELS,
} from "@/app/utils/product-standard";
import { normalizeColorKey } from "@/app/utils/product-colors";

/**
 * Остатки в Excel — «шахматка»: строка на товар, размеры в столбцах.
 * Скрытый столбец A держит slug, строка шапки отмечена в нём словом «slug»: по ним файл и читается обратно.
 * Детские размеры (по возрасту) — на отдельном листе со своими столбцами.
 * Перед размерами — сведения о товаре. Тип, цвет, артикул и порядок загрузка читает и сверяет с карточкой
 * по slug; столбцы находит по шапке, поэтому читаются и файлы, скачанные до появления новых столбцов.
 */
const SLUG_COL = 1;
const HEADER = ["slug", "Товар", "Тип", "Цвет", "Артикул", "Код 1С", "Порядок"];
const INFO_LABELS = new Set(HEADER.slice(1));
const INFO_FIELDS: Record<string, ProductInfoField> = { Тип: "type", Цвет: "color", Артикул: "internal_id", Порядок: "order" };
const FIRST_SIZE_COL = HEADER.length + 1;
const ARTICLE_COL = HEADER.indexOf("Артикул") + 1;
const TOTAL = "Всего";

const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL", "4XL", "5XL", "ONE SIZE"];
const SIZE_ALIASES: Record<string, string> = { "2XL": "XXL", "3XL": "XXXL", XXXXL: "4XL" };

const BLOCKS: [type: string, title: string][] = [
  ["tshirt", "Футболки"],
  ["longsleeve", "Лонгсливы"],
  ["sweatshirt", "Свитшоты"],
  ["hoodie", "Худи"],
  ["totebag", "Шопперы"],
];
const OTHER_BLOCK = "Другое";

const COLOR = {
  ink: "FF1A1A1A",
  muted: "FF6B6B6B",
  header: "FFE9E9E9",
  block: "FFF4F4F4",
  absent: "FFD9D9D9",
  border: "FFBFBFBF",
  zero: "FFF8D7DA",
  zeroInk: "FF8A1C24",
  low: "FFFFF1C2",
  white: "FFFFFFFF",
};

/** «2Xl» и «XXL» — один столбец: ключ сравнения размеров без регистра и с синонимами. */
export const sizeKey = (name: string) => {
  const upper = name.trim().replace(/\s+/g, " ").toUpperCase();
  return SIZE_ALIASES[upper] ?? upper;
};

const rawKey = (name: string) => name.trim().replace(/\s+/g, " ").toUpperCase();

/**
 * Размеры товара по столбцам. Если у товара есть и «XXL», и «2XL», второй получает свой столбец
 * с исходным именем: иначе клетка показывала бы один размер, а загрузка писала бы в другой.
 */
const sizeColumns = (sizes: IProduct["sizes"] | undefined) => {
  const columns = new Map<string, IProduct["sizes"][number]>();
  (sizes ?? []).forEach((s) => {
    const key = sizeKey(s.name);
    columns.set(columns.has(key) ? rawKey(s.name) : key, s);
  });
  return columns;
};

/** Ключ столбца по его заголовку: «2XL» в шапке бывает только у отдельного столбца размера-синонима. */
const headerKey = (label: string) => (rawKey(label) in SIZE_ALIASES ? rawKey(label) : sizeKey(label));

const isKidsSize = (name: string) => /\d\s*(лет|года?|мес)/i.test(name);

const compareSizes = (a: string, b: string) => {
  const rankA = SIZE_ORDER.indexOf(sizeKey(a));
  const rankB = SIZE_ORDER.indexOf(sizeKey(b));
  if (rankA >= 0 || rankB >= 0) return (rankA < 0 ? 99 : rankA) - (rankB < 0 ? 99 : rankB);
  const numA = Number(a.match(/\d+/)?.[0] ?? Infinity);
  const numB = Number(b.match(/\d+/)?.[0] ?? Infinity);
  return numA !== numB ? numA - numB : a.localeCompare(b, "ru");
};

const moscow = (date: Date, withTime: boolean) =>
  date.toLocaleString("ru-RU", {
    timeZone: "Europe/Moscow",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });

export const stockFileName = (now: Date) => `Остатки ${moscow(now, false)}.xlsx`;

const columnLetter = (col: number) => {
  let rest = col;
  let letters = "";
  while (rest > 0) {
    letters = String.fromCharCode(65 + ((rest - 1) % 26)) + letters;
    rest = Math.floor((rest - 1) / 26);
  }
  return letters;
};

const fill = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } });
const thin = { style: "thin" as const, color: { argb: COLOR.border } };
const box = { top: thin, left: thin, bottom: thin, right: thin };

const fillStockSheet = (sheet: Worksheet, products: IProduct[], title: string) => {
  const labels = new Map<string, string>();
  products
    .flatMap((p) => [...sizeColumns(p.sizes)])
    .forEach(([key, s]) => {
      if (!labels.has(key)) labels.set(key, SIZE_ORDER.includes(key) ? key : s.name.trim());
    });
  const sizes = [...labels].sort(([, a], [, b]) => compareSizes(a, b));
  const totalCol = FIRST_SIZE_COL + sizes.length;
  const lastSize = columnLetter(totalCol - 1);
  const wideHeaders = sizes.some(([, label]) => label.length > 8);

  sheet.columns = [
    { width: 4, hidden: true },
    { width: 36 },
    { width: 11 },
    { width: 14 },
    { width: 11 },
    { width: 14 },
    { width: 9 },
    ...sizes.map(() => ({ width: wideHeaders ? 12 : 8 })),
    { width: 9 },
  ];
  sheet.views = [{ state: "frozen", xSplit: FIRST_SIZE_COL - 1, ySplit: 3 }];
  sheet.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "3:3" };

  sheet.getCell("B1").value = title;
  sheet.getCell("B1").font = { bold: true, size: 14, color: { argb: COLOR.ink } };
  sheet.getCell("B2").value =
    "Меняй только белые клетки с цифрами. Серая клетка — у товара нет такого размера. Подробнее — на листе «Как пользоваться».";
  sheet.getCell("B2").font = { color: { argb: COLOR.muted } };

  const header = sheet.getRow(3);
  header.values = [...HEADER, ...sizes.map(([, label]) => label), TOTAL];
  header.height = wideHeaders ? 32 : 20;
  header.eachCell((cell, col) => {
    cell.font = { bold: true, color: { argb: COLOR.ink } };
    cell.fill = fill(COLOR.header);
    cell.border = box;
    cell.alignment = {
      vertical: "middle",
      horizontal: col >= FIRST_SIZE_COL ? "center" : "left",
      wrapText: true,
    };
  });

  const byBlock = new Map<string, IProduct[]>();
  products.forEach((p) => {
    const block = BLOCKS.find(([type]) => type === p.type)?.[1] ?? OTHER_BLOCK;
    byBlock.set(block, [...(byBlock.get(block) ?? []), p]);
  });
  const blockOrder = [...BLOCKS.map(([, block]) => block), OTHER_BLOCK];

  blockOrder
    .filter((block) => byBlock.has(block))
    .forEach((block) => {
      const titleRow = sheet.addRow([null, block]);
      for (let col = 2; col <= totalCol; col += 1) titleRow.getCell(col).fill = fill(COLOR.block);
      titleRow.getCell(2).font = { bold: true, color: { argb: COLOR.ink } };

      byBlock
        .get(block)!
        .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "ru"))
        .forEach((p) => {
          const own = sizeColumns(p.sizes);
          const row = sheet.addRow([
            p.slug,
            p.name || null,
            PRODUCT_TYPE_LABELS[p.type] ?? (p.type || null),
            p.color || null,
            p.internal_id || null,
            p.oneCCode || null,
            p.order ?? 0,
          ]);
          sizes.forEach(([key], index) => {
            const cell = row.getCell(FIRST_SIZE_COL + index);
            cell.border = box;
            cell.alignment = { horizontal: "center" };
            if (!own.has(key)) {
              cell.fill = fill(COLOR.absent);
              return;
            }
            const qty = own.get(key)?.qty;
            cell.value = typeof qty === "number" ? qty : null;
            // Предпросмотр macOS и часть программ не показывают условное форматирование — цвет на момент выгрузки
            // задаём заливкой, а условное форматирование ниже перекрашивает клетку после правки.
            if (qty === 0) {
              cell.fill = fill(COLOR.zero);
              cell.font = { color: { argb: COLOR.zeroInk } };
            } else if (typeof qty === "number" && qty > 0 && qty <= 3) cell.fill = fill(COLOR.low);
            cell.dataValidation = {
              type: "whole",
              operator: "greaterThanOrEqual",
              formulae: [0],
              allowBlank: true,
              showErrorMessage: true,
              errorTitle: "Остаток",
              error: "Остаток — целое число от 0.",
            };
          });
          const total = row.getCell(totalCol);
          const sum = (p.sizes ?? []).reduce((acc, s) => acc + (typeof s.qty === "number" ? s.qty : 0), 0);
          // Без столбцов размеров диапазон суммы вывернулся бы в саму клетку «Всего».
          total.value =
            sizes.length > 0
              ? { formula: `SUM(${columnLetter(FIRST_SIZE_COL)}${row.number}:${lastSize}${row.number})`, result: sum }
              : sum;
          total.font = { bold: true };
          total.alignment = { horizontal: "center" };
          total.border = box;
          for (let col = 2; col < FIRST_SIZE_COL; col += 1) {
            row.getCell(col).border = box;
            row.getCell(col).font = { color: { argb: col === 2 ? COLOR.ink : COLOR.muted } };
          }
          // Текст, а не число: иначе Excel превратит вписанный артикул «0019» в 19.
          row.getCell(ARTICLE_COL).numFmt = "@";
        });
    });

  if (sizes.length === 0 || sheet.rowCount < 4) return;
  const first = `${columnLetter(FIRST_SIZE_COL)}4`;
  sheet.addConditionalFormatting({
    ref: `${first}:${lastSize}${sheet.rowCount}`,
    rules: [
      {
        type: "expression",
        priority: 1,
        formulae: [`AND(ISNUMBER(${first}),${first}=0)`],
        style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb: COLOR.zero } }, font: { color: { argb: COLOR.zeroInk } } },
      },
      {
        type: "expression",
        priority: 2,
        formulae: [`AND(ISNUMBER(${first}),${first}>0,${first}<=3)`],
        style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb: COLOR.low } } },
      },
      {
        type: "expression",
        priority: 3,
        formulae: [`AND(ISNUMBER(${first}),${first}>3)`],
        style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb: COLOR.white } }, font: { color: { argb: COLOR.ink } } },
      },
    ],
  });
};

const HOW_TO = [
  "Как обновить остатки",
  "",
  "1. Впиши новые цифры в белые клетки: это остаток в штуках.",
  "2. Серая клетка — у товара нет такого размера. Новый размер добавь в карточке товара в админке, потом скачай файл заново.",
  "3. Пустая белая клетка остаток не меняет. Чтобы размер закончился, впиши 0.",
  "4. Тип, цвет, артикул и порядок тоже можно поменять в файле. Пустая клетка их не меняет. Название пересчитается само, если его не правили вручную. Код 1С и название файл не загружает: их меняют в карточке товара. Новые товары заводят в админке.",
  "5. Сохрани файл как .xlsx и загрузи: Админка → Товары → «Загрузить остатки». Сначала покажем, что изменится, потом нажмёшь «Применить».",
  "",
  "Цвета",
  "Красная клетка — размер закончился (0).",
  "Жёлтая клетка — осталось 3 штуки и меньше.",
  "«Всего» считается само.",
];

/** Книга Excel с остатками: «Остатки», «Детские» (если есть детские размеры) и «Как пользоваться». */
export const stockWorkbook = async (products: IProduct[], now: Date): Promise<ArrayBuffer> => {
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  book.creator = "studio.pnhd.ru";
  book.created = now;

  const kids = products.filter((p) => (p.sizes ?? []).some((s) => isKidsSize(s.name)));
  const adults = products.filter((p) => !kids.includes(p));
  const stamp = moscow(now, true);
  if (adults.length > 0 || kids.length === 0) fillStockSheet(book.addWorksheet("Остатки"), adults, `Остатки на ${stamp}`);
  if (kids.length > 0) fillStockSheet(book.addWorksheet("Детские"), kids, `Детские остатки на ${stamp}`);

  const help = book.addWorksheet("Как пользоваться");
  help.columns = [{ width: 110 }];
  HOW_TO.forEach((line) => {
    const row = help.addRow([line]);
    row.getCell(1).alignment = { wrapText: true, vertical: "top" };
    if (line === HOW_TO[0] || line === "Цвета") row.getCell(1).font = { bold: true, size: line === HOW_TO[0] ? 14 : 11 };
  });
  help.getCell("A10").fill = fill(COLOR.zero);
  help.getCell("A11").fill = fill(COLOR.low);

  return book.xlsx.writeBuffer();
};

const cellText = (value: CellValue): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return value.trim();
  if (value instanceof Date) return value.toISOString();
  // Формула без сохранённого результата — не пустая клетка: иначе остаток молча не обновился бы.
  if (typeof value === "object" && ("formula" in value || "sharedFormula" in value)) {
    return value.result === undefined || value.result === null ? "формула" : cellText(value.result as CellValue);
  }
  if (typeof value === "object" && "richText" in value) return value.richText.map((part) => part.text).join("").trim();
  if (typeof value === "object" && "text" in value) return String(value.text).trim();
  return String(value);
};

const startsWith = (buffer: ArrayBuffer, signature: number[]) => {
  const head = new Uint8Array(buffer.slice(0, signature.length));
  return signature.every((byte, index) => head[index] === byte);
};

/** .xlsx — zip-архив. */
export const isXlsx = (buffer: ArrayBuffer) => startsWith(buffer, [0x50, 0x4b]);
/** Старый двоичный .xls: его не читаем, просим пересохранить. */
export const isOldExcel = (buffer: ArrayBuffer) => startsWith(buffer, [0xd0, 0xcf, 0x11, 0xe0]);

// Пределы валидатора API: длиннее — запрос отклоняется целиком, без указания клетки.
const MAX_QTY_LENGTH = 30;
const MAX_SIZE_LENGTH = 50;

export type ProductInfoField = "type" | "color" | "internal_id" | "order" | "name";

/** Правка карточки из файла: from и to — для показа, value уходит в PATCH. */
export type ProductInfoChange = {
  id: string;
  slug: string;
  name: string;
  field: ProductInfoField;
  label: string;
  from: string;
  to: string;
  value: string | number;
};

export type ProductInfoError = { where: string; slug: string; message: string };

/** where — место остатка в файле для таблицы ошибок; у CSV его нет, там номер строки. */
export type StockFileResult =
  | {
      ok: true;
      rows: IStockRow[];
      where?: Map<number, string>;
      info?: ProductInfoChange[];
      infoErrors?: ProductInfoError[];
    }
  | { ok: false; message: string };

const typeKey = (text: string) =>
  Object.entries(PRODUCT_TYPE_LABELS).find(
    ([key, label]) => key === text || label.toLowerCase() === text.toLowerCase(),
  )?.[0];

/**
 * Сверяет сведения строки с карточкой. Пустая клетка — без изменений. Название пересобирается так же,
 * как в карточке: только если оно совпадает с собранным из типа, модели и цвета (его не правили вручную).
 */
const productInfo = (
  product: IProduct,
  cells: { label: string; field: ProductInfoField; text: string; where: string }[],
): { changes: ProductInfoChange[]; errors: ProductInfoError[] } => {
  const base = { id: product._id, slug: product.slug, name: product.name || product.slug };
  const changes: ProductInfoChange[] = [];
  const errors: ProductInfoError[] = [];
  const next = { type: product.type ?? "", color: product.color ?? "" };

  cells
    .filter(({ text }) => text !== "")
    .forEach(({ label, field, text, where }) => {
      if (field === "type") {
        const key = typeKey(text);
        if (!key) return errors.push({ where, slug: product.slug, message: `Такого типа нет: «${text}»` });
        if (key === product.type) return;
        next.type = key;
        const from = PRODUCT_TYPE_LABELS[product.type] ?? product.type ?? "";
        return changes.push({ ...base, field, label, from, to: PRODUCT_TYPE_LABELS[key], value: key });
      }
      if (field === "color") {
        if (normalizeColorKey(text) === normalizeColorKey(product.color)) return;
        const color = isStandardColor(text) ? normalizeColorKey(text) : text;
        next.color = color;
        return changes.push({ ...base, field, label, from: product.color ?? "", to: color, value: color });
      }
      if (field === "order") {
        const order = Number(text.replace(",", "."));
        if (!Number.isInteger(order)) return errors.push({ where, slug: product.slug, message: "Порядок — целое число" });
        if (order === (product.order ?? 0)) return;
        return changes.push({ ...base, field, label, from: String(product.order ?? 0), to: String(order), value: order });
      }
      if (text === (product.internal_id ?? "")) return;
      changes.push({ ...base, field, label, from: product.internal_id ?? "", to: text, value: text });
    });

  const parts = parseProductName(product.name ?? "", product.type ?? "");
  const autoName =
    parts.model.trim() !== "" &&
    product.name === buildProductName({ ...parts, type: product.type ?? "", color: product.color ?? "" });
  const name = buildProductName({ ...parts, ...next });
  if (autoName && name !== product.name) {
    changes.push({ ...base, field: "name", label: "Название", from: product.name, to: name, value: name });
  }
  return { changes, errors };
};

/**
 * Читает шахматку: на каждом листе — строки ниже шапки со slug в скрытом столбце.
 * Пустая клетка остаток не меняет. Размер из столбца сопоставляется с размером товара теми же sizeColumns,
 * что и при выгрузке: столбец «XXL» находит размер, записанный у товара как «2Xl».
 */
export const parseStockXlsx = async (buffer: ArrayBuffer, products: IProduct[]): Promise<StockFileResult> => {
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  try {
    await book.xlsx.load(buffer);
  } catch {
    return { ok: false, message: "Не получилось открыть файл. Сохрани его в Excel как .xlsx и загрузи снова." };
  }
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const rows: IStockRow[] = [];
  const where = new Map<number, string>();
  const info: ProductInfoChange[] = [];
  const infoErrors: ProductInfoError[] = [];
  let sheetsFound = 0;

  book.worksheets.forEach((sheet) => {
    let sizes: { col: number; label: string }[] | undefined;
    let fields: { col: number; label: string; field: ProductInfoField }[] = [];
    sheet.eachRow((row) => {
      const slug = cellText(row.getCell(SLUG_COL).value);
      if (slug === "slug") {
        sheetsFound += 1;
        sizes = [];
        fields = [];
        let col = SLUG_COL + 1;
        for (; col <= row.cellCount && INFO_LABELS.has(cellText(row.getCell(col).value)); col += 1) {
          const label = cellText(row.getCell(col).value);
          if (label in INFO_FIELDS) fields.push({ col, label, field: INFO_FIELDS[label] });
        }
        for (; col <= row.cellCount; col += 1) {
          const label = cellText(row.getCell(col).value);
          if (!label || label === TOTAL) break;
          sizes.push({ col, label });
        }
        return;
      }
      if (!sizes || !slug) return;
      const product = bySlug.get(slug);
      if (product) {
        const found = productInfo(
          product,
          fields.map(({ col, label, field }) => ({
            label,
            field,
            text: cellText(row.getCell(col).value),
            where: `${sheet.name}, строка ${row.number}, ${label}`,
          })),
        );
        info.push(...found.changes);
        infoErrors.push(...found.errors);
      }
      const own = sizeColumns(product?.sizes);
      sizes.forEach(({ col, label }) => {
        const qty = cellText(row.getCell(col).value).replace(/\s/g, "").slice(0, MAX_QTY_LENGTH);
        if (qty === "") return;
        const id = rows.length + 1;
        rows.push({
          row: id,
          slug,
          size: (own.get(headerKey(label))?.name ?? label).slice(0, MAX_SIZE_LENGTH),
          qty,
        });
        where.set(id, `${sheet.name}, строка ${row.number}, ${label}`);
      });
    });
  });

  if (sheetsFound === 0) {
    return {
      ok: false,
      message: "В файле нет листа с остатками. Скачай остатки заново и меняй только цифры в белых клетках.",
    };
  }
  if (rows.length === 0 && info.length === 0 && infoErrors.length === 0) return { ok: false, message: "В файле нет ни одного остатка." };
  if (rows.length > MAX_STOCK_ROWS) {
    return { ok: false, message: `В файле больше ${MAX_STOCK_ROWS} остатков. Раздели его на несколько частей.` };
  }
  return { ok: true, rows, where, info, infoErrors };
};

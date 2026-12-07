import { IStockRow } from "@/app/utils/types";

export const MAX_STOCK_ROWS = 5000;

const COLUMN_NAMES = {
  slug: ["slug"],
  size: ["размер", "size"],
  qty: ["остаток", "qty", "количество"],
} as const;

/** Excel на русской Windows сохраняет CSV в windows-1251, остальные — в UTF-8. */
const decode = (buffer: ArrayBuffer) => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1251").decode(buffer);
  }
};

const detectDelimiter = (text: string) => {
  const firstLine = text.split(/\r\n|\n|\r/, 1)[0] ?? "";
  const [best] = [";", ",", "\t"]
    .map((char) => ({ char, count: firstLine.split(char).length - 1 }))
    .sort((a, b) => b.count - a.count);
  return best.count > 0 ? best.char : ";";
};

const parseRecords = (text: string, delimiter: string) => {
  const records: string[][] = [];
  let record: string[] = [];
  let cell = "";
  let quoted = false;

  const endCell = () => {
    record.push(cell);
    cell = "";
  };
  const endRecord = () => {
    endCell();
    records.push(record);
    record = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) endCell();
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      endRecord();
    } else cell += char;
  }
  if (cell !== "" || record.length > 0) endRecord();
  return records;
};

const findColumn = (header: string[], names: readonly string[]) =>
  header.findIndex((title) => names.includes(title.trim().toLowerCase()));

export type StockCsvResult =
  | { ok: true; rows: IStockRow[] }
  | { ok: false; message: string };

/** Разбирает CSV остатков: берёт столбцы «slug», «Размер» и «Остаток», остальные игнорирует. */
export const parseStockCsv = (buffer: ArrayBuffer): StockCsvResult => {
  const text = decode(buffer).replace(/^﻿/, "");
  const records = parseRecords(text, detectDelimiter(text));
  if (records.length === 0) return { ok: false, message: "Файл пустой." };

  const [header, ...body] = records;
  const slugAt = findColumn(header, COLUMN_NAMES.slug);
  const sizeAt = findColumn(header, COLUMN_NAMES.size);
  const qtyAt = findColumn(header, COLUMN_NAMES.qty);
  const missing = [
    slugAt < 0 && "slug",
    sizeAt < 0 && "Размер",
    qtyAt < 0 && "Остаток",
  ].filter(Boolean);
  if (missing.length > 0) {
    return {
      ok: false,
      message: `В\u00a0файле нет столбцов: ${missing.join(", ")}. Скачай остатки заново кнопкой «Скачать остатки» и\u00a0меняй в\u00a0файле только цифры.`,
    };
  }

  const rows = body.flatMap((cells, index) =>
    cells.every((cell) => cell.trim() === "")
      ? []
      : [
          {
            row: index + 2,
            slug: (cells[slugAt] ?? "").trim(),
            size: (cells[sizeAt] ?? "").trim(),
            qty: (cells[qtyAt] ?? "").replace(/\s/g, ""),
          },
        ]
  );
  if (rows.length === 0) return { ok: false, message: "В\u00a0файле нет строк с\u00a0остатками." };
  if (rows.length > MAX_STOCK_ROWS) {
    return {
      ok: false,
      message: `В\u00a0файле больше ${MAX_STOCK_ROWS}\u00a0строк. Раздели его на\u00a0несколько частей.`,
    };
  }
  return { ok: true, rows };
};

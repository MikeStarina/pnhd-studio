import { normalizeColorKey, resolveColorHex } from "@/app/utils/product-colors";

/** Стандарт каталога: «Тип МОДЕЛЬ цвет состав», например «Футболка REGULAR розовая 92/8». */

export const PRODUCT_TYPE_LABELS: Record<string, string> = {
  tshirt: "Футболка",
  longsleeve: "Лонгслив",
  sweatshirt: "Свитшот",
  hoodie: "Худи",
  totebag: "Шоппер",
  cap: "Кепка",
  // Аксессуары коллабов: не для печати в конструкторе, продаются готовыми
  mug: "Кружка",
  keychain: "Брелок",
  scarf: "Платок",
};

const FEMININE_TYPES = new Set(["tshirt", "cap", "mug"]);

/** Справочник цветов: строчными, в мужском роде, «ё» как «е». */
export const STANDARD_COLORS = [
  "белый",
  "черный",
  "серый",
  "темно-серый",
  "графитовый",
  "бежевый",
  "бордовый",
  "молочный",
  "розовый",
  "красный",
  "желтый",
  "васильковый",
  "голубой",
  "хаки",
  "синий",
  "зеленый",
  "оранжевый",
  "фиолетовый",
  "коричневый",
];

/** Буквенная шкала; детские размеры («3-4 года 92-98 см») вводятся текстом. */
export const STANDARD_SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL", "ONE SIZE"];

const COMPOSITION = /^\d+\/\d+$/;

export const isStandardColor = (color?: string): boolean =>
  STANDARD_COLORS.includes(normalizeColorKey(color));

/** Цвет в роде изделия: «белый» → «белая» для футболки и кепки. */
export const colorForType = (color: string, type: string): string => {
  const key = normalizeColorKey(color);
  if (!FEMININE_TYPES.has(type)) return key;
  return /(ый|ой)$/.test(key) ? `${key.slice(0, -2)}ая` : key;
};

export const buildProductName = (parts: {
  type: string;
  model: string;
  color: string;
  composition?: string;
}): string =>
  [
    PRODUCT_TYPE_LABELS[parts.type] ?? "",
    parts.model.trim().toUpperCase(),
    parts.color.trim() ? colorForType(parts.color, parts.type) : "",
    parts.composition?.trim() ?? "",
  ]
    .filter(Boolean)
    .join(" ");

/** Достаёт модель и состав из названия, чтобы показать их в отдельных полях. */
export const parseProductName = (
  name: string,
  type: string
): { model: string; composition: string } => {
  const tokens = name.trim().split(/\s+/).filter(Boolean);
  if (tokens[0]?.toLowerCase() === PRODUCT_TYPE_LABELS[type]?.toLowerCase()) tokens.shift();
  // Состав ищем в любом месте: в старых названиях он бывает и перед цветом («Худи REGULAR 70/30 белый»)
  const compositionIndex = tokens.findIndex((token) => COMPOSITION.test(token));
  const composition = compositionIndex === -1 ? "" : tokens.splice(compositionIndex, 1)[0];
  const colorIndex = tokens.findLastIndex((token) => resolveColorHex(token) !== null);
  if (colorIndex !== -1) tokens.splice(colorIndex, 1);
  return { model: tokens.join(" ").toUpperCase(), composition };
};

/** Мягкая проверка названия: возвращает подсказку или null; сохранение не блокирует. */
export const checkProductName = (name: string, type: string, color: string): string | null => {
  if (!name.trim()) return null;
  const { model, composition } = parseProductName(name, type);
  const normalized = name.trim().replace(/\s+/g, " ");
  if (model && normalized === buildProductName({ type, model, color, composition })) return null;
  const example = buildProductName({
    type,
    model: model || "REGULAR",
    color: color || "белый",
    composition,
  });
  return `Название не по стандарту. Ожидается вид «${example}»`;
};

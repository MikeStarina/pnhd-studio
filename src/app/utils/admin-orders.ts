import { IAdminOrderItem, IAdminOrderPrint } from "@/app/utils/types";

const NBSP = " ";

/** Сумма в рублях: «12 500 ₽» с неразрывными пробелами. */
export const formatRub = (value: number): string =>
  `${Math.round(value).toLocaleString("ru-RU").replace(/\s/g, NBSP)}${NBSP}₽`;

const DATE_TIME = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** «06.12.2026, 14:05» по Москве. */
export const formatDateTime = (iso: string): string => DATE_TIME.format(new Date(iso));

const DAY_MONTH = new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Moscow", day: "numeric", month: "short" });
const YEAR = new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Moscow", year: "numeric" });
const TIME = new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Moscow", hour: "2-digit", minute: "2-digit" });

/** Дата для строки списка, в одну строку: «6 дек, 14:05» по Москве; год — только если он не текущий. */
export const formatDateShort = (iso: string, now: Date = new Date()): string => {
  const date = new Date(iso);
  const dayMonth = DAY_MONTH.format(date).replace(".", "");
  const year = YEAR.format(date);
  const day = year === YEAR.format(now) ? dayMonth : `${dayMonth} ${year}`;
  return `${day},${NBSP}${TIME.format(date)}`.replace(/ /g, NBSP);
};

/**
 * Имя и ник в Telegram. Оформление заказа дописывает ник в имя через « · », пока бэкенд не хранит его отдельно
 * (checkoutOrderObjectCreateFunc); в админке показываем их раздельно.
 */
export const splitOwnerName = (ownerName: string): { name: string; nick?: string } => {
  const [name, nick] = ownerName.split(" · ");
  return nick?.startsWith("@") ? { name, nick } : { name: ownerName };
};

/** Сумма заявки по расчёту сайта: со скидкой, если она была. */
export const orderSum = (order: { total_price: number; discounted_price?: number | null }): number =>
  order.discounted_price ?? order.total_price;

/** Цифры номера; российский номер через 8 или без кода страны (10 цифр) приводим к виду с 7. */
const phoneDigits = (phone: string): string => {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 10 ? `7${digits}` : digits.replace(/^8(?=\d{10}$)/, "7");
};

/** «+7 (916) 123-45-67» из 11 цифр; другой вид номера показываем как есть. */
export const formatPhone = (phone: string): string => {
  const digits = phoneDigits(phone);
  if (digits.length !== 11) return phone;
  return `+${digits[0]}${NBSP}(${digits.slice(1, 4)})${NBSP}${digits.slice(4, 7)}-${digits.slice(7, 9)}-${digits.slice(9)}`;
};

/** Телефон в заявке хранится без «+»: набираем его с «+». */
export const phoneHref = (phone: string): string => `tel:+${phoneDigits(phone)}`;

/** «24 x 30 см.» (так пишет конструктор) в сантиметры; не разобрали — null. */
export const parsePrintSize = (size: string): { widthCm: number; heightCm: number } | null => {
  const match = /(\d+(?:[.,]\d+)?)\s*[xXхХ×]\s*(\d+(?:[.,]\d+)?)/.exec(size);
  if (!match) return null;
  const widthCm = Number(match[1].replace(",", "."));
  const heightCm = Number(match[2].replace(",", "."));
  return widthCm > 0 && heightCm > 0 ? { widthCm, heightCm } : null;
};

const CM_PER_INCH = 2.54;

/** Разрешение файла при печати: пиксели картинки на дюймы ширины печати. */
export const printDpi = (widthPx: number, widthCm: number): number =>
  Math.round(widthPx / (widthCm / CM_PER_INCH));

export type TDpiLevel = "low" | "medium" | "ok";

export const DPI_LOW = 150;
export const DPI_OK = 200;

export const dpiLevel = (dpi: number): TDpiLevel =>
  dpi < DPI_LOW ? "low" : dpi < DPI_OK ? "medium" : "ok";

const PLACES = [
  { key: "front_print", label: "Грудь" },
  { key: "back_print", label: "Спина" },
  { key: "lsleeve_print", label: "Левый рукав" },
  { key: "rsleeve_print", label: "Правый рукав" },
] as const;

/** Место нанесения: заявка хранит его только в полях front_print и т. п., у самих файлов его нет. */
export const printPlace = (item: IAdminOrderItem, print: IAdminOrderPrint): string | null =>
  PLACES.find(({ key }) => item[key] && item[key] === print.file)?.label ?? null;

/** Заказанные размеры: «S × 2, M × 1». */
export const orderedSizes = (item: IAdminOrderItem): string =>
  (item.qty ?? [])
    .filter((size) => (size.userQty ?? 0) > 0)
    .map((size) => `${size.name}${NBSP}×${NBSP}${size.userQty}`)
    .join(", ");

export const SOURCE_LABEL = { cart: "Корзина", constructor: "Конструктор" } as const;

const SIDE_LABEL: Record<string, string> = {
  front: "Грудь",
  back: "Спина",
  pocket: "Карман",
  sleeve_left: "Левый рукав",
  sleeve_right: "Правый рукав",
};

export const sideLabel = (side: string): string => SIDE_LABEL[side] ?? side;

const DAY = new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", year: "numeric" });

/** «06.12.2026» по Москве. */
export const formatDay = (iso: string): string => DAY.format(new Date(iso));

/** Адрес файла из заказа присылает клиент: ссылкой и картинкой он становится, только если это http или https. */
export const fileUrl = (url: string): string | null => (/^https?:\/\//i.test(url) ? url : null);

/** Размер файла: «1,2 МБ». */
export const formatBytes = (bytes: number): string =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")}${NBSP}МБ`
    : `${Math.max(1, Math.round(bytes / 1024))}${NBSP}КБ`;

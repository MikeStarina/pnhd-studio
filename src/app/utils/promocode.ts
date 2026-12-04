import { IPromocode } from "@/app/utils/types";

export type TPromocodeStatus = "active" | "off" | "expired";

const DAY_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Moscow",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Календарный день по Москве, `ГГГГ-ММ-ДД`. */
export const toMoscowDay = (iso: string): string => DAY_FORMAT.format(new Date(iso));

/** Конец выбранного дня по Москве: промокод действует весь этот день. */
export const endOfMoscowDay = (day: string): string => `${day}T23:59:59.999+03:00`;

export const formatDay = (iso: string): string => {
  const [year, month, day] = toMoscowDay(iso).split("-");
  return `${day}.${month}.${year}`;
};

/** Конец дня сравниваем по Москве, даже если бэкенд хранит начало дня. */
export const getPromocodeStatus = (item: IPromocode): TPromocodeStatus => {
  const expired =
    item.expiresAt !== null &&
    toMoscowDay(new Date().toISOString()) > toMoscowDay(item.expiresAt);
  if (expired) return "expired";
  return item.isActive ? "active" : "off";
};

export const ratioToPercent = (ratio: number): number => Math.round((1 - ratio) * 100);

export const percentToRatio = (percent: number): number =>
  Math.round(100 - percent) / 100;

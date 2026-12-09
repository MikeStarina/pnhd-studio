export type PromoBarKind = "collab" | "text";

/** Настройка полосы над шапкой и карточки коллаба на главной (админка → «Полоса сайта») */
export type PromoBarSetting = {
  kind: PromoBarKind;
  collabSlug: string;
  badge: string;
  textLong: string;
  textShort: string;
  link: string;
  showHomeCard: boolean;
  /** ISO-время или null */
  startsAt: string | null;
  endsAt: string | null;
};

/** Ответ админского GET и PUT: настройка плюс переключатель */
export type PromoBarAdmin = PromoBarSetting & { enabled: boolean };

/** Ограничения бэкенда: форма проверяет их до отправки */
export const PROMO_BAR_LIMITS = { badge: 20, textLong: 80, textShort: 30, link: 300 } as const;

const text = (value: unknown) => (typeof value === "string" ? value : "");
const time = (value: unknown) => (typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null);

/** Неизвестный ответ → настройка или null. Проверка один раз на входе; дальше работаем с типом */
export const parsePromoBar = (raw: unknown): PromoBarSetting | null => {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  if (item.kind !== "collab" && item.kind !== "text") return null;
  return {
    kind: item.kind,
    collabSlug: text(item.collabSlug),
    badge: text(item.badge),
    textLong: text(item.textLong),
    textShort: text(item.textShort),
    link: text(item.link),
    showHomeCard: item.showHomeCard === true,
    startsAt: time(item.startsAt),
    endsAt: time(item.endsAt),
  };
};

const MOSCOW_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Значение поля datetime-local («2026-12-10T09:30», московское время) → ISO. Часовой пояс браузера не участвует */
export const moscowInputToIso = (value: string): string | null =>
  value ? new Date(`${value}:00+03:00`).toISOString() : null;

/** ISO → значение поля datetime-local по Москве */
export const isoToMoscowInput = (iso: string | null): string =>
  iso ? new Date(new Date(iso).getTime() + MOSCOW_OFFSET_MS).toISOString().slice(0, 16) : "";

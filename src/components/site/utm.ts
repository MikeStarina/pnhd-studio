/**
 * UTM-метки запоминаются на любой странице, куда пришёл клиент (SiteGoals), и живут до закрытия вкладки:
 * заказ или заявку он отправит с другой страницы, где меток в адресе уже нет.
 */
const KEYS = ['source', 'medium', 'campaign', 'content', 'term'] as const;
const STORAGE_KEY = 'pinhead_utm';

export type Utm = Partial<Record<(typeof KEYS)[number], string>>;

/** Читает сохранённые метки; если в адресе есть новые — запоминает их вместо старых. */
export function getUtm(): Utm {
  if (typeof window === 'undefined') return {};
  let utm: Utm = {};
  try {
    utm = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '{}') as Utm;
  } catch {
    // хранилище недоступно или в нём мусор — работаем без него
  }
  const q = new URLSearchParams(window.location.search);
  if (KEYS.some((k) => q.get(`utm_${k}`))) {
    utm = {};
    for (const k of KEYS) {
      const v = q.get(`utm_${k}`);
      // Обрезка может оставить половину эмодзи: такая строка ломает создание сделки.
      if (v) utm[k] = v.slice(0, 200).replace(/[\uD800-\uDBFF]$/, '');
    }
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(utm));
    } catch {
      // приватный режим — метки останутся только на эту загрузку страницы
    }
  }
  return utm;
}

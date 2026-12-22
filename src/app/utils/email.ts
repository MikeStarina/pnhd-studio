/** Почтовые сервисы, адресами на которых пользуются покупатели. */
const SERVICES = [
  'mail.ru', 'yandex.ru', 'gmail.com', 'ya.ru', 'bk.ru', 'inbox.ru', 'list.ru', 'rambler.ru',
  'icloud.com', 'outlook.com', 'hotmail.com', 'yahoo.com',
];
/** Путаница с зоной: от сервиса эти адреса отличаются больше чем одним знаком. mail.com — настоящий, но у нас почти всегда mail.ru. */
const MIXED_UP: Record<string, string> = { 'mail.com': 'mail.ru', 'gmail.ru': 'gmail.com', 'icloud.ru': 'icloud.com' };
/** Настоящий сервис в одном знаке от gmail.com. */
const REAL = ['ymail.com'];

/** Строки отличаются одной правкой: знак лишний, пропущен, заменён или два соседних переставлены. */
const oneEditApart = (a: string, b: string) => {
  const shorter = Math.min(a.length, b.length);
  let start = 0;
  while (start < shorter && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < shorter - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1;
  const x = a.slice(start, a.length - end);
  const y = b.slice(start, b.length - end);
  return (x.length <= 1 && y.length <= 1) || (x.length === 2 && x === `${y[1]}${y[0]}`);
};

const serviceName = (domain: string) => domain.split('.')[0];

/**
 * Адрес, который покупатель, скорее всего, имел в виду, или null, если домен на опечатку не похож.
 * Это догадка, а не проверка: адрес может быть настоящим, поэтому заказ из-за неё запрещать нельзя.
 */
export const emailSuggestion = (value: string): string | null => {
  const [, local, typed] = /^([^\s@]+)@([^\s@]+)$/.exec(value.trim()) ?? [];
  if (!typed) return null;
  const domain = typed.toLowerCase();
  if (SERVICES.includes(domain) || REAL.includes(domain)) return null;
  // Короткие имена (ya, bk) в одном знаке от чужих доменов — vk.ru, va.ru: у них опечатку ищем только в зоне.
  const service = MIXED_UP[domain] ?? SERVICES.find((known) =>
    oneEditApart(domain, known) && (serviceName(known).length > 3 || serviceName(known) === serviceName(domain)));
  return service ? `${local}@${service}` : null;
};

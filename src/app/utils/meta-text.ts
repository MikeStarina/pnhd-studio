const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', quot: '"', lt: '<', gt: '>', '#39': "'", '#x27': "'" };

/** Тексты из админки в meta: переносы и неразрывные пробелы — в обычный пробел, теги и сущности — в текст */
export const plainText = (html: string): string =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#?\w+);/g, (match, name: string) => ENTITIES[name] ?? match)
    .replace(/\s+/g, ' ')
    .trim();

/** Начало текста не длиннее `max` знаков: режем по слову (обычному пробелу) и ставим «…» */
export const cutAtWord = (text: string, max: number): string => {
  if (text.length <= max) return text;
  const head = text.slice(0, max + 1);
  const cut = head.slice(0, Math.max(head.lastIndexOf(' '), 0) || max);
  return `${cut.replace(/[\s,;:.\-—–]+$/, '')}…`;
};

/** Заголовок, набранный капсом, — обычным предложением; латинские слова (DTG, DTF) остаются как есть */
export const sentenceCase = (title: string): string => {
  const letters = title.replace(/[^A-Za-zА-Яа-яЁё]/g, '');
  if (letters.length < 2 || letters !== letters.toUpperCase()) return title;
  const lower = title.replace(/[А-ЯЁ]+/g, (word) => word.toLowerCase());
  return lower.charAt(0).toUpperCase() + lower.slice(1);
};

/** Описание из админки: если оно короче 70 знаков, берём начало самого текста */
export const descriptionOrBody = (description: string | undefined, bodyHtml: string): string => {
  const short = plainText(description ?? '');
  const body = plainText(bodyHtml);
  return short.length >= 70 || !body ? short : cutAtWord(body, 155);
};

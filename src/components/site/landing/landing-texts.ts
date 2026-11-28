import type { TOptionsData } from '@/app/utils/types';

type SeoSource = Pick<TOptionsData, 'robotsText' | 'subtitle'>;

const FIRST_ELEMENT = /^\s*<(h2|p)>([\s\S]*?)<\/\1>/;

// Подзаголовки в данных бывают капсом («ПЕЧАТЬ ЛОГОТИПА») — в заголовок идут обычным предложением
const sentence = (text: string) => {
  if (text !== text.toUpperCase()) return text;
  const lower = text.toLowerCase().replace(/\b(dtg|dtf)\b/g, (word) => word.toUpperCase());
  return lower.charAt(0).toUpperCase() + lower.slice(1);
};

/** Заголовок посадочной — первая строка её SEO-текста («Печать на футболках в Санкт-Петербурге»); нет такой — подзаголовок */
export const seoHeading = (page: SeoSource): string =>
  FIRST_ELEMENT.exec(page.robotsText.__html)?.[2].replace(/<[^>]+>/g, '').trim() ?? sentence(page.subtitle);

/** SEO-текст без первой строки — она уже стоит в h1 */
export const seoBody = (page: SeoSource): string => page.robotsText.__html.replace(FIRST_ELEMENT, '');

// Тираж показывается отдельной салатовой «таблеткой» — строки про тираж из плюсов и минусов не повторяем
const RUN = /^(тираж\s+)?от\s+\d+\s+шт/i;

/** Плюсы или минусы из строки данных «> Долговечно,> Низкая стоимость» */
export const factList = (text = ''): string[] =>
  text
    .split(',')
    .map((item) => item.replace(/^\s*>\s*/, '').trim())
    .filter((item) => item && !RUN.test(item));

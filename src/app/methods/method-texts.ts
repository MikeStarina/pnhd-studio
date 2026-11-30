import methodsData from '@/app/utils/print-methods-data';
import { ssOptions } from '@/app/utils/method-options-data';
import { prices } from '@/app/utils/constants';
import { methodPanels } from '@/components/home/print-methods/data';
import type { LandingFacts } from '@/components/site/landing/landing-intro';
import { factList } from '@/components/site/landing/landing-texts';

type Method = (typeof methodsData)[number];
type MethodOption = (typeof ssOptions)[number];

/** Методы, которые есть в конструкторе: у них кнопка ведёт в конструктор, у остальных — к форме расчёта */
export const constructorMethods: string[] = ['dtf-pechat', 'pryamaya-dtg-pechat'];

// Тексты страниц написаны капсом и с двоеточиями в конце заголовков — приводим к обычному предложению
const sentence = (text: string) => {
  const trimmed = text.trim().replace(/:$/, '');
  if (trimmed !== trimmed.toUpperCase()) return trimmed;
  const lower = trimmed.toLowerCase().replace(/\b(dtg|dtf|pantone)\b/gi, (word) => word.toUpperCase());
  return lower.charAt(0).toUpperCase() + lower.slice(1);
};

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Строки с «⋅» в начале — пункты списка, остальные — абзацы
const paragraphs = (lines: string[]) =>
  lines
    .map((line) => line.trim())
    .reduce<string[]>((html, line) => {
      if (!line.startsWith('⋅')) return [...html, `<p>${escape(line)}</p>`];
      const item = `<li>${escape(line.slice(1).trim())}</li>`;
      const last = html.at(-1);
      return last?.endsWith('</ul>') ? [...html.slice(0, -1), last.replace(/<\/ul>$/, `${item}</ul>`)] : [...html, `<ul>${item}</ul>`];
    }, [])
    .join('\n');

const asHtml = (text: string | string[]) =>
  Array.isArray(text) ? paragraphs(text) : text.trim().startsWith('<') ? text : text.trim() ? paragraphs([text]) : '';

/** SEO-текст страницы метода: заголовок раздела, пункты с подзаголовками и заключение */
export const methodSeoHtml = (method: Method): string =>
  [
    `<h2>${escape(sentence(method.faq.title))}</h2>`,
    ...method.faq.variants.map((item) => `<h3>${escape(sentence(item.screen_heading))}</h3>\n${asHtml(item.screen_description)}`),
    asHtml(method.faq.description),
  ].join('\n');

/** Факты метода — те же, что на панелях методов главной */
export const methodFacts = (slug: string): LandingFacts | undefined => {
  const panel = methodPanels.find((item) => item.slug === slug);
  return panel && { run: panel.minRun, pros: panel.facts, cons: panel.limits };
};

/** Плюсы и минусы подстраницы (в данных строкой «> Долговечно,> Низкая стоимость») */
export const optionFacts = (option: MethodOption): LandingFacts => ({
  run: methodPanels.find((item) => item.slug === option.slug)?.minRun,
  pros: factList(option.pros),
  cons: factList(option.cons),
});

/** Группа таблицы цен для способа печати. У шелкографии своей группы нет — цена считается по тиражу. */
const priceGroups: Record<string, string> = {
  'pryamaya-dtg-pechat': 'DTG',
  'dtf-pechat': 'DTF',
  'termotransfernaya-pechat': 'ТЕРМОПЕРЕНОС',
  vishivka: 'ВЫШИВКА',
};

/** Предложения для разметки Service: цены этого способа из таблицы цен сайта, «400/500» — на белой и цветной ткани */
export const serviceOffers = (methodSlug: string): Record<string, string>[] | undefined => {
  const group = prices.find((item) => item.name === priceGroups[methodSlug]);
  return group?.prices.flatMap((price) => {
    const cleaned = price.price.replace(/Р\./g, '').trim();
    const offer = (value: string, description: string) => ({
      '@type': 'Offer',
      price: value,
      priceCurrency: 'RUB',
      description,
      availability: 'https://schema.org/InStock',
    });
    if (!cleaned.includes('/')) return [offer(cleaned, `${group.name} ${price.format}`)];
    const [white, color] = cleaned.split('/').map((value) => value.trim());
    return [offer(white, `${group.name} ${price.format} на белой ткани`), offer(color, `${group.name} ${price.format} на цветной ткани`)];
  });
};

import { Children, cloneElement, isValidElement, type ReactNode } from 'react';

const NBSP = ' ';

/** Короткие предлоги и союзы из трёх букв, которые не оставляем в конце строки (одно- и двухбуквенные — все) */
const SHORT_WORDS = ['без', 'для', 'над', 'под', 'при', 'про', 'обо', 'ото', 'изо', 'или', 'что', 'как', 'чем', 'где', 'вне'];

// Без lookbehind: модуль попадает и в клиентский код, а Safari до 16.4 не разбирает такие регулярки
const AFTER_SHORT_WORD = new RegExp(
  `(^|[\\s(«„"';])([А-Яа-яЁёA-Za-z]{1,2}|${SHORT_WORDS.map((word) => `${word}|${word[0].toUpperCase()}${word.slice(1)}`).join('|')}) `,
  'gu',
);

/**
 * Неразрывные пробелы в тексте, пришедшем без них (документы, тексты прежнего сайта):
 * после коротких слов, перед тире, после «№» и между числом и единицей измерения.
 * Слова и знаки не меняет — только пробелы.
 */
export const typograph = (text: string): string =>
  text
    // Дважды: совпадения не перекрываются, и во «и в доме» первый проход склеит только «и»
    .replace(AFTER_SHORT_WORD, `$1$2${NBSP}`)
    .replace(AFTER_SHORT_WORD, `$1$2${NBSP}`)
    .replace(/ (?=[—–] )/g, NBSP)
    .replace(/№ /g, `№${NBSP}`)
    .replace(/(\d) (?=°|(?:мм|см|м|кг|г|%|руб|₽|шт|dpi)(?![А-Яа-яЁёA-Za-z]))/gu, `$1${NBSP}`);

// Тег целиком, с учётом «>» внутри кавычек атрибутов
const TAG = /(<(?:[^>"']|"[^"]*"|'[^']*')*>)/;
// Содержимое этих тегов — код и стили, а не текст: неразрывный пробел там ломает селекторы и примеры кода
const RAW_OPEN = /^<(script|style|pre|code|textarea)[\s>]/i;

/** Типограф для HTML из админки (статьи блога): меняет пробелы только в тексте между тегами, теги и атрибуты не трогает */
export const typographHtml = (html: string): string => {
  let raw: string | null = null;
  return html
    .split(TAG)
    .map((part) => {
      if (part.startsWith('<')) {
        raw = raw ? (new RegExp(`^</${raw}\\s*>`, 'i').test(part) ? null : raw) : (RAW_OPEN.exec(part)?.[1].toLowerCase() ?? null);
        return part;
      }
      return raw ? part : typograph(part);
    })
    .join('');
};

/**
 * Типограф для разметки, собранной в коде страницы (SEO-тексты разделов): проходит по дереву и меняет только строки.
 * Нужен блокам, куда страницы передают длинный текст как children.
 */
export const typeset = (node: ReactNode): ReactNode => {
  if (typeof node === 'string') return typograph(node);
  if (Array.isArray(node)) return Children.map(node, typeset);
  if (isValidElement<{ children?: ReactNode }>(node) && node.props.children !== undefined) {
    return cloneElement(node, undefined, typeset(node.props.children));
  }
  return node;
};

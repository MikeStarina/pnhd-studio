import type { ShapeId } from '@/features/constructor/config/garment-shapes';
import { TEMPLATES, type PrintTemplate, type TemplateCategory } from '@/features/constructor/config/templates';

/** Разделы витрины — по виду принта; поводы («Папе», «Паре») — фильтр поверх них. */
export const KINDS = [
  { id: 'season', title: 'Новый год' },
  { id: 'photo', title: 'С фото и текстом' },
  { id: 'pair', title: 'Для двоих' },
  { id: 'collage', title: 'Коллажи' },
  { id: 'label', title: 'Принт-этикетка' },
] as const;
export type KindId = (typeof KINDS)[number]['id'];

/** Описание карточки: раздел, строка текста и вещь, на которой она показана (цвет — как в каталоге). */
interface Look {
  kind: KindId; about: string; shape: ShapeId; color: string;
  /** Парный шаблон: цвет второй вещи, на ней — второй вариант. */
  mateColor?: string;
}

const LOOKS: Record<string, Look> = {
  'ny-family-photo': { kind: 'season', about: 'Большое семейное фото, фамилия и год.', shape: 'tshirt_regular', color: 'белый' },
  'ny-family-back': { kind: 'season', about: 'Рисунки от руки, фамилия и год — на спину, одна на всю семью.', shape: 'tshirt_regular', color: 'черный' },
  'ny-photo-tree': { kind: 'season', about: 'Шесть семейных фото складываются в ёлку.', shape: 'tshirt_regular', color: 'белый' },

  'patronymic-photo': { kind: 'photo', about: 'Отчество в три строки, детское фото, имя и дата рождения.', shape: 'tshirt_oversize', color: 'белый' },
  'papa-letters': { kind: 'photo', about: 'В каждой букве — своё фото, снизу подпись.', shape: 'tshirt_regular', color: 'черный' },
  'photo-each-letter': { kind: 'photo', about: 'В каждой букве — своё фото, снизу подпись.', shape: 'tshirt_regular', color: 'молочный' },
  'name-photo': { kind: 'photo', about: 'Имя во всю грудь, под ним портрет и пара слов.', shape: 'tshirt_regular', color: 'розовый' },
  polaroid: { kind: 'photo', about: 'Один снимок в белой рамке с твоей подписью.', shape: 'tshirt_regular', color: 'голубой' },
  'kid-photo': { kind: 'photo', about: 'Снимок из детства под скотчем и шутка мелками.', shape: 'tshirt_regular', color: 'белый' },
  'best-dad': { kind: 'photo', about: 'Слово во всю грудь и четыре узких кадра под ним.', shape: 'sweatshirt', color: 'черный' },
  player: { kind: 'photo', about: 'Твоё фото вместо обложки, название песни и исполнитель.', shape: 'hoodie', color: 'черный' },
  pet: { kind: 'photo', about: 'Кличка, портрет и шуточная должность. Всё можно заменить.', shape: 'tshirt_regular', color: 'бежевый' },
  'mom-letter': { kind: 'photo', about: 'Три кадра, пара строк от тебя и подпись.', shape: 'tshirt_regular', color: 'белый' },
  poster: { kind: 'photo', about: 'Большое фото и слово, которое заходит на снимок.', shape: 'tshirt_oversize', color: 'черный' },
  car: { kind: 'photo', about: 'Фото твоей машины, модель, год выпуска и пробег.', shape: 'hoodie', color: 'черный' },

  pair: { kind: 'pair', about: 'Две футболки, одна фраза на двоих. Каждую собираешь отдельно.', shape: 'tshirt_regular', color: 'черный', mateColor: 'молочный' },
  'two-photos': { kind: 'pair', about: 'Два снимка внахлёст, дата и короткая подпись.', shape: 'tshirt_oversize', color: 'белый' },
  'kid-photo-pair': { kind: 'pair', about: 'Два детских снимка, на каждом — своя подпись.', shape: 'tshirt_oversize', color: 'белый' },

  film: { kind: 'collage', about: 'Три кадра на плёнке и слово вдоль неё.', shape: 'tshirt_oversize', color: 'белый' },
  'polaroid-trio': { kind: 'collage', about: 'Три снимка веером, у каждого своя подпись.', shape: 'tshirt_regular', color: 'черный' },
  'photo-strips': { kind: 'collage', about: 'Пять кадров столбиком, в каждом — буква слова.', shape: 'tshirt_oversize', color: 'черный' },
  'collage-6': { kind: 'collage', about: 'Шесть фото встык, слово сверху и слово снизу.', shape: 'tshirt_oversize', color: 'молочный' },
  'collage-9': { kind: 'collage', about: 'Девять фото сеткой, название команды и сезон.', shape: 'sweatshirt', color: 'белый' },
  'collage-heart': { kind: 'collage', about: 'Одиннадцать фото складываются в сердце.', shape: 'tshirt_regular', color: 'белый' },
  'collage-digits': { kind: 'collage', about: 'Год рождения крупно, в каждой цифре — детское фото.', shape: 'tshirt_regular', color: 'черный' },

  label: { kind: 'label', about: 'Состав выпускника, как на этикетке продукта.', shape: 'tshirt_oversize', color: 'белый' },
  'label-coder': { kind: 'label', about: 'Состав программиста, как на этикетке продукта.', shape: 'tshirt_oversize', color: 'черный' },
  'label-doctor': { kind: 'label', about: 'Состав доктора, как на этикетке продукта.', shape: 'tshirt_regular', color: 'голубой' },
  'label-runner': { kind: 'label', about: 'Состав бегуна, как на этикетке продукта.', shape: 'longsleeve', color: 'черный' },
  'label-introvert': { kind: 'label', about: 'Состав интроверта, как на этикетке продукта.', shape: 'sweatshirt', color: 'черный' },
  zodiac: { kind: 'label', about: 'Состав твоего знака зодиака.', shape: 'tshirt_regular', color: 'бордовый' },
};

/** Карточка витрины: шаблоны одной группы — одна карточка с вариантами. slug — адрес страницы шаблона. */
export interface TemplateCard extends Look { slug: string; title: string; categories: TemplateCategory[]; variants: PrintTemplate[] }

const slugOf = (tpl: PrintTemplate) => tpl.group?.id ?? tpl.id;

export const CARDS: TemplateCard[] = Object.entries(LOOKS).flatMap(([slug, look]) => {
  const variants = TEMPLATES.filter((tpl) => slugOf(tpl) === slug);
  return variants.length
    ? [{ ...look, slug, variants, title: variants[0].group?.title ?? variants[0].title, categories: [...new Set(variants.flatMap((tpl) => tpl.categories))] }]
    : [];
});

/** Вещи баннера слева направо: шаблоны с живыми фото, средняя крупнее. */
export const BANNER: Array<{ slug: string; shape: ShapeId; color: string }> = [
  { slug: 'photo-each-letter', shape: 'tshirt_regular', color: 'розовый' },
  { slug: 'kid-photo', shape: 'tshirt_regular', color: 'белый' },
  { slug: 'patronymic-photo', shape: 'tshirt_regular', color: 'черный' },
];

export const templateHref = (slug: string) => `/shablony/${slug}`;

/** Есть ли в шаблоне места под фото: без них про фото в подсказках не говорим. */
export const hasPhotos = (tpl: PrintTemplate) => tpl.items.some((it) => it.kind === 'photo' || it.kind === 'letters');

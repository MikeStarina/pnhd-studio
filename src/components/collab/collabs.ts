import type { ICategory, IProduct } from '@/app/utils/types';
import { toCategoryArray } from '@/app/utils/product-categories';

/**
 * Коллаборации: своя страница /collab/<slug>. Полоса над шапкой и карточка на главной включаются в админке (promo-bar).
 * Вещи коллаба — обычные товары из админки в категории с тем же slug: страница берёт их из каталога,
 * а каталог для печати (/shop, разделы, плитки главной) их не показывает.
 */
export type Collab = {
  slug: string;
  /** «Deza × Pinhead» — заголовок страницы и полосы */
  title: string;
  /** Что за капсула, одной строкой под заголовком */
  lead: string;
  /** Абзацы о коллаборации */
  about: string[];
  /** Какие вещи будут, пока их нет в каталоге */
  items: string[];
  /** Полоса над шапкой: длинный текст для компьютера и короткий для телефона */
  bar: { badge: string; long: string; short: string };
  /** Карточка партнёра рядом с текстом: подробнее о его проекте и кнопка на его сайт */
  story?: { title: string; text: string[]; href: string; label: string };
  /** Описание для поиска */
  description: string;
  /** Тема цветов партнёра в tokens.css: [data-collab='<theme>'] */
  theme: string;
  /** Картинка превью ссылки (1200×630) — готовый файл в public: Telegram не берёт картинку, отданную потоком без Content-Length */
  preview: string;
  /** Название проекта партнёра — крупно на первом экране */
  headline: string;
  /** Бирка машинописью под названием */
  tag: string;
  /** Графика партнёра в public/collab/<slug>: логотипы парой, знак-стикер, иллюстрация */
  art: { lockup: Art; badge: Art; poster?: Art; mascot?: Art };
};

type Art = { src: string; width: number; height: number; alt: string };

export const COLLABS: Collab[] = [
  {
    slug: 'deza',
    title: 'Deza × Pinhead',
    lead: 'Капсула мерча против выгорания: футболки, худи, шопперы и\u00a0аксессуары',
    about: [
      'Creative Fire Department\u00a0— сообщество тех, кто не\u00a0готов мириться с\u00a0выгоранием и\u00a0бережёт свой внутренний огонь для\u00a0любимого дела.',
      'Вместе с\u00a0Deza мы сделали для\u00a0него капсулу мерча. Шьём и\u00a0печатаем её на\u00a0своём производстве в\u00a0Санкт-Петербурге.',
    ],
    items: ['Футболки двух моделей', 'Лонгслив', 'Худи трёх цветов', 'Шопперы', 'Брелок-открывашка', 'Кружка', 'Банданы'],
    bar: { badge: 'Коллаб', long: 'Deza × Pinhead: капсула мерча против выгорания', short: 'Deza × Pinhead' },
    story: {
      title: 'Мы с\u00a0тобой в\u00a0одной лодке',
      text: [
        'Если потух огонёк в\u00a0глазах, работа больше не\u00a0радует и\u00a0всё уже в\u00a0край достало\u00a0— ты не\u00a0один. Мы в\u00a0Deza и\u00a0Pinhead сами через это проходили, и\u00a0не\u00a0раз.',
        'Creative Fire Department помогает сохранить внутренний огонь, энергию и\u00a0ресурс, чтобы продолжать заниматься любимым делом. А\u00a0капсула мерча\u00a0— поддержка для\u00a0всех выгоревших и\u00a0загрустивших.',
      ],
      href: 'https://creative-fire-department.tilda.ws/',
      label: 'О проекте',
    },
    theme: 'deza',
    preview: '/collab/deza/og-v1.png',
    headline: 'Creative Fire Department',
    tag: 'Спецпроект против выгорания от\u00a0студии брендинга Deza и\u00a0мерч-агентства Pinhead',
    art: {
      lockup: { src: '/collab/deza/lockup.png', width: 1200, height: 600, alt: 'Deza × Pinhead' },
      badge: { src: '/collab/deza/heart.png', width: 473, height: 579, alt: '' },
      poster: { src: '/collab/deza/wanted.png', width: 703, height: 900, alt: '' },
      mascot: { src: '/collab/deza/pirate.png', width: 310, height: 480, alt: '' },
    },
    description: 'Deza × Pinhead: капсула мерча Creative Fire Department против выгорания — футболки, худи, лонгслив, шопперы и аксессуары. Пинхэд Студия, Санкт-Петербург.',
  },
];

export const collabHref = (collab: Collab) => `/collab/${collab.slug}`;

/** Коллаб по slug из настройки полосы; неизвестный slug — undefined */
export const findCollab = (slug: string) => COLLABS.find((collab) => collab.slug === slug);

/** Id категорий коллабов (всех или названных): категория коллаба — та, чей slug совпадает со slug коллаба */
export const collabCategoryIds = (categories: Pick<ICategory, '_id' | 'slug'>[], slugs = COLLABS.map((collab) => collab.slug)) =>
  new Set(categories.filter((category) => slugs.includes(category.slug)).map((category) => category._id));

const inCategories = (product: Pick<IProduct, 'category'>, ids: Set<string>) =>
  toCategoryArray(product.category).some((id) => ids.has(id));

/** Коллаб, к которому относится товар */
export const collabOf = (product: Pick<IProduct, 'category'>, categories: Pick<ICategory, '_id' | 'slug'>[]) =>
  COLLABS.find((collab) => inCategories(product, collabCategoryIds(categories, [collab.slug])));

/** Вещи одного коллаба */
export const collabProducts = (products: IProduct[], categories: ICategory[], slug: string) => {
  const ids = collabCategoryIds(categories, [slug]);
  return products.filter((product) => inCategories(product, ids));
};

/** Каталог для печати без вещей коллабов */
export const withoutCollabs = (products: IProduct[], categories: ICategory[]) => {
  const ids = collabCategoryIds(categories);
  return products.filter((product) => !inCategories(product, ids));
};

/** Вопрос перед удалением категории в админке: у категории коллаба последствия шире — её вещи выйдут в общий каталог */
export const deleteCategoryQuestion = (category: Pick<ICategory, 'label' | 'slug'>) =>
  COLLABS.some((collab) => collab.slug === category.slug)
    ? `Удалить категорию «${category.label}»? Это категория коллаборации: её вещи пропадут со\u00a0страницы коллаба и\u00a0появятся в\u00a0общем каталоге.`
    : `Удалить категорию «${category.label}»? Она будет убрана из\u00a0всех товаров.`;

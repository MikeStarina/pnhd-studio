import { CATALOG_CATEGORIES } from '@/components/catalog/data';

export type NavLink = { label: string; href: string };
export type NavGroup = NavLink & { items: NavLink[] };

/**
 * Подменю шапки. Ссылки на подстраницы методов написаны здесь, а не собраны из print-methods-data и
 * method-options-data: те тянут картинки и SEO-тексты, а шапка грузится на каждой странице.
 * Что каждая ссылка открывается, проверяет e2e/header-dropdowns.spec.ts.
 */
const methodPages = (slug: string, pages: [label: string, type: string][]): NavLink[] =>
  pages.map(([label, type]) => ({ label, href: `/methods/${slug}/${type}` }));

/** Порядок методов — как везде на сайте: DTF, DTG, термотрансфер, вышивка, шелкография */
export const methodsMenu: NavGroup[] = [
  {
    label: 'DTF',
    href: '/methods/dtf-pechat',
    items: methodPages('dtf-pechat', [
      ['На футболках', 'dtf-pechat-na-futbolkah'],
      ['На свитшотах', 'dtf-pechat-na-svitshotah'],
      ['На толстовках', 'dtf-pechat-na-tolstovkah'],
      ['На шопперах', 'dtf-pechat-na-shopperah'],
      ['Логотипы', 'dtf-pechat-logotipa'],
    ]),
  },
  {
    label: 'DTG',
    href: '/methods/pryamaya-dtg-pechat',
    items: methodPages('pryamaya-dtg-pechat', [
      ['На футболках', 'dtg-pechat-na-futbolkah'],
      ['На худи', 'dtg-pechat-na-hudi'],
      ['На свитшотах', 'dtg-pechat-na-svitshotah'],
      ['На толстовках', 'dtg-pechat-na-tolstovkah'],
      ['На шопперах', 'dtg-pechat-na-shopperah'],
      ['Логотипы', 'dtg-pechat-logotipa'],
    ]),
  },
  {
    label: 'Термотрансфер',
    href: '/methods/termotransfernaya-pechat',
    items: methodPages('termotransfernaya-pechat', [
      ['На футболках', 'termotransfernaya-pechat-na-futbolkah'],
      ['На толстовках', 'termotransfernaya-pechat-na-tolstovkah'],
    ]),
  },
  { label: 'Вышивка', href: '/methods/vishivka', items: [] },
  {
    label: 'Шелкография',
    href: '/methods/shelkografiya',
    items: methodPages('shelkografiya', [
      ['На футболках', 'shelkografiya-na-futbolkah'],
      ['На худи', 'shelkografiya-na-hudi'],
      ['На свитшотах', 'shelkografiya-na-svitshotah'],
      ['На толстовках', 'shelkografiya-na-tolstovkah'],
      ['На шопперах', 'shelkografiya-na-shopperah'],
      ['Логотипы', 'pechat-logotipa-shelkografiej'],
    ]),
  },
];

export const catalogMenu: NavLink[] = [
  ...CATALOG_CATEGORIES.map(({ label, href }) => ({ label, href })),
  { label: 'Весь каталог', href: '/shop' },
];


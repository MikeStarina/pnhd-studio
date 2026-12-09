import { SITE_INFO } from '@/app/constants';
import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import { ConstructorWithCart } from './ConstructorWithCart';
import styles from './page.module.css';
import { ogImageHref } from '@/components/site/links';
import MarkupScript from '@/components/shared-components/markup-script/markup-script';

/*
 * Телефон: строка состояния сверху — в цвет поля изделия (--color-surface), а не белая, как на остальном сайте.
 * viewport-fit=cover включает safe-area-inset-*: по ним низ конструктора отступает от полосы «домой» и панелей браузера.
 */
export const viewport: Viewport = {
  viewportFit: 'cover',
  themeColor: [{ media: '(max-width: 900px)', color: '#f4f4f4' }, { color: '#ffffff' }],
};

export const metadata: Metadata = {
  title: 'Конструктор одежды с принтом онлайн в СПб | Пинхэд Студия',
  description:
    'Нанеси свой принт онлайн: выбери футболку, худи, свитшот или шоппер, загрузи картинку или добавь текст, сразу увидишь цену и положи в корзину.',
  metadataBase: new URL('https://studio.pnhd.ru'),
  alternates: { canonical: '/constructor' },
  openGraph: {
    type: 'website', siteName: SITE_INFO.name,
    title: 'Конструктор одежды с принтом — Пинхэд Студия',
    images: ogImageHref,
  },
};

// Конструктор — инструмент, а не статья: текста под ним нет. Поисковикам — разметка веб-приложения.
const webApplicationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Конструктор одежды с принтом',
  description: 'Онлайн-конструктор принтов: выбери изделие, загрузи картинку или добавь текст, расположи принт на груди, спине или рукавах и оформи заявку.',
  url: 'https://studio.pnhd.ru/constructor',
  applicationCategory: 'DesignApplication',
  operatingSystem: 'Web',
  inLanguage: 'ru',
  provider: { '@id': 'https://studio.pnhd.ru/#organization' },
};

export default function ConstructorPage() {
  return (
    <div className={styles.page} data-layout="wide">
      <h1 className={styles.title}>Конструктор одежды с принтом</h1>
      {/* useSearchParams внутри: без границы Suspense страница не соберётся статически */}
      <Suspense>
        <ConstructorWithCart />
      </Suspense>
      <MarkupScript jsonLd={webApplicationJsonLd} />
    </div>
  );
}

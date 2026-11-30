import { SITE_INFO } from '@/app/constants';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ConstructorWithCart } from './ConstructorWithCart';
import styles from './page.module.css';
import { ogImageHref } from '@/components/site/links';
import ConstructorText from './ConstructorText';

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

export default function ConstructorPage() {
  return (
    <div className={styles.page} data-layout="wide">
      <h1 className={styles.title}>Конструктор одежды с принтом</h1>
      {/* useSearchParams внутри: без границы Suspense страница не соберётся статически */}
      <Suspense>
        <ConstructorWithCart />
      </Suspense>
      <ConstructorText />
    </div>
  );
}

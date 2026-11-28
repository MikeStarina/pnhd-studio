import React from 'react';
import { Metadata } from 'next';
import { SITE_INFO } from '@/app/constants';
import { ogImageHref } from '@/components/site/links';
import LegalDocument from '@/components/pages-components/legal/legal-document';
import { privacySections } from '@/components/pages-components/legal/privacy-text';

export const metadata: Metadata = {
  title: 'Политика конфиденциальности | Studio PNHD',
  description:
    'Политика конфиденциальности Pinhead Studio: как мы собираем, используем и защищаем персональные данные пользователей сайта studio.pnhd.ru.',
  metadataBase: new URL(SITE_INFO.domain),
  alternates: { canonical: '/privacy' },
  openGraph: { type: 'website', title: 'Политика конфиденциальности — Pinhead Studio', images: ogImageHref },
};

const Page: React.FC = () => (
  <LegalDocument
    crumb="Политика конфиденциальности"
    href="/privacy"
    // Мягкий перенос: на телефоне слово шире экрана
    title="Политика конфиденци&shy;альности"
    lead="Как ООО «ПИНХЭД СТУДИО» обрабатывает и&nbsp;защищает персональные данные пользователей сайта"
    sections={privacySections}
  />
);

export default Page;

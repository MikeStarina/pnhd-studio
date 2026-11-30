import React from 'react';
import { Metadata } from 'next';
import { SITE_INFO } from '@/app/constants';
import { ogImageHref } from '@/components/site/links';
import LegalDocument from '@/components/pages-components/legal/legal-document';
import { privacySections } from '@/components/pages-components/legal/privacy-text';

export const metadata: Metadata = {
  title: 'Политика конфиденциальности | Пинхэд Студия',
  description:
    'Политика конфиденциальности Пинхэд Студии: какие данные собирает сайт studio.pnhd.ru, зачем, кому передаёт, сколько хранит и как отозвать согласие.',
  metadataBase: new URL(SITE_INFO.domain),
  alternates: { canonical: '/privacy' },
  openGraph: { type: 'website', siteName: SITE_INFO.name, title: 'Политика конфиденциальности — Пинхэд Студия', images: ogImageHref },
};

const Page: React.FC = () => (
  <LegalDocument
    crumb="Политика конфиденциальности"
    href="/privacy"
    // Мягкий перенос: на телефоне слово шире экрана
    title="Политика конфиденци&shy;альности"
    lead="Какие данные собирает сайт, зачем, кому передаёт и&nbsp;как их&nbsp;удалить"
    sections={privacySections}
  />
);

export default Page;

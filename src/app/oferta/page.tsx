import React from 'react';
import { Metadata } from 'next';
import { SITE_INFO } from '@/app/constants';
import { ogImageHref } from '@/components/site/links';
import LegalDocument from '@/components/pages-components/legal/legal-document';
import { ofertaSections } from '@/components/pages-components/legal/oferta-text';

export const metadata: Metadata = {
  title: 'Договор оферты: правила согласования изображения и печати | Пинхэд Студия',
  description:
    'Правила согласования изображения и его печати в Пинхэд Студии: как согласуется макет, сроки, качество печати и ответственность сторон.',
  metadataBase: new URL(SITE_INFO.domain),
  alternates: { canonical: '/oferta' },
  openGraph: { type: 'website', siteName: SITE_INFO.name, title: 'Оферта — Пинхэд Студия', images: ogImageHref },
};

const Page: React.FC = () => (
  <LegalDocument
    crumb="Оферта"
    href="/oferta"
    title="Правила согласования изображения и&nbsp;печати"
    lead="В компании «ПИНХЭД СТУДИЯ» (ООО «ПИНХЭД СТУДИО»): как согласуем макет, размещаем изображение и&nbsp;печатаем на&nbsp;текстиле"
    sections={ofertaSections}
  />
);

export default Page;

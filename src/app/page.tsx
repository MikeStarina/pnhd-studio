import { SITE_INFO } from '@/app/constants';
import React from 'react';
import { Metadata } from 'next';
import MarkupScript from '@/components/shared-components/markup-script/markup-script';
import { LocalBusinessJsonLD, ServiceJsonLD, WebPageJsonLD, WebSiteJsonLD } from '@/app/utils/markups';
import Hero from '@/components/home/hero/hero';
import SeoIntro from '@/components/home/seo-intro/seo-intro';
import ConstructorPromo from '@/components/home/constructor-promo/constructor-promo';
import CatalogPreview from '@/components/home/catalog-preview/catalog-preview';
import PrintMethods from '@/components/home/print-methods/print-methods';
import PriceEstimate from '@/components/home/price-estimate/price-estimate';
import Delivery from '@/components/home/delivery/delivery';
import Business from '@/components/home/business/business';
import Reviews from '@/components/home/reviews/reviews';
import Faq from '@/components/home/faq/faq';
import About from '@/components/home/about/about';
import Marquee from '@/components/home/marquee/marquee';
import SheetCut from '@/components/home/sheet-cut/sheet-cut';
import CollabTeaser from '@/components/home/collab-teaser/collab-teaser';
import { getPromoBarData } from '@/app/utils/constants';
import { ogImageHref } from '@/components/site/links';
import { SEASON_WORDS } from '@/components/site/season/season';

const callLine = ['Закажи одежду', 'С\u00a0любым принтом', 'Пинхэд'];

export const metadata: Metadata = {
  title: 'Печать на одежде в Санкт-Петербурге от 1 штуки — Пинхэд Студия',
  description:
    'Печать на одежде на заказ от 1 штуки в Санкт-Петербурге по выгодной цене в Пинхэд Студии. Сколько стоит печать на одежде смотри онлайн на нашем сайте.',
  keywords:
    'печать на футболках, санкт-петербург, недорого, на заказ, цена, от 1 шт, срочный, заказать, хороший, сделать, стоимость, доставка, быстрый, качественный, черный, оверсайз, белый, онлайн, спортивный, свой дизайн, конструктор, создать макет, нанесение, собственный, толстовка, худи, студия, услуги, каталог, а3, а4, одежда, свитшот',
  metadataBase: new URL('https://studio.pnhd.ru'),
  alternates: { canonical: '/' },
  openGraph: { type: 'website', siteName: SITE_INFO.name, title: 'Пинхэд Студия — печать на одежде от 1 штуки в Санкт-Петербурге', images: ogImageHref },
};

const HomePage = async () => {
  const promoBar = await getPromoBarData();
  return (
  <div data-layout="wide">
    <Hero />
    <SeoIntro />
    <ConstructorPromo />
    <CatalogPreview />
    <CollabTeaser setting={promoBar} />
    <SheetCut index={0} />
    <PrintMethods />
    <SheetCut index={1} />
    <PriceEstimate />
    <SheetCut index={2} />
    <Delivery />
    <SheetCut index={3} />
    <Reviews />
    <Business />
    <Faq />
    <About />
    <Marquee items={callLine} seasonal={SEASON_WORDS} tone="lime" label="Призыв" />
    <MarkupScript jsonLd={WebSiteJsonLD} />
    <MarkupScript jsonLd={LocalBusinessJsonLD} />
    <MarkupScript jsonLd={WebPageJsonLD} />
    <MarkupScript jsonLd={ServiceJsonLD} />
  </div>
  );
};

export default HomePage;

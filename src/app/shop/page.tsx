import { SITE_INFO } from '@/app/constants';
import React from 'react';
import {Metadata} from 'next';
import {getCategoriesData, getShopData} from '../utils/constants';
import {IProduct} from '../utils/types';
import {productMainPhotoUrl} from '../utils/product-photos';
import {CatalogPageNavigationJsonLD} from "@/app/utils/markups";
import CatalogPage from '@/components/catalog/catalog-page/catalog-page';
import type {SearchParams} from '@/components/catalog/filters';
import { ogImageHref } from '@/components/site/links';
import { withoutCollabs } from '@/components/collab/collabs';


export const metadata: Metadata = {
  title: 'Каталог одежды для печати в Санкт-Петербурге — Пинхэд Студия',
  description: 'Футболки, худи, свитшоты, лонгсливы и шопперы для печати своего принта от 1 штуки. Выбери изделие, цвет и размер — напечатаем в Санкт-Петербурге.',
  keywords: 'печать на футболках, санкт-петербург, недорого, на заказ, цена, от 1 шт, срочный, заказать, хороший, сделать, стоимость, доставка, быстрый, качественный, черный, оверсайз, белый, онлайн, спортивный, свой дизайн, конструктор, создать макет, нанесение, собственный, толстовка, худи, студия, услуги, каталог, а3, а4, одежда, свитшот',
  metadataBase: new URL('https://studio.pnhd.ru'),
  alternates: {
    canonical: '/shop',
  },
  openGraph: {
    type: 'website', siteName: SITE_INFO.name,
    title: 'Каталог одежды для печати — Пинхэд Студия',
    images: ogImageHref,
  },
};

const ShopPage: React.FC<{ searchParams: SearchParams }> = async ({ searchParams }) => {
  // Разметка — про то же, что видно в сетке: вещи коллабов в каталог для печати не входят
  const [products, categories] = await Promise.all([getShopData(), getCategoriesData()]);
  const shopData: IProduct[] = withoutCollabs(products, categories);
  const jsonLdCatalog = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "name": "Каталог одежды для печати",
    "description": "Каталог одежды и сумок для печати в Санкт-Петербурге. Печать на футболках, толстовках, шопперах на заказ от 1 штуки в Пинхэд Студии",
    "url": "https://studio.pnhd.ru/shop",
    "mainEntity": {
      "@type": "ItemList",
      "numberOfItems": shopData.length,
      "itemListElement": shopData.map((item, index) => {
        return {
          "@type": "ListItem",
          "position": index + 1,
          "item": {
            "@type": "Product",
            "name": item.name,
            "url": `https://studio.pnhd.ru/shop/${item.slug}`,
            "image": productMainPhotoUrl(item)
          }
        }
      })
    }
  }

  return (
    <CatalogPage
      title="Каталог одежды для печати"
      breadcrumbs={[{ label: 'Главная', href: '/' }, { label: 'Каталог', href: '/shop' }]}
      jsonLd={[jsonLdCatalog, CatalogPageNavigationJsonLD]}
      searchParams={searchParams}
    />
  )
}

export default ShopPage;

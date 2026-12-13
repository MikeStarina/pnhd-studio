import React from 'react';
import Link from 'next/link';
import { colorName } from '@/app/utils/product-colors';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { fetchProducts, getShopData, getCategoriesData } from '@/app/utils/constants';
import { IProduct } from '@/app/utils/types';
import { toCategoryArray } from '@/app/utils/product-categories';
import { collabHref, collabOf, collabProducts, withoutCollabs } from '@/components/collab/collabs';
import { absoluteMediaUrl, productGallerySources, productMainPhotoUrl } from '@/app/utils/product-photos';
import { SITE_INFO } from '@/app/constants';
import { cutAtWord, plainText } from '@/app/utils/meta-text';
import MarkupScript from '@/components/shared-components/markup-script/markup-script';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import {
  CATALOG_CATEGORIES,
  colorHex,
  colorVariants,
  getTags,
  inStock,
  productBadges,
  rub,
  sortForShop,
  toCardProduct,
} from '@/components/catalog/data';
import ProductGallery from '@/components/catalog/product-gallery/product-gallery';
import ProductPurchase from '@/components/catalog/product-purchase/product-purchase';
import ProductTrust from '@/components/catalog/product-trust/product-trust';
import RecentlyViewed from '@/components/catalog/recently-viewed/recently-viewed';
import { sizeChartFor } from '@/components/catalog/size-charts';
import { getYandexReviews } from '@/components/home/reviews/yandex-reviews';
import ProductGrid from '@/components/catalog/product-grid/product-grid';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import SheetCut from '@/components/home/sheet-cut/sheet-cut';
import MoreLink from '@/components/home/more-link/more-link';
import styles from './page.module.css';
import { typograph } from '@/components/site/typograph';

type TProps = { params: { slug: string } };

const META_MAX = 155;
const META_TAIL = 'Печать своего принта от 1 шт.';

/** Описание товара для поисковика: без повтора названия и переносов, до ~155 знаков; короткое — с припиской про печать */
const productMetaDescription = (item: IProduct): string => {
  const text = plainText(item.description ?? '');
  if (!text) return `${item.name}. ${META_TAIL}`;
  if (text.length > META_MAX) return cutAtWord(text, META_MAX);
  const sentence = /[.!?…]$/.test(text) ? text : `${text}.`;
  return `${sentence} ${META_TAIL}`.length <= META_MAX + 15 ? `${sentence} ${META_TAIL}` : sentence;
};

const SIMILAR_COUNT = 4;

export const generateStaticParams = async () => {
  const data = await getShopData();
  return (data ?? []).filter((item: IProduct) => item.slug).map((item: IProduct) => ({ slug: item.slug }));
};

export async function generateMetadata({ params }: TProps): Promise<Metadata> {
  const [item] = await fetchProducts({ slug: params.slug });
  if (!item) return { title: 'Товар не найден | Пинхэд Студия', robots: { index: false } };
  const categories = await getCategoriesData().catch(() => []);
  const categoryLabels = toCategoryArray(item.category).map((id) => categories.find((c) => c._id === id)?.label ?? id);
  const url = `${SITE_INFO.domain}/shop/${params.slug}`;
  const description = productMetaDescription(item);

  return {
    title: `${item.name} | Пинхэд Студия`,
    description,
    keywords: [...categoryLabels, item.type, item.color],
    openGraph: {
      images: productMainPhotoUrl(item),
      type: 'website',
      url,
      description,
      siteName: SITE_INFO.name,
      title: item.name,
    },
    alternates: { canonical: url },
  };
}

const ProductPage: React.FC<TProps> = async ({ params }) => {
  // Сбой API — ошибка, а не 404: при пересборке Next оставит прежнюю страницу, а не закэширует «не найдено»
  const [item] = await fetchProducts({ slug: params.slug });
  if (!item) notFound();

  const [allProducts, tags, { rating }, categories] = await Promise.all([
    getShopData() as Promise<IProduct[]>,
    getTags(),
    getYandexReviews(),
    getCategoriesData(),
  ]);
  const all = sortForShop(allProducts ?? []);
  const variants = colorVariants(item, all);
  const category = CATALOG_CATEGORIES.find((entry) => entry.type === item.type);
  const url = `${SITE_INFO.domain}/shop/${item.slug}`;

  // Вещь капсулы коллаба живёт на его странице: рядом с ней — остальная капсула, а к обычным вещам капсула не подмешивается
  const collab = collabOf(item, categories);
  // Только тот же раздел: худи к худи. Сначала другие модели, потом другие цвета этой же; чужие разделы не добираем
  const variantIds = new Set(variants.map((variant) => variant._id));
  const sameType = collab
    ? collabProducts(all, categories, collab.slug).filter((product) => product._id !== item._id)
    : withoutCollabs(all, categories).filter((product) => product.type === item.type && product._id !== item._id);
  const similar = [
    ...sameType.filter((product) => !variantIds.has(product._id)),
    ...sameType.filter((product) => variantIds.has(product._id)),
  ].slice(0, SIMILAR_COUNT);

  const photos = productGallerySources(item).map((photo) => ({ cdn: photo.cdnPhoto, api: photo.apiPhoto }));
  const images = item.photos?.length
    ? item.photos
    : [productMainPhotoUrl(item), ...(item.galleryPhotos ?? []).map(absoluteMediaUrl)];

  const crumbs = [
    { label: 'Главная', href: '/' },
    ...(collab
      ? [{ label: collab.title, href: collabHref(collab) }]
      : [{ label: 'Каталог', href: '/shop' }, ...(category ? [{ label: category.label, href: category.href }] : [])]),
    { label: item.name, href: `/shop/${item.slug}` },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: item.name,
    description: item.description,
    image: Array.from(new Set(images.filter(Boolean))),
    sku: item.oneCCode || item._id,
    brand: { '@type': 'Brand', name: SITE_INFO.name },
    ...(item.color && { color: colorName(item.color) }),
    offers: {
      '@type': 'Offer',
      itemCondition: 'https://schema.org/NewCondition',
      price: item.price,
      priceCurrency: 'RUB',
      availability: inStock(item) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      url,
    },
  };
  return (
    <div data-layout="wide">
      <div className={styles.page}>
        <div className={styles.crumbs}>
          <Breadcrumbs items={crumbs} />
        </div>

        <div className={styles.layout}>
          <ProductGallery name={item.name} photos={photos} badges={productBadges(item, tags)} />

          <div className={styles.panel}>
            <h1 className={styles.title}>{item.name}</h1>
            <p className={styles.price}>{rub(item.price)}</p>
            {item.description && <p className={styles.description}>{typograph(item.description)}</p>}

            {item.color && (
              <div className={styles.colors}>
                <p className={styles.colorLabel}>Цвет: {colorName(item.color)}</p>
                {/* Каждый цвет — свой товар и свой адрес (старые адреса в поиске); при смене цвета страница стоит на месте */}
                {variants.length > 1 && (
                  <ul className={styles.swatches} aria-label="Другие цвета">
                    {variants.map((variant) => (
                      <li key={variant._id}>
                        <Link
                          href={`/shop/${variant.slug}`}
                          scroll={false}
                          className={styles.swatch}
                          style={{ '--swatch': colorHex(variant) ?? 'var(--color-line)' } as React.CSSProperties}
                          aria-label={colorName(variant.color)}
                          aria-current={variant._id === item._id ? 'true' : undefined}
                          title={colorName(variant.color)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <ProductPurchase key={item._id} item={item} sizeChart={sizeChartFor(item)} />
            <ProductTrust rating={rating} ready={Boolean(collab)} />
          </div>
        </div>
      </div>

      <SheetCut index={0} />
      {similar.length > 0 && (
        <Section tone="white" labelledBy="similar-title">
          <SectionHead
            titleId="similar-title"
            title={collab ? 'Ещё из\u00a0капсулы' : 'Похожие модели'}
          />
          <ProductGrid products={similar} all={all} tags={tags} titleAs="h3" label={collab ? 'Ещё из капсулы' : 'Похожие модели'} />
          {collab && (
            <div className={styles.more}>
              <MoreLink href={collabHref(collab)}>Вся капсула</MoreLink>
            </div>
          )}
          {!collab && category && (
            <div className={styles.more}>
              <MoreLink href={category.href}>Весь раздел</MoreLink>
            </div>
          )}
        </Section>
      )}

      <RecentlyViewed currentSlug={item.slug} all={all.map(toCardProduct)} />

      <MarkupScript jsonLd={jsonLd} />
    </div>
  );
};

export default ProductPage;

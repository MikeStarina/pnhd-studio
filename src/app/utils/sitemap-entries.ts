import type { MetadataRoute } from "next";
import { SITE_INFO } from "@/app/constants";
import { getPosts, getShopData } from "@/app/utils/constants";
import methodsData from "@/app/utils/print-methods-data";
import { ssOptions } from "@/app/utils/method-options-data";
import { textileOptions } from "@/app/utils/textile-options-data";
import { printsOptions } from "@/app/utils/prints-options-data";
import { COLLABS, collabHref } from "@/components/collab/collabs";
import type { IProduct } from "@/app/utils/types";
import { CASES_PUBLISHED } from "@/components/home/cases/data";

type SitemapEntry = MetadataRoute.Sitemap[number];

const CATEGORY_PAGES: Array<{ path: string; productType: string }> = [
  { path: "/futbolki", productType: "tshirt" },
  { path: "/hudi", productType: "hoodie" },
  { path: "/longslivy", productType: "longsleeve" },
  { path: "/svitshoty", productType: "sweatshirt" },
  { path: "/shoppery", productType: "totebag" },
  { path: "/kepki", productType: "cap" },
];

function absoluteUrl(path: string): string {
  if (path === "/") return `${SITE_INFO.domain}/`;
  return `${SITE_INFO.domain}${path.startsWith("/") ? path : `/${path}`}`;
}

// lastmod — только настоящая дата изменения (товары, статьи); priority и changefreq поисковики не учитывают.
function entry(path: string, lastModified?: Date): SitemapEntry {
  return { url: absoluteUrl(path), ...(lastModified ? { lastModified } : {}) };
}

/** Parses blog dates like "27.07.2024" or ISO strings. */
export function parseContentDate(
  value?: string | Date | null,
): Date | undefined {
  if (!value) return undefined;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value;
  }

  const dotted = value.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (dotted) {
    const date = new Date(
      Number(dotted[3]),
      Number(dotted[2]) - 1,
      Number(dotted[1]),
    );
    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function maxDate(dates: Array<Date | undefined>): Date | undefined {
  const valid = dates.filter((d): d is Date => Boolean(d));
  if (valid.length === 0) return undefined;
  return valid.reduce((latest, current) =>
    current.getTime() > latest.getTime() ? current : latest,
  );
}

function productUpdatedAt(product: IProduct): Date | undefined {
  return parseContentDate(product.updatedAt ?? product.createdAt);
}

export async function buildSitemapEntries(): Promise<MetadataRoute.Sitemap> {
  const [products, blogPayload] = await Promise.all([
    getShopData(),
    // Карта сайта без статей лучше, чем без карты: при сбое блога отдаём остальные адреса
    getPosts().catch((err) => {
      console.warn('getPosts failed:', err);
      return { posts: [] };
    }),
  ]);

  const posts = blogPayload?.posts ?? [];
  const productList: IProduct[] = Array.isArray(products) ? products : [];

  const entries: MetadataRoute.Sitemap = [
    entry("/"),
    entry("/shop", maxDate(productList.map(productUpdatedAt))),
    entry("/methods"),
    entry("/constructor"),
    entry("/shablony"),
  ];

  for (const category of CATEGORY_PAGES) {
    const categoryProducts = productList.filter(
      (p) => p.type === category.productType,
    );
    entries.push(
      entry(category.path, maxDate(categoryProducts.map(productUpdatedAt))),
    );
  }

  for (const method of methodsData) {
    if (!method.slug) continue;
    entries.push(entry(`/methods/${method.slug}`));
  }

  for (const option of ssOptions) {
    if (!option.slug || !option.type) continue;
    entries.push(entry(`/methods/${option.slug}/${option.type}`));
  }

  for (const product of productList) {
    if (!product.slug) continue;
    entries.push(entry(`/shop/${product.slug}`, productUpdatedAt(product)));
  }

  const postDates = posts.map((post) => parseContentDate(post.createdAt));
  entries.push(entry("/blog", maxDate(postDates)));

  for (const post of posts) {
    if (!post.slug || post.isActive === false) continue;
    entries.push(entry(`/blog/${post.slug}`, parseContentDate(post.createdAt)));
  }

  entries.push(entry("/textile"));
  for (const textile of textileOptions) {
    if (!textile.slug) continue;
    entries.push(entry(`/textile/${textile.slug}`));
  }

  for (const collab of COLLABS) entries.push(entry(collabHref(collab)));

  entries.push(entry("/prints"));
  for (const print of printsOptions) {
    if (!print.slug) continue;
    entries.push(entry(`/prints/${print.slug}`));
  }

  entries.push(
    ...(CASES_PUBLISHED ? [entry("/cases")] : []),
    entry("/contacts"),
    entry("/loyalty"),
    entry("/howto"),
    entry("/size_chart"),
    entry("/privacy"),
    entry("/consent"),
    entry("/oferta"),
  );

  const seen = new Set<string>();
  return entries.filter((item) => {
    if (seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
}

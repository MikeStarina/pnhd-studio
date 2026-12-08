"use server";

import { revalidatePath, revalidateTag } from "next/cache";

const SHOP_LIST_PATHS = [
  "/shop",
  "/futbolki",
  "/hudi",
  "/longslivy",
  "/svitshoty",
  "/shoppery",
  "/kepki",
] as const;

/**
 * Bust Next.js Data Cache for product fetches + related shop pages.
 * Call after admin create / update / delete.
 * Pass previousSlug when the slug changed so the old card path is cleared too.
 */
export async function revalidateShopData(
  slug?: string | string[],
  previousSlug?: string
) {
  revalidateTag("shopDataTag");

  for (const path of SHOP_LIST_PATHS) {
    revalidatePath(path);
  }

  const slugs = [slug ?? []].flat().filter(Boolean);
  for (const item of slugs) {
    revalidatePath(`/shop/${item}`);
  }
  if (previousSlug && !slugs.includes(previousSlug)) {
    revalidatePath(`/shop/${previousSlug}`);
  }

  revalidatePath("/sitemap.xml");
}

/**
 * Bust Next.js Data Cache for blog listing + post pages.
 * Call after admin create / update / delete.
 * Uses layout scope so /blog and all /blog/[slug] pages are regenerated.
 */
export async function revalidateBlogData(
  slug?: string,
  previousSlug?: string
) {
  revalidateTag("blogTag");
  revalidatePath("/blog", "layout");

  if (slug) {
    revalidatePath(`/blog/${slug}`, "page");
  }
  if (previousSlug && previousSlug !== slug) {
    revalidatePath(`/blog/${previousSlug}`, "page");
  }

  revalidatePath("/sitemap.xml");
}

/**
 * Bust Next.js Data Cache for categories after admin create / update / delete.
 * Categories decide catalog filters and which products belong to a collab page (and are hidden from the catalog),
 * so every page may change: the whole layout is regenerated. Deleting a category also edits products — shop data too.
 */
export async function revalidateCategoryData() {
  revalidateTag("categoriesDataTag");
  revalidateTag("shopDataTag");
  revalidatePath("/", "layout");
}

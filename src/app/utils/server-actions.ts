"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { apiBaseUrl } from "@/app/utils/constants";

/**
 * Server actions are public endpoints: anyone can call them. Cache busting is allowed only for a signed-in admin —
 * the session cookie (shared by the site and the API domain) is checked against the API. Anyone else: silent no-op,
 * so a save in the admin never fails because of the cache.
 */
const isAdmin = async (): Promise<boolean> => {
  const token = cookies().get("token")?.value;
  if (!token) return false;
  try {
    const res = await fetch(`${apiBaseUrl}/api/auth/me`, {
      headers: { Cookie: `token=${encodeURIComponent(token)}` },
      cache: "no-store",
    });
    if (!res.ok) return false;
    const json: { user?: { role?: string } } = await res.json();
    return json.user?.role === "admin";
  } catch {
    return false;
  }
};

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
  if (!(await isAdmin())) return;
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
  if (!(await isAdmin())) return;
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
 * Categories decide catalog filters and which products belong to a collab page (and are hidden from the catalog).
 * Deleting a category also edits products — shop data too. Pages that read this data are found by its tags.
 */
export async function revalidateCategoryData() {
  if (!(await isAdmin())) return;
  revalidateTag("categoriesDataTag");
  revalidateTag("shopDataTag");
  // Never revalidatePath("/", "layout") here: it purges prerendered pages of routes with dynamicParams = false
  // (methods, textile, prints), and they answer 404 until the next deploy.
  revalidatePath("/");
  for (const path of SHOP_LIST_PATHS) {
    revalidatePath(path);
  }
}

/**
 * After the promo bar setting is saved: the home page (collab card) updates at once, other pages within a minute.
 * No tag busting: the setting is read by the root layout, so a tag would mark every page stale, and routes with
 * dynamicParams = false answer 404 after that. Same reason as above: never revalidatePath("/", "layout").
 */
export async function revalidatePromoBar() {
  if (!(await isAdmin())) return;
  revalidatePath("/");
}

import type { MediaItem, Product } from "./api";
import { productPublicPath, productSelectionPath } from "./productUrls";

export const homeProductSlugs = [
  "sendvich-truba",
  "sendvich-zaglushka-opornaya",
  "odnostennyi-shiber-povorotnyi",
  "sendvich-troi-nik-s-k-o-90gr",
  "prohodnoy-stakan",
  "prohodnoy-uzel-krovli-upk-do-45",
] as const;

export type HomeProduct = { name: string; href: string; image: MediaItem };

export function homeProduct(product: Product | null): HomeProduct | null {
  if (!product) return null;
  const media = product.extra_attributes.media;
  if (!Array.isArray(media)) return null;
  const image = (media as MediaItem[]).find(item =>
    item.url && item.role === "general" && !item.sku_specific &&
    !item.diameter_specific && !item.diameter_keys?.length && item.scope !== "sku",
  );
  if (!image) return null;
  const length = image.lengths_mm?.[0];
  const href = length === undefined ? productPublicPath(product.slug) : productSelectionPath(
    product.slug, { diameter_mm: null, outer_diameter_mm: null, length_mm: length },
  );
  return { name: product.name, href, image };
}

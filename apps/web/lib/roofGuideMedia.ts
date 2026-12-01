import type { MediaItem, Product } from "./api";

// Family illustrations explain parts; they do not select a SKU for the house.
export function roofGuideImage(product: Pick<Product, "extra_attributes"> | null, preferTop = false): MediaItem | null {
  const media = product?.extra_attributes.media;
  if (!Array.isArray(media)) return null;
  const images = media.filter((item): item is MediaItem => Boolean(
    item && typeof item.url === "string" && item.url &&
    !item.sku_specific && !item.diameter_specific &&
    (!item.scope || item.scope === "family"),
  ));
  return (preferTop ? images.find(image => image.role === "top") : null)
    ?? images.find(image => image.role === "general")
    ?? images[0] ?? null;
}

import { productSkus, type MediaItem, type Product, type SKU } from "./api";
import { productSelectionPath } from "./productUrls";

export const homeProductSlugs = [
  "sendvich-truba",
  "sendvich-zaglushka-opornaya",
  "odnostennyi-shiber-povorotnyi",
  "sendvich-troi-nik-s-k-o-90gr",
  "prohodnoy-stakan",
  "prohodnoy-uzel-krovli-upk-do-45",
] as const;

export type HomeProduct = { name: string; href: string; image: MediaItem; details: string; skuArticle: string };

function positive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function inName(name: string, value: string, unit = "мм") {
  const normalize = (input: string) => input.toLowerCase().replace(/\s+/g, "").replace(/[–—-]/g, "–").replace(/[xх]/g, "×");
  const token = normalize(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pair = /[/–×]/u.test(normalize(value)) ? `|${token}(?!\\d)` : "";
  const expression = unit === "°" ? `${token}(?:°|гр)` : `(?:[ø⌀ф]${token}(?![\\d/])|${token}(?:мм|mm)|l[=:]?${token}(?!\\d)${pair})`;
  return new RegExp(`(?:^|[^\\d])${expression}`, "u").test(normalize(name));
}

export function homeProductDetails(name: string, sku: SKU) {
  const parts: string[] = [];
  const diameters = [sku.diameter_mm, sku.outer_diameter_mm].filter(positive);
  const diameter = diameters.length ? diameters.join("/") : text(sku.attributes.diameter_range).replace(/\s*мм$/u, "");
  if (diameter && !inName(name, diameter)) parts.push(`Ø${diameter} мм`);
  if (positive(sku.length_mm) && !inName(name, String(sku.length_mm))) parts.push(`L ${sku.length_mm} мм`);
  const roofAngle = sku.attributes.max_roof_angle_deg;
  if (positive(roofAngle)) {
    if (!inName(name, String(roofAngle), "°")) parts.push(`Скат до ${roofAngle}°`);
  } else if (positive(sku.angle_deg)) {
    if (!inName(name, String(sku.angle_deg), "°")) parts.push(`${sku.angle_deg}°`);
  } else if (!positive(sku.length_mm)) {
    const base = text(sku.attributes.base_size);
    if (base && !inName(name, base.replace(/\s*мм$/u, ""))) parts.push(base);
  }
  return parts.slice(0, 2).join(" · ");
}

function skuImage(product: Product, sku: SKU) {
  const ownMedia = Array.isArray(sku.attributes.sku_media) ? sku.attributes.sku_media as MediaItem[] : [];
  const own = ownMedia.find(item => item?.url && item.role === "general");
  if (own) return own;
  const legacy = sku.attributes.sku_photo as MediaItem | undefined;
  if (legacy?.url) return legacy;
  const media = product.extra_attributes.media;
  if (!Array.isArray(media)) return null;
  const diameter = [sku.diameter_mm, sku.outer_diameter_mm].filter(positive).join("/");
  return (media as MediaItem[]).find(item =>
    item?.url && item.role === "general" && !item.sku_specific && item.scope !== "sku" &&
    (!item.diameter_specific || Boolean(item.diameter_keys?.length)) &&
    (!item.diameter_keys?.length || item.diameter_keys.includes(diameter)) &&
    (!item.lengths_mm?.length || (sku.length_mm !== null && item.lengths_mm.includes(sku.length_mm))),
  ) ?? null;
}

export function homeProduct(product: Product | null): HomeProduct | null {
  if (!product) return null;
  for (const sku of productSkus(product)) {
    const image = skuImage(product, sku);
    if (!image) continue;
    return { name: product.name, href: productSelectionPath(product.slug, sku, sku.article), image,
      details: homeProductDetails(product.name, sku), skuArticle: sku.article };
  }
  return null;
}

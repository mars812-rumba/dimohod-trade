import type { ReadyKit } from "./readyKits";
import { kitPath } from "./readyKits";
import { recommendationName } from "./readyKitRecommendations";

export type ProductReadyKitLink = { href: string; label: string };
export type ProductReadyKitMembership = ProductReadyKitLink & { skuIds: string[] };
export type ProductFamilyKitVariant = {
  skuId: string; article: string; name: string;
  diameterMm: number; outerDiameterMm: number | null;
  kits: ProductReadyKitLink[];
};
type PublishedSpecification = Pick<ReadyKit, "slug" | "route" | "height_m" | "diameter_mm"> & {
  lines: readonly { sku_id: string }[];
};
type FamilySpecification = Omit<PublishedSpecification, "lines"> & {
  lines: readonly Pick<ReadyKit["lines"][number],
    "sku_id" | "article" | "sku_name" | "product_slug" | "diameter_mm" | "outer_diameter_mm">[];
};

// Input comes from the public, current specifications, never from seed definitions.
// Every published variant is eligible; neither kit count nor diameters are fixed here.
export function productReadyKitMemberships(kits: readonly PublishedSpecification[]): ProductReadyKitMembership[] {
  const seen = new Set<string>();
  return kits.filter(kit => {
    if (seen.has(kit.slug)) return false;
    seen.add(kit.slug);
    return true;
  }).map(kit => ({
    href: kitPath(kit.slug),
    label: `${recommendationName(kit)} · Ø${kit.diameter_mm} мм →`,
    skuIds: [...new Set(kit.lines.map(line => line.sku_id))],
  }));
}

export function productReadyKitLinks(memberships: readonly ProductReadyKitMembership[], skuId: string | null | undefined): ProductReadyKitLink[] {
  if (!skuId) return [];
  return memberships.filter(kit => kit.skuIds.includes(skuId)).map(({ href, label }) => ({ href, label }));
}

// Small SEO pilot: only the single-wall pipe at Ø120. These are other actual
// specification variants, never a compatibility fallback for the selected SKU.
export function productFamilyKitVariants(kits: readonly FamilySpecification[], productSlug: string): ProductFamilyKitVariant[] {
  if (productSlug !== "odnostennyi-truba") return [];
  const variants = new Map<string, ProductFamilyKitVariant>();
  for (const kit of kits) {
    for (const line of kit.lines) {
      if (line.product_slug !== productSlug || line.diameter_mm !== 120 || line.outer_diameter_mm !== null
        || !line.sku_id || !line.article.trim() || !line.sku_name.trim()) continue;
      const variant = variants.get(line.sku_id) ?? {
        skuId: line.sku_id, article: line.article, name: line.sku_name,
        diameterMm: line.diameter_mm, outerDiameterMm: line.outer_diameter_mm, kits: [],
      };
      const href = kitPath(kit.slug);
      if (!variant.kits.some(item => item.href === href)) {
        variant.kits.push({ href, label: `${recommendationName(kit)} · Ø${kit.diameter_mm} мм →` });
      }
      variants.set(line.sku_id, variant);
    }
  }
  return [...variants.values()];
}

export function productFamilyKitAlternatives(
  variants: readonly ProductFamilyKitVariant[],
  selected: { id: string; diameter_mm: number | null; outer_diameter_mm: number | null } | null,
): ProductFamilyKitVariant[] {
  if (!selected) return [];
  return variants.filter(variant => variant.skuId !== selected.id
    && variant.diameterMm === selected.diameter_mm && variant.outerDiameterMm === selected.outer_diameter_mm);
}

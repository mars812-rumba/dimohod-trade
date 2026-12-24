import { getProducts, type ProductListItem } from "./api";

function exactOffer(item: ProductListItem, diameter: number) {
  return item.category.slug === "odnokonturnye-truby"
    && item.product_kind === "труба"
    && item.contour === "одностенный"
    && item.diameter_mm === diameter && item.outer_diameter_mm === null
    && item.length_mm === 1000 && item.steel_grade === "AISI 304"
    && Number(item.wall_thickness_mm) === 0.8
    && item.material === "нержавеющая сталь"
    && Boolean(item.selected_sku && item.selected_sku_id);
}

export async function getSingleWallOffers(diameterOptions: string[]): Promise<ProductListItem[]> {
  const diameters = [...new Set(diameterOptions
    .filter(value => /^\d+:$/u.test(value))
    .map(value => Number(value.slice(0, -1)))
    .filter(value => Number.isSafeInteger(value) && value > 0))].sort((a, b) => a - b);
  const offers: ProductListItem[] = [];
  // Keep the full database assortment without sending an unbounded request burst.
  for (let offset = 0; offset < diameters.length; offset += 4) {
    const batch = await Promise.all(diameters.slice(offset, offset + 4).map(async diameter => {
      // Use the same public SKU selection and price source as catalog cards.
      const response = await getProducts({
        category: "odnokonturnye-truby", productKind: "труба", contour: "одностенный",
        diameter: `${diameter}:`, length: "1000", steelGrade: "AISI 304",
        material: "stainless", wallThickness: "0.8",
      }).catch(() => null);
      return response?.items.find(item => exactOffer(item, diameter));
    }));
    offers.push(...batch.filter((item): item is ProductListItem => item !== undefined));
  }
  return offers;
}

export function splitSingleWallDescription(description: string | null | undefined) {
  const text = description?.trim() ?? "";
  const ends = [...text.matchAll(/[.!?]+(?=\s|$)/gu)];
  const splitAt = ends[1] ? ends[1].index + ends[1][0].length : text.length;
  return { intro: text.slice(0, splitAt), remainder: text.slice(splitAt).trim() };
}

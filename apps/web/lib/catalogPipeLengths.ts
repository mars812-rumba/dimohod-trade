import { getProducts, type ProductListItem } from "./api";
import { productDiameterValue } from "./productUrls";

export const CATALOG_PIPE_LENGTHS = [1000, 500, 250] as const;

function materialFilter(value: unknown) {
  if (typeof value !== "string" || !value) return undefined;
  if (/нерж|stainless/iu.test(value)) return "stainless";
  if (/оцинк|galvan/iu.test(value)) return "galvanized";
  return value;
}

function sameExecution(source: ProductListItem, candidate: ProductListItem) {
  return source.id === candidate.id
    && ["diameter_mm", "outer_diameter_mm", "material", "steel_grade", "contour", "insulation_mm"].every(
      key => source[key as keyof ProductListItem] === candidate[key as keyof ProductListItem],
    )
    && Number(source.wall_thickness_mm) === Number(candidate.wall_thickness_mm)
    && ["outer_material", "outer_steel_grade", "outer_wall_thickness_mm"].every(
      key => String(source.attributes[key] ?? "") === String(candidate.attributes[key] ?? ""),
    );
}

export async function catalogPipeLengthCards(items: ProductListItem[]): Promise<ProductListItem[]> {
  const groups = await Promise.all(items.map(async source => {
    if (source.product_kind !== "труба") return [source];
    const variants = await Promise.all(CATALOG_PIPE_LENGTHS.map(async length => {
      if (source.length_mm === length && source.selected_sku && source.selected_sku_id) return source;
      const response = await getProducts({
        category: source.category.slug,
        productKind: "труба",
        diameter: productDiameterValue(source) ?? undefined,
        material: materialFilter(source.material),
        steelGrade: source.steel_grade ?? undefined,
        wallThickness: source.wall_thickness_mm ?? undefined,
        contour: source.contour ?? undefined,
        insulation: source.insulation_mm === null ? undefined : String(source.insulation_mm),
        outerMaterial: materialFilter(source.attributes.outer_material),
        outerSteelGrade: String(source.attributes.outer_steel_grade ?? "") || undefined,
        outerWallThickness: String(source.attributes.outer_wall_thickness_mm ?? "") || undefined,
        length: String(length),
      }).catch(() => null);
      return response?.items.find(candidate => candidate.length_mm === length
        && candidate.selected_sku && candidate.selected_sku_id && sameExecution(source, candidate));
    }));
    return variants.filter((item): item is ProductListItem => Boolean(item));
  }));
  return groups.flat();
}

export type CategoryNode = {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  seo_title: string | null;
  seo_description: string | null;
  sort_order: number;
  updated_at: string | null;
  cover: MediaItem | null;
  product_names: string[];
  standard_lengths_mm: number[];
  steel_grades: string[];
  children: CategoryNode[];
};

export type MediaItem = {
  media_id?: string | null;
  scope?: "family" | "variant" | "sku" | null;
  url: string;
  thumbnail_url?: string | null;
  width?: number | null;
  height?: number | null;
  alt: string | null;
  role: string | null;
  diameter_specific?: boolean;
  diameter_keys?: string[];
  lengths_mm?: number[];
  sku_specific?: boolean;
};

export type CatalogTreeResponse = {
  items: CategoryNode[];
};

export type SKU = {
  id: string;
  article: string;
  name: string;
  slug: string | null;
  material: string | null;
  steel_grade: string | null;
  wall_thickness_mm: string | null;
  diameter_mm: number | null;
  outer_diameter_mm: number | null;
  contour: string | null;
  insulation_mm: number | null;
  length_mm: number | null;
  angle_deg: number | null;
  price_rub: string | null;
  stock_status: string;
  attributes: Record<string, unknown>;
  compatibility_messages: Array<{
    code: string;
    severity: "info" | "warning" | "error" | string;
    message: string;
    rule_type: string;
  }>;
};

export type CompactSKU = [
  id: string,
  article: string,
  material: string | null,
  steelGrade: string | null,
  wallThicknessMm: string | null,
  diameterMm: number | null,
  outerDiameterMm: number | null,
  contour: string | null,
  insulationMm: number | null,
  lengthMm: number | null,
  angleDeg: number | null,
  priceRub: string | null,
  stockStatus: string,
  attributes: Record<string, unknown>,
];

export type ProductListItem = {
  id: string;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  name: string;
  slug: string;
  article: string | null;
  material: string | null;
  steel_grade: string | null;
  wall_thickness_mm: string | null;
  diameter_mm: number | null;
  outer_diameter_mm: number | null;
  contour: string | null;
  insulation_mm: number | null;
  length_mm: number | null;
  angle_deg: number | null;
  stock_status: string | null;
  attributes: Record<string, unknown>;
  product_kind: string | null;
  primary_image: MediaItem | null;
  price_rub: string | null;
  sku_count: number;
  selected_sku: string | null;
  selected_sku_id: string | null;
};

export type ProductListResponse = {
  items: ProductListItem[];
  total: number;
  limit: number;
  offset: number;
};

export type ProductSeoPage = {
  product_slug: string;
  diameter_mm: number | null;
  outer_diameter_mm: number | null;
  updated_at: string | null;
};

export type ProductKindFilter = {
  value: string;
  label: string;
  count: number;
};

export type ProductFilterOption = {
  value: string;
  label: string;
  count: number;
};

export type ProductVariantCombination = {
  diameter: string | null;
  inner_pipe: string;
  inner_thickness: string | null;
  outer_pipe: string;
  count: number;
};

export type ProductFiltersResponse = {
  product_kinds: ProductKindFilter[];
  diameters: ProductFilterOption[];
  steel_grades: ProductFilterOption[];
  materials: ProductFilterOption[];
  outer_steel_grades: ProductFilterOption[];
  outer_materials: ProductFilterOption[];
  inner_pipes: ProductFilterOption[];
  outer_pipes: ProductFilterOption[];
  variant_combinations: ProductVariantCombination[];
  executions: ProductFilterOption[];
  lengths: ProductFilterOption[];
  wall_thicknesses: ProductFilterOption[];
  outer_wall_thicknesses: ProductFilterOption[];
  angles: ProductFilterOption[];
  insulations: ProductFilterOption[];
  contours: ProductFilterOption[];
};

export type CompatibleProduct = {
  source_sku_id: string;
  product_id: string;
  product_name: string;
  product_slug: string;
  product_kind: string | null;
  purpose: string[];
  short_description: string | null;
  sku_id: string;
  sku_key: string;
  article: string;
  name: string;
  length_mm: number | null;
  diameter_mm: number | null;
  outer_diameter_mm: number | null;
  insulation_mm: number | null;
  steel_grade: string | null;
  material: string | null;
  wall_thickness_mm: string | null;
  outer_material: string | null;
  outer_steel_grade: string | null;
  outer_wall_thickness_mm: string | null;
  price_rub: string | null;
  stock_status: string;
  primary_image: MediaItem | null;
};

export type Product = {
  id: string;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  name: string;
  slug: string;
  short_description: string | null;
  description: string | null;
  brand: string | null;
  material: string | null;
  steel_grade: string | null;
  wall_thickness_mm: string | null;
  diameter_mm: number | null;
  contour: string | null;
  insulation_mm: number | null;
  max_temperature_c: number | null;
  product_kind: string | null;
  purpose: string[];
  extra_attributes: Record<string, unknown>;
  application_tags: string[];
  compatibility_notes: string | null;
  skus: SKU[];
  compact_skus: CompactSKU[];
  compatible_products: CompatibleProduct[];
};

export function productSkus(product: Pick<Product, "skus" | "compact_skus">): SKU[] {
  if (!product.compact_skus.length) {
    return product.skus;
  }
  const detailedById = new Map(product.skus.map((sku) => [sku.id, sku]));
  return product.compact_skus.map((row) => {
    const detailed = detailedById.get(row[0]);
    if (detailed) {
      return detailed;
    }
    return {
      id: row[0],
      article: row[1],
      name: row[1],
      slug: null,
      material: row[2],
      steel_grade: row[3],
      wall_thickness_mm: row[4],
      diameter_mm: row[5],
      outer_diameter_mm: row[6],
      contour: row[7],
      insulation_mm: row[8],
      length_mm: row[9],
      angle_deg: row[10],
      price_rub: row[11],
      stock_status: row[12],
      attributes: row[13],
      compatibility_messages: [],
    };
  });
}

const apiBaseUrl = process.env.API_BASE_URL ?? "http://localhost:8000";

export async function getCatalogTree(): Promise<CategoryNode[]> {
  const response = await fetch(`${apiBaseUrl}/api/v1/catalog/tree`, {
    next: { revalidate: 60 },
  });

  if (!response.ok) {
    throw new Error("Failed to load catalog tree");
  }

  const data = (await response.json()) as CatalogTreeResponse;
  return data.items;
}

export async function getProducts({
  limit = 48,
  offset = 0,
  productKind,
  category,
  search,
  diameter,
  steelGrade,
  material,
  outerSteelGrade,
  outerMaterial,
  length,
  wallThickness,
  outerWallThickness,
  angle,
  insulation,
  contour,
  preferredDiameter,
  preferredSteelGrade,
  preferredMaterial,
  preferredOuterSteelGrade,
  preferredOuterMaterial,
}: {
  limit?: number;
  offset?: number;
  productKind?: string;
  category?: string;
  search?: string;
  diameter?: string;
  steelGrade?: string;
  material?: string;
  outerSteelGrade?: string;
  outerMaterial?: string;
  length?: string;
  wallThickness?: string;
  outerWallThickness?: string;
  angle?: string;
  insulation?: string;
  contour?: string;
  preferredDiameter?: string;
  preferredSteelGrade?: string;
  preferredMaterial?: string;
  preferredOuterSteelGrade?: string;
  preferredOuterMaterial?: string;
} = {}): Promise<ProductListResponse> {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  if (productKind) {
    params.set("product_kind", productKind);
  }
  if (category) {
    params.set("category", category);
  }
  if (search) {
    params.set("q", search);
  }
  if (diameter) {
    params.set("diameter", diameter);
  }
  if (steelGrade) {
    params.set("steel_grade", steelGrade);
  }
  if (material) {
    params.set("material", material);
  }
  if (outerSteelGrade) {
    params.set("outer_steel_grade", outerSteelGrade);
  }
  if (outerMaterial) {
    params.set("outer_material", outerMaterial);
  }
  if (length) {
    params.set("length_mm", length);
  }
  if (wallThickness) {
    params.set("wall_thickness_mm", wallThickness);
  }
  if (outerWallThickness) {
    params.set("outer_wall_thickness_mm", outerWallThickness);
  }
  if (angle) {
    params.set("angle_deg", angle);
  }
  if (insulation) {
    params.set("insulation_mm", insulation);
  }
  if (contour) {
    params.set("contour", contour);
  }
  if (preferredDiameter) {
    params.set("preferred_diameter", preferredDiameter);
  }
  if (preferredSteelGrade) {
    params.set("preferred_steel_grade", preferredSteelGrade);
  }
  if (preferredMaterial) {
    params.set("preferred_material", preferredMaterial);
  }
  if (preferredOuterSteelGrade) {
    params.set("preferred_outer_steel_grade", preferredOuterSteelGrade);
  }
  if (preferredOuterMaterial) {
    params.set("preferred_outer_material", preferredOuterMaterial);
  }
  const response = await fetch(`${apiBaseUrl}/api/v1/products?${params.toString()}`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Failed to load products");
  }

  return (await response.json()) as ProductListResponse;
}

export type SandwichOfferSelection = Pick<NonNullable<Parameters<typeof getProducts>[0]>,
  "length" | "material" | "steelGrade" | "outerMaterial" | "outerSteelGrade" | "outerWallThickness">;

export async function getSandwichOffers(
  diameters: string[],
  selection: SandwichOfferSelection,
): Promise<ProductListResponse> {
  const params = new URLSearchParams();
  for (const diameter of diameters) params.append("diameter", diameter);
  if (selection.length) params.set("length_mm", selection.length);
  if (selection.material) params.set("material", selection.material);
  if (selection.steelGrade) params.set("steel_grade", selection.steelGrade);
  if (selection.outerMaterial) params.set("outer_material", selection.outerMaterial);
  if (selection.outerSteelGrade) params.set("outer_steel_grade", selection.outerSteelGrade);
  if (selection.outerWallThickness) params.set("outer_wall_thickness_mm", selection.outerWallThickness);
  const response = await fetch(`${apiBaseUrl}/api/v1/products/sandwich-offers?${params}`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Failed to load sandwich offers");
  return (await response.json()) as ProductListResponse;
}

export async function getCompatibleProducts(
  productSlug: string,
  skuReference: string,
  options: { fresh?: boolean } = {},
): Promise<CompatibleProduct[]> {
  const response = await fetch(
    `${apiBaseUrl}/api/v1/products/${encodeURIComponent(productSlug)}/compatible?sku=${encodeURIComponent(skuReference)}`,
    {
      ...(options.fresh
        ? { cache: "no-store" as const }
        : { next: {
            revalidate: 300,
            tags: [`home-compatible-${productSlug}-${skuReference}`],
          } }),
    },
  );

  if (!response.ok) {
    throw new Error("Failed to load compatible products");
  }

  return (await response.json()) as CompatibleProduct[];
}

export async function getProductPreview(productSlug: string): Promise<Product | null> {
  const response = await fetch(`${apiBaseUrl}/api/v1/products/${encodeURIComponent(productSlug)}?include_compatible=false`, {
    // The family payload exceeds Next.js' 2 MB fetch-cache limit. The homepage
    // stores a compact, processed projection with unstable_cache instead.
    cache: "no-store",
  });

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error("Failed to load product preview");
  }

  return (await response.json()) as Product;
}

export async function getProductFilters(category?: string): Promise<ProductFiltersResponse> {
  const params = new URLSearchParams();
  if (category) {
    params.set("category", category);
  }
  const query = params.toString();
  const response = await fetch(`${apiBaseUrl}/api/v1/products/filters${query ? `?${query}` : ""}`, {
    next: { revalidate: 60 },
  });

  if (!response.ok) {
    throw new Error("Failed to load product filters");
  }

  return (await response.json()) as ProductFiltersResponse;
}

export async function getProduct(
  slug: string,
  sku?: string,
  diameter?: string | null,
): Promise<Product | null> {
  const params = new URLSearchParams();
  params.set("include_compatible", "false");
  params.set("compact", "true");
  if (sku) {
    params.set("sku", sku);
  }
  if (diameter) {
    params.set("diameter", diameter);
  }
  const query = params.toString();
  const response = await fetch(`${apiBaseUrl}/api/v1/products/${slug}${query ? `?${query}` : ""}`, {
    cache: "no-store",
  });

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error("Failed to load product");
  }

  return (await response.json()) as Product;
}

export async function getProductSeoPages(): Promise<ProductSeoPage[]> {
  const response = await fetch(`${apiBaseUrl}/api/v1/products/seo-pages`, {
    next: { revalidate: 3600 },
  });
  if (!response.ok) {
    throw new Error("Failed to load product SEO pages");
  }
  return (await response.json()) as ProductSeoPage[];
}

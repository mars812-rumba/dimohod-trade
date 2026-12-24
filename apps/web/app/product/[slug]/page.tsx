import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getCompatibleProducts, getProduct, productSkus, type Product, type SKU } from "@/lib/api";
import { ProductExperience } from "@/components/ProductExperience";
import {
  isUuidReference,
  parseProductRoute,
  productDiameterValue,
  productPublicPath,
  productSelectionPath,
} from "@/lib/productUrls";
import { ensureDiameterInTitle, normalizeProductParameterSpacing } from "@/lib/productMetadata";
import { productFaqItems } from "@/lib/productFaq";
import { productOfferAvailability } from "@/lib/productAvailability";
import { getReadyKits } from "@/lib/readyKits";
import { productReadyKitMemberships, productFamilyKitVariants } from "@/lib/productReadyKits";
import { purchaseMetadata } from "@/lib/commercialMetadata";

type ProductPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    from?: string | string[];
    length?: string | string[];
    sku?: string | string[];
  }>;
};

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://dimohod-trade.pro";
const appBasePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const getProductForPage = cache(getProduct);

function absoluteUrl(path: string) {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  return new URL(`${appBasePath}${path}`, appUrl).toString();
}

function textAttribute(product: Product, key: string): string | null {
  const value = product.extra_attributes[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function skuSeoAttribute(sku: SKU | null, key: string): string | null {
  const rawSeo = sku?.attributes.sku_seo;
  if (!rawSeo || typeof rawSeo !== "object") {
    return null;
  }
  const value = (rawSeo as Record<string, unknown>)[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function requestedSkuKey(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function requestedLengthMm(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function selectSku(product: Product, key?: string, diameter?: string | null, lengthMm?: number | null): SKU | null {
  const skus = productSkus(product);
  const pilotDefault = !key && lengthMm == null && product.slug === "odnostennyi-truba" && diameter === "100:"
    ? skus.find((sku) => sku.diameter_mm === 100 && sku.outer_diameter_mm === null
      && sku.length_mm === 1000 && sku.steel_grade === "AISI 304"
      && Number(sku.wall_thickness_mm) === 0.8 && sku.material === "нержавеющая сталь")
    : undefined;
  return (
    skus.find((sku) => sku.id === key || sku.article === key || sku.slug === key) ??
    pilotDefault ??
    skus.find((sku) => productDiameterValue(sku) === diameter && sku.length_mm === lengthMm) ??
    skus.find((sku) => productDiameterValue(sku) === diameter) ??
    skus.find((sku) => sku.length_mm === lengthMm) ??
    skus[0] ??
    null
  );
}

function diameterLabel(sku: SKU | null) {
  if (!sku) {
    return null;
  }
  if (sku.diameter_mm !== null && sku.outer_diameter_mm !== null) {
    return `${sku.diameter_mm}×${sku.outer_diameter_mm} мм`;
  }
  const diameter = sku.diameter_mm ?? sku.outer_diameter_mm;
  return diameter === null ? null : `${diameter} мм`;
}

function applySeoTemplate(value: string, product: Product, sku: SKU | null) {
  const diameter = diameterLabel(sku) ?? "";
  const dimensions = sku
    ? [
        sku.diameter_mm !== null ? `d=${sku.diameter_mm} мм` : null,
        sku.outer_diameter_mm !== null ? `D=${sku.outer_diameter_mm} мм` : null,
        sku.length_mm !== null ? `L=${sku.length_mm} мм` : null,
        sku.wall_thickness_mm ? `S=${sku.wall_thickness_mm} мм` : null,
      ].filter(Boolean).join(", ")
    : "";
  const replacements: Record<string, string> = {
    "{name}": product.name,
    "{article}": sku?.article ?? "",
    "{D}": sku?.outer_diameter_mm?.toString() ?? "",
    "{d}": sku?.diameter_mm?.toString() ?? "",
    "{L}": sku?.length_mm?.toString() ?? "",
    "{S}": sku?.wall_thickness_mm ?? "",
    "{thickness}": sku?.wall_thickness_mm ?? "",
    "{steel}": sku?.steel_grade ?? product.steel_grade ?? "",
    "{material}": sku?.material ?? product.material ?? "",
    "{contour}": sku?.contour ?? product.contour ?? "",
    "{angle}": sku?.angle_deg?.toString() ?? "",
    "{insulation}": sku?.insulation_mm?.toString() ?? "",
    "{diameter}": diameter,
    "{dimensions}": dimensions,
  };
  return normalizeProductParameterSpacing(Object.entries(replacements)
    .reduce((result, [token, replacement]) => result.replaceAll(token, replacement), value)
    .replace(/\s{2,}/g, " ")
    .trim());
}

function isLegacySkuSpecificSeo(value: string, product: Product) {
  if (product.skus.length <= 1 || /\{(?:d|D|diameter|dimensions)\}/.test(value)) {
    return false;
  }
  return /(?:Ø\s*)?\d{2,4}\s*[/×xх]\s*\d{2,4}/i.test(value);
}

function metadataTitle(product: Product, sku: SKU | null) {
  const skuTitle = skuSeoAttribute(sku, "seo_title");
  if (skuTitle) {
    return ensureDiameterInTitle(skuTitle, applySeoTemplate(skuTitle, product, sku), sku);
  }
  const customTitle = textAttribute(product, "seo_title");
  if (customTitle && !isLegacySkuSpecificSeo(customTitle, product)) {
    return ensureDiameterInTitle(customTitle, applySeoTemplate(customTitle, product, sku), sku);
  }
  const diameter = diameterLabel(sku);
  const length = sku?.length_mm ? `, L=${sku.length_mm}` : "";
  return `${product.name}${diameter ? ` ${diameter}` : ""}${length} — купить | Дымоход Трейд`;
}

function metadataDescription(product: Product, sku: SKU | null) {
  const skuDescription = skuSeoAttribute(sku, "seo_description");
  if (skuDescription) {
    return applySeoTemplate(skuDescription, product, sku).slice(0, 320);
  }
  const customDescription = textAttribute(product, "seo_description");
  const familyDescription = customDescription && !isLegacySkuSpecificSeo(customDescription, product)
    ? customDescription
    : product.short_description ?? product.description ?? product.name;
  const renderedFamilyDescription = applySeoTemplate(familyDescription, product, sku);
  if (!sku) {
    return renderedFamilyDescription.slice(0, 320);
  }
  const details = [
    diameterLabel(sku) ? `диаметр ${diameterLabel(sku)}` : null,
    sku.steel_grade ? `сталь ${sku.steel_grade}` : null,
    sku.wall_thickness_mm ? `толщина ${sku.wall_thickness_mm} мм` : null,
    sku.insulation_mm !== null ? `утепление ${sku.insulation_mm} мм` : null,
    `артикул ${sku.article}`,
  ].filter(Boolean);
  return `${renderedFamilyDescription.slice(0, 190)} Выбранный вариант: ${details.join(", ")}.`.slice(0, 320);
}

function productImage(product: Product, sku: SKU | null) {
  const skuMedia = sku?.attributes.sku_media;
  if (Array.isArray(skuMedia)) {
    const general = skuMedia.find(
      (value) =>
        value &&
        typeof value === "object" &&
        "url" in value &&
        "role" in value &&
        value.role === "general",
    );
    if (general && typeof general === "object" && "url" in general && typeof general.url === "string") {
      return absoluteUrl(general.url);
    }
  }
  const skuPhoto = sku?.attributes.sku_photo;
  if (skuPhoto && typeof skuPhoto === "object" && "url" in skuPhoto && typeof skuPhoto.url === "string") {
    return absoluteUrl(skuPhoto.url);
  }
  const media = product.extra_attributes.media;
  if (!Array.isArray(media)) {
    return null;
  }
  const diameterKey = sku
    ? sku.outer_diameter_mm === null
      ? sku.diameter_mm?.toString() ?? null
      : sku.diameter_mm === null
        ? null
        : `${sku.diameter_mm}/${sku.outer_diameter_mm}`
    : null;
  const item = media.find(
    (value) => {
      if (
        !value ||
        typeof value !== "object" ||
        !("url" in value) ||
        typeof value.url !== "string" ||
        !("role" in value) ||
        value.role !== "general"
      ) {
        return false;
      }
      const diameterKeys = "diameter_keys" in value && Array.isArray(value.diameter_keys)
        ? value.diameter_keys
            .filter((key: unknown): key is string => typeof key === "string")
            .map((key: string) => key.trim().replace(":", "/"))
            .filter(Boolean)
        : [];
      const lengthsMm = "lengths_mm" in value && Array.isArray(value.lengths_mm)
        ? value.lengths_mm.filter(
            (length: unknown): length is number => Number.isInteger(length) && Number(length) >= 0,
          )
        : [];
      return (
        (!diameterKeys.length || (diameterKey !== null && diameterKeys.includes(diameterKey))) &&
        (!lengthsMm.length ||
          (sku?.length_mm !== null &&
            sku?.length_mm !== undefined &&
            lengthsMm.includes(sku.length_mm)))
      );
    },
  );
  return item && typeof item === "object" && "url" in item && typeof item.url === "string"
    ? absoluteUrl(item.url)
    : null;
}

function productJsonLd(product: Product, sku: SKU | null) {
  const skus = productSkus(product);
  const familyUrl = absoluteUrl(`/product/${product.slug}`);
  const canonicalUrl = absoluteUrl(productPublicPath(product.slug, sku));
  const productGroupId = `${familyUrl}#group`;
  const productId = `${canonicalUrl}#product`;
  const breadcrumbId = `${canonicalUrl}#breadcrumb`;
  const additionalProperty = sku
    ? [
        ["L", sku.length_mm],
        ["D", sku.outer_diameter_mm],
        ["d", sku.diameter_mm],
        ["S", sku.wall_thickness_mm],
        ["Толщина изоляции", sku.insulation_mm],
      ].flatMap(([name, value]) =>
        value === null
          ? []
          : [{ "@type": "PropertyValue", name, value: String(value), unitCode: "MMT" }],
      )
    : [];
  const image = productImage(product, sku);
  const availability = productOfferAvailability(sku?.stock_status);
  const offer = sku?.price_rub && Number(sku.price_rub) > 0
    ? {
        "@type": "Offer",
        url: absoluteUrl(productSelectionPath(product.slug, sku, sku.article)),
        priceCurrency: "RUB",
        price: sku.price_rub,
        availability,
      }
    : undefined;
  const variant = sku
    ? {
        "@type": "Product",
        "@id": productId,
        name: normalizeProductParameterSpacing(skuSeoAttribute(sku, "h1") ?? sku.name),
        sku: sku.article,
        brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
        url: canonicalUrl,
        description: metadataDescription(product, sku),
        size: [diameterLabel(sku), sku.length_mm ? `L=${sku.length_mm} мм` : null]
          .filter(Boolean)
          .join(", ") || undefined,
        material: sku.steel_grade ?? sku.material ?? undefined,
        image: image ?? undefined,
        additionalProperty,
        offers: offer,
        isVariantOf: { "@id": productGroupId },
        mainEntityOfPage: { "@id": `${canonicalUrl}#webpage` },
      }
    : undefined;
  const otherVariantUrls = [...new Set(
    skus.map((item) => absoluteUrl(productPublicPath(product.slug, item))),
  )]
    .filter((url) => url !== canonicalUrl)
    .map((url) => ({ "@type": "Product", url }));
  const sizeValues = new Set(
    skus.map((item) => `${item.diameter_mm ?? ""}:${item.outer_diameter_mm ?? ""}:${item.length_mm ?? ""}`),
  );
  const materialValues = new Set(
    skus.map((item) => `${item.material ?? ""}:${item.steel_grade ?? ""}`),
  );
  const variesBy = [
    sizeValues.size > 1 ? "https://schema.org/size" : null,
    materialValues.size > 1 ? "https://schema.org/material" : null,
  ].filter((value): value is string => Boolean(value));
  const faq = productFaqItems(product, sku);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ProductGroup",
        "@id": productGroupId,
        productGroupID: product.id,
        name: product.name,
        description: product.description ?? product.short_description ?? product.name,
        brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
        variesBy: variesBy.length ? variesBy : undefined,
        hasVariant: variant ? [variant, ...otherVariantUrls] : otherVariantUrls,
      },
      {
        "@type": "WebPage",
        "@id": `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: metadataTitle(product, sku),
        description: metadataDescription(product, sku),
        inLanguage: "ru-RU",
        isPartOf: { "@id": `${new URL(appUrl).origin}/#website` },
        breadcrumb: { "@id": breadcrumbId },
        mainEntity: { "@id": productId },
      },
      {
        "@type": "BreadcrumbList",
        "@id": breadcrumbId,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Главная", item: absoluteUrl("/") },
          { "@type": "ListItem", position: 2, name: "Каталог", item: absoluteUrl("/catalog") },
          {
            "@type": "ListItem",
            position: 3,
            name: product.category.name,
            item: absoluteUrl(`/catalog/${product.category.slug}`),
          },
          { "@type": "ListItem", position: 4, name: product.name, item: canonicalUrl },
        ],
      },
      ...(faq.length ? [{
        "@type": "FAQPage",
        "@id": `${canonicalUrl}#faq`,
        url: canonicalUrl,
        mainEntity: faq.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.a,
          },
        })),
      }] : []),
    ],
  };
}

export async function generateMetadata({ params, searchParams }: ProductPageProps): Promise<Metadata> {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const route = parseProductRoute(slug);
  const initialSkuKey = requestedSkuKey(query.sku) ?? route.legacySku ?? undefined;
  const initialLengthMm = requestedLengthMm(query.length);
  const product = await getProductForPage(route.familySlug, initialSkuKey, route.diameter);
  if (!product) {
    notFound();
  }
  const sku = selectSku(product, initialSkuKey, route.diameter, initialLengthMm);
  const { title, description } = purchaseMetadata(metadataTitle(product, sku), metadataDescription(product, sku));
  const image = productImage(product, sku);
  const canonicalPath = productPublicPath(product.slug, sku);

  return {
    title,
    description,
    alternates: { canonical: absoluteUrl(canonicalPath) },
    robots: initialSkuKey || route.legacySku || initialLengthMm !== null
      ? { index: false, follow: true }
      : { index: true, follow: true },
    openGraph: {
      type: "website",
      title,
      description,
      url: absoluteUrl(canonicalPath),
      images: image ? [{ url: image, alt: product.name }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: image ? [image] : undefined,
    },
  };
}

export default async function ProductPage({ params, searchParams }: ProductPageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const route = parseProductRoute(slug);
  const initialSkuKey = requestedSkuKey(query.sku) ?? route.legacySku ?? undefined;
  const fromQuickEstimate = requestedSkuKey(query.from) === "quick-estimate";
  const initialLengthMm = requestedLengthMm(query.length);
  const product = await getProductForPage(route.familySlug, initialSkuKey, route.diameter);

  if (!product) {
    notFound();
  }

  const initialSku = selectSku(product, initialSkuKey, route.diameter, initialLengthMm);
  if (!initialSku) {
    notFound();
  }

  const canonicalPath = productPublicPath(product.slug, initialSku);
  const currentPath = `/product/${slug}`;
  if (currentPath !== canonicalPath || isUuidReference(initialSkuKey)) {
    const article = initialSkuKey && !isUuidReference(initialSkuKey) ? initialSku.article : null;
    const target = productSelectionPath(product.slug, initialSku, article);
    redirect(fromQuickEstimate
      ? `${target}${target.includes("?") ? "&" : "?"}from=quick-estimate`
      : target);
  }
  const jsonLd = productJsonLd(product, initialSku);
  // Render the selected variant's existing compatibility rules on the server.
  // Do not cache prices here or make a failed recommendations request hide the
  // main product; the client can retry through its existing loading mechanism.
  const [compatibleProducts, publishedKits] = await Promise.all([
    getCompatibleProducts(product.slug, initialSku.id, { fresh: true })
    .catch(() => {
      console.warn("Product compatibility unavailable during server rendering");
      return [];
    }),
    getReadyKits().catch(() => {
      console.warn("Published ready-kit specifications unavailable during server rendering");
      return [];
    }),
  ]);
  const initialProduct = { ...product, compatible_products: compatibleProducts };

  return (
    <>
      <script
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        type="application/ld+json"
      />
      <ProductExperience
        product={initialProduct}
        initialSkuKey={initialSku.id}
        readyKitMemberships={productReadyKitMemberships(publishedKits)}
        familyKitVariants={productFamilyKitVariants(publishedKits, product.slug)}
        returnToQuickEstimate={fromQuickEstimate}
      />
    </>
  );
}

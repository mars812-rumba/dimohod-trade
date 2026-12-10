import Link from "next/link";
import { ArrowRight, ChevronDown, ImageOff, Sparkles } from "lucide-react";
import type { ProductListItem } from "@/lib/api";
import { isLaserWeldedPipe, steelWithThicknessLabel } from "@/lib/productLabels";
import { productSelectionPath } from "@/lib/productUrls";
import { steelSelectionBadges } from "@/lib/steelSelection";
import { YandexRatingBadge } from "@/components/YandexRatingBadge";
import { CartAddButton } from "@/components/CartAddButton";

const appBasePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const VISIBLE_DIAMETER_COUNT = 6;

export type CatalogDiameterLink = {
  href: string;
  label: string;
};

function publicMediaUrl(url: string) {
  return url.startsWith("/media/") ? `${appBasePath}${url}` : url;
}

function formatPrice(value: string | null) {
  if (value === null || Number(value) <= 0) {
    return "Цена по запросу";
  }
  return new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(Number(value));
}

function stockLabel(value: string | null) {
  if (!value || value === "unknown") {
    return null;
  }
  return {
    in_stock: "В наличии",
    out_of_stock: "Нет в наличии",
    on_order: "Под заказ",
  }[value] ?? value;
}

function executionCountLabel(count: number) {
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return `${count} исполнений`;
  if (last === 1) return `${count} исполнение`;
  if (last >= 2 && last <= 4) return `${count} исполнения`;
  return `${count} исполнений`;
}

function textAttribute(attributes: Record<string, unknown>, key: string) {
  const value = attributes[key];
  return typeof value === "string" || typeof value === "number" ? String(value) : null;
}

function decimalLabel(value: string | number) {
  const parsed = Number(value);
  return Number.isFinite(parsed)
    ? new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(parsed)
    : String(value).replace(".", ",");
}

function catalogSpecs(product: ProductListItem, limit = 5) {
  const attributes = product.attributes;
  const diameter = product.diameter_mm
    ? product.outer_diameter_mm
      ? `Ø ${product.diameter_mm}/${product.outer_diameter_mm} мм`
      : `Ø ${product.diameter_mm} мм`
    : null;
  const diameterRange = diameter ? null : textAttribute(attributes, "diameter_range");
  const baseSize = textAttribute(attributes, "base_size");
  const sizeRange = baseSize ? null : textAttribute(attributes, "size_range");
  const execution = textAttribute(attributes, "execution");
  const maxRoofAngle = textAttribute(attributes, "max_roof_angle_deg");
  const outerSteelGrade = textAttribute(attributes, "outer_steel_grade");
  const outerMaterial = textAttribute(attributes, "outer_material");
  const outerWallThickness = textAttribute(attributes, "outer_wall_thickness_mm");
  const outerSteelLabel = steelWithThicknessLabel(outerSteelGrade, outerWallThickness);

  return [
    diameter,
    diameterRange ? `Ø ${diameterRange}` : null,
    product.length_mm !== null ? `Длина ${product.length_mm} мм` : null,
    product.angle_deg !== null ? `Угол ${product.angle_deg}°` : null,
    baseSize ? `Основание ${baseSize}` : null,
    sizeRange ? `Размер ${sizeRange}` : null,
    execution ? `Исполнение ${execution}` : null,
    maxRoofAngle ? `Угол кровли до ${maxRoofAngle}°` : null,
    product.insulation_mm !== null ? `Утепление ${product.insulation_mm} мм` : null,
    product.steel_grade ? `Внутренняя сталь ${product.steel_grade}` : null,
    outerSteelLabel ? `Наружная сталь ${outerSteelLabel}` : null,
    !product.steel_grade && product.material ? `Материал внутренней трубы ${product.material}` : null,
    !outerSteelGrade && outerMaterial ? `Материал наружной трубы ${outerMaterial}` : null,
    product.wall_thickness_mm
      ? `Внутренняя труба ${decimalLabel(product.wall_thickness_mm)} мм`
      : null,
    !outerSteelLabel && outerWallThickness
      ? `Наружная труба ${decimalLabel(outerWallThickness)} мм`
      : null,
    stockLabel(product.stock_status),
  ]
    .filter((value): value is string => Boolean(value))
    .filter((value, index, values) => values.indexOf(value) === index)
    .slice(0, limit);
}

export function CatalogProductCard({
  product,
  diameterLinks = [],
  showLength = false,
}: {
  product: ProductListItem;
  diameterLinks?: CatalogDiameterLink[];
  showLength?: boolean;
}) {
  const specs = catalogSpecs(product, showLength ? 7 : 5);
  const steelBadges = steelSelectionBadges(product);
  const hasLaserWeldedSeam = isLaserWeldedPipe(product);
  const href = productSelectionPath(product.slug, product, product.selected_sku);

  const imageUrl = product.primary_image
    ? publicMediaUrl(product.primary_image.thumbnail_url ?? product.primary_image.url)
    : null;
  const price = product.price_rub && Number(product.price_rub) > 0 ? Number(product.price_rub) : null;

  return (
    <article className="catalog-product-card">
      <Link className="catalog-product-media-link" href={href}>
        <div className="catalog-product-media">
        <YandexRatingBadge />
        {product.primary_image ? (
          <img
            className="catalog-product-photo"
            src={publicMediaUrl(product.primary_image.thumbnail_url ?? product.primary_image.url)}
            alt={product.primary_image.alt ?? `${product.name} — общий вид`}
            width={product.primary_image.width ?? undefined}
            height={product.primary_image.height ?? undefined}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <span className="catalog-product-photo-placeholder">
            <ImageOff aria-hidden="true" size={24} strokeWidth={1.6} />
            Фото уточняется
          </span>
        )}
        {hasLaserWeldedSeam ? (
          <div className="product-image-technology-badge catalog-product-technology-badge">
            <Sparkles aria-hidden="true" size={12} strokeWidth={1.8} />
            <span>Лазерная сварка шва</span>
          </div>
        ) : null}
        {steelBadges.length > 0 ? (
          <div
            className="product-image-badges catalog-product-image-badges"
            role="group"
            aria-label="Характеристики варианта"
          >
            {steelBadges.map((badge) => (
              <span
                className={`product-image-badge product-image-badge-${badge.tone}`}
                key={`${badge.tone}-${badge.label}`}
              >
                {badge.label}
              </span>
            ))}
          </div>
        ) : null}
        </div>
      </Link>
      <div className="catalog-product-body">
        <p className="meta">{product.category.name}</p>
        <h3><Link href={href}>{product.name}{showLength && product.length_mm !== null ? ` — ${product.length_mm} мм` : ""}</Link></h3>
        {diameterLinks.length ? (
          <nav
            aria-label={`Диаметры для ${product.name}`}
            className="catalog-product-diameters"
          >
            <div className="catalog-product-diameter-row">
              {diameterLinks.slice(0, VISIBLE_DIAMETER_COUNT).map((item) => (
                <Link
                  aria-label={`${product.name}, диаметр ${item.label} мм`}
                  href={item.href}
                  key={item.href}
                >
                  {item.label}
                </Link>
              ))}
            </div>
            {diameterLinks.length > VISIBLE_DIAMETER_COUNT ? (
              <details className="catalog-product-diameter-more">
                <summary>
                  Все диаметры
                  <ChevronDown aria-hidden="true" size={14} strokeWidth={1.8} />
                </summary>
                <div className="catalog-product-diameter-row">
                  {diameterLinks.slice(VISIBLE_DIAMETER_COUNT).map((item) => (
                    <Link
                      aria-label={`${product.name}, диаметр ${item.label} мм`}
                      href={item.href}
                      key={item.href}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </details>
            ) : null}
          </nav>
        ) : null}
        <div className="catalog-product-specs">
          {specs.map((spec) => (
            <span className="chip" key={spec}>
              {spec}
            </span>
          ))}
        </div>
          <div className="catalog-product-footer">
          <strong>{formatPrice(product.price_rub)}</strong>
          <Link href={href}>
            {showLength ? "Открыть" : executionCountLabel(product.sku_count)} <ArrowRight size={14} />
          </Link>
          </div>
      </div>
      {product.selected_sku_id && product.selected_sku ? (
        <CartAddButton
          className="catalog-cart-add"
          compact
          item={{
            skuId: product.selected_sku_id,
            productId: product.id,
            productSlug: product.slug,
            productName: product.name,
            article: product.article ?? product.selected_sku,
            skuName: product.name,
            unitPriceRub: price,
            characteristics: catalogSpecs(product, 30),
            imageUrl,
          }}
        />
      ) : (
        <Link className="catalog-cart-select" href={href}>Выбрать исполнение</Link>
      )}
    </article>
  );
}

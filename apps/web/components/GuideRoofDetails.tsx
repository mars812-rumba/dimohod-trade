import Image from "next/image";
import Link from "next/link";
import { unstable_cache } from "next/cache";
import { getProduct } from "@/lib/api";
import type { MediaItem } from "@/lib/api";
import { roofGuideImage } from "@/lib/roofGuideMedia";
import { getReadyKit } from "@/lib/readyKits";
import { productSelectionPath } from "@/lib/productUrls";
import { roofGuideStartLines } from "@/lib/roofGuideStart";
import styles from "./GuideRoofDetails.module.css";
import costStyles from "./GuideProjectCosts.module.css";

const passageParts = [
  {
    slug: "prohodnoy-stakan", name: "Проходной стакан",
    description: "Металлическая оболочка узла вокруг дымохода в проёме между лагами.",
  },
  {
    slug: "komplekt-vaty-dlya-prohodnogo-stakana", name: "Комплект ваты для проходного стакана",
    description: "В показанном исполнении базальтовая вата заполняет пространство между стаканом и наружной стенкой сэндвич-трубы. Материал и способ заполнения зависят от конструкции узла.",
  },
  {
    slug: "homut-v-perekrytie", name: "Хомут в перекрытие",
    description: "Охватывает наружную трубу примерно посередине высоты перекрытия. На разрезе виден как полоса поперёк трубы. Ушки загнуты под 90° и закреплены к боковым граням лаг, чтобы оставить место для верхнего фланца.",
  },
];
const roofParts = [
  { slug: "master-flesh", name: "Мастер-флеш", caption: "Под металлическим узлом" },
  { slug: "prohodnoy-uzel-krovli-upk-do-45", name: "Проходной узел кровли (УПК) до 45°", caption: "Наружная часть" },
];

// Store only the media projection, not the full family/SKU payload.
const getPartImage = unstable_cache(async (slug: string) => {
  const product = await getProduct(slug);
  return roofGuideImage(product, slug === "homut-v-perekrytie");
}, ["roof-guide-product-media-v1"], { revalidate: 300, tags: ["roof-guide-product-media"] });

async function PartImage({ slug, name }: { slug: string; name: string }) {
  const image = await getPartImage(slug).catch(() => null);
  if (!image) return null;
  return <CataloguePartImage image={image}
    name={slug === "homut-v-perekrytie" && image.role === "top" ? `${name} — вид сверху, кольцо с двумя ушками` : name} />;
}

function CataloguePartImage({ image, name }: { image: MediaItem; name: string }) {
  const base = process.env.NEXT_BASE_PATH ?? "";
  const src = image.url;
  return <Image
    src={src.startsWith("/") ? `${base}${src}` : src}
    alt={name}
    width={image.width ?? 800} height={image.height ?? 1200}
    sizes="(max-width: 560px) 140px, 220px"
    unoptimized={!src.startsWith("/") || /\.webp(?:\?|$)/i.test(src)}
  />;
}

const getStartLines = unstable_cache(async () => {
  const result = await getReadyKit("cherez-perekrytie-4m-d120");
  return roofGuideStartLines(result?.kit.lines ?? []);
}, ["roof-guide-start-v1"], { revalidate: 300, tags: ["roof-guide-start"] });

export async function GuideStoveStart() {
  const parts = await getStartLines().catch(() => roofGuideStartLines([]));
  return <ol className={styles.startParts}>
    {parts.map(part => {
      const href = part.line
        ? productSelectionPath(part.line.product_slug, part.line, part.line.article)
        : productSelectionPath(part.productSlug, part);
      return <li key={part.article}>
        <Link className={styles.startPartLink} href={href}>
          {part.line?.primary_image ? <CataloguePartImage image={part.line.primary_image} name={part.title} /> : null}
          <span>{part.title}</span>
        </Link>
        <p>{part.description}</p>
      </li>;
    })}
  </ol>;
}

export function GuideCeilingPassage() {
  const base = process.env.NEXT_BASE_PATH ?? "";
  return <>
    <figure className={styles.diagram}>
      <a href={`${base}/images/guides/ceiling-passage-section.svg`} target="_blank" rel="noopener noreferrer">
        <Image src={`${base}/images/guides/ceiling-passage-section.svg`} width={900} height={716} unoptimized
          alt="Разрез перекрытия и вид сверху: хомут охватывает трубу в середине перекрытия, ушки крепятся к боковым граням лаг" />
        <span>Открыть чертёж в полном размере →</span>
      </a>
      <figcaption>Одно из исполнений узла: проходной стакан, хомут и два фланца</figcaption>
    </figure>
    <div className={styles.tableWrap}>
      <table className={styles.partsTable}>
        <caption>Детали прохода через перекрытие</caption>
        <thead><tr><th scope="col">Деталь</th><th scope="col">Где находится и для чего нужна</th></tr></thead>
        <tbody>
          {passageParts.map(part => <tr key={part.slug}>
            <th scope="row"><Link className={styles.partLink} href={`/product/${part.slug}`}>
              <PartImage slug={part.slug} name={part.name} /><span>{part.name}</span>
            </Link></th>
            <td>{part.description}</td>
          </tr>)}
          <tr>
            <th scope="row"><Link className={styles.partLink} href="/product/flanets-dekorativnyy">
              <PartImage slug="flanets-dekorativnyy" name="Фланец декоративный" />
              <span>Верхний и нижний фланцы</span>
            </Link></th>
            <td>Закрывают проём со стороны верхнего помещения и потолка. Нижний фланец виден из комнаты.</td>
          </tr>
        </tbody>
      </table>
    </div>
  </>;
}

export function GuideRoofProducts() {
  return <div className={styles.roofParts} aria-label="Детали кровельного примыкания">
    {roofParts.map(part => <figure key={part.slug}>
      <Link href={`/product/${part.slug}`}>
        <PartImage slug={part.slug} name={part.name} />
        <span>{part.name}</span>
      </Link>
      <figcaption>{part.caption}</figcaption>
    </figure>)}
  </div>;
}

export function GuideDunayCost() {
  return <div className={`${costStyles.tableWrap} ${styles.costTable}`}>
    <table className={costStyles.table}>
      <caption>Стоимость дымохода и монтажа в СНТ «Дунай»</caption>
      <thead><tr><th scope="col">Позиция по заказу</th><th scope="col">Стоимость</th></tr></thead>
      <tbody>
        <tr><th scope="row">Комплект дымохода с порошковой покраской</th><td>97 500 ₽</td></tr>
        <tr><th scope="row">Монтаж</th><td>35 000 ₽</td></tr>
      </tbody>
      <tfoot><tr><th scope="row">Итого</th><td>132 500 ₽</td></tr></tfoot>
    </table>
  </div>;
}

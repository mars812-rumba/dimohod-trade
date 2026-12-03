import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { unstable_cache } from "next/cache";
import { getProduct } from "@/lib/api";
import { roofGuideImage } from "@/lib/roofGuideMedia";
import { vaskelovoCost } from "@/lib/vaskelovoGuide";
import styles from "./GuideRoofDetails.module.css";
import costStyles from "./GuideProjectCosts.module.css";
import partStyles from "./GuideVaskelovoDetails.module.css";

const getThumbnail = unstable_cache(async (slug: string) => {
  const product = await getProduct(slug);
  return roofGuideImage(product);
}, ["vaskelovo-catalogue-thumbnails-v1"], { revalidate: 300, tags: ["vaskelovo-catalogue-thumbnails"] });

export async function GuideVaskelovoPart({ slug, label, href, description }: {
  slug: string; label: string; href: string; description: string;
}) {
  const media = await getThumbnail(slug).catch(() => null);
  const base = process.env.NEXT_BASE_PATH ?? "";
  return <Link className={`${partStyles.part}${media ? "" : ` ${partStyles.withoutImage}`}`} href={href}>
      {media ? <Image
        src={media.url.startsWith("/") ? `${base}${media.url}` : media.url}
        alt=""
        width={media.width ?? 800} height={media.height ?? 1200}
        sizes="(max-width: 560px) 80px, 112px"
        unoptimized={!media.url.startsWith("/") || /\.webp(?:\?|$)/i.test(media.url)}
      /> : null}
      <span className={partStyles.copy}>
        <span className={partStyles.title}>{label} <ArrowRight size={16} aria-hidden /></span>
        <span className={partStyles.description}>{description}</span>
      </span>
  </Link>;
}

export function GuideVaskelovoPassage() {
  const base = process.env.NEXT_BASE_PATH ?? "";
  return <figure className={styles.diagram}>
    <a href={`${base}/images/guides/wall-passage-vaskelovo.svg`} target="_blank" rel="noopener noreferrer">
      <Image src={`${base}/images/guides/wall-passage-vaskelovo.svg`} width={1000} height={750} unoptimized
        alt="Условный разрез прохода через стену: соединение от печи, опорная заглушка, защитная плита, проходной стакан с фланцами, изоляция, сэндвич-труба и наружный тройник" />
      <span>Открыть схему в полном размере →</span>
    </a>
    <figcaption>Условный разрез без монтажных размеров</figcaption>
  </figure>;
}

export function GuideChimneyHeight() {
  const base = process.env.NEXT_BASE_PATH ?? "";
  return <figure className={styles.diagram}>
    <a href={`${base}/images/guides/chimney-height-ridge.svg`} target="_blank" rel="noopener noreferrer">
      <Image src={`${base}/images/guides/chimney-height-ridge.svg`} width={1000} height={660} unoptimized
        alt="Три положения печного дымохода относительно конька: до 1,5 м — минимум на 0,5 м выше конька; от 1,5 до 3 м — не ниже конька; дальше 3 м — не ниже линии 10 градусов вниз от конька" />
      <span>Увеличить схему →</span>
    </a>
    <figcaption>Минимальный уровень устья относительно конька. Расстояния измеряют по горизонтали. Условия применения — в тексте раздела.</figcaption>
  </figure>;
}

export function GuideVaskelovoCost() {
  const money = (value: number) => `${new Intl.NumberFormat("ru-RU").format(value)} ₽`;
  const rows = [
    ["Печь «Бахта» до скидки", vaskelovoCost.stoveBeforeDiscount],
    ["Дымоход, крепления и защитные материалы до скидки", vaskelovoCost.chimneyBeforeDiscount],
    ["Общая скидка на товары", -vaskelovoCost.goodsDiscount],
    ["Все товары после скидки", vaskelovoCost.goodsAfterDiscount],
    ["Установка печи и монтаж дымохода", vaskelovoCost.installation],
    ["Устройство защиты стены, лист ЦСП и профили", vaskelovoCost.wallProtection],
    ["Расходные материалы", vaskelovoCost.supplies],
    ["Доставка", vaskelovoCost.delivery],
  ] as const;
  return <div className={`${costStyles.tableWrap} ${styles.costTable}`}>
    <table className={costStyles.table}>
      <caption>Коммерческое предложение от <time dateTime={vaskelovoCost.proposalDate}>2 декабря 2026 года</time></caption>
      <thead><tr><th scope="col">Позиция</th><th scope="col">Сумма</th></tr></thead>
      <tbody>{rows.map(([label, amount]) => <tr key={label}>
        <th scope="row">{label === "Все товары после скидки" ? <strong>{label}</strong> : label}</th>
        <td>{label === "Все товары после скидки" ? <strong>{money(amount)}</strong> : money(amount)}</td>
      </tr>)}</tbody>
      <tfoot><tr><th scope="row">Итого по предложению</th><td>{money(vaskelovoCost.total)}</td></tr></tfoot>
    </table>
  </div>;
}

import Image from "next/image";
import Link from "next/link";
import { IconArrowRight as ArrowRight } from "@tabler/icons-react";
import type { ProductListItem } from "@/lib/api";
import { catalogTerminationImage, type CatalogTerminationHelp as Help } from "@/lib/catalogTerminationHelp";
import { productPublicPath } from "@/lib/productUrls";
import styles from "./CatalogTerminationHelp.module.css";

export function CatalogTerminationHelp({ help, products }: { help: Help; products: ProductListItem[] }) {
  const base = process.env.NEXT_BASE_PATH ?? "";
  return <section className={styles.help} aria-labelledby="termination-help-title" data-termination-help>
    <h2 id="termination-help-title">{help.title}</h2>
    <div className={styles.intro}>{help.paragraphs.map(text => <p key={text}>{text}</p>)}</div>
    <ul className={styles.products}>
      {help.products.map(item => {
        const product = products.find(product => product.slug === item.slug);
        if (!product) return null;
        const image = catalogTerminationImage(product);
        const url = image?.thumbnail_url || image?.url;
        return <li key={item.slug}>
          <Link href={productPublicPath(product.slug)} className={`${styles.product}${url ? "" : ` ${styles.withoutImage}`}`}>
            {url ? <Image src={url.startsWith("/") ? `${base}${url}` : url} alt=""
              width={image?.width ?? 800} height={image?.height ?? 1200}
              sizes="(max-width: 560px) 80px, 128px"
              unoptimized={!url.startsWith("/") || /\.webp(?:\?|$)/i.test(url)} /> : null}
            <div className={styles.copy}>
              <h3>{product.name}<ArrowRight size={18} aria-hidden /></h3>
              <p>{item.description}</p>
            </div>
          </Link>
        </li>;
      })}
    </ul>
    <p className={styles.selection}>{help.selection}</p>
  </section>;
}

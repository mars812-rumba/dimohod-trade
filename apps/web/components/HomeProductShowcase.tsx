import Image from "next/image";
import Link from "next/link";
import type { HomeProduct } from "@/lib/homeProducts";
import styles from "./HomeProductShowcase.module.css";

export function HomeProductShowcase({ products }: { products: HomeProduct[] }) {
  if (!products.length) return null;
  const base = process.env.NEXT_BASE_PATH ?? "";
  return <section className={styles.section} id="home-products" aria-labelledby="home-products-title">
    <div className={styles.shell}>
      <div className={styles.heading}>
        <h2 id="home-products-title">Детали дымохода по отдельности</h2>
        <Link href="/catalog">Весь каталог →</Link>
      </div>
      <ul className={styles.products}>
        {products.map(product => <li key={product.href}>
          <Link className={styles.card} href={product.href}>
            <div className={styles.photo}>
              <Image src={product.image.url.startsWith("/") ? `${base}${product.image.url}` : product.image.url}
                alt="" width={product.image.width ?? 800} height={product.image.height ?? 1200}
                sizes="(max-width: 600px) calc(100vw - 96px), (max-width: 1050px) 140px, 180px"
                unoptimized={!product.image.url.startsWith("/") || /\.webp(?:\?|$)/i.test(product.image.url)} />
            </div>
            <span className={styles.name}>{product.name}</span>
          </Link>
        </li>)}
      </ul>
    </div>
  </section>;
}

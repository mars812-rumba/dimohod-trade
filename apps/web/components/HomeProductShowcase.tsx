import Link from "next/link";
import { HomeProductImage } from "./HomeProductImage";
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
          <Link className={styles.card} href={product.href} data-sku={product.skuArticle}>
            <div className={styles.photo}>
              <HomeProductImage image={product.image} base={base} />
            </div>
            <span className={styles.name}>{product.name}</span>
            {product.details ? <span className={styles.details}>{product.details}</span> : null}
          </Link>
        </li>)}
      </ul>
    </div>
  </section>;
}

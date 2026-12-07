import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { kitPath, kitRub, type ReadyKit } from "@/lib/readyKits";
import { homeRouteKits } from "@/lib/homeRouteKits";
import styles from "./HomeReadyKitRoutes.module.css";

const basePath = process.env.NEXT_BASE_PATH ?? "";

/** Server-rendered examples from the same live catalog as /komplekty. */
export function HomeReadyKitRoutes({ kits }: { kits: ReadyKit[] }) {
  const routes = homeRouteKits(kits);
  return <section className={styles.section} id="home-routes" aria-labelledby="home-routes-title">
    <div className={styles.shell}>
      <h2 id="home-routes-title">Как пройдёт ваш дымоход?</h2>
      <div className={styles.routes}>
        {routes.map(({ title, size, kit }) => <article className={styles.card} key={title}>
          {kit ? <Link className={styles.scheme} href={kitPath(kit.slug)} aria-label={`Схема: ${title}, ${size}`}>
            <img src={`${basePath}${kit.image_path}`} alt={`Схема комплекта: ${title.toLocaleLowerCase("ru-RU")}`} width={1254} height={1254} loading="lazy" />
          </Link> : null}
          <div className={styles.body}>
            <h3>{title}</h3>
            <p className={styles.size}>{size}</p>
            <strong className={styles.price}>{kit ? kitRub(kit.total_rub) : "Цена временно недоступна"}</strong>
            {kit ? <Link className={styles.open} href={kitPath(kit.slug)}>Схема и состав <ArrowRight size={18} aria-hidden /></Link>
              : <Link className={styles.open} href="/komplekty">Посмотреть в каталоге <ArrowRight size={18} aria-hidden /></Link>}
          </div>
        </article>)}
      </div>
      <div className={styles.footer}>
        <p>Указана стоимость изделий. Монтаж рассчитывается отдельно</p>
        <Link href="/komplekty">Все комплекты и диаметры <ArrowRight size={18} aria-hidden /></Link>
      </div>
    </div>
  </section>;
}

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReadyKit } from "@/lib/readyKits";
import { homeRouteKits } from "@/lib/homeRouteKits";
import { ReadyKitGroupCard } from "./ReadyKitGroupCard";
import styles from "./HomeReadyKitRoutes.module.css";

/** All published catalogue variants remain ordinary links in the server HTML. */
export function HomeReadyKitRoutes({ kits }: { kits: ReadyKit[] }) {
  const routes = homeRouteKits(kits);
  return <section className={styles.section} id="home-routes" aria-labelledby="home-routes-title">
    <div className={styles.shell}>
      <h2 id="home-routes-title">Готовые комплекты дымоходов</h2>
      {routes.map(({ title, route, groups }) => <section className={styles.routeSection} key={route} aria-labelledby={`home-kits-${route}`}>
        <h3 id={`home-kits-${route}`}>{title}</h3>
        <div className={styles.routes}>
          {groups.map(group => <ReadyKitGroupCard key={group.key} group={group} presentation="home" />)}
        </div>
        <p className={styles.note}>Указана стоимость изделий. Монтаж рассчитывается отдельно</p>
      </section>)}
      {!routes.length ? <p className={styles.note}>Комплекты временно недоступны. Посмотрите каталог или рассчитайте свой комплект.</p> : null}
      <div className={styles.footer}>
        <Link href="/komplekty">Все комплекты и диаметры <ArrowRight size={18} aria-hidden /></Link>
      </div>
    </div>
  </section>;
}

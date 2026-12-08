import Link from "next/link";
import { getReadyKits } from "@/lib/readyKits";
import { groupReadyKits } from "@/lib/readyKitGroups";
import { ReadyKitGroupCard } from "./ReadyKitGroupCard";
import styles from "./BanyaReadyKits.module.css";
import groupStyles from "./ReadyKitGroups.module.css";

export async function BanyaReadyKits() {
  const kits = await getReadyKits().catch(() => []);
  const groups = groupReadyKits(kits).filter(group => group.key === "roof-4" || group.key === "wall-3");

  return (
    <section className={styles.section} id="banya-ready-kits" aria-labelledby="banya-ready-kits-title">
      <div className={styles.heading}>
        <h2 id="banya-ready-kits-title">Составы и цены комплектов</h2>
        <p>Два маршрута для сравнения. Цена — за изделия в составе, без монтажа и доставки. Подключение к печи и условия вашей бани проверяются отдельно.</p>
      </div>
      {groups.length ? (
        <div className={groupStyles.cards}>
          {groups.map(group => <ReadyKitGroupCard key={group.key} group={group} catalogPreview />)}
        </div>
      ) : <p>Цены сейчас недоступны. Откройте каталог комплектов или перейдите к расчёту ниже.</p>}
      <div className={styles.actions}>
        <Link href="/komplekty">Все готовые комплекты →</Link>
        <a href="#quick-estimate">Рассчитать по своим размерам →</a>
      </div>
    </section>
  );
}

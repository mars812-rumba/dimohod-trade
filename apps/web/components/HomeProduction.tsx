import Image from "next/image";
import Link from "next/link";
import styles from "./HomeProduction.module.css";

export function HomeProduction({ assetBasePath = "" }: { assetBasePath?: string }) {
  return <section className={styles.section} id="home-production" aria-labelledby="home-production-title">
    <div className={styles.shell}>
      <h2 id="home-production-title">Делаем дымоходы в Санкт-Петербурге с 2014 года</h2>
      <figure className={styles.photo}>
        <Image src={`${assetBasePath}/images/about/production-hero.webp`}
          alt="Сотрудник Дымоход Трейд у станка лазерного раскроя в петербургском цехе"
          fill sizes="(max-width: 760px) calc(100vw - 32px), (max-width: 1288px) 42vw, 510px" />
      </figure>
      <div className={styles.copy}>
        <p>В нашем цехе раскраиваем листовую нержавеющую сталь, свариваем продольные швы труб лазером и собираем элементы дымохода. Если удобнее обсудить заказ лично, приезжайте в офис при производстве. Возьмите фотографии печи или план дома — поможем подобрать комплект.</p>
        <div className={styles.warranties}>
          <p><strong>Гарантия на изделия — <span className={styles.term}>до 12 лет.</span></strong> Срок зависит от марки стали и толщины металла. Точные условия указаны в документах на заказ.</p>
          <p><strong>Гарантия на монтаж нашей бригадой — <span className={styles.term}>3 года.</span></strong></p>
        </div>
        <div className={styles.links}>
          <Link href="/about">Посмотреть производство →</Link>
          <Link href="/warranty">Условия гарантии →</Link>
        </div>
      </div>
    </div>
  </section>;
}

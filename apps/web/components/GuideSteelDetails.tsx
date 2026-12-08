import type { GuideArticle } from "@/lib/guideArticles";
import styles from "./GuideSteelDetails.module.css";

export function GuideSteelContents({ sections }: { sections: GuideArticle["sections"] }) {
  return <nav className={styles.contents} aria-label="Содержание статьи">
    <p>В этой статье</p>
    <div>{sections.map(section => <a key={section.id} href={`#${section.id}`}>{section.title}</a>)}</div>
  </nav>;
}

export function GuideSteelContours() {
  return <figure className={styles.contours} aria-labelledby="steel-contours-caption">
    <div className={styles.crossSection} aria-hidden="true">
      <div className={styles.outerRing}>
        <div className={styles.insulation}>
          <div className={styles.innerRing}>
            <div className={styles.channel}><span>Газовый<br />канал</span></div>
          </div>
        </div>
      </div>
      <span className={styles.innerMarker}>1</span>
      <span className={styles.outerMarker}>2</span>
    </div>
    <div className={styles.contourLabels}>
      <div><span className={styles.number}>1</span><div><h3>Внутренняя труба</h3><strong>AISI 304 · 0,5 / 0,8 мм</strong><p>Образует канал для продуктов сгорания.</p></div></div>
      <div><span className={styles.number}>2</span><div><h3>Наружная оболочка</h3><strong>AISI 430 · 0,5 мм</strong><p>Её марку и толщину указывают отдельно.</p></div></div>
      <span className={styles.insulationKey}>Между трубами — изоляция</span>
    </div>
    <figcaption id="steel-contours-caption">Пример трубы из каталога в разрезе. Пропорции слоёв условные, размеры изделия по схеме определять нельзя.</figcaption>
  </figure>;
}

const thicknesses = [
  { label: "0,5 мм", className: styles.thin },
  { label: "0,8 мм", className: styles.medium },
  { label: "1,0 мм", className: styles.thick },
];

export function GuideSteelFuelMap() {
  const applications = [
    { fuel: "Дрова · печь, камин, баня", grades: "AISI 304 / AISI 321", href: "#wood-stove" },
    { fuel: "Уголь", grades: "AISI 321", href: "#solid-fuel" },
    { fuel: "Газ", grades: "AISI 316 / AISI 304 / AISI 321", href: "#gas-boiler" },
    { fuel: "Дизель", grades: "AISI 316", href: "#diesel-boiler" },
  ];
  return <aside className={styles.fuels} aria-labelledby="steel-fuels-title">
    <h3 id="steel-fuels-title">С чего начинаем подбор по топливу</h3>
    <p>Эти марки мы рассматриваем при подборе изделий Дымоход Трейд. Подходящий вариант выбирают по модели отопителя и документации дымохода.</p>
    <dl>{applications.map(item => <div key={item.fuel}>
      <dt><a href={item.href}>{item.fuel}</a></dt>
      <dd>{item.grades}</dd>
    </div>)}</dl>
    <p>Если для котла предписана определённая система дымоудаления, начните с неё. Это важно и при выборе для конденсационного котла.</p>
  </aside>;
}

export function GuideSteelThickness() {
  return <figure className={styles.thickness} aria-labelledby="steel-thickness-caption">
    <div className={styles.thicknessRows}>{thicknesses.map(item => <div key={item.label}>
      <strong>{item.label}</strong>
      <div className={styles.sample} aria-hidden="true"><div className={item.className} /></div>
      <span>толщина стенки</span>
    </div>)}</div>
    <figcaption id="steel-thickness-caption">Все три толщины увеличены в одном масштабе. Схема помогает сравнить стенки, но не определяет, какая марка и толщина нужны вашему отопителю.</figcaption>
  </figure>;
}

const steps = [
  { title: "Паспорт отопителя", text: "Модель, топливо и требования к дымоходу." },
  { title: "Режим системы", text: "Температура, конденсат и давление." },
  { title: "Сталь и толщина", text: "Отдельно для внутренней трубы и оболочки." },
  { title: "Состав заказа", text: "Серия, соединения и весь маршрут." },
];

export function GuideSteelSelection() {
  return <figure className={styles.selection} aria-labelledby="steel-selection-caption">
    <ol>{steps.map((step, index) => <li key={step.title}>
      <span>{String(index + 1).padStart(2, "0")}</span>
      <div><h3>{step.title}</h3><p>{step.text}</p></div>
    </li>)}</ol>
    <figcaption id="steel-selection-caption">Сначала изучите требования вашего отопителя, затем проверьте, как они учтены в заказе.</figcaption>
  </figure>;
}

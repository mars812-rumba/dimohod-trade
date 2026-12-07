import scenarioFaqCatalog from "@/lib/scenarioFaqCatalog.json";
import { workingHoursText } from "@/lib/contactLinks";
import { InstallationTermsSection } from "@/components/InstallationTermsSection";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  IconArrowRight as ArrowRight,
  IconBuildingFactory2 as Factory,
  IconCertificate as Certificate,
  IconDownload as Download,
  IconFlame as FlameKindling,
  IconGauge as Gauge,
  IconHome as Home,
  IconMail as Mail,
  IconMapPin as MapPin,
  IconPhone as Phone,
  IconRuler as Ruler,
  IconStar as Star,
  IconTool as Wrench,
  IconTruckDelivery as TruckDelivery,
  IconBolt as Zap,
} from "@tabler/icons-react";
import { HomeWorksShowcase } from "../components/HomeWorksShowcase";
import { HomeHeroCarousel } from "../components/HomeHeroCarousel";
import { LeadForm } from "../components/LeadForm";
import { YANDEX_MAPS_RATING } from "../components/YandexRatingBadge";
import { homeDocuments } from "@/lib/homeDocuments";
import { HomeQuickEstimate } from "@/components/HomeQuickEstimate";
import { HomeReadyKitRoutes } from "@/components/HomeReadyKitRoutes";
import { getReadyKits } from "@/lib/readyKits";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Купить дымоход в СПб от производителя | Дымоход Трейд",
  description:
    "Закажите дымоход от производителя в Санкт-Петербурге: сэндвич-системы для дома и бани. Подбор комплекта, предварительная стоимость, схема и PDF-смета. Проверка перед заказом.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "ru_RU",
    url: "/",
    title: "Купить дымоход в СПб от производителя | Дымоход Трейд",
    description: "Закажите комплект дымохода для дома или бани. Предварительная стоимость, состав, схема и PDF-смета. Перед заказом специалист проверит комплектацию.",
    images: [{
      url: "/images/home/hero-projects/log-house-facade.webp",
      width: 1600,
      height: 900,
      alt: "Концептуальная визуализация наружного маршрута дымохода",
    }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Купить дымоход в СПб от производителя | Дымоход Трейд",
    description: "Закажите комплект дымохода для дома или бани. Предварительная стоимость, состав, схема и PDF-смета. Перед заказом специалист проверит комплектацию.",
    images: ["/images/home/hero-projects/log-house-facade.webp"],
  },
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://dimohod-trade.pro/#organization",
      name: "Дымоход Трейд",
      legalName: "ООО «Дымоходы-трейд плюс»",
      url: "https://dimohod-trade.pro/",
      logo: "https://dimohod-trade.pro/brand/logo-original.jpg",
      telephone: "+7 964 342-45-65",
      email: "office@dimohod-trade.pro",
      address: {
        "@type": "PostalAddress",
        streetAddress: "ул. 2-й Луч, 4, корп. 2",
        addressLocality: "Санкт-Петербург",
        addressCountry: "RU",
      },
      sameAs: ["https://yandex.ru/maps/org/dymokhod_treyd/1368513691/"],
    },
    {
      "@type": "WebSite",
      "@id": "https://dimohod-trade.pro/#website",
      url: "https://dimohod-trade.pro/",
      name: "Дымоход Трейд",
      inLanguage: "ru-RU",
      publisher: { "@id": "https://dimohod-trade.pro/#organization" },
    },
    {
      "@type": "WebPage",
      "@id": "https://dimohod-trade.pro/#webpage",
      url: "https://dimohod-trade.pro/",
      name: "Дымоход Трейд — подбор комплекта дымохода",
      description:
        "Подбор дымохода по отопителю и маршруту: схема, состав комплекта и предварительная смета.",
      inLanguage: "ru-RU",
      isPartOf: { "@id": "https://dimohod-trade.pro/#website" },
      about: { "@id": "https://dimohod-trade.pro/#organization" },
    },
  ],
};

const scenarios = [
  {
    icon: FlameKindling,
    slug: "banya",
    title: "Баня и сауна",
    text: "Модель банной печи, параметры патрубка и маршрут через конструкции объекта.",
    image: "/images/solutions/banya/bathhouse-interior.webp",
    href: "/solutions/banya",
  },
  {
    icon: Home,
    slug: "dom",
    title: "Частный дом",
    text: "Выберите печь, камин или котёл и перейдите к подходящему сценарию.",
    image: "/images/home/scenario-dom-dark-user.webp",
    href: "/solutions/dom",
  },
  {
    icon: FlameKindling,
    slug: "pech",
    title: "Отопительная печь",
    text: "Паспорт отопителя, точка подключения и маршрут через помещения дома.",
    image: "/images/home/scenario-pech-installed-stove.webp",
    href: "/solutions/pech",
  },
  {
    icon: Home,
    slug: "kamin",
    title: "Камин",
    text: "Модель топки, место подключения, новая трасса или существующий канал.",
    image: "/images/works/object-6/06.webp",
    href: "/solutions/kamin",
  },
  {
    icon: FlameKindling,
    slug: "mangalnaya-zona",
    title: "Мангальная зона",
    text: "Вытяжной зонт, дымоход и оборудование по фотографиям и размерам объекта.",
    image: "/images/solutions/mangal/hero.webp",
    href: "/solutions/mangalnaya-zona",
  },
  {
    icon: Zap,
    slug: "tt-kotel",
    title: "Твердотопливный котёл",
    text: "Точная модель котла, параметры патрубка и полный маршрут дымохода.",
    image: "/images/home/scenario-tt-kotel-user.webp",
    href: "/solutions/tverdotoplivny-kotel",
  },
  {
    icon: Gauge,
    slug: "gaz",
    title: "Газовый котёл",
    text: "Документация модели и разрешённая производителем конфигурация системы.",
    image: "/images/home/scenario-gaz-user.webp",
    href: "/solutions/gazovyy-kotel",
  },
  {
    icon: Factory,
    slug: "promyshlennye-dymohody",
    title: "Промышленные дымоходы",
    text: "Трубы, узлы и несущие конструкции по чертежу, спецификации или фото объекта.",
    image: "/images/home/hero-projects/industrial-facade.webp",
    href: "/promyshlennye-dymohody",
  },
];

const faq = scenarioFaqCatalog["/"].items;

const yandexReviews = [
  {
    author: "Иван Семёнович Крузенштерн",
    date: "4 июля",
    rating: 5,
    summary:
      "Отметил качество материалов, точную стыковку деталей, выбор исполнения и возможность заказать монтаж.",
  },
  {
    author: "Алексей Чуб",
    date: "28 февраля 2025",
    rating: 5,
    summary:
      "Положительно оценил скорость, качество, рыночные цены и профессиональную работу замерщика.",
  },
  {
    author: "Артем Богданов",
    date: "31 марта 2025",
    rating: 5,
    summary:
      "Заказывает здесь с 2018 года; отметил нестандартное изготовление, выбор AISI 304 для наружного контура и цены.",
  },
  {
    author: "Евгений М.",
    date: "6 июня",
    rating: 5,
    summary:
      "Приехал без предварительной записи, получил консультацию, а заказ изготовили примерно за полчаса.",
  },
  {
    author: "Глеб Борисыч",
    date: "7 марта 2025",
    rating: 5,
    summary:
      "Давно сотрудничает с компанией; положительно оценил качество, сроки выполнения и ответственность.",
  },
];

const basePath = process.env.NEXT_BASE_PATH ?? "";
const assetUrl = (path: string) => `${basePath}${path}`;

export default async function HomePage() {
  const kits = await getReadyKits().catch(() => []);
  return (
    <>
      <script
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd).replace(/</g, "\\u003c") }}
        type="application/ld+json"
      />
      <main className={styles.main}>
        <HomeHeroCarousel assetBasePath={basePath} calculationHref="#quick-estimate" />

        <HomeQuickEstimate
          presentation="home"
          assetBasePath={basePath}
          introEyebrow=""
          introTitle="Рассчитайте стоимость вашего комплекта"
          introDescription=""
          leadSource="homepage-quick-estimate"
        />

        <HomeReadyKitRoutes kits={kits} />

        <section className={styles.worksSection} aria-labelledby="works-title">
          <div className={styles.shell}>
            <div className={styles.sectionHeading}>
              <div><h2 id="works-title">Сколько стоили дымоход и монтаж на наших объектах</h2></div>
            </div>
            <HomeWorksShowcase />
          </div>
        </section>

        <section className={styles.estimateExplanation} aria-labelledby="estimate-explanation-title">
          <div className={styles.shell}>
            <h2 id="estimate-explanation-title">Что входит в предварительную цену</h2>
            <p>Быстрый расчёт показывает состав и стоимость изделий по вашим ответам.
              Принятые размеры и допущения указаны рядом с результатом. Монтаж рассчитывается отдельно.</p>
            <p>Перед заказом специалист уточнит модель печи, размеры и условия прохода дымохода,
              проверит совместимость деталей и согласует окончательную смету.</p>
          </div>
        </section>

      <section className={styles.scenarioSection}>
        <div className={styles.shell}>
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.overline}>Начните с источника тепла</p>
              <h2>У каждого дома — свой маршрут.</h2>
            </div>
            <p>
              Не обязательно знать названия деталей. Выберите, для чего нужен дымоход, — подскажем, какие размеры и сведения об отопителе подготовить для подбора.
            </p>
          </div>

          <div className={styles.scenarioGrid}>
            {scenarios.map((scenario) => {
              const Icon = scenario.icon;
              return (
                <Link
                  key={scenario.slug}
                  className={styles.scenarioCard}
                  href={scenario.href}
                >
                  <span className={styles.scenarioImage}>
                    <Image
                      src={assetUrl(scenario.image)}
                      alt=""
                      fill
                      loading="lazy"
                      quality={72}
                      sizes="(max-width: 720px) calc(100vw - 28px), (max-width: 1020px) 50vw, 33vw"
                    />
                    <span className={styles.scenarioIcon}>
                      <Icon size={20} />
                    </span>
                  </span>
                  <span className={styles.scenarioBody}>
                    <strong>{scenario.title}</strong>
                    <small>{scenario.text}</small>
                    <span>
                      Открыть сценарий <ArrowRight size={15} aria-hidden />
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className={styles.calculatorEntrySection} id="calculator">
        <div className={styles.shell}>
          <div className={styles.calculatorEntry}>
            <div>
              <p className={styles.overline}>Расчёт по вашим замерам</p>
              <h2>Соберите дымоход на отдельном рабочем экране.</h2>
              <p>
                Конфигуратор откроет сохранённые замеры и покажет предварительную схему дымохода,
                состав комплекта, цены доступных позиций и PDF-смету.
              </p>
              <div className={styles.calculatorEntryActions}>
                <Link className={styles.primaryButton} href="/configurator">
                  Открыть конфигуратор <ArrowRight aria-hidden size={17} />
                </Link>
                <Link className={styles.secondaryButton} href="/zamery">
                  <Ruler aria-hidden size={17} /> Мои замеры
                </Link>
              </div>
            </div>
            <ol className={styles.calculatorEntryResults} aria-label="Результат конфигуратора">
              <li><span>01</span><strong>Схема дымохода</strong></li>
              <li><span>02</span><strong>Комплект из позиций каталога</strong></li>
              <li><span>03</span><strong>PDF и отправка менеджеру</strong></li>
            </ol>
          </div>
        </div>
      </section>

      <InstallationTermsSection compact />

      <section className={styles.reviewsSection} aria-labelledby="reviews-title">
        <div className={styles.shell}>
          <div className={styles.reviewsLayout}>
            <div className={styles.reviewsIntro}>
              <div className={styles.reviewsMark}>
                <Image
                  src="/images/home/yandex-maps-icon-user-v6.png"
                  alt="Яндекс Карты"
                  width={1280}
                  height={1280}
                />
              </div>
              <h2 id="reviews-title">Что пишут наши клиенты.</h2>
              <p>
                Кратко пересказали опубликованные отзывы из карточки «Дымоход-Трейд».
                Оригиналы и актуальный рейтинг доступны на Яндекс Картах.
              </p>
              <div
                className={styles.reviewsRating}
                role="group"
                aria-label={`Рейтинг ${YANDEX_MAPS_RATING} из 5`}
              >
                <strong>{YANDEX_MAPS_RATING}</strong>
                <div>
                  <span className={styles.reviewsStars} aria-hidden>
                    {Array.from({ length: 5 }, (_, index) => (
                      <Star key={index} size={17} fill="currentColor" />
                    ))}
                  </span>
                  <small>47 отзывов · 89 оценок · данные на 12.08.2026</small>
                </div>
              </div>
              <a
                className={styles.reviewsLink}
                href="https://yandex.ru/maps/org/dymokhod_treyd/1368513691/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Все отзывы на Яндекс Картах <ArrowRight size={17} aria-hidden />
              </a>
            </div>

            <div className={styles.reviewsWidget}>
              <div
                className={styles.reviewsCarousel}
                role="region"
                aria-label="Отзывы клиентов. Прокручивайте горизонтально"
                tabIndex={0}
              >
                <div className={styles.reviewsTrack}>
                  {yandexReviews.map((review) => (
                    <article className={styles.reviewCard} key={`${review.author}-${review.date}`}>
                      <div className={styles.reviewHeader}>
                        <span className={styles.reviewAvatar} aria-hidden>
                          {review.author.slice(0, 1)}
                        </span>
                        <div>
                          <h3 className={styles.reviewAuthor}>{review.author}</h3>
                          <span>{review.date}</span>
                        </div>
                      </div>
                      <div
                        className={styles.reviewStars}
                        role="img"
                        aria-label={`Оценка ${review.rating} из 5`}
                      >
                        {Array.from({ length: 5 }, (_, index) => (
                          <Star
                            key={index}
                            aria-hidden="true"
                            size={18}
                            fill={index < review.rating ? "currentColor" : "none"}
                          />
                        ))}
                      </div>
                      <p>{review.summary}</p>
                      <a
                        href="https://yandex.ru/maps/org/dymokhod_treyd/1368513691/reviews/"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Оригинал на Яндекс Картах <ArrowRight size={15} aria-hidden />
                      </a>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.documentsSection} aria-labelledby="documents-title">
        <div className={styles.shell}>
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.overline}>Документы производителя</p>
              <h2 id="documents-title">Сертификаты и документы.</h2>
            </div>
            <p>
              Основной сертификат описывает область выпускаемой продукции. Документы на металл
              относятся к указанным в них партиям и размещены для ознакомления.
            </p>
          </div>
          <div className={styles.documentsGrid}>
            {homeDocuments.map((document) => (
              <article
                className={`${styles.documentCard} ${document.featured ? styles.documentCardFeatured : ""}`}
                key={document.id}
              >
                <a
                  className={styles.documentPreview}
                  href={assetUrl(document.previewUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Открыть документ: ${document.title}`}
                >
                  <Image
                    src={document.previewUrl}
                    alt={`Превью документа «${document.title}»`}
                    width={document.featured ? 800 : 905}
                    height={document.featured ? 1141 : 1280}
                  />
                  {document.featured ? (
                    <span className={styles.documentSeal}>
                      <Certificate size={16} aria-hidden /> Основной сертификат
                    </span>
                  ) : null}
                </a>
                <div className={styles.documentBody}>
                  <span>{document.eyebrow}</span>
                  <h3>{document.title}</h3>
                  <p>{document.description}</p>
                  <div className={styles.documentActions}>
                    <a href={assetUrl(document.previewUrl)} target="_blank" rel="noopener noreferrer">
                      Открыть <ArrowRight size={15} aria-hidden />
                    </a>
                    <a href={assetUrl(document.originalUrl)} download>
                      <Download size={15} aria-hidden /> Скачать оригинал
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.faqSection}>
        <div className={styles.shell}>
          <div className={styles.sectionHeading}><div><h2>{scenarioFaqCatalog["/"].title}</h2></div><p>Ответы о стоимости, составе заказа, доставке и проверке перед покупкой.</p></div>
          <div className={styles.faqList}>{faq.map((item) => (
            <details key={item.id}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
              {item.links.map((link) => <p key={link.href}><Link href={link.href}>{link.label}</Link></p>)}
            </details>
          ))}</div>
        </div>
      </section>

      <section className={styles.contactSection}>
        <div className={styles.shell}>
          <div className={styles.contactCard} id="send-materials">
            <div className={styles.contactMark}>
              <Ruler size={30} />
              <Wrench size={28} />
            </div>
            <div>
              <p className={styles.overline}>Есть фото печи или схема дома?</p>
              <h2>Нужна помощь с подбором? Оставьте заявку.</h2>
              <p>
                Оставьте контакты — менеджер перезвонит и уточнит данные для подбора.
                Если есть фото, план или паспорт печи, прикрепите их по желанию.
              </p>
            </div>
            <LeadForm source="homepage-materials" compact />
            <p>{workingHoursText}</p>
            <div className={styles.contactAlternatives}><a href="tel:+79643424565"><Phone aria-hidden size={16} /> +7 (964) 342-45-65</a><a href="tel:+78126424565"><Phone aria-hidden size={16} /> +7 (812) 642-45-65</a><a href="mailto:office@dimohod-trade.pro"><Mail aria-hidden size={16} /> office@dimohod-trade.pro</a></div>
          </div>
        </div>
      </section>

      <section className={styles.deliverySection} aria-labelledby="delivery-title">
        <div className={styles.shell}>
          <div className={styles.deliveryBand}>
            <span className={styles.deliveryMark} aria-hidden>
              <TruckDelivery size={34} strokeWidth={1.7} />
            </span>
            <div className={styles.deliveryCopy}>
              <h2 id="delivery-title">Доставка по всей России.</h2>
              <p>
                Стоимость и способ доставки рассчитываем индивидуально для каждого заказа — после
                уточнения состава комплекта и адреса получения.
              </p>
            </div>
            <a className={styles.deliveryAction} href="tel:+79643424565">
              <Phone aria-hidden size={18} />
              Уточнить доставку
            </a>
          </div>
        </div>
      </section>

      <section className={styles.mapSection} aria-labelledby="map-title">
        <div className={styles.shell}>
          <div className={styles.mapPanel}>
            <div className={styles.mapHeading}>
              <div>
                <h2 id="map-title">Дымоход-Трейд на карте.</h2>
                <p>Санкт-Петербург, ул. 2-й Луч, 4, корп. 2 · этаж 1</p>
                <p>{workingHoursText}</p>
              </div>
              <a
                href="https://yandex.ru/maps/org/dymokhod_treyd/1368513691/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Открыть в Яндекс Картах <ArrowRight size={17} aria-hidden />
              </a>
            </div>
            <div className={styles.mapFrame}>
              <iframe
                src="https://yandex.ru/map-widget/v1/?z=16&ol=biz&oid=1368513691"
                title="Дымоход-Трейд на Яндекс Картах"
                loading="lazy"
                allowFullScreen
              />
              <a
                className={styles.mapRouteCover}
                href="https://yandex.ru/maps/org/dymokhod_treyd/1368513691/"
                target="_blank"
                rel="noopener noreferrer"
              >
                <MapPin size={22} aria-hidden />
                <span>Как добраться до нас</span>
                <ArrowRight size={20} aria-hidden />
              </a>
            </div>
          </div>
        </div>
      </section>

      </main>
    </>
  );
}

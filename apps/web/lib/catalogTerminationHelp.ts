import type { MediaItem, ProductListItem } from "./api";

export type CatalogTerminationHelp = {
  title: string;
  paragraphs: string[];
  products: Array<{ slug: string; description: string }>;
  selection: string;
};

const help: Record<string, CatalogTerminationHelp> = {
  "sendvich-ogolovki-i-deflektory": {
    title: "Как выбрать оголовок для сэндвич-дымохода",
    paragraphs: [
      "У сэндвич-трубы две стенки, между которыми находится утеплитель. Верхнюю деталь подбирают по двум диаметрам. Например, 115/215 мм: дымовой канал — 115 мм, наружная оболочка — 215 мм.",
      "Слово «конус» в названиях описывает переход от широкой наружной оболочки к дымовому каналу. Три изделия отличаются тем, что находится над выходом дыма.",
    ],
    products: [
      {
        slug: "sendvich-ogolovok-konus",
        description: "Закрывает торец сэндвич-трубы вокруг дымового канала. Его выбирают, когда по схеме дымохода выход дыма сверху должен оставаться открытым.",
      },
      {
        slug: "sendvich-ogolovok-zont-konus",
        description: "Козырёк над выходом трубы прикрывает канал от дождя и снега, попадающих сверху. Такой зонт выбирают, если его допускает производитель печи.",
      },
      {
        slug: "sendvich-ogolovok-deflektor-konus",
        description: "Верхняя часть направляет воздушный поток вокруг выхода дымохода и при боковом ветре может уменьшать задувание. Возможность установки проверяют по инструкции к печи или котлу.",
      },
    ],
    selection: "Если дымоход уже установлен, пришлите фото верхнего соединения и название модели печи или котла. По этим данным поможем проверить посадку и уточнить, какой вариант допускает производитель оборудования.",
  },
  "ogolovki-i-deflektory": {
    title: "Что выбрать для одноконтурной трубы — зонт или дефлектор",
    paragraphs: [
      "Для трубы с одной стенкой в каталоге есть два варианта. Зонт прикрывает выход сверху, а дефлектор выбирают с учётом того, как боковой ветер обтекает трубу.",
    ],
    products: [
      {
        slug: "odnostennyi-ogolovok-zont",
        description: "Козырёк над трубой прикрывает открытый канал от прямых осадков. Перед установкой проверьте, допускает ли производитель печи или котла такое завершение дымохода.",
      },
      {
        slug: "odnostennyi-ogolovok-deflektor",
        description: "Его форма направляет воздушный поток вокруг выхода трубы и при боковом ветре может уменьшать задувание. Результат зависит от расположения дымохода; возможность установки проверяют по инструкции к оборудованию.",
      },
    ],
    selection: "Для подбора укажите один диаметр трубы, например 115 мм. Если дымоход уже установлен, пришлите фото верхнего соединения и название модели печи или котла. По этим данным проще проверить посадку и уточнить, какой вариант допускает производитель оборудования.",
  },
};

export function catalogTerminationHelp(categorySlug: string): CatalogTerminationHelp | null {
  return Object.hasOwn(help, categorySlug) ? help[categorySlug] : null;
}

// The explanation compares families, so a variant-specific image must not stand in for one.
export function catalogTerminationImage(product: Pick<ProductListItem, "primary_image">): MediaItem | null {
  const image = product.primary_image;
  return image?.url && !image.sku_specific && !image.diameter_specific
    && (!image.scope || image.scope === "family") ? image : null;
}

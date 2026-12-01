import type { ReadyKitLine } from "./readyKits";

// The owner's Ø120 example, checked against the published kit specification.
// This does not identify the hidden components of the photographed house.
export const roofGuideStartParts = [
  {
    article: "DT-GOLYE-09-00-D120", productSlug: "odnostennyi-truba",
    diameter_mm: 120, outer_diameter_mm: null, length_mm: 1000,
    title: "Одноконтурная разгонная труба Ø120 мм, AISI 304, 0,8 мм",
    description: "С неё начинается вертикальный участок над печью. Если патрубок печи расположен сверху, разгонную трубу подключают к нему напрямую. Если сзади — через отвод 90°. Длину подбираем индивидуально по модели печи и расстоянию от патрубка до потолка. В этом комплекте используется труба длиной 1 м.",
  },
  {
    article: "DT-GOLYE-09-11-D120", productSlug: "odnostennyi-shiber-povorotnyi",
    diameter_mm: 120, outer_diameter_mm: null, length_mm: null,
    title: "Поворотный шибер Ø120 мм",
    description: "В этом комплекте он стоит над разгонной трубой. Внутри находится поворотная заслонка для регулирования тяги. Нужен ли отдельный шибер для вашей печи, проверьте в её паспорте.",
  },
  {
    article: "DT-SW50-19-11-D120-220", productSlug: "sendvich-zaglushka-opornaya",
    diameter_mm: 120, outer_diameter_mm: 220, length_mm: null,
    title: "Опорная заглушка Ø120/220 мм",
    description: "Стоит над шибером, на переходе к сэндвичу. Закрывает снизу кольцевое пространство между стенками сэндвича, а дымовой канал диаметром 120 мм в центре остаётся открытым.",
  },
  {
    article: "DT-SW50-19-00-D120-220", productSlug: "sendvich-truba",
    diameter_mm: 120, outer_diameter_mm: 220, length_mm: 1000,
    title: "Сэндвич-труба Ø120/220 мм",
    description: "От опорной заглушки начинается утеплённый участок. За счёт изоляции и наружной оболочки диаметр трубы увеличивается до 220 мм. На фотографии переход на сэндвич расположен ещё в комнате, ниже потолка. Дальше дымоход проходит через перекрытие на чердак.",
  },
] as const;

export function roofGuideStartLines(lines: readonly ReadyKitLine[]) {
  return roofGuideStartParts.map(part => ({
    ...part,
    line: lines.find(line => line.article === part.article && line.product_slug === part.productSlug
      && line.diameter_mm === part.diameter_mm && line.outer_diameter_mm === part.outer_diameter_mm
      && line.length_mm === part.length_mm) ?? null,
  }));
}

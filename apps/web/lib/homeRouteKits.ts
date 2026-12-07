import type { ReadyKit } from "./readyKits";

/** Never substitute another diameter, route or height for the advertised example. */
export function homeRouteKits(kits: ReadyKit[]) {
  return [
    { title: "Через перекрытие и кровлю", size: "4 м, Ø115 мм", route: "roof", height: 4 },
    { title: "Через стену и по фасаду", size: "3 м вверх по фасаду, Ø115 мм", route: "wall", height: 3 },
  ].map(({ title, size, route, height }) => ({
    title, size,
    kit: kits.find(kit => kit.route === route && kit.height_m === height && kit.diameter_mm === 115) ?? null,
  }));
}

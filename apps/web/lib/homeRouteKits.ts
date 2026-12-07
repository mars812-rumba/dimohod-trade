import type { ReadyKit } from "./readyKits";
import { groupReadyKits } from "./readyKitGroups";

/** Use every published variant, with the same grouping as the kit catalogue. */
export function homeRouteKits(kits: ReadyKit[]) {
  const groups = groupReadyKits(kits);
  return [
    { title: "Через перекрытие и кровлю", route: "roof" },
    { title: "Через стену и по фасаду", route: "wall" },
  ].map(({ title, route }) => ({
    title, route,
    groups: groups.filter(group => group.route === route),
  })).filter(section => section.groups.length > 0);
}

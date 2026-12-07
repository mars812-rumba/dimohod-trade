import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = new URL("../", import.meta.url);
const cache = new Map();
const styles = new Proxy({}, { get: (_, key) => key === "__esModule" ? false : String(key) });
const icons = new Proxy({}, { get: () => props => React.createElement("svg", { ...props, children: undefined }) });
const Link = ({ children, ...props }) => React.createElement("a", props, children);
const Image = ({ fill, priority, quality, unoptimized, ...props }) => React.createElement("img", props);

export const homeKits = [
  { slug: "roof-4-d115", name: "Roof", route: "roof", height_m: 4, diameter_mm: 115, image_path: "/roof.webp", total_rub: "30452.42" },
  { slug: "wall-3-d115", name: "Wall", route: "wall", height_m: 3, diameter_mm: 115, image_path: "/wall.webp", total_rub: "46090.30" },
];

// Exercise the real homepage, hero, kit cards and initial works view without a
// network or lead submission. Quiz internals have their own funnel tests.
function load(path) {
  const file = new URL(path, root);
  if (cache.has(file.href)) return cache.get(file.href).exports;
  if (file.pathname.endsWith(".json")) return JSON.parse(readFileSync(file, "utf8"));
  const module = { exports: {} };
  cache.set(file.href, module);
  const resolve = id => {
    if (id.endsWith(".module.css")) return styles;
    if (id === "next/link") return Link;
    if (id === "next/image") return Image;
    if (id === "@tabler/icons-react" || id === "lucide-react") return icons;
    if (id.includes("InstallationTermsSection")) return { InstallationTermsSection: () => React.createElement("section", { "data-installation-terms": true }) };
    if (id.includes("HomeQuickEstimate")) return { HomeQuickEstimate: props => React.createElement("section", { id: "quick-estimate", "data-quick-source": props.leadSource }, React.createElement("h2", null, props.introTitle)) };
    if (id.endsWith("/LeadForm")) return { LeadForm: () => React.createElement("form", { "data-test-lead-boundary": true }) };
    if (id.endsWith("/YandexRatingBadge")) return { YANDEX_MAPS_RATING: "5.0" };
    if (id.endsWith("contactLinks")) return { workingHoursText: "Рабочие часы" };
    if (id.startsWith("@/")) return local(id.slice(2));
    if (id.startsWith(".")) return local(new URL(id, file).pathname.slice(root.pathname.length));
    return require(id);
  };
  const code = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } }).outputText;
  new Function("require", "module", "exports", code)(resolve, module, module.exports);
  if (path === "lib/readyKits.ts") module.exports.getReadyKits = async () => homeKits;
  return module.exports;
}
function local(path) {
  if (path.endsWith(".json")) return load(path);
  for (const suffix of [".tsx", ".ts"]) {
    try { readFileSync(new URL(path + suffix, root)); } catch (e) { if (e.code === "ENOENT") continue; throw e; }
    return load(path + suffix);
  }
  throw Error(`Missing test dependency: ${path}`);
}

export async function renderHomepage() {
  const Page = load("app/page.tsx").default;
  return renderToStaticMarkup(await Page());
}
export function renderHero(props = {}) {
  return renderToStaticMarkup(React.createElement(load("components/HomeHeroCarousel.tsx").HomeHeroCarousel, props));
}

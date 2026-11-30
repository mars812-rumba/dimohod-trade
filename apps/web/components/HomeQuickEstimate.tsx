"use client";

import Image from "next/image";
import Link from "next/link";
import { trackSolutionsCalculator, resetSolutionsCalculatorAnalytics } from "@/lib/solutionsCalculatorAnalytics";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  IconArrowRight as ArrowRight,
  IconDownload as Download,
  IconPhotoOff as PhotoOff,
  IconRefresh as Refresh,
} from "@tabler/icons-react";
import type { ProductListResponse } from "@/lib/api";
import {
  bomForVariant,
  calculateChimney,
  type ChimneyBomLine,
} from "@/lib/chimneyCalculation";
import {
  buildChimneyEstimate,
  type CatalogEstimateMatch,
} from "@/lib/chimneyEstimate";
import { CHIMNEY_ENGINEERING_RULES } from "@/lib/configuratorEngineeringRules";
import {
  CONFIGURATOR_DIAMETERS_MM,
  type EquipmentStatus,
} from "@/lib/configuratorDraft";
import { downloadChimneyEstimatePdf } from "@/lib/chimneyEstimatePdf";
import { isQuickEstimateLead, type QuickEstimateLead } from "@/lib/quickEstimateLead";
import { operator } from "@/lib/privacy";
import { productSelectionPath } from "@/lib/productUrls";
import {
  applyQuickEstimateBomRules,
  quickEstimateAssumptions,
  quickEstimateDraft,
  quickEstimateHeightM,
  quickEstimateSchemeDraft,
  QUICK_ESTIMATE_WALL_DISTANCE_M,
  type QuickEstimateAnswers,
  type QuickEstimateEquipment,
  type QuickEstimateObject,
  type QuickEstimateOutlet,
  type QuickEstimateRoute,
} from "@/lib/homeQuickEstimate";
import styles from "./HomeQuickEstimate.module.css";
import { QuickEstimatePricePanel } from "./QuickEstimatePricePanel";
import { useQuickEstimateOffer } from "./useQuickEstimateOffer";
import { offerEstimate, offerDate, offerState, formatOfferRub } from "@/lib/quickEstimateOffer";
import { QuickEstimateScheme } from "./QuickEstimateScheme";

type Step = 0 | 1 | 2 | 4;
type MatchStatus = "idle" | "loading" | "ready" | "error";

const QUICK_ESTIMATE_RETURN_KEY = "dimohod-trade:quick-estimate-return";

type QuickEstimateReturnState = {
  version: 3;
  savedAt: number;
  objectType: QuickEstimateObject;
  equipmentStatus: EquipmentStatus;
  equipmentType: QuickEstimateEquipment;
  outlet: QuickEstimateOutlet;
  diameter: string;
  route: QuickEstimateRoute;
  floors: number;
  hasAttic: boolean;
  outdoorHeight: string;
  matches: Record<string, CatalogEstimateMatch>;
  matchStatus: "ready" | "error";
  lead: QuickEstimateLead | null;
};

const objectChoices = [
  { id: "banya" as const, label: "Баня", icon: "/images/measurements/icons/object-bathhouse.webp" },
  { id: "house" as const, label: "Дом", icon: "/images/measurements/icons/object-house.webp" },
];

const heaterChoices: Array<{ id: QuickEstimateEquipment; label: string; icon: string }> = [
  { id: "bania", label: "Банная печь", icon: "/images/measurements/icons/heater-sauna.webp" },
  { id: "pech", label: "Печь", icon: "/images/measurements/icons/heater-stove.webp" },
  { id: "kamin", label: "Камин", icon: "/images/measurements/icons/heater-stove.webp" },
  { id: "tt-kotel", label: "ТТ-котёл", icon: "/images/measurements/icons/heater-solid-fuel.webp" },
  { id: "gaz", label: "Газовый котёл", icon: "/images/measurements/icons/heater-gas.webp" },
  { id: "diesel", label: "Дизельный котёл", icon: "/images/measurements/icons/heater-diesel.webp" },
];

const statusChoices: Array<{ id: EquipmentStatus; label: string }> = [
  { id: "installed", label: "Уже установлен" },
  { id: "selected", label: "Выбран" },
  { id: "not-selected", label: "Пока не выбран" },
];

const outletChoices = [
  { id: "top" as const, label: "Сверху", icon: "/images/measurements/icons/outlet-top.webp" },
  { id: "rear" as const, label: "Сзади", icon: "/images/measurements/icons/outlet-rear.webp" },
];

const routeChoices = [
  { id: "ceiling" as const, label: "Через перекрытия и кровлю", image: "/images/home/quick-estimate/route-through-roof-icon.png" },
  { id: "wall" as const, label: "Через стену и вверх по фасаду", image: "/images/home/quick-estimate/route-along-facade-icon.png" },
];

const diameterOptions = CONFIGURATOR_DIAMETERS_MM;

const heaterLabels = new Map(heaterChoices.map((choice) => [choice.id, choice.label]));

function withBase(path: string, base: string) {
  return `${base}${path}`;
}

function publicMediaUrl(url: string, base: string) {
  return url.startsWith("/media/") ? `${base}${url}` : url;
}

function quickEstimateProductHref(item: ProductListResponse["items"][number]) {
  const href = productSelectionPath(item.slug, item, item.selected_sku);
  return `${href}${href.includes("?") ? "&" : "?"}from=quick-estimate`;
}

async function matchBomLine({
  line,
  diameter,
  equipmentType,
  assetBasePath,
  signal,
}: {
  line: ChimneyBomLine;
  diameter: number;
  equipmentType: QuickEstimateEquipment;
  assetBasePath: string;
  signal: AbortSignal;
}): Promise<readonly [string, CatalogEstimateMatch] | null> {
  const params = new URLSearchParams({ limit: "24", offset: "0", product_kind: line.productKind });
  if (line.catalogCategorySlug) params.set("category", line.catalogCategorySlug);
  if (line.catalogSearch) params.set("q", line.catalogSearch);
  if (line.catalogBaseSize) params.set("base_size", line.catalogBaseSize);
  const diameterKinds = new Set(["труба", "отвод", "тройник", "заглушка", "оголовок", "шибер", "декоративная_юбка"]);
  const exactDiameter = diameterKinds.has(line.productKind);
  const exactOuter = line.catalogDiameterMode === "sandwich-outer-exact";
  const rangeOuter = line.catalogDiameterMode === "sandwich-outer-range";
  const exactByFields = exactDiameter || exactOuter || rangeOuter;
  if (exactDiameter || exactOuter) {
    const outerDiameter = line.insulationMm === undefined ? null : diameter + line.insulationMm * 2;
    params.set("diameter", exactOuter ? `${diameter + 100}:` : `${diameter}:${outerDiameter ?? ""}`);
  }
  if (rangeOuter) params.set("preferred_diameter", `:${diameter + 100}`);
  if (line.preferredSteelGrade || line.materialPreference === "stainless-standard" || line.thicknessProfile) {
    const combustionSteel = CHIMNEY_ENGINEERING_RULES.combustionMaterials.applianceTypes.includes(
      equipmentType as "gaz" | "diesel",
    );
    params.set("material", "stainless");
    params.set("steel_grade", line.preferredSteelGrade ?? (combustionSteel
      ? CHIMNEY_ENGINEERING_RULES.combustionMaterials.innerSteelGrade
      : CHIMNEY_ENGINEERING_RULES.standardMaterials.innerSteelGrade));
    if (line.contour === "сэндвич") {
      params.set("outer_material", "stainless");
      params.set("outer_steel_grade", line.preferredOuterSteelGrade ?? (combustionSteel
        ? CHIMNEY_ENGINEERING_RULES.combustionMaterials.outerSteelGrade
        : CHIMNEY_ENGINEERING_RULES.standardMaterials.outerSteelGrade));
    }
    if (line.thicknessProfile) {
      params.set("wall_thickness_mm", String(line.thicknessProfile === "first-floor-0.8"
        ? CHIMNEY_ENGINEERING_RULES.standardMaterials.firstFloorInnerThicknessMm
        : CHIMNEY_ENGINEERING_RULES.standardMaterials.upperAndOutdoorInnerThicknessMm));
      if (line.contour === "сэндвич") {
        params.set("outer_wall_thickness_mm", String(CHIMNEY_ENGINEERING_RULES.standardMaterials.outerThicknessMm));
      }
    }
  }
  if (line.nominalLengthMm) params.set("length_mm", String(line.nominalLengthMm));
  if (line.preferredWallThicknessMm !== undefined) params.set("wall_thickness_mm", String(line.preferredWallThicknessMm));
  if (line.contour) params.set("contour", line.contour);
  if (line.insulationMm !== undefined) params.set("insulation_mm", String(line.insulationMm));
  if (line.productKind === "отвод" || line.productKind === "тройник") params.set("angle_deg", "90");

  const fetchProducts = async (request: URLSearchParams) => {
    const response = await fetch(`${assetBasePath}/api/v1/products?${request.toString()}`, { signal });
    if (!response.ok) throw new Error("catalog request failed");
    return response.json() as Promise<ProductListResponse>;
  };
  let payload = await fetchProducts(params);
  if (!payload.items[0] && line.key === "roof-master-flash") {
    payload = await fetchProducts(new URLSearchParams({
      limit: "24",
      offset: "0",
      q: "Мастер-флеш",
    }));
  }
  if (!payload.items[0] && line.productKind === "консоль" && line.catalogSearch) {
    const consoleParams = new URLSearchParams({
      limit: "24",
      offset: "0",
      q: line.catalogSearch,
    });
    if (rangeOuter) consoleParams.set("preferred_diameter", `:${diameter + 100}`);
    payload = await fetchProducts(consoleParams);
  }
  if (payload.items[0]) {
    return [line.key, {
      item: payload.items[0],
      exactByFields,
      lengthMatch: line.nominalLengthMm ? "exact" : undefined,
      requestedLengthMm: line.nominalLengthMm,
    }] as const;
  }
  if (line.catalogLengthMode !== "nearest" || !line.nominalLengthMm) return null;
  const nearestParams = new URLSearchParams(params);
  nearestParams.delete("length_mm");
  nearestParams.set("preferred_length_mm", String(line.nominalLengthMm));
  const nearestPayload = await fetchProducts(nearestParams);
  const nearestItem = nearestPayload.items
    .filter((item) => item.length_mm !== null)
    .sort((left, right) => Math.abs((left.length_mm ?? 0) - line.nominalLengthMm!)
      - Math.abs((right.length_mm ?? 0) - line.nominalLengthMm!))[0];
  return nearestItem ? [line.key, {
    item: nearestItem,
    exactByFields,
    lengthMatch: "nearest",
    requestedLengthMm: line.nominalLengthMm,
  }] as const : null;
}

type HomeQuickEstimateProps = {
  assetBasePath?: string;
  fixedEquipmentType?: QuickEstimateEquipment;
  fixedObjectType?: QuickEstimateObject;
  introDescription?: string;
  introEyebrow?: string;
  introTitle?: string;
  leadSource?: string;
};

export function HomeQuickEstimate({
  assetBasePath = "",
  fixedEquipmentType,
  fixedObjectType,
  introDescription = "Без замеров, около 2 минут. Покажем предварительный состав и ориентировочную стоимость.",
  introEyebrow = "Прикинуть бюджет",
  introTitle = "Не знаете размеры? Быстрый расчёт",
  leadSource = "chimney-quick-estimate",
}: HomeQuickEstimateProps) {
  const firstStep: Step = fixedObjectType ? 1 : 0;
  const restoringQuickEstimate = useRef(false);
  const quizRef = useRef<HTMLDivElement>(null);
  const largeChoicesRef = useRef<HTMLDivElement>(null);
  const routeSummaryRef = useRef<HTMLDivElement>(null);
  const previousStep = useRef<Step>(firstStep);
  const [step, setStep] = useState<Step>(firstStep);
  const [objectType, setObjectType] = useState<QuickEstimateObject | null>(fixedObjectType ?? null);
  const [equipmentStatus, setEquipmentStatus] = useState<EquipmentStatus | null>("installed");
  const [equipmentType, setEquipmentType] = useState<QuickEstimateEquipment>(
    fixedEquipmentType ?? (fixedObjectType === "banya" ? "bania" : ""),
  );
  const [outlet, setOutlet] = useState<QuickEstimateOutlet | null>(null);
  const [diameter, setDiameter] = useState<string>("unknown");
  const [route, setRoute] = useState<QuickEstimateRoute | null>(null);
  const [choosingRoute, setChoosingRoute] = useState(true);
  const [floors, setFloors] = useState(1);
  const [hasAttic, setHasAttic] = useState(false);
  const [outdoorHeight, setOutdoorHeight] = useState("");
  const [matches, setMatches] = useState<Record<string, CatalogEstimateMatch>>({});
  const [matchStatus, setMatchStatus] = useState<MatchStatus>("idle");
  const [lead, setLead] = useState<QuickEstimateLead | null>(null);
  const leadSubmitted = Boolean(lead?.callbackRequested);
  const leadCustomer = lead?.customer ?? null;
  const [callbackStatus, setCallbackStatus] = useState<"idle" | "sending" | "error">("idle");
  const [callbackError, setCallbackError] = useState("");
  const [pdfStatus, setPdfStatus] = useState<"idle" | "generating" | "error">("idle");
  const availableHeaterChoices = fixedEquipmentType
    ? heaterChoices.filter((choice) => choice.id === fixedEquipmentType)
    : objectType === "banya"
      ? heaterChoices.filter((choice) => choice.id === "bania")
      : heaterChoices;

  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    if (!window.matchMedia("(max-width: 720px)").matches) return;
    const frame = window.requestAnimationFrame(() => {
      const quiz = quizRef.current;
      if (!quiz) return;
      const header = document.querySelector(".site-header");
      const headerHeight = header?.getBoundingClientRect().height ?? 72;
      quiz.style.setProperty("--quick-header-height", `${headerHeight}px`);
      window.scrollTo({ top: window.scrollY + quiz.getBoundingClientRect().top - headerHeight - 8, behavior: "instant" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [step]);

  useEffect(() => {
    const quiz = quizRef.current;
    const choices = largeChoicesRef.current;
    if (!quiz || !choices || (step !== 0 && step !== 2)) return;
    const heading = quiz.querySelector<HTMLElement>(`.${styles.heading}`);
    const topbar = quiz.querySelector<HTMLElement>(`.${styles.topbar}`);
    const body = quiz.querySelector<HTMLElement>(`.${styles.body}`);
    const footer = quiz.querySelector<HTMLElement>(`.${styles.footer}`);
    const header = document.querySelector<HTMLElement>(".site-header");
    if (!heading || !topbar || !body || !footer) return;
    let frame = 0;
    const measure = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        if (!window.matchMedia("(max-width: 720px)").matches) return;
        const headerHeight = header?.getBoundingClientRect().height ?? 72;
        quiz.style.setProperty("--quick-header-height", `${headerHeight}px`);
        const bodyStyle = window.getComputedStyle(body);
        const headingStyle = window.getComputedStyle(heading);
        const gap = parseFloat(window.getComputedStyle(choices).rowGap) || 12;
        const available = (window.visualViewport?.height ?? window.innerHeight) - headerHeight - 18
          - topbar.offsetHeight - heading.offsetHeight - parseFloat(headingStyle.marginBottom)
          - parseFloat(bodyStyle.paddingTop) - parseFloat(bodyStyle.paddingBottom) - footer.offsetHeight;
        // A lower bound preserves readable labels; insufficient height falls back to page scrolling.
        const size = Math.floor(Math.max(164, Math.min(choices.clientWidth, (available - gap) / 2)));
        choices.style.setProperty("--quick-choice-size", `${size}px`);
      });
    };
    const observer = new ResizeObserver(measure);
    for (const element of [heading, topbar, footer, choices, ...(header ? [header] : [])]) observer.observe(element);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [step, choosingRoute]);

  useEffect(() => {
    if (step !== 2 || !route) return;
    if (choosingRoute) {
      largeChoicesRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    } else {
      routeSummaryRef.current?.focus({ preventScroll: true });
    }
  }, [step, route, choosingRoute]);

  useEffect(() => {
    let raw: string | null;
    try { raw = window.sessionStorage.getItem(QUICK_ESTIMATE_RETURN_KEY); } catch { return; }
    if (!raw) return;
    // Retain the return snapshot across reloads; its age and version are checked below.
    try {
      const saved = JSON.parse(raw) as Partial<QuickEstimateReturnState>;
      if (
        saved.version !== 3 ||
        typeof saved.savedAt !== "number" ||
        Date.now() - saved.savedAt > 24 * 60 * 60 * 1000 ||
        !saved.objectType ||
        (fixedObjectType && saved.objectType !== fixedObjectType) ||
        (fixedEquipmentType && saved.equipmentType !== fixedEquipmentType) ||
        !saved.equipmentStatus ||
        !saved.outlet ||
        !saved.route
      ) return;
      restoringQuickEstimate.current = true;
      setObjectType(saved.objectType);
      setEquipmentStatus(saved.equipmentStatus);
      setEquipmentType(fixedEquipmentType ?? saved.equipmentType ?? "");
      setOutlet(saved.outlet);
      setDiameter(saved.diameter ?? "unknown");
      setRoute(saved.route);
      setFloors(saved.floors ?? 1);
      setHasAttic(saved.hasAttic ?? false);
      setOutdoorHeight(saved.outdoorHeight ?? "");
      if (saved.matches && (saved.matchStatus === "ready" || saved.matchStatus === "error")) {
        setMatches(saved.matches);
        setMatchStatus(saved.matchStatus);
      }
      setLead(isQuickEstimateLead(saved.lead) ? saved.lead : null);
      setStep(4);
    } catch {
      // Ignore an invalid or outdated return snapshot.
    }
  }, [fixedEquipmentType, fixedObjectType]);

  const answers = useMemo<QuickEstimateAnswers | null>(() => {
    if (!objectType || !equipmentStatus || !outlet || !route) return null;
    const height = Number(outdoorHeight);
    return {
      objectType,
      equipmentStatus,
      equipmentType,
      outlet,
      diameterMm: diameter === "unknown" ? null : Number(diameter),
      route,
      floors: route === "ceiling" ? floors : 1,
      hasAttic: route === "ceiling" && hasAttic,
      outdoorHeightM: route === "wall" && Number.isFinite(height) && height > 0 ? height : 0,
      wallDistanceM: route === "wall" ? QUICK_ESTIMATE_WALL_DISTANCE_M : null,
    };
  }, [diameter, equipmentStatus, equipmentType, floors, hasAttic, objectType, outlet, outdoorHeight, route]);

  const draft = useMemo(() => answers ? quickEstimateDraft(answers) : null, [answers]);
  const calculation = useMemo(() => answers && draft ? calculateChimney({
    route: answers.route,
    outlet: answers.outlet === "top" ? "vertical" : "horizontal",
    floors: answers.floors,
    heightM: quickEstimateHeightM(answers),
    distanceM: answers.route === "wall" ? (answers.wallDistanceM ?? QUICK_ESTIMATE_WALL_DISTANCE_M) : 0,
    roofType: "pitched",
    draft,
  }) : null, [answers, draft]);
  const schemeCalculation = useMemo(() => {
    if (!answers) return null;
    const schemeDraft = quickEstimateSchemeDraft(answers);
    return calculateChimney({
      route: answers.route,
      outlet: answers.outlet === "top" ? "vertical" : "horizontal",
      floors: answers.floors,
      heightM: quickEstimateHeightM(answers),
      distanceM: answers.route === "wall" ? (answers.wallDistanceM ?? QUICK_ESTIMATE_WALL_DISTANCE_M) : 0,
      roofType: "pitched",
      draft: schemeDraft,
    });
  }, [answers]);
  const bom = useMemo(() => calculation && answers
    ? applyQuickEstimateBomRules(bomForVariant(calculation, calculation.selectedVariant), answers)
    : [], [answers, calculation]);

  async function downloadEstimatePdf() {
    if (!pricedEstimate || pdfStatus === "generating") return;
    setPdfStatus("generating");
    try {
      await downloadChimneyEstimatePdf({
        ...pricedEstimate,
        reviewItems: [...pricedEstimate.reviewItems, ...(pricing.offer && pricedEstimate.discountEnabled ? [
          pricing.offer.price_lock && offerState(pricing.offer, pricing.serverNow) === "locked"
            ? `Цена со скидкой 3% закреплена до ${offerDate(pricing.offer.price_lock.valid_until)} для этого состава.`
            : `Предложение со скидкой 3% доступно до ${offerDate(pricing.offer.expires_at)}. Для закрепления цены на 24 часа отправьте номер телефона в форме расчёта.`,
        ] : [])],
        customer: leadCustomer ?? undefined,
        generatedAt: new Date(),
      });
      setPdfStatus("idle");
    } catch {
      setPdfStatus("error");
    }
  }

  useEffect(() => {
    if (step !== 4 || !answers || !bom.length) return;
    const controller = new AbortController();
    setMatchStatus("loading");
    const diameterMm = answers.diameterMm ?? 120;
    Promise.all(bom.filter((line) => line.requiresSku).map((line) => matchBomLine({
      line,
      diameter: diameterMm,
      equipmentType: answers.equipmentType,
      assetBasePath,
      signal: controller.signal,
    }))).then((entries) => {
      setMatches(Object.fromEntries(entries.filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))));
      setMatchStatus("ready");
    }).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMatches({});
      setMatchStatus("error");
    });
    return () => controller.abort();
  }, [answers, assetBasePath, bom, step]);

  useEffect(() => {
    if (restoringQuickEstimate.current) {
      restoringQuickEstimate.current = false;
      return;
    }
    if (step !== 4) {
      setLead(null);
      setCallbackStatus("idle");
      setCallbackError("");
    }
  }, [step]);

  const estimate = useMemo(() => calculation && answers ? buildChimneyEstimate({
    selectedBom: bom,
    matches,
    measurements: [
      { label: "Объект", value: answers.objectType === "banya" ? "Баня" : "Дом" },
      { label: "Отопитель", value: heaterLabels.get(answers.equipmentType) ?? "Тип не выбран" },
      { label: "Выход патрубка", value: answers.outlet === "top" ? "Сверху" : "Сзади" },
      { label: "Маршрут", value: answers.route === "ceiling" ? "Через перекрытия и кровлю" : "Через стену и по фасаду" },
      ...quickEstimateAssumptions(answers).map((value, index) => ({ label: `Допущение ${index + 1}`, value })),
    ],
    profileName: "Быстрый предварительный расчёт",
    removedLabels: [],
    reviewItems: calculation.reviewItems,
    calculationErrors: calculation.errors,
  }) : null, [answers, bom, calculation, matches]);

  const pricing = useQuickEstimateOffer(estimate, step === 4 && matchStatus === "ready", assetBasePath);
  const pricedEstimate = estimate ? offerEstimate(estimate, pricing.offer, pricing.serverNow) : null;

  const canContinue = step === 0 ? Boolean(objectType)
    : step === 1 ? Boolean(equipmentStatus && outlet)
    : step === 2 ? Boolean(route) && !choosingRoute && (route === "ceiling" || Number(outdoorHeight) > 0)
    : false;

  function restart() {
    try { window.sessionStorage.removeItem(QUICK_ESTIMATE_RETURN_KEY); } catch { /* Storage may be disabled. */ }
    resetSolutionsCalculatorAnalytics();
    setStep(firstStep);
    setObjectType(fixedObjectType ?? null);
    setEquipmentType(fixedEquipmentType ?? (fixedObjectType === "banya" ? "bania" : ""));
    setEquipmentStatus("installed");
    setOutlet(null);
    setDiameter("unknown");
    setRoute(null);
    setChoosingRoute(true);
    setFloors(1);
    setHasAttic(false);
    setOutdoorHeight("");
    setMatches({});
    setMatchStatus("idle");
    setLead(null);
    setCallbackStatus("idle");
    setCallbackError("");
    setPdfStatus("idle");
  }

  function rememberQuickEstimate() {
    if (!objectType || !equipmentStatus || !outlet || !route) return;
    const snapshot: QuickEstimateReturnState = {
      version: 3,
      savedAt: Date.now(),
      objectType,
      equipmentStatus,
      equipmentType,
      outlet,
      diameter,
      route,
      floors,
      hasAttic,
      outdoorHeight,
      matches,
      matchStatus: matchStatus === "error" ? "error" : "ready",
      lead,
    };
    try { window.sessionStorage.setItem(QUICK_ESTIMATE_RETURN_KEY, JSON.stringify(snapshot)); } catch { /* The visible result still works without browser storage. */ }
  }

  useEffect(() => {
    if (step === 4 && (matchStatus === "ready" || matchStatus === "error")) rememberQuickEstimate();
  }, [step, matchStatus, answers, matches, lead]);

  useEffect(() => {
    if (step === 4 && matchStatus === "ready" && estimate?.lines.length && calculation && !calculation.errors.length) {
      trackSolutionsCalculator("result", { scenario: answers?.objectType ?? "quick", source: leadSource });
    }
  }, [step, matchStatus, lead, estimate, calculation, answers?.objectType, leadSource]);

  async function requestCallback() {
    if (!lead || lead.callbackRequested || callbackStatus === "sending") return;
    setCallbackStatus("sending");
    setCallbackError("");
    try {
      const response = await fetch(`${assetBasePath}/api/v1/leads/${lead.id}/callback`, {
        method: "POST",
        headers: { "X-Lead-Callback-Token": lead.callbackToken },
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.status !== "callback_requested") {
        throw new Error("Не удалось отправить запрос. Попробуйте ещё раз.");
      }
      // Ignore completion if the visitor has already started a different calculation.
      setLead(current => current?.id === lead.id ? { ...current, callbackRequested: true } : current);
      setCallbackStatus("idle");
      trackSolutionsCalculator("submit", { source: leadSource });
    } catch (error) {
      setCallbackStatus("error");
      setCallbackError(error instanceof Error ? error.message : "Не удалось отправить запрос.");
    }
  }

  return (
    <section className={`${styles.section}${fixedObjectType ? ` ${styles.scenarioSection}` : ""}`} id="quick-estimate" aria-labelledby="quick-estimate-title">
      <div className={styles.shell}>
        <div className={styles.intro}>
          <div>
            <p className={styles.eyebrow}>{introEyebrow}</p>
            <h2 id="quick-estimate-title">{introTitle}</h2>
          </div>
          <p>{introDescription}</p>
        </div>

        <div className={`${styles.quiz}${step !== 4 ? ` ${styles.mobileStep}` : ""}`} ref={quizRef}>
          <div className={styles.topbar}>
            <button className={styles.back} disabled={step === firstStep} onClick={() => setStep(step === 4 ? 2 : (step - 1) as Step)} type="button">Назад</button>
            <div className={styles.progress}>
              <div className={styles.track}><i style={{ width: `${(((step === 4 ? 3 : step) - firstStep + 1) / (4 - firstStep)) * 100}%` }} /></div>
              <span>Шаг {(step === 4 ? 3 : step) - firstStep + 1} из {4 - firstStep}</span>
            </div>
            <span className={styles.quickMark}>Быстро</span>
          </div>

          <div className={styles.body} aria-live="polite">
            {step === 0 ? <>
              <div className={styles.heading}><small>Объект</small><h3>Где нужен дымоход?</h3></div>
              <div className={`${styles.choices} ${styles.objectChoices} ${styles.largeChoices}`} ref={largeChoicesRef}>
                {objectChoices.map((choice) => <button className={`${styles.choice} ${objectType === choice.id ? styles.selected : ""}`} key={choice.id} onClick={() => {
                  setObjectType(choice.id);
                  if (choice.id === "banya") setEquipmentType("bania");
                  trackSolutionsCalculator("start",{first_field:"objectType",source:leadSource});
                }} type="button" aria-pressed={objectType === choice.id}>
                  <Image alt="" aria-hidden height={96} src={withBase(choice.icon, assetBasePath)} unoptimized width={96} />
                  <span className={styles.largeChoiceLabel}>{choice.label}</span>
                </button>)}
              </div>
            </> : null}

            {step === 1 ? <>
              <div className={`${styles.heading} ${styles.equipmentHeading}`}><small>Отопитель</small><h3>Что уже известно?</h3><p>Если модель ещё не выбрана, оставьте тип пустым. Точные параметры уточним позже.</p></div>
              <label className={`${styles.field} ${styles.mobileEquipmentStatus}`}>
                <span>Статус отопителя</span>
                <select value={equipmentStatus ?? "installed"} onChange={(event) => {
                  setEquipmentStatus(event.target.value as EquipmentStatus);
                  trackSolutionsCalculator("start", { first_field: "equipmentStatus", source: leadSource });
                }}>
                  {statusChoices.map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
                </select>
              </label>
              <div className={styles.compactChoices}>
                {statusChoices.map((choice) => <button className={`${styles.choice} ${equipmentStatus === choice.id ? styles.selected : ""}`} key={choice.id} onClick={() => {setEquipmentStatus(choice.id);trackSolutionsCalculator("start",{first_field:"equipmentStatus",source:leadSource})}} type="button" aria-pressed={equipmentStatus === choice.id}>{choice.label}</button>)}
              </div>
              <p className={styles.subheading}>Тип отопителя <span className={styles.optionalHint}>(необязательно)</span></p>
              <div className={`${styles.choices} ${styles.heaterChoices}`}>
                {availableHeaterChoices.map((choice) => <button className={`${styles.choice} ${equipmentType === choice.id ? styles.selected : ""}`} disabled={Boolean(fixedEquipmentType)} key={choice.id} onClick={() => {
                  if (!fixedEquipmentType) setEquipmentType(equipmentType === choice.id ? "" : choice.id);
                  if (!fixedEquipmentType) trackSolutionsCalculator("start",{first_field:"equipmentType",source:leadSource});
                }} type="button" aria-pressed={equipmentType === choice.id}>
                  <Image alt="" aria-hidden height={64} src={withBase(choice.icon, assetBasePath)} unoptimized width={64} />{choice.label}
                </button>)}
              </div>
              <div className={`${styles.fieldGrid} ${styles.equipmentFields}`}>
                <div>
                  <p className={styles.subheading}>Выход патрубка</p>
                  <div className={`${styles.choices} ${styles.outletChoices}`}>
                    {outletChoices.map((choice) => <button className={`${styles.choice} ${outlet === choice.id ? styles.selected : ""}`} key={choice.id} onClick={() => {setOutlet(choice.id);trackSolutionsCalculator("start",{first_field:"outlet",source:leadSource})}} type="button" aria-pressed={outlet === choice.id}>
                      <Image alt="" aria-hidden height={72} src={withBase(choice.icon, assetBasePath)} unoptimized width={72} />{choice.label}
                    </button>)}
                  </div>
                </div>
                <label className={styles.field}>Диаметр патрубка
                  <select value={diameter} onChange={(event) => setDiameter(event.target.value)}>
                    <option value="unknown">Не знаю, считаем Ø120 мм</option>
                    {diameterOptions.map((value) => <option key={value} value={value}>Ø {value} мм</option>)}
                  </select>
                </label>
              </div>
            </> : null}

            {step === 2 ? <>
              <div className={styles.heading}><small>Маршрут</small><h3>Как пойдёт дымоход?</h3></div>
              {choosingRoute || !route ? <div className={`${styles.choices} ${styles.largeChoices} ${styles.routeChoices}`} ref={largeChoicesRef}>
                {routeChoices.map((choice) => <button className={`${styles.choice} ${route === choice.id ? styles.selected : ""}`} key={choice.id} onClick={() => { setRoute(choice.id); setChoosingRoute(false); }} type="button" aria-pressed={route === choice.id}>
                  <Image alt="" aria-hidden height={1254} src={withBase(choice.image, assetBasePath)} unoptimized width={1254} />
                  <span className={styles.largeChoiceLabel}>{choice.label}</span>
                </button>)}
              </div> : <div className={styles.routeSummary} ref={routeSummaryRef} role="group" aria-label="Выбранный маршрут" tabIndex={-1}>
                <Image alt="" aria-hidden height={56} src={withBase(routeChoices.find(choice => choice.id === route)!.image, assetBasePath)} unoptimized width={56} />
                <div><small>Выбранный маршрут</small><strong>{routeChoices.find(choice => choice.id === route)!.label}</strong></div>
                <button type="button" onClick={() => setChoosingRoute(true)}>Изменить</button>
              </div>}
            {!choosingRoute && route === "ceiling" ? <div className={styles.routeParameters}>
              <div className={styles.heading}>
                <h4>{objectType === "banya" ? "Сколько уровней проходит трасса?" : "Сколько этажей?"}</h4>
                <p>Для предварительного расчёта используем типовые допущения. Точные высоты и проходы проверим по замерам.</p>
              </div>
              <div className={`${styles.choices} ${styles.choicesThree}`}>
                {[1, 2, 3].map((value) => <button className={`${styles.choice} ${floors === value ? styles.selected : ""}`} key={value} onClick={() => setFloors(value)} type="button" aria-pressed={floors === value}>{value}<small>{value === 1 ? "этаж" : "этажа"}</small></button>)}
              </div>
              <p className={styles.subheading}>Есть холодный чердак?</p>
              <div className={styles.choices}>
                <button className={`${styles.choice} ${hasAttic ? styles.selected : ""}`} onClick={() => setHasAttic(true)} type="button" aria-pressed={hasAttic}>Да, добавляем 1,5 м</button>
                <button className={`${styles.choice} ${!hasAttic ? styles.selected : ""}`} onClick={() => setHasAttic(false)} type="button" aria-pressed={!hasAttic}>Нет</button>
              </div>
            </div> : null}

            {!choosingRoute && route === "wall" ? <div className={styles.routeParameters}>
              <div className={styles.heading}><h4>Высота наружного участка</h4><p id="quick-outdoor-height-help">От выхода через стену до верхней точки дымохода.</p></div>
              <div className={styles.fieldGrid}>
                <label className={styles.field}>Высота наружного дымохода
                  <select aria-describedby="quick-outdoor-height-help" value={outdoorHeight} onChange={(event) => setOutdoorHeight(event.target.value)}>
                    <option value="">Выберите высоту</option>
                    {[3, 4, 5, 6, 7, 8].map((value) => <option key={value} value={value}>{value} м</option>)}
                  </select>
                </label>
              </div>
              <p className={styles.parameterNote}>Расстояние от патрубка до стены предварительно принято 0,5 м. Точный размер уточним по замерам.</p>
            </div> : null}
            </> : null}

            {step === 4 ? <>
              <div className={styles.heading}>
                <h3>Предварительный расчёт готов</h3>
                <p>Схема, состав и стоимость комплекта — ниже. Перед заказом менеджер проверит размеры и совместимость.</p>
              </div>
              {matchStatus === "loading" ? <p className={styles.status} role="status">Подбираем изделия каталога и считаем стоимость…</p> : null}
              {matchStatus === "error" ? <p className={styles.status} role="status">Каталог временно не ответил. Предварительный состав комплекта рассчитан, стоимость уточним после замеров.</p> : null}
              {estimate && pricedEstimate && calculation ? <>
                {answers && schemeCalculation ? (
                  <QuickEstimateScheme answers={answers} calculation={schemeCalculation} />
                ) : null}
                <details className={styles.bomDetails} open>
                  <summary>
                    <span>Состав комплекта</span>
                    <small>{estimate.lines.length} позиций</small>
                  </summary>
                  <ul className={styles.bom} aria-label="Состав комплекта">
                    {pricedEstimate.lines.map((line) => {
                      const item = matches[line.key]?.item;
                      const href = item ? quickEstimateProductHref(item) : null;
                      const image = item?.primary_image;
                      const productName = line.skuName ?? line.label;
                      return <li key={line.key}>
                        <div className={styles.bomProduct}>
                          {href ? <Link
                            aria-label={`Открыть товар «${productName}»`}
                            className={styles.bomThumb}
                            href={href}
                            onClick={rememberQuickEstimate}
                          >
                            {image ? <img
                              alt={image.alt ?? `${productName}, общий вид`}
                              decoding="async"
                              height={68}
                              loading="lazy"
                              src={publicMediaUrl(image.thumbnail_url ?? image.url, assetBasePath)}
                              width={68}
                            /> : <span><PhotoOff aria-hidden size={20} />Фото уточняется</span>}
                          </Link> : <span className={styles.bomThumb}>
                            <span><PhotoOff aria-hidden size={20} />Фото уточняется</span>
                          </span>}
                          <span className={styles.bomCopy}>
                            {href ? <Link className={styles.bomName} href={href} onClick={rememberQuickEstimate}>{productName}</Link> : <span className={styles.bomName}>{productName}</span>}
                            {line.characteristics.length ? <small>{line.characteristics.join(" · ")}</small> : null}
                            {href ? <Link className={styles.bomProductLink} href={href} onClick={rememberQuickEstimate}>Открыть товар <ArrowRight aria-hidden size={14} /></Link> : <small>Точный товар подберёт менеджер</small>}
                          </span>
                        </div>
                        <strong>{line.quantity} шт.</strong>
                        <small className={styles.bomPrice}>{line.lineTotalRub === null ? "Цена по запросу" : formatOfferRub(line.lineTotalRub)}</small>
                      </li>;
                    })}
                  </ul>
                </details>

                <QuickEstimatePricePanel key={JSON.stringify(answers)} estimate={pricedEstimate} pricing={pricing}
                  lead={lead} source={leadSource} api={assetBasePath} catalogLoading={matchStatus === "loading" || matchStatus === "idle"} onSubmitted={receipt => {
                    setLead(receipt);
                    trackSolutionsCalculator("submit", { source: leadSource });
                  }} />
                {answers ? <div className={styles.assumptions}><strong>Что приняли в расчёте</strong><ul>{quickEstimateAssumptions(answers).map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
                {lead && !lead.priceLock && !leadSubmitted ? <div className={styles.reviewRequest}>
                  <button className={styles.reviewButton} disabled={callbackStatus === "sending"} onClick={requestCallback} type="button">
                    {callbackStatus === "sending" ? "Отправляем запрос…" : "Связаться со мной"}
                  </button>
                  <p>Менеджер свяжется с вами, уточнит детали и поможет оформить заказ. Контакт и расчёт уже сохранены.</p>
                  {callbackStatus === "error" ? <p className={styles.formError} role="alert">{callbackError}</p> : null}
                </div> : null}

                <p className={styles.precisionNotice}><strong>Это предварительный расчёт.</strong> Менеджер проверит размеры, совместимость и позиции без цены перед заказом.</p>
                <section className={styles.received} aria-labelledby="quick-estimate-received-title">
                  <div>
                    <h4 id="quick-estimate-received-title">Сохраните предварительную смету</h4>
                    <p>
                      PDF содержит текущий состав и допущения расчёта.{" "}
                      Офис работает по будням с 9:00 до 17:00. Вы можете позвонить нам в рабочее время:{" "}
                      <a className={styles.mobilePhone} href={operator.phoneHref}>{operator.phone}</a>
                      <span className={styles.desktopPhone}>{operator.phone}</span>.
                    </p>
                  </div>
                  <button
                    className={styles.pdfButton}
                    disabled={pdfStatus === "generating"}
                    onClick={downloadEstimatePdf}
                    type="button"
                  >
                    <Download aria-hidden size={18} />
                    {pdfStatus === "generating" ? "Формируем PDF…" : "Скачать смету PDF"}
                  </button>
                  {pdfStatus === "error" ? <p className={styles.pdfError} role="alert">Не удалось сформировать PDF. Попробуйте ещё раз.</p> : null}
                </section>
                <div className={styles.resultActions}>
                  <button className={styles.editButton} onClick={() => setStep(2)} type="button">Изменить ответы</button>
                  <button className={styles.restartButton} onClick={restart} type="button"><Refresh aria-hidden size={16} /> Рассчитать заново</button>
                </div>
              </> : null}
            </> : null}

            {step < 4 ? <div className={styles.footer}>
              <button className={styles.next} disabled={!canContinue} onClick={() => setStep(step === 2 ? 4 : (step + 1) as Step)} type="button">Продолжить <ArrowRight aria-hidden size={18} /></button>
            </div> : null}
          </div>
        </div>
      </div>
    </section>
  );
}

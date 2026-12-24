import { METRIKA_GOALS, reachMetrikaGoal } from "./metrika";

type QuickEstimateStage = "start" | "contact" | "result";
type QuickEstimateDetails = { source: string; scenario?: string; first_field?: string };
type QuickEstimateProgress = { at: number; stages: QuickEstimateStage[] };
type QuickEstimateWindow = Window & { __dimohodQuickEstimateProgress?: Map<string, QuickEstimateProgress> };

const STORAGE_KEY = "dimohod:quick-estimate-funnel:v2:";
const WINDOW_MS = 30 * 60 * 1000;
const quickEstimateGoals = {
  start: METRIKA_GOALS.quickEstimateStartV2,
  contact: METRIKA_GOALS.quickEstimateContactSavedV2,
  result: METRIKA_GOALS.quickEstimateResultShownV2,
};

export function trackQuickEstimateFunnel(stage: QuickEstimateStage, details: QuickEstimateDetails) {
  if (typeof window === "undefined") return false;
  const target = window as QuickEstimateWindow;
  let saved: unknown = target.__dimohodQuickEstimateProgress?.get(details.source);
  if (!saved) {
    try { saved = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY + details.source) ?? "null"); } catch {}
  }
  const now = Date.now();
  const candidate = saved as Partial<QuickEstimateProgress> | null;
  const valid = candidate && typeof candidate.at === "number" && now >= candidate.at && now - candidate.at < WINDOW_MS && Array.isArray(candidate.stages);
  const progress: QuickEstimateProgress = valid
    ? { at: candidate.at!, stages: candidate.stages!.filter(item => ["start", "contact", "result"].includes(item)) }
    : { at: now, stages: [] };
  if (progress.stages.includes(stage)) return false;
  const params = {
    source: details.source,
    path: window.location.pathname,
    ...(details.scenario === undefined ? {} : { scenario: details.scenario }),
    ...(details.first_field === undefined ? {} : { first_field: details.first_field }),
  };
  if (!reachMetrikaGoal(quickEstimateGoals[stage], params)) return false;
  const next = { at: now, stages: [...progress.stages, stage] };
  target.__dimohodQuickEstimateProgress ??= new Map();
  target.__dimohodQuickEstimateProgress.set(details.source, next);
  try { window.sessionStorage.setItem(STORAGE_KEY + details.source, JSON.stringify(next)); } catch {}
  return true;
}

export function resetQuickEstimateFunnel(source: string) {
  if (typeof window === "undefined") return;
  const target = window as QuickEstimateWindow;
  target.__dimohodQuickEstimateProgress?.delete(source);
  try { window.sessionStorage.removeItem(STORAGE_KEY + source); } catch {}
}

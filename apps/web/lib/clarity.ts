export const CLARITY_PROJECT_ID = "zqh8ootto4";
const CLARITY_SCRIPT_ID = "microsoft-clarity-script";

type ClarityFunction = ((...args: unknown[]) => void) & { q?: unknown[][] };
type ClarityWindow = Window & {
  clarity?: ClarityFunction;
  __dimohodClarityActive?: boolean;
};

export function setClarityTracking(enabled: boolean) {
  if (typeof window === "undefined") return;
  const clarityWindow = window as ClarityWindow;
  if (Boolean(clarityWindow.__dimohodClarityActive) === enabled) return;

  if (!enabled) {
    clarityWindow.clarity?.("consentv2", { analytics_Storage: "denied", ad_Storage: "denied" });
    clarityWindow.clarity?.("stop");
    clarityWindow.__dimohodClarityActive = false;
    return;
  }

  if (!clarityWindow.clarity) {
    const queue: ClarityFunction = (...args) => { (queue.q = queue.q ?? []).push(args); };
    clarityWindow.clarity = queue;
  }
  clarityWindow.clarity("consentv2", { analytics_Storage: "granted", ad_Storage: "denied" });
  clarityWindow.__dimohodClarityActive = true;

  if (document.getElementById(CLARITY_SCRIPT_ID)) {
    clarityWindow.clarity("start");
    return;
  }
  const script = document.createElement("script");
  script.id = CLARITY_SCRIPT_ID;
  script.async = true;
  script.src = `https://www.clarity.ms/tag/${CLARITY_PROJECT_ID}`;
  script.addEventListener("error", () => {
    script.remove();
    clarityWindow.__dimohodClarityActive = false;
  }, { once: true });
  document.head.appendChild(script);
}

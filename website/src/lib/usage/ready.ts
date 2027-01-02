import type { PolicyEngineUsage, Surface } from "./contract";

declare global {
  interface Window {
    policyengineUsage?: PolicyEngineUsage;
    policyengineChoicesPending?: boolean;
    policyengineUsagePending?: { surface: Surface; pathname: string };
  }
}

export function usageReady(surface: Surface) {
  if (typeof window === "undefined") return;
  if (window.policyengineUsage) window.policyengineUsage.ready(surface);
  else
    window.policyengineUsagePending = { surface, pathname: location.pathname };
}

export function openCookieChoices() {
  if (typeof window === "undefined") return;
  if (window.policyengineUsage) window.policyengineUsage.openChoices();
  else window.policyengineChoicesPending = true;
}

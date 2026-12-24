import type { Mode, Tier, Tool } from "../types";

export const MODELS = {
  best: { claude: "opus", codex: "gpt-6.3-astra" },
  balanced: { claude: "sonnet", codex: "gpt-6.2-sol" },
  fast: { claude: "haiku", codex: "gpt-6.2-sol" },
};

export function resolveTier(mode: Mode, setting: Tier | "auto"): Tier {
  if (setting !== "auto") return setting;
  return mode === "translate" ? "fast" : "balanced";
}

export function effectiveTier(tool: Tool, tier: Tier, length: number, promote: boolean): Tier {
  // Codex Fast and Balanced use the same model with different reasoning budgets.
  return tool === "claude" && tier === "fast" && promote && length > 200 ? "balanced" : tier;
}

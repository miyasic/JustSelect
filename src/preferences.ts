import { getPreferenceValues } from "@raycast/api";
import type { Settings } from "./types";

export function getSettings(): Settings {
  return getPreferenceValues<Settings>();
}

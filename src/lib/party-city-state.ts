const PLACEHOLDER_VALUES = new Set(["-", "—", "n/a", "na", "null", "undefined"]);

const INDIAN_STATE_TYPO_CORRECTIONS: Record<string, string> = {
  maharastra: "Maharashtra",
  chattisgarh: "Chhattisgarh",
  orissa: "Odisha",
  uttaranchal: "Uttarakhand",
};

function isPlaceholder(part: string | null | undefined): boolean {
  const trimmed = String(part ?? "").trim();
  if (!trimmed) return true;
  return PLACEHOLDER_VALUES.has(trimmed.toLowerCase());
}

function normalizeIndianStateTypo(value: string): string {
  const key = value.trim().toLowerCase();
  return INDIAN_STATE_TYPO_CORRECTIONS[key] ?? value.trim();
}

/** Prefer mixed/title case over ALL CAPS when city and state are the same place. */
function pickDuplicateCityStateLabel(city: string, state: string): string {
  const casingScore = (value: string) => {
    if (value !== value.toUpperCase() && value !== value.toLowerCase()) return 2;
    if (value === value.toUpperCase()) return 1;
    return 0;
  };
  const cityScore = casingScore(city);
  const stateScore = casingScore(state);
  if (stateScore > cityScore) return state;
  if (cityScore > stateScore) return city;
  return state;
}

function normalizeLocationPart(part: string | null | undefined): string | null {
  if (isPlaceholder(part)) return null;
  return normalizeIndianStateTypo(String(part));
}

/** Join city and state for party lists, omitting empty and placeholder values. */
export function formatPartyCityState(
  city: string | null | undefined,
  state: string | null | undefined
): string {
  const normalizedCity = normalizeLocationPart(city);
  const normalizedState = normalizeLocationPart(state);

  if (!normalizedCity && !normalizedState) return "—";
  if (normalizedCity && normalizedState) {
    if (normalizedCity.toLowerCase() === normalizedState.toLowerCase()) {
      return pickDuplicateCityStateLabel(normalizedCity, normalizedState);
    }
    return `${normalizedCity}, ${normalizedState}`;
  }
  return normalizedCity ?? normalizedState ?? "—";
}
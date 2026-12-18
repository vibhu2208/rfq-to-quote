/** Known education board tags (stored lowercase in filters; display as in data). */
const BOARD_TAG_KEYS = new Set([
  "cbse",
  "icse",
  "isc",
  "up board",
  "up_board",
  "state board",
  "state_board",
  "ib",
  "igcse",
  "cisce",
  "nios",
]);

const BOARD_TOKEN = new Set([
  "cbse",
  "icse",
  "isc",
  "ib",
  "igcse",
  "cisce",
  "nios",
  "state",
  "up",
]);

/** Whole-word board tokens in multi-word tags (e.g. "CBSE Unit"). */
const BOARD_WORD_TOKEN = new Set([
  "cbse",
  "icse",
  "isc",
  "ib",
  "igcse",
  "cisce",
  "nios",
  "board",
]);

/** Sub-district localities, campuses, and combined labels — never district facets. */
const TELEMARKETING_LOCALITY_KEYS = new Set([
  "amu",
  "civil lines",
  "kosi kalan",
  "talanagri",
  "tundla",
  "vrindavan",
]);

/** Canonical display names for curated district tags (keys are lowercase). */
const TELEMARKETING_DISTRICT_DISPLAY: Record<string, string> = {
  agra: "Agra",
  aligarh: "Aligarh",
  alwar: "Alwar",
  ambala: "Ambala",
  amroha: "Amroha",
  auraiya: "Auraiya",
  baghpat: "Baghpat",
  bahraich: "Bahraich",
  ballia: "Ballia",
  bareilly: "Bareilly",
  basti: "Basti",
  bharatpur: "Bharatpur",
  bijnor: "Bijnor",
  bulandshahr: "Bulandshahr",
  chandauli: "Chandauli",
  dehradun: "Dehradun",
  delhi: "Delhi",
  dholpur: "Dholpur",
  etah: "Etah",
  etawah: "Etawah",
  faridabad: "Faridabad",
  farrukhabad: "Farrukhabad",
  fatehpur: "Fatehpur",
  firozabad: "Firozabad",
  "gautam buddha nagar": "Gautam Buddha Nagar",
  ghaziabad: "Ghaziabad",
  gonda: "Gonda",
  gorakhpur: "Gorakhpur",
  "greater noida": "Greater Noida",
  gurgaon: "Gurgaon",
  gurugram: "Gurugram",
  gwalior: "Gwalior",
  haridwar: "Haridwar",
  hathras: "Hathras",
  jhansi: "Jhansi",
  jaipur: "Jaipur",
  jalaun: "Jalaun",
  jhajjar: "Jhajjar",
  kanpur: "Kanpur",
  "kanpur dehat": "Kanpur Dehat",
  "kanpur nagar": "Kanpur Nagar",
  kasganj: "Kasganj",
  kaushambi: "Kaushambi",
  lucknow: "Lucknow",
  mainpuri: "Mainpuri",
  mathura: "Mathura",
  meerut: "Meerut",
  moradabad: "Moradabad",
  muzaffarnagar: "Muzaffarnagar",
  "new delhi": "New Delhi",
  noida: "Noida",
  palwal: "Palwal",
  panipat: "Panipat",
  prayagraj: "Prayagraj",
  raebareli: "Raebareli",
  rampur: "Rampur",
  rewari: "Rewari",
  saharanpur: "Saharanpur",
  sambhal: "Sambhal",
  shahjahanpur: "Shahjahanpur",
  sonipat: "Sonipat",
  unnao: "Unnao",
  varanasi: "Varanasi",
};

const TELEMARKETING_DISTRICT_KEYS = new Set(
  Object.keys(TELEMARKETING_DISTRICT_DISPLAY)
);

function boardTokenLooksLikeBoard(token: string): boolean {
  const t = token.trim().toLowerCase();
  if (!t) return false;
  if (BOARD_TAG_KEYS.has(t)) return true;
  if (BOARD_TOKEN.has(t)) return true;
  if (t.endsWith(" board")) return true;
  return false;
}

export function isTelemarketingBoardTag(tag: string): boolean {
  const raw = tag.trim();
  if (!raw) return false;
  const t = raw.toLowerCase();
  if (BOARD_TAG_KEYS.has(t)) return true;
  if (t.endsWith(" board")) return true;

  const slashParts = raw.split(/[/|]+/).map((p) => p.trim()).filter(Boolean);
  if (slashParts.length > 1 && slashParts.every((p) => boardTokenLooksLikeBoard(p))) {
    return true;
  }

  const ampParts = raw.split(/\s*&\s*/).map((p) => p.trim()).filter(Boolean);
  if (ampParts.length > 1 && ampParts.every((p) => boardTokenLooksLikeBoard(p))) {
    return true;
  }

  const words = t.split(/\s+/).filter(Boolean);
  if (words.some((word) => BOARD_WORD_TOKEN.has(word))) {
    return true;
  }

  return false;
}

/** True only for curated Indian district names (not boards, QA tags, or localities). */
export function isTelemarketingDistrictTag(tag: string): boolean {
  const raw = tag.trim();
  if (!raw) return false;
  if (isTelemarketingBoardTag(raw)) return false;
  if (/[0-9_-]/.test(raw)) return false;
  if (/[&/|()]/.test(raw)) return false;

  const key = raw.toLowerCase();
  if (TELEMARKETING_LOCALITY_KEYS.has(key)) return false;
  return TELEMARKETING_DISTRICT_KEYS.has(key);
}

function districtDisplayTag(tag: string): string {
  const key = tag.trim().toLowerCase();
  return TELEMARKETING_DISTRICT_DISPLAY[key] ?? tag.trim();
}

function mergeDistrictTagOptions(options: TagOption[]): TagOption[] {
  const byKey = new Map<string, TagOption>();
  for (const opt of options) {
    const key = opt.tag.trim().toLowerCase();
    const existing = byKey.get(key);
    if (existing) {
      existing.count += opt.count;
    } else {
      byKey.set(key, { tag: districtDisplayTag(opt.tag), count: opt.count });
    }
  }
  return Array.from(byKey.values()).sort((a, b) =>
    a.tag.localeCompare(b.tag, undefined, { sensitivity: "base" })
  );
}

function sortTagOptions(options: TagOption[]): TagOption[] {
  return [...options].sort((a, b) =>
    a.tag.localeCompare(b.tag, undefined, { sensitivity: "base" })
  );
}

export type TagOption = { tag: string; count: number };

export function partitionTelemarketingTags(options: TagOption[]) {
  const districtRaw: TagOption[] = [];
  const board: TagOption[] = [];
  const other: TagOption[] = [];
  for (const opt of options) {
    if (isTelemarketingBoardTag(opt.tag)) board.push(opt);
    else if (isTelemarketingDistrictTag(opt.tag)) districtRaw.push(opt);
    else other.push(opt);
  }
  return {
    district: mergeDistrictTagOptions(districtRaw),
    board: sortTagOptions(board),
    other: sortTagOptions(other),
  };
}
import type { ProductMatch, RequirementMatch } from "@/lib/product-match";
import { extractMatchConstraints, normalizeConstraintText } from "@/lib/product-match";

/** Canonical product-type buckets for alternative filtering (not primary auto-bind). */
export type AlternativeProductType =
  | "dvr"
  | "nvr"
  | "camera"
  | "hdd"
  | "switch"
  | "cable"
  | "tv"
  | "monitor";

const TYPE_TOKEN_TO_CANONICAL: Record<string, AlternativeProductType> = {
  dvr: "dvr",
  nvr: "nvr",
  camera: "camera",
  cameras: "camera",
  cam: "camera",
  dome: "camera",
  bullet: "camera",
  ptz: "camera",
  hdd: "hdd",
  harddisk: "hdd",
  harddrive: "hdd",
  switch: "switch",
  switches: "switch",
  poe: "switch",
  cable: "cable",
  cables: "cable",
  cat5: "cable",
  cat6: "cable",
  patchcord: "cable",
  patchcable: "cable",
  television: "tv",
  tv: "tv",
  monitor: "monitor",
  monitors: "monitor",
  tft: "monitor",
};

/** When the RFQ line is type A, alternatives naming type B are dropped. */
const ALTERNATIVE_TYPE_CONFLICTS: Partial<
  Record<AlternativeProductType, AlternativeProductType[]>
> = {
  dvr: ["tv", "monitor", "switch", "hdd", "cable"],
  nvr: ["tv", "monitor", "switch", "hdd", "cable"],
  camera: ["tv", "monitor", "switch", "hdd", "dvr", "nvr", "cable"],
  hdd: ["tv", "monitor", "switch", "dvr", "nvr", "camera", "cable"],
  switch: ["tv", "monitor", "hdd", "dvr", "nvr", "camera", "cable"],
  cable: ["tv", "monitor", "switch", "hdd", "dvr", "nvr", "camera"],
  tv: ["dvr", "nvr", "camera", "switch", "hdd", "cable", "monitor"],
  monitor: ["dvr", "nvr", "camera", "switch", "hdd", "cable", "tv"],
};

const PHRASE_TYPE_PATTERNS: Array<{ re: RegExp; type: AlternativeProductType }> = [
  { re: /\bhard\s*disk\b/, type: "hdd" },
  { re: /\bhard\s*drive\b/, type: "hdd" },
  { re: /\bsmart\s*tv\b/, type: "tv" },
  { re: /\bultra\s*hd\b.*\btelevision\b/, type: "tv" },
  { re: /\btelevision\b/, type: "tv" },
  { re: /\bpoe\s*switch\b/, type: "switch" },
];

function tokenizeForTypes(text: string): string[] {
  return normalizeConstraintText(text)
    .replace(/[^a-z0-9+]+/gi, " ")
  .split(/\s+/)
    .filter(Boolean);
}

export function extractAlternativeProductTypes(text: string): Set<AlternativeProductType> {
  const types = new Set<AlternativeProductType>();
  const normalized = normalizeConstraintText(text);
  for (const { re, type } of PHRASE_TYPE_PATTERNS) {
    if (re.test(normalized)) types.add(type);
  }
  const tokens = tokenizeForTypes(text);
  for (const token of tokens) {
    const canon = TYPE_TOKEN_TO_CANONICAL[token];
    if (canon) types.add(canon);
  }
  // "8CH HD DVR" — CH is channel, not a type; DVR token handles type.
  if (/\bdvr\b/.test(normalized) && !types.has("dvr")) types.add("dvr");
  if (/\bnvr\b/.test(normalized) && !types.has("nvr")) types.add("nvr");
  return types;
}

export function alternativeProductTypesConflict(
  rfqTypes: Set<AlternativeProductType>,
  productText: string
): boolean {
  if (rfqTypes.size === 0) return false;
  const productTypes = extractAlternativeProductTypes(productText);
  if (productTypes.size === 0) return false;
  for (const reqType of rfqTypes) {
    const conflicts = ALTERNATIVE_TYPE_CONFLICTS[reqType];
    if (!conflicts) continue;
    for (const pType of productTypes) {
      if (conflicts.includes(pType)) return true;
    }
  }
  return false;
}

function parseStatedChannelCount(text: string): number | null {
  const t = normalizeConstraintText(text);
  const gluedCh = t.match(/\b(\d{1,3})ch\b/);
  if (gluedCh) return Number(gluedCh[1]);
  const gluedChannel = t.match(/\b(\d{1,3})channels?\b/);
  if (gluedChannel) return Number(gluedChannel[1]);
  const spaced = t.match(/\b(\d{1,3})\s*(?:ch|channel|channels)\b/);
  if (spaced) return Number(spaced[1]);
  return null;
}

export function extractRfqChannelCount(text: string): number | null {
  return parseStatedChannelCount(text);
}

/** Port count including expressions like "4+2" (PoE switches). */
export function extractStatedPortCount(text: string): number | null {
  const raw = normalizeConstraintText(text);
  const plus = raw.match(/\b(\d{1,2})\s*\+\s*(\d{1,2})\b/);
  if (plus) return Number(plus[1]) + Number(plus[2]);
  return extractMatchConstraints(text).portCount;
}

export function extractStatedChannelCount(text: string): number | null {
  return parseStatedChannelCount(text);
}

/** True when the alternative names the same product-type bucket as the RFQ line. */
export function alternativeSharesRfqProductType(
  requirementText: string,
  productText: string
): boolean {
  const rfqTypes = extractAlternativeProductTypes(requirementText);
  if (rfqTypes.size === 0) return false;
  const productTypes = extractAlternativeProductTypes(productText);
  for (const reqType of rfqTypes) {
    if (productTypes.has(reqType)) return true;
  }
  return false;
}

export function alternativeNumericSpecConflicts(
  requirementText: string,
  productText: string
): boolean {
  const reqPorts = extractStatedPortCount(requirementText);
  const prodPorts = extractStatedPortCount(productText);
  if (reqPorts != null && prodPorts != null && reqPorts !== prodPorts) {
    return true;
  }

  const reqChannels = extractRfqChannelCount(requirementText);
  const prodChannels = extractStatedChannelCount(productText);
  if (reqChannels != null && prodChannels != null && reqChannels !== prodChannels) {
    return true;
  }

  const normalizedReq = normalizeConstraintText(requirementText);
  const normalizedProd = normalizeConstraintText(productText);
  const reqMentionsHdd =
    extractAlternativeProductTypes(requirementText).has("hdd") ||
    /\b(?:hdd|hard\s*disk|hard\s*drive)\b/.test(normalizedReq);
  const reqMentionsSas = /\bsas\b/.test(normalizedReq);
  const prodMentionsSas = /\bsas\b/.test(normalizedProd);
  if (reqMentionsHdd && !reqMentionsSas && prodMentionsSas) {
    return true;
  }

  return false;
}

export function shouldDropCatalogAlternative(
  requirementText: string,
  productText: string,
  _score?: number,
  _topScore?: number
): boolean {
  const rfqTypes = extractAlternativeProductTypes(requirementText);
  const hasNumericAnchor =
    extractStatedPortCount(requirementText) != null ||
    extractRfqChannelCount(requirementText) != null;
  if (rfqTypes.size > 0 && alternativeProductTypesConflict(rfqTypes, productText)) {
    return true;
  }
  if (
    (rfqTypes.size > 0 || hasNumericAnchor) &&
    alternativeNumericSpecConflicts(requirementText, productText)
  ) {
    return true;
  }
  return false;
}

export function filterCatalogAlternatives(
  requirementText: string,
  matches: ProductMatch[]
): ProductMatch[] {
  if (matches.length <= 1) return matches;
  const primary = matches[0];
  const topScore = primary.score;
  const keptAlts = matches.slice(1).filter((m) => {
    const productText = `${m.product.name} ${m.product.description || ""}`;
    return !shouldDropCatalogAlternative(requirementText, productText, m.score, topScore);
  });
  return [primary, ...keptAlts];
}

export function filterRequirementMatchAlternatives(item: RequirementMatch): RequirementMatch {
  const reqText = [
    item.requirement.brand,
    item.requirement.description,
    item.requirement.model,
    item.requirement.code,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    ...item,
    matches: filterCatalogAlternatives(reqText, item.matches),
  };
}
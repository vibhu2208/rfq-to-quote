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

export type TagOption = { tag: string; count: number };

export function partitionTelemarketingTags(options: TagOption[]) {
  const district: TagOption[] = [];
  const board: TagOption[] = [];
  for (const opt of options) {
    if (isTelemarketingBoardTag(opt.tag)) board.push(opt);
    else district.push(opt);
  }
  return { district, board };
}
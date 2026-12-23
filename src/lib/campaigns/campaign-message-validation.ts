import {
  CAMPAIGN_PREVIEW_SAMPLE_VARS,
  renderCampaignMessage,
} from "@/lib/campaigns/template";

/** WhatsApp text body limit (matches outbound slice in `src/lib/whatsapp.ts`). */
export const CAMPAIGN_MESSAGE_MAX_LENGTH = 4096;

export const CAMPAIGN_MERGE_VARIABLES = [
  "name",
  "company",
  "phone",
  "email",
] as const;

export type CampaignMergeVariable = (typeof CAMPAIGN_MERGE_VARIABLES)[number];

const ALLOWED_VAR_SET = new Set<string>(CAMPAIGN_MERGE_VARIABLES);

const MERGE_TOKEN_RE = /\{\{\s*([^}]+?)\s*\}\}/g;

export function findUnknownCampaignMergeVariables(
  messageBody: string
): string[] {
  const unknown = new Set<string>();
  for (const match of messageBody.matchAll(MERGE_TOKEN_RE)) {
    const raw = match[1]?.trim() ?? "";
    if (!raw) continue;
    const key = raw.toLowerCase();
    if (!ALLOWED_VAR_SET.has(key)) {
      unknown.add(raw);
    }
  }
  return [...unknown].sort((a, b) => a.localeCompare(b));
}

export type CampaignMessageValidation = {
  lengthOk: boolean;
  unknownVariables: string[];
  canSave: boolean;
  lengthError: string | null;
  unknownVariableErrors: string[];
};

export function validateCampaignMessage(
  messageBody: string
): CampaignMessageValidation {
  const trimmed = messageBody.trim();
  const length = messageBody.length;
  const lengthOk = length <= CAMPAIGN_MESSAGE_MAX_LENGTH && trimmed.length > 0;
  const unknownVariables = findUnknownCampaignMergeVariables(messageBody);

  const lengthError = !trimmed.length
    ? "Message is required"
    : length > CAMPAIGN_MESSAGE_MAX_LENGTH
      ? `Message exceeds ${CAMPAIGN_MESSAGE_MAX_LENGTH.toLocaleString("en-IN")} characters`
      : null;

  const unknownVariableErrors = unknownVariables.map(
    (v) => `Unknown variable: {{${v}}}`
  );

  return {
    lengthOk,
    unknownVariables,
    canSave: lengthOk && unknownVariables.length === 0,
    lengthError,
    unknownVariableErrors,
  };
}

export function renderNewCampaignMessagePreview(messageBody: string) {
  return {
    text: renderCampaignMessage(messageBody, CAMPAIGN_PREVIEW_SAMPLE_VARS),
    isSample: true,
  };
}
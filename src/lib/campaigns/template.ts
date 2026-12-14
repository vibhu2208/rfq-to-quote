export type TemplateVars = {
  name?: string;
  company?: string;
  phone?: string;
  email?: string;
};

const VAR_RE = /\{\{\s*(name|company|phone|email)\s*\}\}/gi;

export function renderCampaignMessage(template: string, vars: TemplateVars) {
  return template.replace(VAR_RE, (_, key: string) => {
    const k = key.toLowerCase() as keyof TemplateVars;
    return vars[k]?.trim() || "";
  });
}

export const CAMPAIGN_TEMPLATE_HINT =
  "Use {{name}}, {{company}}, {{phone}}, {{email}} for personalization.";

export const CAMPAIGN_PREVIEW_SAMPLE_VARS: Required<TemplateVars> = {
  name: "Rahul Sharma",
  company: "Acme Corp",
  phone: "919876543210",
  email: "rahul@acme.example",
};

export type CampaignPreviewRecipient = TemplateVars;

export function pickCampaignPreviewVars(
  recipient?: CampaignPreviewRecipient | null
): { vars: TemplateVars; isSample: boolean } {
  if (recipient) {
    const vars: TemplateVars = {
      name: recipient.name?.trim(),
      company: recipient.company?.trim(),
      phone: recipient.phone?.trim(),
      email: recipient.email?.trim(),
    };
    const hasAny = Boolean(
      vars.name || vars.company || vars.phone || vars.email
    );
    if (hasAny) return { vars, isSample: false };
  }
  return { vars: { ...CAMPAIGN_PREVIEW_SAMPLE_VARS }, isSample: true };
}

export function renderCampaignPreview(
  template: string,
  recipient?: CampaignPreviewRecipient | null
) {
  const { vars, isSample } = pickCampaignPreviewVars(recipient);
  return {
    text: renderCampaignMessage(template, vars),
    isSample,
  };
}
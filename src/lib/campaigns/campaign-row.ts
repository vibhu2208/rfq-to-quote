/** Returns true when a keyboard event should activate a campaign table row. */
export function isCampaignRowActivationKey(key: string): boolean {
  return key === "Enter" || key === " ";
}

export type CampaignRowActivationTarget = HTMLElement | EventTarget | null;

/** Ignore activation when the event started inside an interactive control. */
export function shouldIgnoreCampaignRowActivation(
  target: CampaignRowActivationTarget
): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest("a,button,input,select,textarea,label"));
}
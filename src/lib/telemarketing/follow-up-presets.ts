export type FollowUpPresetId = "tomorrow" | "in3days" | "nextWeek";

export const FOLLOW_UP_PRESETS: { id: FollowUpPresetId; label: string; days: number }[] = [
  { id: "tomorrow", label: "Tomorrow 10am", days: 1 },
  { id: "in3days", label: "In 3 days", days: 3 },
  { id: "nextWeek", label: "Next week", days: 7 },
];

export function followUpPresetDate(id: FollowUpPresetId, now: Date): Date {
  const preset = FOLLOW_UP_PRESETS.find((p) => p.id === id) ?? FOLLOW_UP_PRESETS[0];
  const d = new Date(now);
  d.setDate(d.getDate() + preset.days);
  d.setHours(10, 0, 0, 0);
  return d;
}

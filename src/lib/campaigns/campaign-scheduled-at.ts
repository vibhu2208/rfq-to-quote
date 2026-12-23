export const CAMPAIGN_PAST_SCHEDULED_AT_ERROR =
  "Scheduled time must be in the future";

/** Client POST body: omit stale schedule when launch mode is Instant. */
export function newCampaignPostScheduledAt(
  launchMode: "INSTANT" | "SCHEDULED",
  scheduledAt: string
): string | null {
  if (launchMode === "INSTANT") return null;
  const trimmed = scheduledAt.trim();
  if (!trimmed) return null;
  return new Date(trimmed).toISOString();
}

export function scheduledAtApiValidationError(
  scheduledAt: string | null | undefined,
  now: Date = new Date()
): string | null {
  if (scheduledAt == null || scheduledAt === "") return null;
  const parsed = new Date(scheduledAt);
  if (Number.isNaN(parsed.getTime())) {
    return CAMPAIGN_PAST_SCHEDULED_AT_ERROR;
  }
  if (parsed.getTime() <= now.getTime()) {
    return CAMPAIGN_PAST_SCHEDULED_AT_ERROR;
  }
  return null;
}

/** Reject past/invalid scheduledAt on write; Instant mode always persists null. */
export function resolveWriteScheduledAt(input: {
  launchMode: "INSTANT" | "SCHEDULED";
  scheduledAt?: string | null;
  saveAsScheduled?: boolean;
  now?: Date;
}): { scheduledAt: Date | null; error: string | null } {
  const now = input.now ?? new Date();
  const wantsSchedule =
    input.launchMode === "SCHEDULED" || Boolean(input.saveAsScheduled);

  if (input.launchMode === "INSTANT" && !wantsSchedule) {
    if (input.scheduledAt != null && input.scheduledAt !== "") {
      const err = scheduledAtApiValidationError(input.scheduledAt, now);
      if (err) return { scheduledAt: null, error: err };
    }
    return { scheduledAt: null, error: null };
  }

  if (!input.scheduledAt) {
    return { scheduledAt: null, error: null };
  }

  const err = scheduledAtApiValidationError(input.scheduledAt, now);
  if (err) return { scheduledAt: null, error: err };
  return { scheduledAt: new Date(input.scheduledAt), error: null };
}

export function resolvePatchScheduledAt(input: {
  existingLaunchMode: "INSTANT" | "SCHEDULED";
  patchLaunchMode?: "INSTANT" | "SCHEDULED";
  patchScheduledAt?: string | null;
  now?: Date;
}): {
  scheduledAt?: Date | null;
  error: string | null;
} {
  const now = input.now ?? new Date();
  const effectiveMode = input.patchLaunchMode ?? input.existingLaunchMode;

  if (input.patchScheduledAt === null) {
    return { scheduledAt: null, error: null };
  }

  if (effectiveMode === "INSTANT") {
    if (
      input.patchScheduledAt !== undefined &&
      input.patchScheduledAt !== "" &&
      input.patchScheduledAt != null
    ) {
      const err = scheduledAtApiValidationError(input.patchScheduledAt, now);
      if (err) return { error: err };
    }
    if (
      input.patchLaunchMode === "INSTANT" ||
      input.patchScheduledAt !== undefined
    ) {
      return { scheduledAt: null, error: null };
    }
    return { scheduledAt: undefined, error: null };
  }

  if (input.patchScheduledAt === undefined) {
    return { scheduledAt: undefined, error: null };
  }

  if (input.patchScheduledAt === "") {
    return { scheduledAt: null, error: null };
  }

  const err = scheduledAtApiValidationError(input.patchScheduledAt, now);
  if (err) return { error: err };
  return { scheduledAt: new Date(input.patchScheduledAt), error: null };
}
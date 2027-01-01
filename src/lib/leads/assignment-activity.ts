type UserLike = { name: string | null; email: string | null } | null | undefined;

export function formatAssignmentUserLabel(user: UserLike): string {
  if (!user) return "Unassigned";
  const name = user.name?.trim();
  if (name) return name;
  const email = user.email?.trim();
  if (email) return email;
  return "Unknown user";
}

const ASSIGNMENT_REASON_BODIES = new Set([
  "Manual assignment",
  "Bulk assignment",
  "SLA escalation reassignment",
]);

export function leadAssignmentTransitionAlreadyInBody(body: string): boolean {
  const t = body.trim();
  if (!t) return false;
  if (/\bfrom\b.+\bto\b/i.test(t)) return true;
  if (t.includes("→")) return true;
  return false;
}

export function isAssignmentReasonOnlyBody(body: string): boolean {
  return ASSIGNMENT_REASON_BODIES.has(body.trim());
}

/** Activity body for ASSIGNMENT_CHANGED — names previous and new owners. */
export function formatLeadAssignmentActivityBody(input: {
  fromUser: UserLike;
  toUser: UserLike;
  reason?: string | null;
}): string {
  const transition = `from ${formatAssignmentUserLabel(input.fromUser)} to ${formatAssignmentUserLabel(input.toUser)}`;
  const reason = (input.reason ?? "").trim();
  return reason ? `${transition} — ${reason}` : transition;
}

export function assignmentActivityMeta(input: {
  fromUserId: string | null;
  toUserId: string | null;
  fromUser: UserLike;
  toUser: UserLike;
}): {
  fromUserId: string | null;
  toUserId: string | null;
  fromUserName: string;
  toUserName: string;
} {
  return {
    fromUserId: input.fromUserId,
    toUserId: input.toUserId,
    fromUserName: formatAssignmentUserLabel(input.fromUser),
    toUserName: formatAssignmentUserLabel(input.toUser),
  };
}
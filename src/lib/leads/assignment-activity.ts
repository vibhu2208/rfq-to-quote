type UserLike = { name: string | null; email: string | null } | null | undefined;

export function formatAssignmentUserLabel(user: UserLike): string {
  if (!user) return "Unassigned";
  const name = user.name?.trim();
  if (name) return name;
  const email = user.email?.trim();
  if (email) return email;
  return "Unknown user";
}

/** Activity body for ASSIGNMENT_CHANGED — names previous and new owners. */
export function formatLeadAssignmentActivityBody(input: {
  fromUser: UserLike;
  toUser: UserLike;
  reason?: string | null;
}): string {
  const transition = `${formatAssignmentUserLabel(input.fromUser)} → ${formatAssignmentUserLabel(input.toUser)}`;
  const reason = (input.reason ?? "").trim();
  return reason ? `${transition} — ${reason}` : transition;
}
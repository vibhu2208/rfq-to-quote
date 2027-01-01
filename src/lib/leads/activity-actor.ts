/** Actor label on optimistic lead activities (matches API `actor` shape). */
export function leadActivityActorFromUser(
  user:
    | {
        name?: string | null;
        email?: string | null;
      }
    | null
    | undefined
): { name: string; email: string } | null {
  if (!user) return null;
  const email = (user.email ?? "").trim();
  const name = (user.name ?? "").trim() || email;
  if (!name) return null;
  return { name, email };
}
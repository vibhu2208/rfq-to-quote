/** Kick off catalog (and cheap org context) warm on Node server boot — never block startup. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { warmActiveCatalog } = await import("@/lib/active-catalog");
  warmActiveCatalog();
  void import("@/lib/accounting/context")
    .then(({ getDefaultOrgContext }) => getDefaultOrgContext())
    .catch((err) => {
      console.warn("[boot-warm] org-context failed", err);
    });
}
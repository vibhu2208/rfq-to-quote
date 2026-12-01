/** Warm process-local caches after the Node server boots (non-blocking). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { warmActiveCatalog } = await import("@/lib/active-catalog");
  warmActiveCatalog();
}
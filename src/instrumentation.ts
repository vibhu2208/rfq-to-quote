/** Kick off catalog warm as soon as the Node server boots. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { catalogWarmReady } = await import("@/lib/active-catalog");
  await catalogWarmReady;
}
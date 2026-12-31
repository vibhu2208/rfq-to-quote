/**
 * Local `next dev` is a long-running process, so it can use the session pooler.
 * The transaction pooler (port 6543) stays in production, where connections are short-lived.
 *
 * Prisma's default pool is `num_cpus * 2 + 1`. On a 16-core machine that is 33,
 * while this project's Supabase session pooler allows 15 clients. Cap local
 * development so dashboard `Promise.all` queries queue instead of failing with
 * `EMAXCONNSESSION`.
 */
const LOCAL_SESSION_CONNECTION_LIMIT = "5";

export function localSessionDatabaseUrl(pooledUrl: string): string {
  try {
    const url = new URL(pooledUrl);
    if (url.port === "6543") {
      url.port = "5432";
      url.searchParams.delete("pgbouncer");
    }
    if (!url.searchParams.has("connection_limit")) {
      url.searchParams.set("connection_limit", LOCAL_SESSION_CONNECTION_LIMIT);
    }
    return url.toString();
  } catch {
    return pooledUrl;
  }
}

export function runtimeDatabaseUrl(
  pooledUrl: string | undefined,
  nodeEnv = process.env.NODE_ENV
): string | undefined {
  if (!pooledUrl) return pooledUrl;
  if (nodeEnv === "production" || nodeEnv === "test") return pooledUrl;
  return localSessionDatabaseUrl(pooledUrl);
}

/**
 * Local `next dev` is a long-running process, so it can use the session pooler.
 * The transaction pooler (port 6543) stays in production, where connections are short-lived.
 */
export function localSessionDatabaseUrl(pooledUrl: string): string {
  try {
    const url = new URL(pooledUrl);
    if (url.port === "6543") {
      url.port = "5432";
      url.searchParams.delete("pgbouncer");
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

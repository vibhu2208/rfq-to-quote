import { describe, expect, it } from "vitest";
import {
  localSessionDatabaseUrl,
  runtimeDatabaseUrl,
} from "@/lib/database-url";

const pooled =
  "postgresql://user:pass@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?sslmode=require&pgbouncer=true";

describe("localSessionDatabaseUrl", () => {
  it("moves a transaction-pooler URL onto the session pooler", () => {
    const session = new URL(localSessionDatabaseUrl(pooled));
    expect(session.port).toBe("5432");
    expect(session.searchParams.get("pgbouncer")).toBeNull();
    expect(session.searchParams.get("sslmode")).toBe("require");
    expect(session.hostname).toBe("aws-0-eu-west-1.pooler.supabase.com");
  });

  it("leaves a URL that is already on the session port unchanged", () => {
    const direct =
      "postgresql://user:pass@aws-0-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=require";
    expect(localSessionDatabaseUrl(direct)).toBe(direct);
  });
});

describe("runtimeDatabaseUrl", () => {
  it("uses the session pooler outside production and tests", () => {
    const session = new URL(runtimeDatabaseUrl(pooled, "development") ?? "");
    expect(session.port).toBe("5432");
  });

  it("keeps the transaction pooler in production and tests", () => {
    expect(runtimeDatabaseUrl(pooled, "production")).toBe(pooled);
    expect(runtimeDatabaseUrl(pooled, "test")).toBe(pooled);
  });
});

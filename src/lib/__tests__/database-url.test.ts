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
    expect(session.searchParams.get("connection_limit")).toBe("5");
  });

  it("caps a URL that is already on the session port", () => {
    const direct =
      "postgresql://user:pass@aws-0-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=require";
    const session = new URL(localSessionDatabaseUrl(direct));
    expect(session.port).toBe("5432");
    expect(session.searchParams.get("connection_limit")).toBe("5");
  });
});

describe("runtimeDatabaseUrl", () => {
  it("uses the session pooler outside production and tests", () => {
    const session = new URL(runtimeDatabaseUrl(pooled, "development") ?? "");
    expect(session.port).toBe("5432");
  });

  it("caps the local Prisma pool below the Supabase session client limit", () => {
    const session = new URL(runtimeDatabaseUrl(pooled, "development") ?? "");
    expect(session.searchParams.get("connection_limit")).toBe("5");
  });

  it("keeps an existing local connection_limit", () => {
    const withLimit = `${pooled}&connection_limit=3`;
    const session = new URL(runtimeDatabaseUrl(withLimit, "development") ?? "");
    expect(session.searchParams.get("connection_limit")).toBe("3");
  });

  it("keeps the transaction pooler in production and tests", () => {
    expect(runtimeDatabaseUrl(pooled, "production")).toBe(pooled);
    expect(runtimeDatabaseUrl(pooled, "test")).toBe(pooled);
  });
});

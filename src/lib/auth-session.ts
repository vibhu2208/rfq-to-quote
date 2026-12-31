import { cache } from "react";
import type { Session } from "next-auth";
import { getToken } from "next-auth/jwt";
import { cookies, headers } from "next/headers";
import { authOptions } from "@/lib/auth";
import { dbTargetForEmail, enterDbTarget } from "@/lib/db-context";
import "@/lib/db-context-node";

/**
 * Decode the session JWT once per request (no DB — strategy is jwt).
 * Memoized via React cache() so layout + multiple API helpers share one decode.
 */
/** Bind the current request to main/demo before any Prisma reads. */
export async function ensureRequestDbTarget(): Promise<Session | null> {
  return getCachedServerSession();
}

export const getCachedServerSession = cache(async (): Promise<Session | null> => {
  const secret = authOptions.secret ?? process.env.NEXTAUTH_SECRET;
  if (!secret) return null;

  const cookieStore = await cookies();
  const headerStore = await headers();
  const token = await getToken({
    secret,
    req: {
      headers: Object.fromEntries(headerStore.entries()),
      cookies: Object.fromEntries(
        cookieStore.getAll().map((c) => [c.name, c.value])
      ),
    } as Parameters<typeof getToken>[0]["req"],
  });

  if (!token) {
    enterDbTarget("main");
    return null;
  }

  const userId = (typeof token.id === "string" && token.id) || token.sub;
  if (!userId) {
    enterDbTarget("main");
    return null;
  }

  const dbTarget =
    token.dbTarget === "demo" || token.dbTarget === "main"
      ? token.dbTarget
      : dbTargetForEmail(token.email);
  enterDbTarget(dbTarget);

  return {
    user: {
      id: userId,
      email: token.email ?? null,
      name: token.name ?? null,
      dbTarget,
      organisationId:
        typeof token.organisationId === "string" ? token.organisationId : "",
      roleCodes: Array.isArray(token.roleCodes)
        ? token.roleCodes.filter((code): code is string => typeof code === "string")
        : undefined,
      permissions: Array.isArray(token.permissions)
        ? token.permissions.filter((code): code is string => typeof code === "string")
        : undefined,
      accessVersion:
        typeof token.accessVersion === "number" ? token.accessVersion : undefined,
    },
    expires:
      typeof token.exp === "number"
        ? new Date(token.exp * 1000).toISOString()
        : new Date(Date.now() + 86_400_000).toISOString(),
  };
});
import { cache } from "react";
import type { Session } from "next-auth";
import { getToken } from "next-auth/jwt";
import { cookies, headers } from "next/headers";
import { authOptions } from "@/lib/auth";

/**
 * Decode the session JWT once per request (no DB — strategy is jwt).
 * Memoized via React cache() so layout + multiple API helpers share one decode.
 */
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

  if (!token) return null;

  const userId = (typeof token.id === "string" && token.id) || token.sub;
  if (!userId) return null;

  return {
    user: {
      id: userId,
      email: token.email ?? null,
      name: token.name ?? null,
    },
    expires:
      typeof token.exp === "number"
        ? new Date(token.exp * 1000).toISOString()
        : new Date(Date.now() + 86_400_000).toISOString(),
  };
});
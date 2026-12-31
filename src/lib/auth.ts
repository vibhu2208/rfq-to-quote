import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { dbTargetForEmail } from "@/lib/db-context";
import { getPrismaForTarget } from "@/lib/prisma";
import { loadAccessClaims } from "@/lib/access/claims";
import { enterDbTarget } from "@/lib/db-context";

const CLAIMS_REFRESH_MS = 12 * 60 * 60 * 1000;

async function applyAccessClaims(
  token: {
    id?: string;
    organisationId?: string;
    roleCodes?: string[];
    permissions?: string[];
    accessVersion?: number;
    claimsLoadedAt?: number;
  },
  userId: string,
  dbTarget: "main" | "demo"
) {
  enterDbTarget(dbTarget);
  const claims = await loadAccessClaims(userId);
  token.organisationId = claims?.organisationId || "";
  token.roleCodes = claims?.roleCodes || [];
  token.permissions = claims?.permissions || [];
  token.accessVersion = claims?.accessVersion ?? 0;
  token.claimsLoadedAt = Date.now();
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
    error: "/auth/error",
  },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const email = credentials.email.toLowerCase().trim();
        const target = dbTargetForEmail(email);
        try {
          const db = getPrismaForTarget(target);
          const user = await db.user.findUnique({
            where: { email },
          });
          if (!user) return null;

          const valid = await bcrypt.compare(credentials.password, user.passwordHash);
          if (!valid) return null;

          return {
            id: user.id,
            email: user.email,
            name: user.name,
            dbTarget: target,
          };
        } catch (error) {
          console.error(
            `[auth] ${target} login failed:`,
            error instanceof Error ? error.message : error
          );
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        token.id = user.id;
        token.dbTarget =
          (user as { dbTarget?: "main" | "demo" }).dbTarget ??
          dbTargetForEmail(user.email);
      } else if (!token.dbTarget) {
        token.dbTarget = dbTargetForEmail(token.email);
      }

      const userId = (typeof token.id === "string" && token.id) || token.sub;
      const dbTarget =
        token.dbTarget === "demo" || token.dbTarget === "main"
          ? token.dbTarget
          : dbTargetForEmail(token.email);
      const stale =
        !token.claimsLoadedAt ||
        Date.now() - token.claimsLoadedAt > CLAIMS_REFRESH_MS;
      if (userId && (user || trigger === "update" || stale || !token.permissions)) {
        try {
          await applyAccessClaims(token, userId, dbTarget);
        } catch (error) {
          console.error(
            "[auth] failed to load access claims:",
            error instanceof Error ? error.message : error
          );
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { id?: string }).id = token.id as string;
        (session.user as { dbTarget?: "main" | "demo" }).dbTarget =
          token.dbTarget ?? dbTargetForEmail(session.user.email);
        session.user.organisationId = token.organisationId || "";
        session.user.roleCodes = Array.isArray(token.roleCodes)
          ? token.roleCodes
          : undefined;
        session.user.permissions = Array.isArray(token.permissions)
          ? token.permissions
          : undefined;
        session.user.accessVersion = token.accessVersion ?? 0;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};

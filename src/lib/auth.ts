import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { dbTargetForEmail } from "@/lib/db-context";
import { getPrismaForTarget } from "@/lib/prisma";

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
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.dbTarget =
          (user as { dbTarget?: "main" | "demo" }).dbTarget ??
          dbTargetForEmail(user.email);
      } else if (!token.dbTarget) {
        token.dbTarget = dbTargetForEmail(token.email);
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { id?: string }).id = token.id as string;
        (session.user as { dbTarget?: "main" | "demo" }).dbTarget =
          token.dbTarget ?? dbTargetForEmail(session.user.email);
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};

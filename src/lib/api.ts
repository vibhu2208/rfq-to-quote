import { NextResponse } from "next/server";
import { getCachedServerSession } from "@/lib/auth-session";
import { enterDbTarget } from "@/lib/db-context";

export async function requireSession() {
  const session = await getCachedServerSession();
  if (!session?.user) {
    enterDbTarget("main");
    return { session: null, error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  enterDbTarget(session.user.dbTarget ?? "main");
  return { session, error: null };
}

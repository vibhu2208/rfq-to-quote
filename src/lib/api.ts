import { NextResponse } from "next/server";
import { getCachedServerSession } from "@/lib/auth-session";

export async function requireSession() {
  const session = await getCachedServerSession();
  if (!session?.user) {
    return { session: null, error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  return { session, error: null };
}

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const configuredDelay = process.env.DEV_API_DELAY_MS?.trim();
const devApiDelayMs =
  process.env.NODE_ENV === "development" && configuredDelay
    ? Math.max(0, Number.parseInt(configuredDelay, 10) || 0)
    : 0;

function sleep(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Optional artificial latency for local repro of Oregon→EU DB RTT (see DEV_API_DELAY_MS).
 * Off by default; never runs outside development.
 */
export async function middleware(request: NextRequest) {
  if (devApiDelayMs > 0 && request.nextUrl.pathname.startsWith("/api/")) {
    await sleep(devApiDelayMs);
  }
  return NextResponse.next();
}

export const config = {
  matcher: "/api/:path*",
};
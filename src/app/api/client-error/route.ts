import { NextRequest, NextResponse } from "next/server";

type ClientErrorBody = {
  message?: string;
  digest?: string;
  stack?: string;
  url?: string;
};

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ClientErrorBody;
    const payload = {
      message: typeof body.message === "string" ? body.message.slice(0, 2000) : "",
      digest: typeof body.digest === "string" ? body.digest.slice(0, 200) : undefined,
      stack: typeof body.stack === "string" ? body.stack.slice(0, 8000) : undefined,
      url: typeof body.url === "string" ? body.url.slice(0, 2000) : undefined,
    };
    console.error("[client-error]", JSON.stringify(payload));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
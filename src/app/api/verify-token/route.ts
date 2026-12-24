import { NextResponse } from "next/server";
import { verifySignedToken } from "../otp-store";
import { resolveAllowedOrigin } from "@/lib/adminAuth";

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const t = reqUrl.searchParams.get("t");
  if (!t) {
    return new Response("Missing token", { status: 400 });
  }

  const result = verifySignedToken(t);
  if (!result) {
    return new Response("Invalid or expired token", { status: 400 });
  }

  const safeOrigin = resolveAllowedOrigin(reqUrl.origin);
  return NextResponse.redirect(
    new URL(`/?verified=${encodeURIComponent(result.email)}`, safeOrigin)
  );
}

import { NextResponse } from "next/server";
import { getAdminAuth } from "@/lib/firebaseAdmin";
import { isVerifiedAdminToken, createOAuthStateSession } from "@/lib/adminAuth";

const TIKTOK_OAUTH_COOKIE = "yaqeen_tiktok_oauth_state";

export async function GET(request: Request) {
  try {
    const requestUrl = new URL(request.url);
    const token =
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
      requestUrl.searchParams.get("token")?.trim();

    if (!token) {
      return NextResponse.json({ error: "Missing admin token" }, { status: 400 });
    }

    // 1. Verify the Admin Token
    const adminAuth = getAdminAuth();
    let decodedToken;
    try {
      decodedToken = await adminAuth.verifyIdToken(token);
    } catch (e: any) {
      return NextResponse.json({ error: `Invalid session token: ${e.message}` }, { status: 401 });
    }

    if (!isVerifiedAdminToken(decodedToken)) {
      return NextResponse.json({ error: "Forbidden: Admin access only" }, { status: 403 });
    }

    // 2. Generate TikTok Auth URL with opaque random CSRF state bound to signed HttpOnly cookie
    const clientKey = process.env.TIKTOK_CLIENT_KEY;
    const clientSecret = process.env.TIKTOK_CLIENT_SECRET;
    const redirectUri = `${requestUrl.origin}/api/auth/tiktok/callback`;

    if (!clientKey || !clientSecret) {
      return NextResponse.json(
        { error: "Server Configuration Error: Missing TikTok Client credentials" },
        { status: 500 }
      );
    }

    const { state, setCookieHeader } = createOAuthStateSession({
      cookieName: TIKTOK_OAUTH_COOKIE,
      uid: decodedToken.uid,
      origin: requestUrl.origin,
      isSecure: requestUrl.protocol === "https:",
      providerSecret: clientSecret,
    });

    const scope = "user.info.basic,video.upload";
    const authUrl = `https://www.tiktok.com/v2/auth/authorize/?client_key=${encodeURIComponent(clientKey)}&scope=${encodeURIComponent(scope)}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(state)}`;

    const response = NextResponse.redirect(authUrl);
    response.headers.set("Set-Cookie", setCookieHeader);
    return response;
  } catch (error: any) {
    console.error("[TikTok API Auth Init Error]:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

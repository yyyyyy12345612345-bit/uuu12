import { NextResponse } from "next/server";
import { getAdminAuth } from "@/lib/firebaseAdmin";
import { isVerifiedAdminToken, createOAuthStateSession } from "@/lib/adminAuth";

const YOUTUBE_OAUTH_COOKIE = "yaqeen_youtube_oauth_state";

export async function GET(request: Request) {
  try {
    const requestUrl = new URL(request.url);
    const token =
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
      requestUrl.searchParams.get("token")?.trim();

    if (!token) {
      return NextResponse.json({ error: "Missing admin token" }, { status: 400 });
    }

    // 1. Verify Admin Token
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

    // 2. Build YouTube OAuth URL with opaque random CSRF state bound to signed HttpOnly cookie
    const clientId = process.env.YOUTUBE_CLIENT_ID;
    const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return NextResponse.json(
        { error: "Server Configuration Error: Missing YouTube OAuth credentials" },
        { status: 500 }
      );
    }

    const redirectUri = `${requestUrl.origin}/api/auth/youtube/callback`;

    const { state, setCookieHeader } = createOAuthStateSession({
      cookieName: YOUTUBE_OAUTH_COOKIE,
      uid: decodedToken.uid,
      origin: requestUrl.origin,
      isSecure: requestUrl.protocol === "https:",
      providerSecret: clientSecret,
    });

    const scope = [
      "https://www.googleapis.com/auth/youtube.upload",
      "https://www.googleapis.com/auth/youtube",
    ].join(" ");

    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", scope);
    authUrl.searchParams.set("access_type", "offline");
    authUrl.searchParams.set("prompt", "consent");
    authUrl.searchParams.set("state", state);

    const response = NextResponse.redirect(authUrl.toString());
    response.headers.set("Set-Cookie", setCookieHeader);
    return response;
  } catch (error: any) {
    console.error("[YouTube Auth Init Error]:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

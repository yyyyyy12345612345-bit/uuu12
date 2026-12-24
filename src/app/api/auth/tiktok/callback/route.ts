import { NextResponse } from "next/server";
import { getAdminApp } from "@/lib/firebaseAdmin";
import {
  escapeHtml,
  verifyOAuthStateSession,
  buildClearOAuthCookieHeader,
} from "@/lib/adminAuth";
import admin from "firebase-admin";

const TIKTOK_OAUTH_COOKIE = "yaqeen_tiktok_oauth_state";

export async function GET(request: Request) {
  try {
    const requestUrl = new URL(request.url);
    const { searchParams } = requestUrl;
    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const error = searchParams.get("error");
    const errorDescription = searchParams.get("error_description");
    const isSecure = requestUrl.protocol === "https:";
    const clearCookie = buildClearOAuthCookieHeader(TIKTOK_OAUTH_COOKIE, isSecure);

    if (error) {
      return NextResponse.json(
        { error: errorDescription || "Auth failed" },
        { status: 400, headers: { "Set-Cookie": clearCookie } }
      );
    }

    if (!code || !state) {
      return NextResponse.json(
        { error: "Missing code or state" },
        { status: 400, headers: { "Set-Cookie": clearCookie } }
      );
    }

    const clientKey = process.env.TIKTOK_CLIENT_KEY;
    const clientSecret = process.env.TIKTOK_CLIENT_SECRET;

    if (!clientKey || !clientSecret) {
      return NextResponse.json(
        { error: "Server Configuration Error: Missing TikTok credentials" },
        { status: 500, headers: { "Set-Cookie": clearCookie } }
      );
    }

    // 1. Verify HMAC-signed HttpOnly state cookie against query state (constant-time)
    const stateCheck = verifyOAuthStateSession({
      request,
      cookieName: TIKTOK_OAUTH_COOKIE,
      queryState: state,
      providerSecret: clientSecret,
    });
    if (!stateCheck.ok) {
      return NextResponse.json(
        { error: stateCheck.error },
        { status: stateCheck.status, headers: { "Set-Cookie": clearCookie } }
      );
    }

    const { uid: adminUid, origin: validatedOrigin } = stateCheck.payload;

    // 2. Exchange code for access token and refresh token
    const redirectUri = `${requestUrl.origin}/api/auth/tiktok/callback`;
    const tokenUrl = "https://open.tiktokapis.com/v2/oauth/token/";
    const details: Record<string, string> = {
      client_key: clientKey,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    };

    const formBody = Object.keys(details)
      .map((key) => encodeURIComponent(key) + "=" + encodeURIComponent(details[key]!))
      .join("&");

    const tokenRes = await fetch(tokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Cache-Control": "no-cache",
      },
      body: formBody,
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      console.error("[TikTok API] Token exchange failed:", errText);
      return NextResponse.json(
        { error: `Failed to fetch tokens from TikTok: ${errText}` },
        { status: tokenRes.status, headers: { "Set-Cookie": clearCookie } }
      );
    }

    const tokenData = await tokenRes.json();
    const { access_token, refresh_token, expires_in, refresh_expires_in, open_id } = tokenData;

    if (!access_token || !open_id) {
      return NextResponse.json(
        { error: "Invalid token response from TikTok" },
        { status: 400, headers: { "Set-Cookie": clearCookie } }
      );
    }

    // 3. Fetch Creator Profile Information
    const userInfoUrl =
      "https://open.tiktokapis.com/v2/user/info/?fields=open_id,union_id,avatar_url,display_name,username";
    const userInfoRes = await fetch(userInfoUrl, {
      method: "GET",
      headers: { Authorization: `Bearer ${access_token}` },
    });

    let profile = {
      username: `user_${open_id.slice(0, 8)}`,
      display_name: "منشئ محتوى تيك توك",
      avatar_url: "",
    };

    if (userInfoRes.ok) {
      const userData = await userInfoRes.json();
      if (userData.data?.user) {
        profile = {
          username: userData.data.user.username || profile.username,
          display_name: userData.data.user.display_name || profile.display_name,
          avatar_url: userData.data.user.avatar_url || profile.avatar_url,
        };
      }
    } else {
      console.warn("[TikTok API] Failed to fetch user info:", await userInfoRes.text());
    }

    // 4. Save account to Firestore securely using Admin SDK
    const adminDb = admin.firestore(getAdminApp());
    const accountRef = adminDb.collection("tiktok_accounts").doc(open_id);

    const now = Date.now();
    const accountData: Record<string, any> = {
      id: open_id,
      username: profile.username,
      displayName: profile.display_name,
      avatar: profile.avatar_url,
      accessToken: access_token,
      expiresAt: admin.firestore.Timestamp.fromMillis(now + (expires_in || 86400) * 1000),
      addedBy: adminUid,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (refresh_token) {
      accountData.refreshToken = refresh_token;
      if (refresh_expires_in) {
        accountData.refreshTokenExpiresAt = admin.firestore.Timestamp.fromMillis(
          now + refresh_expires_in * 1000
        );
      }
    }

    await accountRef.set(accountData, { merge: true });

    // 5. Render success page and auto-close popup window
    const html = `
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>تم الربط بنجاح</title>
        <style>
          body {
            font-family: system-ui, -apple-system, sans-serif;
            background-color: #0f172a;
            color: #f8fafc;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            height: 100vh;
            margin: 0;
            text-align: center;
          }
          .card {
            background: #1e293b;
            padding: 2.5rem;
            border-radius: 2rem;
            border: 1px solid #334155;
            box-shadow: 0 20px 25px -5px rgb(0 0 0 / 0.5);
            max-width: 400px;
          }
          .icon { font-size: 3rem; margin-bottom: 1rem; }
          h1 { font-size: 1.5rem; margin: 0 0 0.5rem 0; color: #38bdf8; }
          p { font-size: 0.875rem; color: #94a3b8; margin-bottom: 2rem; }
          button {
            background: #38bdf8;
            color: #0f172a;
            border: none;
            padding: 0.75rem 1.5rem;
            border-radius: 1rem;
            font-weight: bold;
            cursor: pointer;
            transition: 0.2s;
          }
          button:hover { background: #0ea5e9; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="icon">✅</div>
          <h1>تم ربط الحساب بنجاح!</h1>
          <p>تم ربط حساب تيك توك <strong>@${escapeHtml(profile.username)}</strong> بمدير منصة يقين بنجاح.</p>
          <button onclick="window.close()">إغلاق النافذة</button>
        </div>
        <script>
          if (window.opener) {
            window.opener.postMessage({ type: "TIKTOK_LINKED", success: true }, ${JSON.stringify(validatedOrigin)});
          }
          setTimeout(() => { window.close(); }, 3000);
        </script>
      </body>
      </html>
    `;

    return new Response(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Set-Cookie": clearCookie,
      },
    });
  } catch (error: any) {
    console.error("[TikTok API Error] Callback handling failed:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

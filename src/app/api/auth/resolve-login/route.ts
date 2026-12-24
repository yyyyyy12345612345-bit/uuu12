import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { getAdminApp } from "@/lib/firebaseAdmin";
import { getCorsHeaders, getClientIp } from "@/lib/adminAuth";

// In-memory per-IP rate limit: 30 requests / minute
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 30;
const MAX_TRACKED_IPS = 5000;
const ipHits = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);

  if (!entry || now >= entry.resetAt) {
    if (ipHits.size >= MAX_TRACKED_IPS) {
      for (const [k, v] of ipHits.entries()) {
        if (now >= v.resetAt) ipHits.delete(k);
        if (ipHits.size < MAX_TRACKED_IPS) break;
      }
      if (ipHits.size >= MAX_TRACKED_IPS) {
        const oldest = ipHits.keys().next().value;
        if (oldest !== undefined) ipHits.delete(oldest);
      }
    }
    ipHits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }

  if (entry.count >= RATE_MAX_REQUESTS) {
    return false;
  }

  entry.count += 1;
  return true;
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request, "POST, OPTIONS", "Content-Type"),
  });
}

export async function POST(request: Request) {
  const corsHeaders = getCorsHeaders(request, "POST, OPTIONS", "Content-Type");

  try {
    const ip = getClientIp(request);
    if (!checkRateLimit(ip)) {
      return NextResponse.json(
        { success: false, error: "محاولات كثيرة جداً، يرجى الانتظار دقيقة والمحاولة مرة أخرى" },
        { status: 429, headers: corsHeaders }
      );
    }

    const body = await request.json().catch(() => ({}));
    const action = body?.action === "check-username" ? "check-username" : "resolve";

    const adminApp = getAdminApp();
    const db = admin.firestore(adminApp);

    if (action === "check-username") {
      const rawUsername = String(body?.username ?? body?.identifier ?? "")
        .trim()
        .replace(/@yaqeen\.app$/i, "")
        .toLowerCase();

      if (!rawUsername || rawUsername.length > 64) {
        return NextResponse.json(
          { success: false, error: "اسم المستخدم غير صالح" },
          { status: 400, headers: corsHeaders }
        );
      }

      const snap = await db
        .collection("users")
        .where("username", "==", rawUsername)
        .limit(1)
        .get();

      return NextResponse.json(
        { success: true, available: snap.empty },
        { headers: corsHeaders }
      );
    }

    // action === "resolve"
    const rawIdentifier = String(body?.identifier ?? body?.username ?? "").trim();
    if (!rawIdentifier || rawIdentifier.length > 254) {
      return NextResponse.json(
        { success: false, error: "المعرّف مطلوب" },
        { status: 400, headers: corsHeaders }
      );
    }

    const lowerIdentifier = rawIdentifier.toLowerCase();
    const isExternalEmail =
      lowerIdentifier.includes("@") && !lowerIdentifier.endsWith("@yaqeen.app");

    const seenAuthEmails = new Set<string>();
    const candidates: Array<{ authEmail: string; username?: string }> = [];

    const pushCandidate = (authEmailRaw: unknown, usernameRaw?: unknown) => {
      if (candidates.length >= 5) return;
      const authEmail = String(authEmailRaw || "").trim().toLowerCase();
      if (!authEmail || seenAuthEmails.has(authEmail)) return;
      seenAuthEmails.add(authEmail);
      const uname = typeof usernameRaw === "string" && usernameRaw.trim()
        ? usernameRaw.trim()
        : undefined;
      candidates.push(uname ? { authEmail, username: uname } : { authEmail });
    };

    if (isExternalEmail) {
      let snap = await db
        .collection("users")
        .where("email", "==", lowerIdentifier)
        .limit(5)
        .get();

      if (snap.empty) {
        snap = await db
          .collection("users")
          .where("authEmail", "==", lowerIdentifier)
          .limit(5)
          .get();
      }

      for (const docSnap of snap.docs) {
        const d = docSnap.data();
        pushCandidate(d.authEmail || d.email || lowerIdentifier, d.username);
      }
    } else {
      const cleanUsername = lowerIdentifier.replace(/@yaqeen\.app$/i, "");
      if (cleanUsername) {
        const snap = await db
          .collection("users")
          .where("username", "==", cleanUsername)
          .limit(5)
          .get();

        for (const docSnap of snap.docs) {
          const d = docSnap.data();
          pushCandidate(
            d.authEmail || d.email || `${cleanUsername}@yaqeen.app`,
            d.username || cleanUsername
          );
        }
      }
    }

    return NextResponse.json(
      { success: true, candidates },
      { headers: corsHeaders }
    );
  } catch (error: any) {
    console.error("[resolve-login] Error:", error);
    return NextResponse.json(
      { success: false, error: "تعذر التحقق من بيانات الحساب حالياً" },
      { status: 500, headers: corsHeaders }
    );
  }
}

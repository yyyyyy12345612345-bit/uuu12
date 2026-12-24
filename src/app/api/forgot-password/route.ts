import { NextResponse } from "next/server";
import { getAdminApp } from "@/lib/firebaseAdmin";
import { getCorsHeaders, getClientIp } from "@/lib/adminAuth";
import admin from "firebase-admin";

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 15;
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
  if (entry.count >= RATE_MAX_REQUESTS) return false;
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
        { success: false, error: "محاولات كثيرة جداً، يرجى الانتظار قليلاً" },
        { status: 429, headers: corsHeaders }
      );
    }

    const { email } = await request.json();

    if (!email || typeof email !== "string" || !email.includes("@")) {
      return NextResponse.json(
        { success: false, error: "البريد الإلكتروني غير صحيح" },
        { status: 400, headers: corsHeaders }
      );
    }

    const adminApp = getAdminApp();
    const db = admin.firestore(adminApp);
    const cleanEmail = email.trim().toLowerCase();

    const snap = await db.collection("users").where("email", "==", cleanEmail).limit(10).get();

    if (snap.empty) {
      return NextResponse.json(
        { success: false, error: "لا يوجد حساب مرتبط بهذا البريد الإلكتروني" },
        { status: 404, headers: corsHeaders }
      );
    }

    const accounts = snap.docs.map((doc) => {
      const data = doc.data();
      return {
        uid: doc.id,
        username: data.username || "",
        displayName: data.displayName || "",
        photoURL: data.photoURL || "",
        registrationType: data.registrationType || "direct",
      };
    });

    return NextResponse.json({ success: true, accounts }, { headers: corsHeaders });
  } catch (error: any) {
    console.error("[forgot-password] Error:", error);
    return NextResponse.json(
      { success: false, error: "فشل البحث عن الحسابات" },
      { status: 500, headers: corsHeaders }
    );
  }
}

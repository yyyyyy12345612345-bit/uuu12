import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { verifyOtp, verifySignedToken, createResetToken } from "../otp-store";
import { getAdminApp, getAdminAuth } from "@/lib/firebaseAdmin";
import { getCorsHeaders } from "@/lib/adminAuth";

// Attempt rate limit: max 8 attempts / 10 minutes per email
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS_PER_EMAIL = 8;
const MAX_TRACKED_EMAILS = 5000;
const otpAttempts = new Map<string, { count: number; resetAt: number }>();

function consumeOtpAttempt(email: string): boolean {
  const now = Date.now();
  const entry = otpAttempts.get(email);
  if (!entry || now >= entry.resetAt) {
    if (otpAttempts.size >= MAX_TRACKED_EMAILS) {
      for (const [k, v] of otpAttempts.entries()) {
        if (now >= v.resetAt) otpAttempts.delete(k);
        if (otpAttempts.size < MAX_TRACKED_EMAILS) break;
      }
      if (otpAttempts.size >= MAX_TRACKED_EMAILS) {
        const oldest = otpAttempts.keys().next().value;
        if (oldest !== undefined) otpAttempts.delete(oldest);
      }
    }
    otpAttempts.set(email, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_ATTEMPTS_PER_EMAIL) return false;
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
    const { email, code, token, uid } = await request.json();

    if (token) {
      const result = verifySignedToken(token);
      if (result) {
        return NextResponse.json(
          { success: true, message: "تم التحقق بنجاح", email: result.email },
          { headers: corsHeaders }
        );
      }
      return NextResponse.json(
        { success: false, error: "الرابط غير صحيح أو منتهي الصلاحية" },
        { status: 400, headers: corsHeaders }
      );
    }

    if (!email || !code) {
      return NextResponse.json(
        { success: false, error: "بيانات ناقصة" },
        { status: 400, headers: corsHeaders }
      );
    }

    const cleanEmail = String(email).trim().toLowerCase();

    if (!consumeOtpAttempt(cleanEmail)) {
      return NextResponse.json(
        { success: false, error: "تجاوزت الحد الأقصى لمحاولات التحقق، يرجى الانتظار 10 دقائق" },
        { status: 429, headers: corsHeaders }
      );
    }

    if (verifyOtp(cleanEmail, String(code))) {
      otpAttempts.delete(cleanEmail);
      const responseData: Record<string, any> = { success: true, message: "تم التحقق بنجاح" };

      if (uid) {
        // Verify server-side via Firebase Admin + Firestore users/{uid}.email
        // (accounts registered with +rnd authEmail store their real email in Firestore users/{uid}.email)
        try {
          const adminApp = getAdminApp();
          const adminAuth = getAdminAuth();
          const userRecord = await adminAuth.getUser(String(uid));

          const authEmailMatches =
            !!userRecord.email && userRecord.email.trim().toLowerCase() === cleanEmail;

          let firestoreEmailMatches = false;
          if (!authEmailMatches) {
            const db = admin.firestore(adminApp);
            const userDoc = await db.collection("users").doc(userRecord.uid).get();
            const fsEmail = userDoc.exists
              ? String(userDoc.data()?.email || "").trim().toLowerCase()
              : "";
            firestoreEmailMatches = fsEmail === cleanEmail;
          }

          if (!authEmailMatches && !firestoreEmailMatches) {
            return NextResponse.json(
              { success: false, error: "تعذر التحقق من ملكية الحساب لهذا البريد الإلكتروني" },
              { status: 403, headers: corsHeaders }
            );
          }

          responseData.token = createResetToken(userRecord.uid);
        } catch {
          return NextResponse.json(
            { success: false, error: "الحساب غير موجود أو غير متطابق مع البريد" },
            { status: 403, headers: corsHeaders }
          );
        }
      }

      return NextResponse.json(responseData, { headers: corsHeaders });
    }

    return NextResponse.json(
      { success: false, error: "الكود غير صحيح أو منتهي الصلاحية" },
      { status: 400, headers: corsHeaders }
    );
  } catch (error: any) {
    console.error("verify-otp Error:", error);
    return NextResponse.json(
      { success: false, error: "خطأ في التحقق" },
      { status: 500, headers: corsHeaders }
    );
  }
}

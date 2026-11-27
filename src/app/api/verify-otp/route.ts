import { NextResponse } from "next/server";
import { verifyOtp, verifySignedToken, createResetToken } from "../otp-store";
import { getAdminAuth } from "@/lib/firebaseAdmin";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: Request) {
  try {
    const { email, code, token, uid } = await request.json();

    if (token) {
      const result = verifySignedToken(token);
      if (result) {
        return NextResponse.json({ success: true, message: "تم التحقق بنجاح", email: result.email }, { headers: CORS_HEADERS });
      }
      return NextResponse.json({ success: false, error: "الرابط غير صحيح أو منتهي الصلاحية" }, { status: 400, headers: CORS_HEADERS });
    }

    if (!email || !code) {
      return NextResponse.json({ success: false, error: "بيانات ناقصة" }, { status: 400, headers: CORS_HEADERS });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    if (verifyOtp(cleanEmail, String(code))) {
      const responseData: any = { success: true, message: "تم التحقق بنجاح" };
      if (uid) {
        // 🔒 CRITICAL SECURITY FIX: Never trust client-supplied uid blindly!
        // Verify server-side via Firebase Admin that this uid actually owns the OTP-verified email.
        try {
          const adminAuth = getAdminAuth();
          const userRecord = await adminAuth.getUser(String(uid));
          if (!userRecord.email || userRecord.email.trim().toLowerCase() !== cleanEmail) {
            return NextResponse.json(
              { success: false, error: "تعذر التحقق من ملكية الحساب لهذا البريد الإلكتروني" },
              { status: 403, headers: CORS_HEADERS }
            );
          }
          responseData.token = createResetToken(userRecord.uid);
        } catch {
          return NextResponse.json(
            { success: false, error: "الحساب غير موجود أو غير متطابق مع البريد" },
            { status: 403, headers: CORS_HEADERS }
          );
        }
      }
      return NextResponse.json(responseData, { headers: CORS_HEADERS });
    }

    return NextResponse.json({ success: false, error: "الكود غير صحيح أو منتهي الصلاحية" }, { status: 400, headers: CORS_HEADERS });
  } catch (error: any) {
    console.error("verify-otp Error:", error);
    return NextResponse.json({ success: false, error: "خطأ في التحقق" }, { status: 500, headers: CORS_HEADERS });
  }
}

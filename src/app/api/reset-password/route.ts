import { NextResponse } from "next/server";
import { getAdminApp, getAdminAuth } from "@/lib/firebaseAdmin";
import { verifyResetToken, hashToken } from "../otp-store";
import { getCorsHeaders } from "@/lib/adminAuth";
import admin from "firebase-admin";

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request, "POST, OPTIONS", "Content-Type"),
  });
}

export async function POST(request: Request) {
  const corsHeaders = getCorsHeaders(request, "POST, OPTIONS", "Content-Type");

  try {
    const { token, newPassword } = await request.json();

    if (!token || !newPassword || typeof token !== "string" || typeof newPassword !== "string") {
      return NextResponse.json(
        { success: false, error: "البيانات غير مكتملة" },
        { status: 400, headers: corsHeaders }
      );
    }

    if (newPassword.length < 6) {
      return NextResponse.json(
        { success: false, error: "كلمة المرور يجب أن تكون 6 أحرف على الأقل" },
        { status: 400, headers: corsHeaders }
      );
    }

    // التحقق المشفر والموقّع رقمياً من التوكن وصلاحيته الزمنية (15 دقيقة)
    const uid = verifyResetToken(token);
    if (!uid) {
      return NextResponse.json(
        { success: false, error: "رمز الاستعادة منتهي الصلاحية أو غير صالح" },
        { status: 400, headers: corsHeaders }
      );
    }

    const adminApp = getAdminApp();
    const db = admin.firestore(adminApp);
    const tokenHash = hashToken(token);
    const usedTokenRef = db.collection("used_reset_tokens").doc(tokenHash);

    // Atomically mark token as used to reject replay attacks
    const claimed = await db.runTransaction(async (tx) => {
      const snap = await tx.get(usedTokenRef);
      if (snap.exists) {
        return false;
      }
      tx.set(usedTokenRef, {
        uid,
        usedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      return true;
    });

    if (!claimed) {
      return NextResponse.json(
        { success: false, error: "تم استخدام رمز الاستعادة بالفعل، يرجى طلب رمز جديد" },
        { status: 400, headers: corsHeaders }
      );
    }

    // Update user password in Firebase Auth
    const adminAuth = getAdminAuth();
    await adminAuth.updateUser(uid, { password: newPassword });

    // Merge-update user doc safely (never fails with 500 if doc doesn't exist)
    const userRef = db.collection("users").doc(uid);
    await userRef.set(
      {
        encP: admin.firestore.FieldValue.delete(),
        lastActive: new Date().toISOString(),
      },
      { merge: true }
    );

    return NextResponse.json(
      { success: true, message: "تم تغيير كلمة المرور بنجاح" },
      { headers: corsHeaders }
    );
  } catch (error: any) {
    console.error("[reset-password] Error:", error);
    return NextResponse.json(
      { success: false, error: "فشل إعادة تعيين كلمة المرور" },
      { status: 500, headers: corsHeaders }
    );
  }
}

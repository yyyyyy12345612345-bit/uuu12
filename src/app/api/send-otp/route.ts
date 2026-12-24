import { NextResponse } from "next/server";
import { createSignedToken, generateCode } from "../otp-store";
import nodemailer from "nodemailer";
import { getAdminApp } from "@/lib/firebaseAdmin";
import {
  escapeHtml,
  CANONICAL_APP_ORIGIN,
  getCorsHeaders,
  getClientIp,
} from "@/lib/adminAuth";
import admin from "firebase-admin";

// الدعم لعدة إيميلات لإرسال الأكواد لضمان عدم توقف الخدمة عند انتهاء الحد اليومي للـ SMTP
const SENDER_ACCOUNTS = [
  { user: process.env.GMAIL_USER || "yo1685081@gmail.com", pass: process.env.GMAIL_APP_PASSWORD },
  { user: process.env.GMAIL_USER_2, pass: process.env.GMAIL_APP_PASSWORD_2 },
  { user: process.env.GMAIL_USER_3, pass: process.env.GMAIL_APP_PASSWORD_3 },
].filter((acc): acc is { user: string; pass: string } => !!(acc.user && acc.pass));

// In-memory rate limit: 5 requests / 10 minutes per email+IP
const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_EMAIL_IP = 5;
const MAX_PER_IP = 15;
const MAX_MAP_SIZE = 5000;
const emailIpLimiter = new Map<string, { count: number; resetAt: number }>();
const ipLimiter = new Map<string, { count: number; resetAt: number }>();

function consumeLimit(
  store: Map<string, { count: number; resetAt: number }>,
  key: string,
  max: number
): boolean {
  const now = Date.now();
  const entry = store.get(key);
  if (!entry || now >= entry.resetAt) {
    if (store.size >= MAX_MAP_SIZE) {
      for (const [k, v] of store.entries()) {
        if (now >= v.resetAt) store.delete(k);
        if (store.size < MAX_MAP_SIZE) break;
      }
      if (store.size >= MAX_MAP_SIZE) {
        const oldest = store.keys().next().value;
        if (oldest !== undefined) store.delete(oldest);
      }
    }
    store.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= max) return false;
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
    const { email, reason, type, username } = await request.json();
    if (!email || typeof email !== "string" || !email.includes("@")) {
      return NextResponse.json(
        { success: false, error: "البريد الإلكتروني مطلوب" },
        { status: 400, headers: corsHeaders }
      );
    }

    const cleanEmail = email.trim().toLowerCase();
    const clientIp = getClientIp(request);

    if (
      !consumeLimit(emailIpLimiter, `${cleanEmail}:${clientIp}`, MAX_PER_EMAIL_IP) ||
      !consumeLimit(ipLimiter, clientIp, MAX_PER_IP)
    ) {
      return NextResponse.json(
        { success: false, error: "تم إرسال عدة رموز مؤخراً، يرجى الانتظار 10 دقائق والمحاولة مجدداً" },
        { status: 429, headers: corsHeaders }
      );
    }

    if (SENDER_ACCOUNTS.length === 0) {
      return NextResponse.json(
        { success: false, error: "لا توجد حسابات بريد إلكتروني مهيأة للإرسال" },
        { status: 500, headers: corsHeaders }
      );
    }

    const otpCode = generateCode(cleanEmail);
    const token = createSignedToken(cleanEmail, otpCode);
    const origin = CANONICAL_APP_ORIGIN;
    const safeReason = escapeHtml(String(reason || "كود التحقق الخاص بك لإنشاء الحساب").slice(0, 200));
    const safeUsername = username ? escapeHtml(String(username).slice(0, 80)) : "";

    let html = `
      <div style="direction:rtl;font-family:Tahoma,sans-serif;text-align:center;padding:30px;max-width:480px;margin:auto;border:1px solid #e5e7eb;border-radius:16px;background-color:#ffffff;box-shadow:0 4px 6px rgba(0,0,0,0.05);">
        <h2 style="color:#1e293b;font-size:22px;margin-bottom:8px;">مرحباً بك في الاستوديو القرآني</h2>
        <p style="color:#4b5563;font-size:15px;margin-bottom:20px;">${safeReason}</p>
    `;

    if (safeUsername) {
      html += `
        <div style="background-color:#f8fafc;padding:12px;border-radius:10px;margin-bottom:20px;border:1px dashed #cbd5e1;">
          <span style="color:#64748b;font-size:14px;">اسم المستخدم الذي سجلت به:</span>
          <strong style="color:#0f172a;font-size:16px;display:block;margin-top:4px;">${safeUsername}</strong>
        </div>
      `;
    }

    html += `
        <div style="background:#f0fdf4;padding:20px;border-radius:12px;margin:20px 0;font-size:36px;letter-spacing:6px;color:#16a34a;font-weight:bold;border:1px solid #bbf7d0;">${escapeHtml(otpCode)}</div>
    `;

    if (type === "signup") {
      const verifyLink = `${origin}/api/verify-token?t=${encodeURIComponent(token)}`;
      html += `
        <p style="color:#64748b;font-size:13px;margin-top:20px;">أو يمكنك الضغط على الزر التالي لتأكيد الحساب مباشرة:</p>
        <a href="${verifyLink}" style="display:inline-block;background:#16a34a;color:#ffffff;padding:12px 28px;border-radius:10px;text-decoration:none;font-weight:bold;margin:10px 0;box-shadow:0 2px 4px rgba(22,163,74,0.2);">تأكيد الحساب</a>
      `;
    }

    html += `<p style="color:#94a3b8;font-size:12px;margin-top:24px;border-top:1px solid #f1f5f9;padding-top:16px;">هذا الكود صالح لمدة 5 دقائق.</p></div>`;

    let sent = false;
    let usedSender = "";

    for (let i = 0; i < SENDER_ACCOUNTS.length; i++) {
      const account = SENDER_ACCOUNTS[i];
      try {
        const transporter = nodemailer.createTransport({
          service: "gmail",
          auth: { user: account.user, pass: account.pass },
        });

        await transporter.sendMail({
          from: account.user,
          to: cleanEmail,
          subject: "كود التحقق",
          html,
        });

        sent = true;
        usedSender = account.user;
        console.log(`[send-otp] Email successfully sent using: ${account.user}`);
        break;
      } catch (mailErr: any) {
        console.warn(`[send-otp] Failed sending using ${account.user}:`, mailErr.message);
      }
    }

    if (!sent) {
      return NextResponse.json(
        {
          success: false,
          error: "تم تخطي حد التسجيل اليومي، يرجى التسجيل لاحقاً",
        },
        { status: 429, headers: corsHeaders }
      );
    }

    try {
      const app = getAdminApp();
      const db = admin.firestore(app);
      const today = new Date().toISOString().split("T")[0];
      await db.collection("emailLogs").add({
        email: cleanEmail,
        sender: usedSender,
        sentAt: new Date().toISOString(),
        date: today,
        type: type || "signup",
        username: typeof username === "string" ? username.slice(0, 80) : "",
      });
    } catch (dbErr) {
      console.error("[send-otp] Firestore logging failed:", dbErr);
    }

    return NextResponse.json(
      {
        success: true,
        emailSent: true,
        message: "تم إرسال الكود",
      },
      { headers: corsHeaders }
    );
  } catch (error: any) {
    console.error("[send-otp] Error:", error);
    return NextResponse.json(
      { success: false, error: "فشل إرسال كود التحقق" },
      { status: 500, headers: corsHeaders }
    );
  }
}

import { NextResponse } from "next/server";
import { getAdminApp } from "@/lib/firebaseAdmin";
import admin from "firebase-admin";
import {
  validateVideoUrl,
  validateSafeExternalUrl,
  fetchWithSafeRedirects,
} from "@/lib/publishLogger";
import { verifyAdminRequest } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

/**
 * 📊 GET /api/publish/diagnostics
 * يجلب آخر عمليات النشر وسجلات التشخيص والأخطاء (للأدمن فقط)
 */
export async function GET(request: Request) {
  try {
    const authCheck = await verifyAdminRequest(request);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const adminApp = getAdminApp();
    const db = admin.firestore(adminApp);

    const url = new URL(request.url);
    const limit = Math.min(Math.max(1, parseInt(url.searchParams.get("limit") || "15", 10) || 15), 50);
    const platform = url.searchParams.get("platform"); // "youtube" | "tiktok" | all

    let query: admin.firestore.Query = db
      .collection("publish_diagnostics")
      .orderBy("createdAt", "desc")
      .limit(limit);

    if (platform) {
      query = query.where("platform", "==", platform);
    }

    const [diagSnap, alertsSnap] = await Promise.all([
      query.get(),
      db.collection("error_alerts").orderBy("createdAt", "desc").limit(10).get(),
    ]);

    const diagnostics = diagSnap.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
      createdAt: doc.data().createdAt?.toDate?.()?.toISOString() || null,
    }));

    const alerts = alertsSnap.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
      createdAt: doc.data().createdAt?.toDate?.()?.toISOString() || null,
    }));

    return NextResponse.json({
      success: true,
      totalLogs: diagnostics.length,
      unresolvedAlerts: alerts.filter((a: any) => !a.read).length,
      diagnostics,
      alerts,
    });
  } catch (error: any) {
    console.error("[Diagnostics API] Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

/**
 * 🛠️ POST /api/publish/diagnostics
 * أدوات تشخيص فورية:
 * 1. action: "test_url" -> يفحص رابط الفيديو (SSRF + HEAD + Content-Type + Size + Speed)
 * 2. action: "test_webhook" -> يرسل payload تجريبي لـ Make.com ويقيس زمن الاستجابة والنتيجة
 */
export async function POST(request: Request) {
  try {
    const authCheck = await verifyAdminRequest(request);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const body = await request.json();
    const { action, videoUrl } = body;

    if (action === "test_url") {
      if (!videoUrl || typeof videoUrl !== "string") {
        return NextResponse.json({ error: "videoUrl مطلوب للفحص" }, { status: 400 });
      }

      const startTime = Date.now();
      const validation = await validateVideoUrl(videoUrl);
      const pingMs = Date.now() - startTime;

      return NextResponse.json({
        success: true,
        action: "test_url",
        videoUrl,
        pingMs,
        result: validation,
        analysis: validation.ok
          ? "✅ الرابط صالح ومتاح للتنزيل المباشر من Zernio / Make.com / YouTube."
          : `❌ الرابط به مشكلة: ${validation.error}`,
      });
    }

    if (action === "test_webhook") {
      // Only test server-configured Make webhook URL (prevents SSRF via arbitrary webhookUrl)
      const targetUrl =
        process.env.MAKE_WEBHOOK_URL?.trim() ||
        process.env.MAKE_YOUTUBE_WEBHOOK_URL?.trim();
      if (!targetUrl) {
        return NextResponse.json(
          { error: "MAKE_WEBHOOK_URL غير مضبوط في متغيرات البيئة" },
          { status: 400 }
        );
      }

      const safeCheck = validateSafeExternalUrl(targetUrl);
      if (!safeCheck.ok) {
        return NextResponse.json({ error: safeCheck.error }, { status: 400 });
      }

      const startTime = Date.now();
      try {
        const testPayload = {
          test: true,
          source: "Yaqeen Quran Diagnostics System",
          timestamp: new Date().toISOString(),
          message: "فحص اتصال تجريبي لنظام الويب هوك",
        };

        const { response: res } = await fetchWithSafeRedirects(safeCheck.url.toString(), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(testPayload),
        });

        const responseTimeMs = Date.now() - startTime;
        const responseText = await res.text();

        return NextResponse.json({
          success: true,
          action: "test_webhook",
          statusCode: res.status,
          statusText: res.statusText,
          responseTimeMs,
          responseBody: responseText.substring(0, 500),
          analysis: res.ok
            ? "✅ الويب هوك رد بنجاح (Accepted / OK)."
            : `❌ الويب هوك رفض الطلب بكود HTTP ${res.status}: ${responseText.substring(0, 200)}`,
        });
      } catch (err: any) {
        return NextResponse.json({
          success: false,
          action: "test_webhook",
          responseTimeMs: Date.now() - startTime,
          error: err.message,
          analysis: `❌ فشل الاتصال برابط الويب هوك: ${err.message}`,
        });
      }
    }

    return NextResponse.json(
      { error: "action غير مدعوم. استخدم test_url أو test_webhook." },
      { status: 400 }
    );
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

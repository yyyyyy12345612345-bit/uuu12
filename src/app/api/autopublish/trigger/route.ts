import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { getAdminApp } from "@/lib/firebaseAdmin";
import { hasValidCronCredentials, verifyAdminRequest } from "@/lib/adminAuth";
import {
  VideoFormat,
  cleanupExpiredTelegramBackgrounds,
  getAutoPublishConfig,
  pollAndPublishRenderingJobs,
  publishDraftJobNow,
  syncZernioAnalyticsAndBestTimes,
  triggerAutoPublishJob,
} from "@/lib/autopublishEngine";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const isCron = hasValidCronCredentials(request);
    if (!isCron) {
      const authCheck = await verifyAdminRequest(request);
      if (!authCheck.ok) {
        return NextResponse.json(
          { success: false, error: authCheck.error },
          { status: authCheck.status }
        );
      }
    }

    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || "trigger");
    const adminApp = getAdminApp();
    const db = admin.firestore(adminApp);
    const config = await getAutoPublishConfig(db);

    if (action === "sync_analytics") {
      const result = await syncZernioAnalyticsAndBestTimes(db, config);
      return NextResponse.json({ success: true, ...result });
    }

    if (action === "poll_renders") {
      const result = await pollAndPublishRenderingJobs(db, config);
      return NextResponse.json({ success: true, ...result });
    }

    if (action === "publish_draft") {
      const jobId = String(body?.jobId || "").trim();
      if (!jobId) {
        return NextResponse.json({ success: false, error: "jobId مطلوب" }, { status: 400 });
      }
      const res = await publishDraftJobNow(db, jobId);
      if (!res.ok) {
        return NextResponse.json({ success: false, error: res.error }, { status: 502 });
      }
      return NextResponse.json({ success: true, ...res });
    }

    if (action === "cleanup_expired_backgrounds") {
      const result = await cleanupExpiredTelegramBackgrounds(db);
      return NextResponse.json({ success: true, ...result });
    }

    if (action === "delete_job") {
      const jobId = String(body?.jobId || "").trim();
      if (!jobId) {
        return NextResponse.json({ success: false, error: "jobId مطلوب" }, { status: 400 });
      }
      await db.collection("autopublish_jobs").doc(jobId).delete();
      return NextResponse.json({ success: true, deletedId: jobId });
    }

    if (action === "ping_worker") {
      const targetUrl = String(body?.workerUrl || config.workerUrl || "").trim().replace(/\/+$/, "");
      if (!targetUrl || !targetUrl.startsWith("https://")) {
        return NextResponse.json(
          { success: false, error: "أدخل رابط Cloudflare Worker أولاً (https://...)" },
          { status: 400 }
        );
      }
      const start = Date.now();
      const res = await fetch(`${targetUrl}/health`, {
        signal: AbortSignal.timeout(8000),
      });
      const data = await res.json().catch(() => ({}));
      return NextResponse.json({
        success: res.ok,
        status: res.status,
        latencyMs: Date.now() - start,
        worker: data,
      });
    }

    // Default: trigger immediate portrait (9:16) or landscape (16:9) render (auto-publish or preview draft)
    const format: VideoFormat = body?.format === "landscape" ? "landscape" : "portrait";
    const job = await triggerAutoPublishJob(db, format, {
      source: isCron ? "cloudflare_cron" : "manual_admin",
      forcedReciterId: typeof body?.reciterId === "string" && body.reciterId ? body.reciterId : undefined,
      forcedSurahId:
        typeof body?.surahId === "number" && body.surahId >= 1 && body.surahId <= 114
          ? body.surahId
          : undefined,
      forcedStartAyah:
        typeof body?.startAyah === "number" && body.startAyah >= 1 ? body.startAyah : undefined,
      forcedEndAyah:
        typeof body?.endAyah === "number" && body.endAyah >= 1 ? body.endAyah : undefined,
      forcedBackgroundOnly:
        typeof body?.backgroundOnly === "boolean" ? body.backgroundOnly : undefined,
      forcedThumbnailStyle:
        typeof body?.thumbnailStyle === "string" && body.thumbnailStyle
          ? body.thumbnailStyle
          : undefined,
      forcedBackgroundUrls: Array.isArray(body?.backgroundUrls)
        ? body.backgroundUrls.filter((u: unknown): u is string => typeof u === "string" && u.length > 0)
        : undefined,
      forcedMultiBgCount:
        typeof body?.multiBgCount === "number" && body.multiBgCount >= 1
          ? body.multiBgCount
          : undefined,
      publishToYouTube:
        typeof body?.publishToYouTube === "boolean" ? body.publishToYouTube : true,
      experimentId: typeof body?.experimentId === "string" ? body.experimentId : null,
      experimentSlotHour:
        typeof body?.experimentSlotHour === "number" ? body.experimentSlotHour : null,
    });

    return NextResponse.json({ success: true, job });
  } catch (err: any) {
    console.error("[AutoPublish Trigger] Error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Trigger failed" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { getAdminApp } from "@/lib/firebaseAdmin";
import admin from "firebase-admin";
import { generateIslamicSEO } from "@/lib/seoGenerator";
import {
  PublishLogger,
  validateSafeExternalUrl,
  validateVideoUrl,
} from "@/lib/publishLogger";
import { verifyAdminRequest, hasValidCronCredentials } from "@/lib/adminAuth";

// YouTube Channel ID (UCN3RoN1VmXVeIQ5TmnVJ5uQ = @yaqeenalquran1)
const YOUTUBE_CHANNEL_ID = process.env.YOUTUBE_CHANNEL_ID || "UCN3RoN1VmXVeIQ5TmnVJ5uQ";

// Zernio Account IDs
const ZERNIO_YOUTUBE_ACCOUNT_ID =
  process.env.ZERNIO_YOUTUBE_ACCOUNT_ID || "6a9cfafb77555aae01e37454";
const ZERNIO_TIKTOK_ACCOUNT_ID =
  process.env.ZERNIO_TIKTOK_ACCOUNT_ID || "6a4c75f09d9472faaea0b774";

export async function POST(request: Request) {
  const plog = new PublishLogger("youtube", "", "");

  try {
    const body = await request.json();
    const {
      videoUrl,
      thumbnailUrl,
      title,
      description,
      tags,
      firstComment,
      scheduledFor,
      adminToken,
      retryLogId,
      surahName,
      surahNumber,
      reciterName,
      startAyah,
      endAyah,
    } = body;

    (plog as any).videoUrl = videoUrl || "";

    if (!videoUrl) {
      plog.error("video_url_validate", "videoUrl مفقود من الـ request body");
      return NextResponse.json(
        { error: "Missing required field: videoUrl", diagnostics: plog.getSteps() },
        { status: 400 }
      );
    }

    // Verify either valid CRON_SECRET (constant-time) or verified Admin Firebase ID token
    const isCronBypass = hasValidCronCredentials(request);
    if (!isCronBypass) {
      const authCheck = await verifyAdminRequest(request, adminToken);
      if (!authCheck.ok) {
        plog.error("auth_check", authCheck.error, authCheck.status);
        return NextResponse.json(
          { error: authCheck.error, diagnostics: plog.getSteps() },
          { status: authCheck.status }
        );
      }
      plog.ok("auth_check", `تم التحقق: ${authCheck.decoded.email || authCheck.decoded.uid}`);
    } else {
      plog.ok("auth_check", "Cron bypass مفعّل");
    }

    // Strict SSRF check before any outbound fetch
    const safeCheck = validateSafeExternalUrl(String(videoUrl));
    if (!safeCheck.ok) {
      plog.error("video_url_validate", safeCheck.error);
      return NextResponse.json(
        { error: `Invalid videoUrl: ${safeCheck.error}`, diagnostics: plog.getSteps() },
        { status: 400 }
      );
    }
    const safeVideoUrl = safeCheck.url.toString();

    let safeThumbnailUrl: string | null = null;
    if (thumbnailUrl && typeof thumbnailUrl === "string" && thumbnailUrl.trim()) {
      const thumbCheck = validateSafeExternalUrl(thumbnailUrl.trim());
      if (thumbCheck.ok) {
        safeThumbnailUrl = thumbCheck.url.toString();
      }
    }

    const adminApp = getAdminApp();
    const adminDb = admin.firestore(adminApp);

    const zernioApiKey = process.env.ZERNIO_API_KEY?.trim() || "";
    const makeWebhookUrl =
      process.env.MAKE_YOUTUBE_WEBHOOK_URL?.trim() ||
      process.env.MAKE_WEBHOOK_URL?.trim() ||
      "";

    // Validate reachability via HEAD (after SSRF guard passed)
    const videoCheck = await validateVideoUrl(safeVideoUrl);
    if (!videoCheck.ok) {
      plog.error("video_url_validate", videoCheck.error || "رابط الفيديو مش شغال", videoCheck.status);
      console.warn(`[YouTube Publish] Video HEAD check failed (continuing): ${videoCheck.error}`);
    } else {
      plog.ok(
        "video_url_validate",
        `✅ Video OK — ${videoCheck.contentType} (${Math.round((videoCheck.contentLength || 0) / 1024 / 1024)}MB)`
      );
    }

    // Build Metadata (preserve any non-empty user description!)
    const seoFallback = generateIslamicSEO({
      surahName,
      surahNumber,
      reciterName,
      startAyah,
      endAyah,
    });

    const finalTitle = (title && String(title).trim() ? String(title).trim() : seoFallback.title).substring(0, 100);
    const finalDesc =
      description && String(description).trim().length > 0
        ? String(description).trim()
        : seoFallback.description;

    let finalTags: string[] = [];
    if (Array.isArray(tags) && tags.length > 0) {
      finalTags = tags.map((t: string) => String(t).trim()).filter(Boolean);
    } else if (typeof tags === "string" && tags.trim()) {
      finalTags = tags.split(",").map((t: string) => t.trim()).filter(Boolean);
    } else {
      finalTags = seoFallback.tags;
    }

    const finalFirstComment = (firstComment && String(firstComment).trim()) || seoFallback.firstComment;
    plog.ok("metadata_build", `Title: "${finalTitle.substring(0, 40)}..." | Tags: ${finalTags.length}`);

    let scheduledDate: Date | null = null;
    if (scheduledFor) {
      scheduledDate = new Date(scheduledFor);
      if (isNaN(scheduledDate.getTime()) || scheduledDate.getTime() <= Date.now()) {
        plog.error("metadata_build", "تاريخ الجدولة مش صالح أو في الماضي");
        return NextResponse.json(
          { error: "Invalid scheduled date/time. Must be in the future.", diagnostics: plog.getSteps() },
          { status: 400 }
        );
      }
    }

    // Initialize or update Firestore Log
    let logRef;
    try {
      if (retryLogId) {
        logRef = adminDb.collection("youtube_logs").doc(retryLogId);
        await logRef.update({
          status: scheduledDate ? "scheduled" : "uploading",
          progress: 10,
          title: finalTitle,
          description: finalDesc,
          tags: finalTags,
          scheduledFor: scheduledDate ? admin.firestore.Timestamp.fromDate(scheduledDate) : null,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          error: admin.firestore.FieldValue.delete(),
        });
      } else {
        logRef = await adminDb.collection("youtube_logs").add({
          channelId: YOUTUBE_CHANNEL_ID,
          videoUrl: safeVideoUrl,
          title: finalTitle,
          description: finalDesc,
          tags: finalTags,
          status: scheduledDate ? "scheduled" : "uploading",
          progress: 10,
          scheduledFor: scheduledDate ? admin.firestore.Timestamp.fromDate(scheduledDate) : null,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          publishedAt: null,
        });
      }
      (plog as any).jobId = logRef.id;
      plog.ok("firestore_log_init", `Log ID: ${logRef.id}`);
    } catch (fsErr: any) {
      plog.error("firestore_log_init", `فشل إنشاء السجل: ${fsErr.message}`);
      await plog.saveToFirestore(adminDb).catch(() => {});
      return NextResponse.json(
        { error: `Firestore log failed: ${fsErr.message}`, diagnostics: plog.getSteps() },
        { status: 500 }
      );
    }

    // 1. DIRECT POSTING / SCHEDULING TO ZERNIO API
    let zernioPostId: string | null = null;
    let zernioError: string | null = null;

    if (zernioApiKey) {
      try {
        console.log(`[YouTube Publish] Posting to Zernio API | Account: ${ZERNIO_YOUTUBE_ACCOUNT_ID}`);

        const zernioMediaItem: Record<string, string> = { type: "video", url: safeVideoUrl };
        if (safeThumbnailUrl) zernioMediaItem.thumbnail = safeThumbnailUrl;

        const zernioPayload: any = {
          title: finalTitle,
          content: finalDesc,
          tags: finalTags,
          mediaItems: [zernioMediaItem],
          platforms: [
            {
              platform: "youtube",
              accountId: ZERNIO_YOUTUBE_ACCOUNT_ID,
              platformSpecificData: {
                title: finalTitle,
                description: finalDesc,
                tags: finalTags,
                firstComment: finalFirstComment,
                visibility: "public",
                categoryId: "27",
                madeForKids: false,
              },
            },
          ],
          publishNow: !scheduledDate,
          isDraft: false,
          ...(scheduledDate ? { scheduledFor: scheduledDate.toISOString() } : {}),
        };

        const zernioRes = await fetch("https://zernio.com/api/v1/posts", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${zernioApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(zernioPayload),
        });

        const zernioBody = await zernioRes.text();
        let zernioData: any = null;
        try {
          zernioData = JSON.parse(zernioBody);
        } catch {}

        if (zernioRes.ok && zernioData?.post?._id) {
          zernioPostId = zernioData.post._id;
          plog.ok("zernio_youtube_post", `✅ Zernio Post ID: ${zernioPostId}`);
        } else {
          zernioError = zernioData?.message || zernioData?.error || `HTTP ${zernioRes.status}`;
          plog.error(
            "zernio_youtube_post",
            `Zernio رفض الطلب: ${zernioError}`,
            zernioRes.status,
            zernioBody.substring(0, 500)
          );
        }
      } catch (err: any) {
        zernioError = err.message;
        plog.error("zernio_youtube_post", `فشل الاتصال بـ Zernio: ${err.message}`);
      }
    } else {
      plog.skip("zernio_youtube_post", "ZERNIO_API_KEY مش معرّف — تم التخطي");
    }

    // 2. FALLBACK TO MAKE.COM WEBHOOK
    let makeSuccess = false;

    if (makeWebhookUrl && !zernioPostId) {
      try {
        plog.ok("make_webhook_send", "إرسال webhook لـ Make.com...");

        const makePayload = {
          platform: "youtube",
          channelId: YOUTUBE_CHANNEL_ID,
          accountId: ZERNIO_YOUTUBE_ACCOUNT_ID,
          zernioAccountId: ZERNIO_YOUTUBE_ACCOUNT_ID,
          zernioYouTubeAccountId: ZERNIO_YOUTUBE_ACCOUNT_ID,
          zernioTikTokAccountId: ZERNIO_TIKTOK_ACCOUNT_ID,
          youtubeAccountId: ZERNIO_YOUTUBE_ACCOUNT_ID,
          tiktokAccountId: ZERNIO_TIKTOK_ACCOUNT_ID,
          zernioPostId,
          videoUrl: safeVideoUrl,
          url: safeVideoUrl,
          mediaUrl: safeVideoUrl,
          mediaItems: [{ type: "video", url: safeVideoUrl }],
          title: finalTitle,
          videoTitle: finalTitle,
          description: finalDesc,
          content: finalDesc,
          caption: finalDesc,
          text: finalDesc,
          summary: finalDesc,
          tags: finalTags,
          tagsString: finalTags.join(", "),
          firstComment: finalFirstComment,
          jobId: logRef.id,
          scheduledFor: scheduledDate ? scheduledDate.toISOString() : null,
          publishNow: !scheduledDate,
          privacy_level: "PUBLIC_TO_EVERYONE",
          privacyLevel: "PUBLIC_TO_EVERYONE",
          allow_comment: true,
          allow_duet: true,
          allow_stitch: true,
          disableComment: false,
          disableDuet: false,
          disableStitch: false,
          youtube: {
            accountId: ZERNIO_YOUTUBE_ACCOUNT_ID,
            title: finalTitle,
            description: finalDesc,
            tags: finalTags,
            tagsString: finalTags.join(", "),
            firstComment: finalFirstComment,
            visibility: "public",
            categoryId: "27",
            madeForKids: false,
          },
          tiktok: {
            accountId: ZERNIO_TIKTOK_ACCOUNT_ID,
            caption: finalDesc,
            title: finalTitle,
            tags: finalTags,
            privacyLevel: "PUBLIC_TO_EVERYONE",
          },
          platformSpecificData: {
            title: finalTitle,
            description: finalDesc,
            tags: finalTags,
            firstComment: finalFirstComment,
            visibility: "public",
            categoryId: "27",
            madeForKids: false,
            privacy_level: "PUBLIC_TO_EVERYONE",
            privacyLevel: "PUBLIC_TO_EVERYONE",
          },
        };

        const makeRes = await fetch(makeWebhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(makePayload),
        });

        const makeBody = await makeRes.text();

        if (makeRes.ok) {
          makeSuccess = true;
          plog.ok("make_webhook_response", `✅ Make.com accepted (${makeRes.status})`);
        } else {
          plog.error(
            "make_webhook_response",
            `Make.com رفض (${makeRes.status})`,
            makeRes.status,
            makeBody.substring(0, 500)
          );
        }
      } catch (e: any) {
        plog.error("make_webhook_send", `فشل الاتصال بـ Make.com: ${e.message}`);
      }
    } else if (zernioPostId) {
      plog.skip("make_webhook_send", "Zernio نجح — Make.com مش محتاج");
    } else {
      plog.error("make_webhook_send", "لا Zernio ولا Make.com متاحين أو نجحوا — فشل النشر");
    }

    // 3. Finalize Status in Firestore
    const publishedOk = Boolean(zernioPostId || makeSuccess);
    const finalStatus = publishedOk ? (scheduledDate ? "scheduled" : "completed") : "failed";

    try {
      await logRef.update({
        status: finalStatus,
        progress: publishedOk ? 100 : 0,
        publishId: zernioPostId || (makeSuccess ? "make_com" : "none"),
        zernioPostId: zernioPostId || null,
        makeWebhookSent: makeSuccess,
        publishedAt: publishedOk && !scheduledDate ? admin.firestore.FieldValue.serverTimestamp() : null,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        ...(zernioError && !zernioPostId ? { warning: zernioError } : {}),
        ...(!publishedOk ? { error: plog.getErrorSummary() } : {}),
        diagnostics: {
          steps: plog.getSteps(),
          hasErrors: plog.hasErrors(),
          errorSummary: plog.hasErrors() ? plog.getErrorSummary() : null,
        },
      });
      plog.ok("firestore_log_finalize", `Status: ${finalStatus}`);
    } catch (fsErr: any) {
      plog.error("firestore_log_finalize", `فشل تحديث السجل: ${fsErr.message}`);
    }

    plog.ok(
      "complete",
      `Pipeline اكتمل — Zernio: ${zernioPostId ? "✅" : "❌"} | Make: ${makeSuccess ? "✅" : "❌"}`
    );
    await plog.saveToFirestore(adminDb).catch(() => {});

    // Return HTTP 502 when BOTH Zernio and Make.com fail
    if (!publishedOk) {
      return NextResponse.json(
        {
          success: false,
          error: "فشل النشر عبر جميع القنوات المتاحة (Zernio و Make.com)",
          message: "فشل النشر عبر Zernio و Make.com — راجع التشخيصات",
          jobId: logRef.id,
          zernioPostId: null,
          makeWebhookSent: false,
          scheduled: !!scheduledDate,
          diagnostics: plog.getSteps(),
          warnings: plog.getErrorSummary(),
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      message: scheduledDate
        ? "تمت جدولة الفيديو بنجاح على يوتيوب! 🎉"
        : "تم نشر الفيديو بنجاح على يوتيوب! 🎬",
      jobId: logRef.id,
      zernioPostId,
      makeWebhookSent: makeSuccess,
      scheduled: !!scheduledDate,
      diagnostics: plog.getSteps(),
      ...(plog.hasErrors() ? { warnings: plog.getErrorSummary() } : {}),
    });
  } catch (error: any) {
    console.error("[YouTube Publish API Error]:", error);
    plog.error("complete", `خطأ عام: ${error.message}`);

    try {
      const adminApp = getAdminApp();
      const adminDb = admin.firestore(adminApp);
      await plog.saveToFirestore(adminDb);
    } catch {}

    return NextResponse.json(
      {
        success: false,
        error: error.message || "Internal server error",
        diagnostics: plog.getSteps(),
      },
      { status: 500 }
    );
  }
}

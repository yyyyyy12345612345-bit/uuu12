import { NextResponse } from "next/server";
import { getAdminApp } from "@/lib/firebaseAdmin";
import { verifyAdminRequest, hasValidCronCredentials } from "@/lib/adminAuth";
import {
  validateSafeExternalUrl,
  downloadSafeVideoBuffer,
  MAX_VIDEO_DOWNLOAD_BYTES,
} from "@/lib/publishLogger";
import admin from "firebase-admin";
import { generateIslamicSEO } from "@/lib/seoGenerator";

async function getValidAccessToken(accountId: string, db: admin.firestore.Firestore): Promise<string> {
  const accountRef = db.collection("tiktok_accounts").doc(accountId);
  const accountDoc = await accountRef.get();

  if (!accountDoc.exists) {
    throw new Error("TikTok account not found in database.");
  }

  const data = accountDoc.data()!;
  const now = Date.now();
  const expiresAt =
    data.expiresAt && typeof data.expiresAt.toDate === "function"
      ? data.expiresAt.toDate().getTime()
      : 0;

  if (data.accessToken && expiresAt - now > 5 * 60 * 1000) {
    return data.accessToken;
  }

  if (!data.refreshToken) {
    throw new Error("TikTok account is missing a refresh token. Please re-link the account.");
  }

  console.log(`[TikTok Token] Refreshing access token for account: ${data.username}`);
  const clientKey = process.env.TIKTOK_CLIENT_KEY;
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET;

  if (!clientKey || !clientSecret) {
    throw new Error("Server Configuration Error: Missing TikTok credentials");
  }

  const tokenUrl = "https://open.tiktokapis.com/v2/oauth/token/";
  const details: Record<string, string> = {
    client_key: clientKey,
    client_secret: clientSecret,
    grant_type: "refresh_token",
    refresh_token: data.refreshToken,
  };

  const formBody = Object.keys(details)
    .map((key) => encodeURIComponent(key) + "=" + encodeURIComponent(details[key]!))
    .join("&");

  const refreshRes = await fetch(tokenUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Cache-Control": "no-cache",
    },
    body: formBody,
  });

  if (!refreshRes.ok) {
    const errText = await refreshRes.text();
    console.error("[TikTok Token] Refresh failed:", errText);
    throw new Error(`TikTok refresh token failed: ${errText}`);
  }

  const tokenData = await refreshRes.json();
  const { access_token, refresh_token, expires_in, refresh_expires_in } = tokenData;

  if (!access_token) {
    throw new Error("Invalid refresh token response from TikTok");
  }

  const updateData: Record<string, any> = {
    accessToken: access_token,
    expiresAt: admin.firestore.Timestamp.fromMillis(now + (expires_in || 86400) * 1000),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };

  if (refresh_token) {
    updateData.refreshToken = refresh_token;
    if (refresh_expires_in) {
      updateData.refreshTokenExpiresAt = admin.firestore.Timestamp.fromMillis(
        now + refresh_expires_in * 1000
      );
    }
  }

  await accountRef.update(updateData);
  return access_token;
}

const ZERNIO_TIKTOK_ACCOUNT_ID =
  process.env.ZERNIO_TIKTOK_ACCOUNT_ID || "6a4c75f09d9472faaea0b774";
const ZERNIO_YOUTUBE_ACCOUNT_ID =
  process.env.ZERNIO_YOUTUBE_ACCOUNT_ID || "6a9cfafb77555aae01e37454";

function extractSmartTitle(caption: string, fallbackTitle?: string): string {
  if (fallbackTitle && fallbackTitle.trim()) {
    return fallbackTitle.trim().substring(0, 100);
  }
  const firstLine = caption.split("\n")[0] || "";
  const cleaned = firstLine
    .replace(/#[^\s]+/g, "")
    .replace(/https?:\/\/[^\s]+/g, "")
    .trim();
  return (cleaned || "تلاوة قرآنية مباركة 📖").substring(0, 100);
}

function extractSmartTags(caption: string, customTags?: any): string[] {
  let tags: string[] = [];
  if (Array.isArray(customTags) && customTags.length > 0) {
    tags = customTags
      .map((t: string) => String(t).replace(/[#,"'\n\r]/g, "").trim())
      .filter(Boolean);
  } else if (typeof customTags === "string" && customTags.trim()) {
    tags = customTags
      .split(",")
      .map((t: string) => t.replace(/[#,"'\n\r]/g, "").trim())
      .filter(Boolean);
  }

  let hashtags: string[] = [];
  if (tags.length === 0) {
    hashtags = (caption.match(/#([^\s#]+)/g) || []).map((h) =>
      h.replace(/^#+/, "").replace(/_/g, " ").trim()
    );
  }

  const baseTags = [
    "قرآن",
    "قران كريم",
    "تلاوة قرآنية",
    "يقين القرآن",
    "Quran",
    "Islam",
  ];

  const combined = Array.from(new Set([...tags, ...hashtags, ...baseTags]))
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && t.length <= 50);

  const safeTags: string[] = [];
  let currentChars = 0;
  for (const t of combined) {
    if (currentChars + t.length + 1 > 400) break;
    safeTags.push(t);
    currentChars += t.length + 1;
  }

  return safeTags;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      accountId,
      videoUrl,
      caption,
      scheduledFor,
      adminToken,
      retryLogId,
      title,
      tags,
      tagsString,
      description,
      firstComment,
      publishToYouTube,
      youtubeAccountId,
      thumbnailUrl,
      surahName,
      surahNumber,
      reciterName,
      startAyah,
      endAyah,
    } = body;

    if (!accountId || !videoUrl || !caption) {
      return NextResponse.json(
        { error: "Missing required fields: accountId, videoUrl, caption" },
        { status: 400 }
      );
    }

    // Verify either valid CRON_SECRET (constant-time) or verified Admin Firebase ID token
    const isCronBypass = hasValidCronCredentials(request);
    if (!isCronBypass) {
      const authCheck = await verifyAdminRequest(request, adminToken);
      if (!authCheck.ok) {
        return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
      }
    }

    // Strict SSRF validation on videoUrl before any outbound request
    const urlCheck = validateSafeExternalUrl(String(videoUrl));
    if (!urlCheck.ok) {
      return NextResponse.json({ error: `Invalid videoUrl: ${urlCheck.error}` }, { status: 400 });
    }
    const safeVideoUrl = urlCheck.url.toString();

    let safeThumbnailUrl: string | null = null;
    if (thumbnailUrl && typeof thumbnailUrl === "string" && thumbnailUrl.trim()) {
      const thumbCheck = validateSafeExternalUrl(thumbnailUrl.trim());
      if (thumbCheck.ok) safeThumbnailUrl = thumbCheck.url.toString();
    }

    const adminApp = getAdminApp();
    const adminDb = admin.firestore(adminApp);
    const zernioApiKey = process.env.ZERNIO_API_KEY?.trim() || "";
    const makeWebhookUrl = process.env.MAKE_WEBHOOK_URL?.trim() || "";

    // Build Full, Rich Metadata for YouTube & Zernio via SEO Engine
    let surahCandidate = surahName || "";
    if (!surahCandidate) {
      const surahMatch = String(caption).match(/سورة\s+([^\s\-\–\|\(\)]+)/);
      if (surahMatch) surahCandidate = surahMatch[1];
    }

    let reciterCandidate = reciterName || "";
    if (!reciterCandidate) {
      const reciterMatch = String(caption).match(
        /(?:الشيخ|بصوت|القارئ)\s+([^\s\-\–\|\(\)\n]+(?:\s+[^\s\-\–\|\(\)\n]+)?)/
      );
      if (reciterMatch) reciterCandidate = reciterMatch[1];
    }

    const fallbackSEO = generateIslamicSEO({
      surahName: surahCandidate,
      surahNumber,
      reciterName: reciterCandidate,
      startAyah,
      endAyah,
    });

    const finalTitle = extractSmartTitle(String(caption), title || fallbackSEO.title);
    const finalTags = extractSmartTags(String(caption), tags || tagsString || fallbackSEO.tags);
    const finalTagsString = finalTags.join(", ");
    const finalDesc =
      description && String(description).trim().length > 0
        ? String(description).trim()
        : fallbackSEO.description;
    const finalFirstComment =
      (firstComment && String(firstComment).trim()) || fallbackSEO.firstComment;
    const finalYtAccountId = youtubeAccountId || ZERNIO_YOUTUBE_ACCOUNT_ID;
    const shouldPostToYouTube = publishToYouTube !== false;

    // 1. Scheduled post handling — no duplicate Make.com immediate webhook!
    if (scheduledFor) {
      const scheduledTime = new Date(scheduledFor);
      if (isNaN(scheduledTime.getTime()) || scheduledTime.getTime() <= Date.now()) {
        return NextResponse.json(
          { error: "Invalid scheduled date/time. Must be in the future." },
          { status: 400 }
        );
      }

      let zernioPostId: string | null = null;

      // For make_com / zernio scheduled posts, schedule directly on Zernio if configured
      // so it appears in Zernio Scheduled dashboard AND mark status="scheduled" so tiktok/cron won't re-publish it.
      if (accountId === "make_com" && zernioApiKey) {
        try {
          console.log(
            `[TikTok Publish] Scheduling post on Zernio API (TikTok: ${ZERNIO_TIKTOK_ACCOUNT_ID}${
              shouldPostToYouTube ? `, YouTube: ${finalYtAccountId}` : ""
            })`
          );

          const zernioPlatforms: any[] = [
            {
              platform: "tiktok",
              accountId: ZERNIO_TIKTOK_ACCOUNT_ID,
              platformSpecificData: {
                privacy_level: "PUBLIC_TO_EVERYONE",
                privacyLevel: "PUBLIC_TO_EVERYONE",
                allow_comment: true,
                allow_duet: true,
                allow_stitch: true,
                disableComment: false,
                disableDuet: false,
                disableStitch: false,
                tiktokSettings: {
                  privacy_level: "PUBLIC_TO_EVERYONE",
                  allow_comment: true,
                  allow_duet: true,
                  allow_stitch: true,
                },
              },
            },
          ];

          if (shouldPostToYouTube) {
            zernioPlatforms.push({
              platform: "youtube",
              accountId: finalYtAccountId,
              platformSpecificData: {
                title: finalTitle,
                description: finalDesc,
                tags: finalTags,
                firstComment: finalFirstComment,
                visibility: "public",
                categoryId: "27",
                madeForKids: false,
              },
            });
          }

          const zernioMediaItem: Record<string, string> = { type: "video", url: safeVideoUrl };
          if (safeThumbnailUrl) zernioMediaItem.thumbnail = safeThumbnailUrl;

          const zernioPayload = {
            title: finalTitle,
            content: caption,
            tags: finalTags,
            mediaItems: [zernioMediaItem],
            platforms: zernioPlatforms,
            scheduledFor: scheduledTime.toISOString(),
            publishNow: false,
            isDraft: false,
          };

          const zernioRes = await fetch("https://zernio.com/api/v1/posts", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${zernioApiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(zernioPayload),
          });
          const zernioData = await zernioRes.json().catch(() => null);
          if (zernioRes.ok && zernioData?.post?._id) {
            zernioPostId = zernioData.post._id;
          } else {
            console.warn("[TikTok Publish] Zernio scheduling failed, queuing in tiktok_logs for cron:", zernioData);
          }
        } catch (zErr: any) {
          console.warn("[TikTok Publish] Direct Zernio schedule warning, queuing in tiktok_logs:", zErr.message);
        }
      }

      // If Zernio already accepted the schedule, mark as "scheduled" so cron doesn't duplicate it;
      // otherwise mark as "pending" so tiktok/cron will execute it at scheduledFor.
      const queueStatus = zernioPostId ? "scheduled" : "pending";

      let logRef;
      if (retryLogId) {
        logRef = adminDb.collection("tiktok_logs").doc(retryLogId);
        await logRef.update({
          status: queueStatus,
          title: finalTitle,
          tags: finalTags,
          tagsString: finalTagsString,
          description: finalDesc,
          firstComment: finalFirstComment,
          publishToYouTube: shouldPostToYouTube,
          youtubeAccountId: finalYtAccountId,
          zernioPostId: zernioPostId || null,
          scheduledFor: admin.firestore.Timestamp.fromDate(scheduledTime),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          error: admin.firestore.FieldValue.delete(),
        });
      } else {
        logRef = await adminDb.collection("tiktok_logs").add({
          videoUrl: safeVideoUrl,
          accountId,
          caption,
          title: finalTitle,
          tags: finalTags,
          tagsString: finalTagsString,
          description: finalDesc,
          firstComment: finalFirstComment,
          publishToYouTube: shouldPostToYouTube,
          youtubeAccountId: finalYtAccountId,
          zernioPostId: zernioPostId || null,
          status: queueStatus,
          progress: 0,
          uploadSpeed: "0 MB/s",
          scheduledFor: admin.firestore.Timestamp.fromDate(scheduledTime),
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          publishedAt: null,
        });
      }

      return NextResponse.json({
        success: true,
        message: "Video scheduled successfully",
        jobId: logRef.id,
        zernioPostId,
      });
    }

    // 2. Initialize/Update log document first with status 'uploading'
    let logRef;
    if (retryLogId) {
      logRef = adminDb.collection("tiktok_logs").doc(retryLogId);
      await logRef.update({
        status: "uploading",
        title: finalTitle,
        tags: finalTags,
        tagsString: finalTagsString,
        description: finalDesc,
        firstComment: finalFirstComment,
        publishToYouTube: shouldPostToYouTube,
        youtubeAccountId: finalYtAccountId,
        progress: 0,
        uploadSpeed: "0 MB/s",
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        error: admin.firestore.FieldValue.delete(),
      });
    } else {
      logRef = await adminDb.collection("tiktok_logs").add({
        videoUrl: safeVideoUrl,
        accountId,
        caption,
        title: finalTitle,
        tags: finalTags,
        tagsString: finalTagsString,
        description: finalDesc,
        firstComment: finalFirstComment,
        publishToYouTube: shouldPostToYouTube,
        youtubeAccountId: finalYtAccountId,
        status: "uploading",
        progress: 0,
        uploadSpeed: "0 MB/s",
        scheduledFor: null,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        publishedAt: null,
      });
    }

    // ==========================================
    // OPTION A: MAKE.COM WEBHOOK (IMMEDIATE)
    // ==========================================
    if (accountId === "make_com") {
      if (!makeWebhookUrl) {
        const errText = "عذراً، لم يتم إعداد رابط الويب هوك (MAKE_WEBHOOK_URL) في متغيرات البيئة.";
        await logRef.update({ status: "failed", error: errText });
        return NextResponse.json({ error: errText }, { status: 500 });
      }

      console.log("[TikTok Publish] Forwarding immediate payload to Make.com Webhook");

      await logRef.update({
        status: "uploading",
        progress: 50,
        uploadSpeed: "Make.com Flow",
      });

      const makeRes = await fetch(makeWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoUrl: safeVideoUrl,
          url: safeVideoUrl,
          mediaUrl: safeVideoUrl,
          caption,
          content: caption,
          text: caption,
          title: finalTitle,
          videoTitle: finalTitle,
          tags: finalTags,
          tagsString: finalTagsString,
          description: finalDesc,
          firstComment: finalFirstComment,
          accountId,
          jobId: logRef.id,
          scheduledFor: null,
          publishNow: true,
          publishToYouTube: shouldPostToYouTube,
          youtube: {
            accountId: finalYtAccountId,
            title: finalTitle,
            tags: finalTags,
            tagsString: finalTagsString,
            description: finalDesc,
            firstComment: finalFirstComment,
            visibility: "public",
            categoryId: "27",
            madeForKids: false,
          },
          platformSpecificData: {
            title: finalTitle,
            description: finalDesc,
            tags: finalTags,
            firstComment: finalFirstComment,
            visibility: "public",
            categoryId: "27",
            madeForKids: false,
          },
          zernioPayload: {
            content: caption,
            mediaItems: [{ type: "video", url: safeVideoUrl }],
            platforms: [
              {
                platform: "youtube",
                accountId: finalYtAccountId,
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
            publishNow: true,
          },
        }),
      });

      if (!makeRes.ok) {
        const errText = await makeRes.text();
        await logRef.update({ status: "failed", error: `Make.com Webhook failed: ${errText}` });
        return NextResponse.json(
          { error: `Make.com Webhook failed: ${errText}` },
          { status: makeRes.status }
        );
      }

      // Post ONLY YouTube to Zernio when requested — do NOT re-post TikTok (already sent via Make.com!)
      if (zernioApiKey && shouldPostToYouTube) {
        try {
          console.log("[TikTok Publish] Creating immediate YouTube-only post on Zernio API");
          const zRes = await fetch("https://zernio.com/api/v1/posts", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${zernioApiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              title: finalTitle,
              content: finalDesc,
              tags: finalTags,
              mediaItems: [{ type: "video", url: safeVideoUrl }],
              platforms: [
                {
                  platform: "youtube",
                  accountId: finalYtAccountId,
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
              publishNow: true,
            }),
          });
          if (!zRes.ok) {
            console.warn("[Zernio YouTube direct post warning]:", await zRes.text());
          }
        } catch (zErr: any) {
          console.warn("[Zernio direct post error]:", zErr.message);
        }
      }

      await logRef.update({
        status: "completed",
        progress: 100,
        publishId: "make_com",
        publishedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      return NextResponse.json({
        success: true,
        message: "Video published via Make.com successfully",
        jobId: logRef.id,
      });
    }

    // ==========================================
    // OPTION B: NATIVE TIKTOK API (PULL_FROM_URL FIRST)
    // ==========================================
    const accessToken = await getValidAccessToken(accountId, adminDb);
    const publishInitUrl = "https://open.tiktokapis.com/v2/post/publish/video/init/";

    try {
      console.log(`[TikTok Publish] Attempting zero-bandwidth PULL_FROM_URL for: ${safeVideoUrl}`);
      const pullBody = {
        post_info: {
          title: caption,
          privacy_level: "PUBLIC_TO_EVERYONE",
          disable_comment: false,
          disable_duet: false,
          disable_stitch: false,
          video_cover_timestamp_ms: 1500,
        },
        source_info: {
          source: "PULL_FROM_URL",
          video_url: safeVideoUrl,
        },
      };

      const pullRes = await fetch(publishInitUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json; charset=UTF-8",
        },
        body: JSON.stringify(pullBody),
      });

      const pullText = await pullRes.text();
      if (pullRes.ok) {
        const pullData = JSON.parse(pullText);
        const publish_id = pullData.data?.publish_id;
        if (publish_id) {
          console.log(`[TikTok Publish] PULL_FROM_URL succeeded! Publish ID: ${publish_id}`);
          await logRef.update({
            status: "completed",
            publishId: publish_id,
            progress: 100,
            uploadSpeed: "PULL_FROM_URL (Direct Cloud)",
            publishedAt: admin.firestore.FieldValue.serverTimestamp(),
          });
          return NextResponse.json({
            success: true,
            message: "Video published via PULL_FROM_URL successfully",
            jobId: logRef.id,
            publishId: publish_id,
          });
        }
      } else {
        console.warn("[TikTok Publish] PULL_FROM_URL fallback to chunked upload:", pullText);
      }
    } catch (pullErr: any) {
      console.warn("[TikTok Publish] PULL_FROM_URL error, falling back:", pullErr.message);
    }

    // Fallback: Safe download (SSRF-checked + <= 50MB cap) and chunked upload
    console.log(`[TikTok Publish] Downloading video for chunked upload: ${safeVideoUrl}`);
    let videoBuffer: Buffer;
    try {
      videoBuffer = await downloadSafeVideoBuffer(safeVideoUrl, MAX_VIDEO_DOWNLOAD_BYTES);
    } catch (dlErr: any) {
      const errText = dlErr?.message || "Failed to download video file";
      await logRef.update({ status: "failed", error: errText });
      return NextResponse.json({ error: errText }, { status: 400 });
    }

    const fileSize = videoBuffer.length;
    const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB chunks
    const totalChunks = Math.ceil(fileSize / CHUNK_SIZE);

    const publishBody = {
      post_info: {
        title: caption,
        privacy_level: "PUBLIC_TO_EVERYONE",
        disable_comment: false,
        disable_duet: false,
        disable_stitch: false,
        video_cover_timestamp_ms: 1500,
      },
      source_info: {
        source: "FILE_UPLOAD",
        video_size: fileSize,
        chunk_size: totalChunks > 1 ? CHUNK_SIZE : fileSize,
        total_chunk_count: totalChunks,
      },
    };

    const publishRes = await fetch(publishInitUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify(publishBody),
    });

    const resText = await publishRes.text();
    if (!publishRes.ok) {
      console.error("[TikTok API] Video publish init failed:", resText);
      await logRef.update({ status: "failed", error: `TikTok Init failed: ${resText}` });
      return NextResponse.json({ error: `TikTok API failed: ${resText}` }, { status: publishRes.status });
    }

    const publishData = JSON.parse(resText);
    const { upload_url, publish_id } = publishData.data || {};

    if (!upload_url || !publish_id) {
      await logRef.update({ status: "failed", error: "TikTok response missing upload details" });
      return NextResponse.json({ error: "Missing upload details in TikTok response" }, { status: 500 });
    }

    for (let i = 0; i < totalChunks; i++) {
      const start = i * CHUNK_SIZE;
      const end = Math.min((i + 1) * CHUNK_SIZE - 1, fileSize - 1);
      const chunkBuffer = videoBuffer.subarray(start, end + 1);

      const chunkStartTime = Date.now();
      const uploadChunkRes = await fetch(upload_url, {
        method: "PUT",
        headers: {
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Content-Length": chunkBuffer.length.toString(),
          "Content-Type": "video/mp4",
        },
        body: new Uint8Array(chunkBuffer),
      });

      if (!uploadChunkRes.ok) {
        const err = await uploadChunkRes.text();
        console.error(`[TikTok API] Failed to upload chunk ${i + 1}/${totalChunks}:`, err);
        await logRef.update({ status: "failed", error: `Failed chunk ${i + 1}: ${err}` });
        return NextResponse.json(
          { error: `Failed to upload chunk ${i + 1}/${totalChunks}: ${err}` },
          { status: 400 }
        );
      }

      const durationSec = (Date.now() - chunkStartTime) / 1000;
      const speedMbps = durationSec > 0 ? chunkBuffer.length / (1024 * 1024) / durationSec : 0;
      const progress = Math.round(((end + 1) / fileSize) * 100);

      await logRef.update({
        progress,
        uploadSpeed: `${speedMbps.toFixed(1)} MB/s`,
      });
    }

    await logRef.update({
      status: "completed",
      publishId: publish_id,
      publishedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    return NextResponse.json({
      success: true,
      message: "Video published successfully to TikTok",
      jobId: logRef.id,
      publishId: publish_id,
    });
  } catch (error: any) {
    console.error("[TikTok Publish API Error]:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { getAdminApp } from "@/lib/firebaseAdmin";
import { verifyCronRequest } from "@/lib/adminAuth";
import {
  validateSafeExternalUrl,
  downloadSafeVideoBuffer,
  MAX_VIDEO_DOWNLOAD_BYTES,
} from "@/lib/publishLogger";
import admin from "firebase-admin";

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
    throw new Error("TikTok account missing refresh token.");
  }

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

export async function GET(request: Request) {
  try {
    // Fail-closed CRON_SECRET verification (accepts Authorization: Bearer or x-cron-key)
    const cronCheck = verifyCronRequest(request);
    if (!cronCheck.ok) {
      return NextResponse.json({ error: cronCheck.error }, { status: cronCheck.status });
    }

    const adminApp = getAdminApp();
    const db = admin.firestore(adminApp);
    const makeWebhookUrl = process.env.MAKE_WEBHOOK_URL?.trim() || "";
    const defaultTikTokAccountId =
      process.env.ZERNIO_TIKTOK_ACCOUNT_ID || "6a4c75f09d9472faaea0b774";
    const defaultYouTubeAccountId =
      process.env.ZERNIO_YOUTUBE_ACCOUNT_ID || "6a9cfafb77555aae01e37454";

    // ==========================================
    // PHASE 1: PROCESS PENDING SCHEDULED POSTS
    // ==========================================
    const now = admin.firestore.Timestamp.now();
    const querySnap = await db
      .collection("tiktok_logs")
      .where("status", "==", "pending")
      .where("scheduledFor", "<=", now)
      .limit(3)
      .get();

    const uploadResults = [];

    for (const docSnap of querySnap.docs) {
      const jobRef = docSnap.ref;

      // Atomically claim job: "pending" -> "uploading" via transaction to prevent duplicate runs
      const claimedJobData = await db.runTransaction(async (tx) => {
        const freshSnap = await tx.get(jobRef);
        if (!freshSnap.exists) return null;
        const freshData = freshSnap.data();
        if (!freshData || freshData.status !== "pending") return null;

        tx.update(jobRef, {
          status: "uploading",
          progress: 0,
          uploadSpeed: "0 MB/s",
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        return freshData;
      });

      if (!claimedJobData) {
        continue;
      }

      const jobData = claimedJobData;

      try {
        // Strict SSRF validation on videoUrl before any outbound fetch
        const urlCheck = validateSafeExternalUrl(String(jobData.videoUrl || ""));
        if (!urlCheck.ok) {
          throw new Error(`Invalid videoUrl: ${urlCheck.error}`);
        }
        const safeVideoUrl = urlCheck.url.toString();

        // ------------------------------------------
        // OPTION A: MAKE.COM WEBHOOK FOR SCHEDULED POSTS
        // ------------------------------------------
        if (jobData.accountId === "make_com") {
          if (!makeWebhookUrl) {
            throw new Error("Missing MAKE_WEBHOOK_URL environment variable for automatic publishing");
          }

          console.log(`[TikTok Cron] Forwarding scheduled post ${docSnap.id} to Make.com Webhook`);

          await jobRef.update({
            status: "uploading",
            progress: 50,
            uploadSpeed: "Make.com Flow",
          });

          const caption = jobData.caption || "";
          const firstLine = caption.split("\n")[0] || "";
          const title =
            jobData.title ||
            firstLine.replace(/#[^\s]+/g, "").replace(/https?:\/\/[^\s]+/g, "").trim() ||
            "تلاوة قرآنية مباركة 📖";
          const tags =
            Array.isArray(jobData.tags) && jobData.tags.length > 0
              ? jobData.tags
              : (caption.match(/#([^\s#]+)/g) || []).map((h: string) =>
                  h.replace(/^#+/, "").replace(/_/g, " ").trim()
                );
          const tagsString =
            jobData.tagsString ||
            tags.join(", ") ||
            "قرآن, قران كريم, تلاوة قرآنية, يقين القرآن, yaqeenalquran";
          const description = jobData.description || caption;
          const firstComment =
            jobData.firstComment ||
            `سبحان الله وبحمده، سبحان الله العظيم 🌸\n` +
              `لا تنسوا الإعجاب بالفيديو والاشتراك في القناة وتفعيل زر الجرس 🔔 لتصلكم التلاوات اليومية المباركة.\n` +
              `🔗 https://yaqeenalquran.online`;
          const ytAccountId = jobData.youtubeAccountId || defaultYouTubeAccountId;

          const makeRes = await fetch(makeWebhookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              videoUrl: safeVideoUrl,
              url: safeVideoUrl,
              mediaUrl: safeVideoUrl,
              caption: jobData.caption,
              content: jobData.caption,
              text: jobData.caption,
              title: title.substring(0, 100),
              videoTitle: title.substring(0, 100),
              tags,
              tagsString,
              description,
              firstComment,
              accountId: jobData.accountId,
              jobId: docSnap.id,
              publishNow: true,
              publishToYouTube: jobData.publishToYouTube !== false,
              youtube: {
                accountId: ytAccountId,
                title: title.substring(0, 100),
                tags,
                tagsString,
                description,
                firstComment,
                visibility: "public",
                categoryId: "27",
                madeForKids: false,
              },
              platformSpecificData: {
                title: title.substring(0, 100),
                description,
                tags,
                firstComment,
                visibility: "public",
                categoryId: "27",
                madeForKids: false,
              },
              zernioPayload: {
                content: jobData.caption,
                tags,
                mediaItems: [{ type: "video", url: safeVideoUrl }],
                platforms: [
                  {
                    platform: "tiktok",
                    accountId: defaultTikTokAccountId,
                    platformSpecificData: {
                      privacy_level: "PUBLIC_TO_EVERYONE",
                      allow_comment: true,
                      allow_duet: true,
                      allow_stitch: true,
                    },
                  },
                  ...(jobData.publishToYouTube !== false
                    ? [
                        {
                          platform: "youtube",
                          accountId: ytAccountId,
                          platformSpecificData: {
                            title: title.substring(0, 100),
                            description,
                            tags,
                            firstComment,
                            visibility: "public",
                            categoryId: "27",
                            madeForKids: false,
                          },
                        },
                      ]
                    : []),
                ],
                publishNow: true,
              },
            }),
          });

          if (!makeRes.ok) {
            const errText = await makeRes.text();
            throw new Error(`Make.com Webhook failed: ${errText}`);
          }

          await jobRef.update({
            status: "completed",
            progress: 100,
            publishId: "make_com",
            publishedAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          });

          uploadResults.push({ id: docSnap.id, success: true, publishId: "make_com" });
          continue;
        }

        // ------------------------------------------
        // OPTION B: NATIVE TIKTOK API (PULL_FROM_URL FIRST)
        // ------------------------------------------
        const accessToken = await getValidAccessToken(jobData.accountId, db);
        const publishInitUrl = "https://open.tiktokapis.com/v2/post/publish/video/init/";

        let usedPullFromUrl = false;
        try {
          console.log(`[TikTok Cron] Attempting zero-bandwidth PULL_FROM_URL for scheduled job: ${docSnap.id}`);
          const pullBody = {
            post_info: {
              title: jobData.caption,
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
              console.log(`[TikTok Cron] PULL_FROM_URL succeeded! Publish ID: ${publish_id}`);
              await jobRef.update({
                status: "completed",
                publishId: publish_id,
                progress: 100,
                publishedAt: admin.firestore.FieldValue.serverTimestamp(),
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
              });
              uploadResults.push({ id: docSnap.id, success: true, publishId: publish_id });
              usedPullFromUrl = true;
            }
          } else {
            console.warn("[TikTok Cron] PULL_FROM_URL fallback to chunked upload:", pullText);
          }
        } catch (pullErr: any) {
          console.warn("[TikTok Cron] PULL_FROM_URL error, falling back:", pullErr.message);
        }

        if (usedPullFromUrl) {
          continue;
        }

        // Fallback: Safe download (SSRF-checked + <= 50MB cap) and chunked upload
        console.log(`[TikTok Cron] Downloading video for chunked upload: ${safeVideoUrl}`);
        const videoBuffer = await downloadSafeVideoBuffer(safeVideoUrl, MAX_VIDEO_DOWNLOAD_BYTES);
        const fileSize = videoBuffer.length;

        const CHUNK_SIZE = 5 * 1024 * 1024;
        const totalChunks = Math.ceil(fileSize / CHUNK_SIZE);

        const publishBody = {
          post_info: {
            title: jobData.caption,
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
          throw new Error(`TikTok API init failed: ${resText}`);
        }

        const publishData = JSON.parse(resText);
        const { upload_url, publish_id } = publishData.data || {};
        if (!upload_url || !publish_id) {
          throw new Error("TikTok response missing upload details");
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
            throw new Error(`Failed chunk ${i + 1}: ${err}`);
          }

          const durationSec = (Date.now() - chunkStartTime) / 1000;
          const speedMbps = durationSec > 0 ? chunkBuffer.length / (1024 * 1024) / durationSec : 0;
          const progress = Math.round(((end + 1) / fileSize) * 100);

          await jobRef.update({
            progress,
            uploadSpeed: `${speedMbps.toFixed(1)} MB/s`,
          });
        }

        await jobRef.update({
          status: "completed",
          publishId: publish_id,
          publishedAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        uploadResults.push({ id: docSnap.id, success: true, publishId: publish_id });
      } catch (err: any) {
        console.error(`[TikTok Cron] Error processing job ${docSnap.id}:`, err.message);
        await jobRef.update({
          status: "failed",
          error: err.message || "Unknown error",
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        uploadResults.push({ id: docSnap.id, success: false, error: err.message });
      }
    }

    // ==========================================
    // PHASE 2: SYNCHRONIZE VIDEO ANALYTICS
    // ==========================================
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const completedSnap = await db
      .collection("tiktok_logs")
      .where("status", "==", "completed")
      .where("publishedAt", ">=", admin.firestore.Timestamp.fromDate(sevenDaysAgo))
      .limit(10)
      .get();

    const analyticsResults = [];

    for (const docSnap of completedSnap.docs) {
      const logData = docSnap.data();
      const logRef = docSnap.ref;
      let publicVideoId = logData.publicVideoId;
      let shareUrl = logData.shareUrl || "";

      if (logData.publishId === "make_com") {
        analyticsResults.push({ id: docSnap.id, status: "make_com_bypass" });
        continue;
      }

      try {
        const accessToken = await getValidAccessToken(logData.accountId, db);

        if (!publicVideoId && logData.publishId) {
          const statusUrl = "https://open.tiktokapis.com/v2/post/publish/status/get/";
          const statusRes = await fetch(statusUrl, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json; charset=UTF-8",
            },
            body: JSON.stringify({ publish_id: logData.publishId }),
          });

          if (statusRes.ok) {
            const statusData = await statusRes.json();
            const postStatus = statusData.data?.status;
            if (postStatus === "SUCCESS") {
              publicVideoId = statusData.data.public_video_id;
              shareUrl = statusData.data.share_url || shareUrl;
            }
          }
        }

        if (publicVideoId) {
          const queryUrl = "https://open.tiktokapis.com/v2/video/query/";
          const queryRes = await fetch(queryUrl, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json; charset=UTF-8",
            },
            body: JSON.stringify({
              filters: { video_ids: [publicVideoId] },
            }),
          });

          if (queryRes.ok) {
            const queryData = await queryRes.json();
            const videoData = queryData.data?.videos?.[0];

            if (videoData) {
              await logRef.update({
                publicVideoId,
                shareUrl: videoData.share_url || shareUrl,
                views: videoData.view_count ?? 0,
                likes: videoData.like_count ?? 0,
                comments: videoData.comment_count ?? 0,
                shares: videoData.share_count ?? 0,
                favorites: videoData.favorites_count ?? videoData.bookmark_count ?? 0,
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
              });
              analyticsResults.push({ id: docSnap.id, status: "updated", views: videoData.view_count });
              continue;
            }
          }
        }

        if (publicVideoId !== logData.publicVideoId) {
          await logRef.update({ publicVideoId, shareUrl });
        }
        analyticsResults.push({ id: docSnap.id, status: "pending_status" });
      } catch (err: any) {
        console.error(`[TikTok Cron] Analytics error for job ${docSnap.id}:`, err.message);
        analyticsResults.push({ id: docSnap.id, status: "error", error: err.message });
      }
    }

    return NextResponse.json({
      success: true,
      processedUploads: uploadResults,
      synchronizedAnalytics: analyticsResults,
    });
  } catch (error: any) {
    console.error("[TikTok Cron Error]:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

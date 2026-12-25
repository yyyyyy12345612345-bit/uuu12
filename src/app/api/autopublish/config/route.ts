import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { getAdminApp } from "@/lib/firebaseAdmin";
import { verifyAdminRequest } from "@/lib/adminAuth";
import {
  AutoPublishConfig,
  getAutoPublishConfig,
  updateAutoPublishConfig,
} from "@/lib/autopublishEngine";
import type { SafeReciter } from "@/data/safeReciters";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const authCheck = await verifyAdminRequest(request);
    if (!authCheck.ok) {
      return NextResponse.json(
        { success: false, error: authCheck.error },
        { status: authCheck.status }
      );
    }

    const body = await request.json().catch(() => ({}));
    const adminApp = getAdminApp();
    const db = admin.firestore(adminApp);

    // Special action: add custom safe reciter
    if (body?.action === "add_reciter") {
      const name = String(body.name || "").trim();
      const englishName = String(body.englishName || name).trim();
      const mp3quranServer = String(body.mp3quranServer || "")
        .trim()
        .replace(/^https?:\/\//, "")
        .replace(/\/+$/, "");
      const everyAyahFolder = String(body.everyAyahFolder || "").trim();
      const country = String(body.country || "غير محدد").trim();

      if (!name || (!mp3quranServer && !everyAyahFolder)) {
        return NextResponse.json(
          {
            success: false,
            error: "يجب إدخال اسم القارئ ورابط mp3quran أو مجلد EveryAyah",
          },
          { status: 400 }
        );
      }

      const current = await getAutoPublishConfig(db);
      const id = `custom_${Date.now().toString(36)}`;
      const newReciter: SafeReciter = {
        id,
        name,
        englishName,
        rewaya: String(body.rewaya || "حفص عن عاصم - مرتل"),
        ...(mp3quranServer ? { mp3quranServer } : {}),
        ...(everyAyahFolder ? { everyAyahFolder } : {}),
        supportsAyahByAyah: Boolean(everyAyahFolder),
        supportsFullSurah: Boolean(mp3quranServer),
        country,
        tier: "rare_gem",
      };

      const updated = await updateAutoPublishConfig(db, {
        customReciters: [...current.customReciters, newReciter],
        enabledReciterIds: [...current.enabledReciterIds, id],
      });

      return NextResponse.json({ success: true, reciter: newReciter, config: updated });
    }

    const patch: Partial<AutoPublishConfig> = {};
    if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
    if (body.portraitHourCairo !== undefined) {
      patch.portraitHourCairo = Number(body.portraitHourCairo);
    }
    if (body.landscapeHourCairo !== undefined) {
      patch.landscapeHourCairo = Number(body.landscapeHourCairo);
    }
    if (body.minGapHours !== undefined) {
      patch.minGapHours = Number(body.minGapHours);
    }
    if (typeof body.zernioYouTubeAccountId === "string" && body.zernioYouTubeAccountId.trim()) {
      patch.zernioYouTubeAccountId = body.zernioYouTubeAccountId.trim();
    }
    if (typeof body.youtubeChannelId === "string" && body.youtubeChannelId.trim()) {
      patch.youtubeChannelId = body.youtubeChannelId.trim();
    }
    if (typeof body.renderServerUrl === "string" && body.renderServerUrl.trim()) {
      patch.renderServerUrl = body.renderServerUrl.trim();
    }
    if (typeof body.workerUrl === "string") {
      patch.workerUrl = body.workerUrl.trim();
    }
    if (Array.isArray(body.enabledReciterIds)) {
      patch.enabledReciterIds = body.enabledReciterIds
        .filter((x: unknown): x is string => typeof x === "string" && x.length > 0)
        .slice(0, 120);
    }
    if (body.portraitTemplate === "default" || body.portraitTemplate === "brainrot_detox") {
      patch.portraitTemplate = body.portraitTemplate;
    }
    if (typeof body.portraitBackgroundOnly === "boolean") {
      patch.portraitBackgroundOnly = body.portraitBackgroundOnly;
    }
    if (typeof body.thumbnailStyle === "string" && body.thumbnailStyle.trim().length <= 60) {
      patch.thumbnailStyle = body.thumbnailStyle.trim();
    }
    if (body.reciterThumbnailMap && typeof body.reciterThumbnailMap === "object" && !Array.isArray(body.reciterThumbnailMap)) {
      const cleanMap: Record<string, string> = {};
      for (const [k, v] of Object.entries(body.reciterThumbnailMap)) {
        if (typeof k === "string" && k.length > 0 && k.length <= 80 && typeof v === "string" && v.trim().length > 0 && v.trim() !== "auto" && v.trim() !== "smart_sheikh") {
          cleanMap[k] = v.trim().slice(0, 60);
        }
      }
      patch.reciterThumbnailMap = cleanMap;
    }
    if (body.landscapeMultiBgCount !== undefined) {
      patch.landscapeMultiBgCount = Math.max(1, Math.min(10, Number(body.landscapeMultiBgCount) || 6));
    }
    if (typeof body.landscapeBackgroundOnly === "boolean") {
      patch.landscapeBackgroundOnly = body.landscapeBackgroundOnly;
    }
    if (Array.isArray(body.selectedLandscapeBgUrls)) {
      patch.selectedLandscapeBgUrls = body.selectedLandscapeBgUrls
        .filter((x: unknown): x is string => typeof x === "string" && x.trim().length > 0)
        .slice(0, 30);
    }
    if (Array.isArray(body.selectedPortraitBgUrls)) {
      patch.selectedPortraitBgUrls = body.selectedPortraitBgUrls
        .filter((x: unknown): x is string => typeof x === "string" && x.trim().length > 0)
        .slice(0, 30);
    }

    const config = await updateAutoPublishConfig(db, patch);
    return NextResponse.json({ success: true, config });
  } catch (err: any) {
    console.error("[AutoPublish Config] Error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update config" },
      { status: 500 }
    );
  }
}

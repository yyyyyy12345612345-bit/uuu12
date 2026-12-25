import { LIMITS } from "../config.js";
import { validateUrl } from "./security.js";

export function validateRenderRequest(body) {
  const errors = [];
  if (!body || typeof body !== "object") return ["الطلب فارغ أو غير صالح"];

  const { verses, backgroundUrl } = body;

  if (!Array.isArray(verses) || verses.length === 0) {
    errors.push("لازم تبعت مصفوفة verses بها آية واحدة على الأقل");
  } else {
    if (verses.length > LIMITS.MAX_VERSES) {
      errors.push(`أقصى عدد آيات مسموح ${LIMITS.MAX_VERSES}، إنت بعتت ${verses.length}`);
    }
    verses.forEach((v, i) => {
      if (!v || typeof v !== "object") { errors.push(`verses[${i}] غير صالحة`); return; }
      if (!v.audio || typeof v.audio !== "string" || !validateUrl(v.audio)) {
        errors.push(`verses[${i}].audio رابط غير مسموح به أو مفقود`);
      }
      if (v.text && String(v.text).length > LIMITS.MAX_VERSE_TEXT_LEN) {
        errors.push(`verses[${i}].text أطول من الحد المسموح`);
      }
      if (v.translation && String(v.translation).length > LIMITS.MAX_TRANSLATION_LEN) {
        errors.push(`verses[${i}].translation أطول من الحد المسموح`);
      }
    });
  }

  // backgroundUrl اختياري في قوالب المشغلات والألوان والتدرجات
  if (backgroundUrl && typeof backgroundUrl === "string" && backgroundUrl.trim().length > 0) {
    const isColorOrGrad = backgroundUrl.startsWith("color:") || backgroundUrl.startsWith("gradient:");
    if (!isColorOrGrad && !validateUrl(backgroundUrl)) {
      errors.push("backgroundUrl رابط غير مسموح به");
    }
  }

  // backgroundUrls اختياري لتسلسل الخلفيات المتعددة (Multi-backgrounds)
  if (body.backgroundUrls && Array.isArray(body.backgroundUrls)) {
    if (body.backgroundUrls.length > LIMITS.MAX_BACKGROUND_URLS) {
      errors.push(`أقصى عدد خلفيات مسموح ${LIMITS.MAX_BACKGROUND_URLS}`);
    }
    body.backgroundUrls.slice(0, LIMITS.MAX_BACKGROUND_URLS).forEach((u, idx) => {
      if (typeof u === "string" && u.trim().length > 0) {
        const isColorOrGrad = u.startsWith("color:") || u.startsWith("gradient:");
        if (!isColorOrGrad && !validateUrl(u)) {
          errors.push(`backgroundUrls[${idx}] رابط غير مسموح به`);
        }
      }
    });
  }

  if (body.instaHandle && String(body.instaHandle).length > LIMITS.MAX_HANDLE_LEN) {
    errors.push("instaHandle أطول من اللازم");
  }
  if (body.tiktokHandle && String(body.tiktokHandle).length > LIMITS.MAX_HANDLE_LEN) {
    errors.push("tiktokHandle أطول من اللازم");
  }
  if (body.surahName !== undefined && body.surahName !== null) {
    if (typeof body.surahName !== "string" || body.surahName.length > (LIMITS.MAX_SURAH_NAME_LEN || 120)) {
      errors.push("surahName غير صالح أو أطول من الحد المسموح");
    }
  }
  if (body.reciterName !== undefined && body.reciterName !== null) {
    if (typeof body.reciterName !== "string" || body.reciterName.length > (LIMITS.MAX_RECITER_NAME_LEN || 150)) {
      errors.push("reciterName غير صالح أو أطول من الحد المسموح");
    }
  }
  if (body.detoxTitleText !== undefined && body.detoxTitleText !== null) {
    if (typeof body.detoxTitleText !== "string" || body.detoxTitleText.length > (LIMITS.MAX_DETOX_TITLE_LEN || 200)) {
      errors.push("detoxTitleText غير صالح أو أطول من الحد المسموح");
    }
  }
  if (body.thumbnailImageUrl && typeof body.thumbnailImageUrl === "string" && body.thumbnailImageUrl.trim().length > 0) {
    if (!validateUrl(body.thumbnailImageUrl.trim())) {
      errors.push("thumbnailImageUrl رابط غير مسموح به");
    }
  }
  if (body.verseRangeLabel !== undefined && body.verseRangeLabel !== null) {
    if (typeof body.verseRangeLabel !== "string" || body.verseRangeLabel.length > 120) {
      errors.push("verseRangeLabel غير صالح");
    }
  }
  if (body.thumbnailBadge !== undefined && body.thumbnailBadge !== null) {
    if (typeof body.thumbnailBadge !== "string" || body.thumbnailBadge.length > 100) {
      errors.push("thumbnailBadge غير صالح");
    }
  }
  if (body.thumbnailStyle !== undefined && body.thumbnailStyle !== null) {
    if (typeof body.thumbnailStyle !== "string" || body.thumbnailStyle.length > 60) {
      errors.push("thumbnailStyle غير صالح");
    }
  }
  if (body.introDurationSec !== undefined && body.introDurationSec !== null && body.introDurationSec !== "") {
    const introDur = Number(body.introDurationSec);
    if (!Number.isFinite(introDur)) {
      errors.push("introDurationSec يجب أن يكون رقماً صالحاً");
    } else {
      body.introDurationSec = Math.min(3.5, Math.max(0.5, introDur));
    }
  }

  if (body.fontSize !== undefined && body.fontSize !== null && body.fontSize !== "") {
    const fsNum = Number(body.fontSize);
    if (!Number.isFinite(fsNum)) {
      errors.push("fontSize يجب أن يكون رقماً صالحاً");
    } else {
      body.fontSize = Math.min(200, Math.max(16, fsNum));
    }
  }

  if (body.textVerticalOffset !== undefined && body.textVerticalOffset !== null && body.textVerticalOffset !== "") {
    const offNum = Number(body.textVerticalOffset);
    if (!Number.isFinite(offNum)) {
      errors.push("textVerticalOffset يجب أن يكون رقماً صالحاً");
    } else {
      body.textVerticalOffset = Math.min(500, Math.max(-500, offNum));
    }
  }

  return errors;
}

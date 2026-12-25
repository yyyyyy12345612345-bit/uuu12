import fs from "fs";
import path from "path";
import { TELEGRAM_BOT_TOKEN, TELEGRAM_CHANNEL_ID, TELEGRAM_MAX_MB } from "../config.js";
import { logger } from "./logger.js";

const TELEGRAM_UPLOAD_TIMEOUT_MS = parseInt(process.env.TELEGRAM_UPLOAD_TIMEOUT_MS || "180000", 10);

/**
 * 🚀 رفع الفيديو مباشرة إلى تليجرام واستخراج رابط التحميل السحابي الدائم
 * ثم حذف الملف من السيرفر فوراً لتوفير مساحة التخزين وحماية السيرفر.
 */
export async function uploadVideoToTelegram(filePath, caption = "") {
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }

  const token = process.env.TELEGRAM_BOT_TOKEN || TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHANNEL_ID || TELEGRAM_CHANNEL_ID;

  if (!token || !chatId) {
    logger.warn("telegram_config_missing", {
      message: "TELEGRAM_BOT_TOKEN or TELEGRAM_CHANNEL_ID not set. Skipping Telegram upload."
    });
    return null;
  }

  // v24: Telegram Bot API getFile بيفشل للملفات الأكبر من 20MB (فـ /telegram-proxy يرجع 404).
  // نحدّد السقف الافتراضي بـ 19MB ونتخطى الرفع فوقه بدل ما نرفع ملف مش هينفع يتحمّل.
  const maxMb = Number.isFinite(TELEGRAM_MAX_MB) && TELEGRAM_MAX_MB > 0 ? TELEGRAM_MAX_MB : 19;
  const sizeMB = fs.statSync(filePath).size / 1048576;
  if (sizeMB > maxMb) {
    logger.info("telegram_upload_skipped_too_large", { sizeMB: Number(sizeMB.toFixed(1)), limitMB: maxMb });
    return null;
  }

  try {
    logger.info("telegram_upload_start", { filePath, caption });

    const fileName = path.basename(filePath);
    
    // إنشاء Blob للملف بشكل خفيف على الذاكرة
    let fileBlob;
    if (typeof fs.openAsBlob === "function") {
      fileBlob = await fs.openAsBlob(filePath);
    } else {
      const buffer = fs.readFileSync(filePath);
      fileBlob = new Blob([buffer], { type: "video/mp4" });
    }

    const formData = new FormData();
    formData.append("chat_id", chatId);
    formData.append("video", fileBlob, fileName);
    if (caption) {
      formData.append("caption", caption.substring(0, 1024));
    }
    formData.append("supports_streaming", "true");

    const sendRes = await fetch(`https://api.telegram.org/bot${token}/sendVideo`, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(TELEGRAM_UPLOAD_TIMEOUT_MS),
    });

    const sendData = await sendRes.json();
    if (!sendRes.ok || !sendData.ok) {
      logger.error("telegram_send_video_failed", sendData);
      return null;
    }

    const videoObj = sendData.result?.video || sendData.result?.document;
    const fileId = videoObj?.file_id;

    if (!fileId) {
      logger.error("telegram_no_file_id", sendData);
      return null;
    }

    // (v24) شلنا getFile: مش محتاجينه، وبيفشل للملفات الأكبر من 20MB فكان بيرجّع null حتى لو الرفع نجح.
    // التوكن عمره ما بيتسجّل في اللوج.
    logger.info("telegram_upload_success", { fileId });

    return {
      success: true,
      fileId,
      messageId: sendData.result?.message_id,
    };
  } catch (error) {
    logger.error("telegram_upload_exception", { error: error.message });
    return null;
  }
}

/**
 * رفع الصورة المصغّرة (Thumbnail JPEG) إلى تليجرام للحصول على رابط دائم لا ينتهي عند إعادة تشغيل السيرفر.
 */
export async function uploadPhotoToTelegram(filePath, caption = "") {
  if (!filePath || !fs.existsSync(filePath)) return null;

  const token = process.env.TELEGRAM_BOT_TOKEN || TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHANNEL_ID || TELEGRAM_CHANNEL_ID;
  if (!token || !chatId) return null;

  try {
    const fileName = path.basename(filePath);
    const buffer = fs.readFileSync(filePath);
    const blob = new Blob([buffer], { type: "image/jpeg" });

    const formData = new FormData();
    formData.append("chat_id", chatId);
    formData.append("photo", blob, fileName);
    if (caption) formData.append("caption", caption.substring(0, 1024));

    const sendRes = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(45000),
    });

    const sendData = await sendRes.json();
    if (!sendRes.ok || !sendData.ok) {
      logger.warn("telegram_send_photo_failed", sendData);
      return null;
    }

    const photos = Array.isArray(sendData.result?.photo) ? sendData.result.photo : [];
    const best = photos[photos.length - 1];
    const fileId = best?.file_id;
    if (!fileId) return null;

    logger.info("telegram_photo_upload_success", { fileId });
    return { success: true, fileId, messageId: sendData.result?.message_id };
  } catch (error) {
    logger.warn("telegram_photo_upload_exception", { error: error.message });
    return null;
  }
}

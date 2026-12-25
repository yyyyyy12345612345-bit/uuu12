import { NextResponse } from "next/server";
import { getAdminApp } from "@/lib/firebaseAdmin";
import { safeCompare } from "@/lib/adminAuth";
import admin from "firebase-admin";

const EXPECTED_CHANNEL_ID = process.env.TELEGRAM_CHANNEL_ID
  ? Number(process.env.TELEGRAM_CHANNEL_ID)
  : -1004363174660; // معرف قناة أو جروب مخزن فيديوهات يقين
const TG_FILE_ID_RE = /^[A-Za-z0-9_-]{10,250}$/;

export async function POST(request: Request) {
  try {
    // Fail-closed: require TELEGRAM_WEBHOOK_SECRET to be configured
    const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
    if (!webhookSecret) {
      console.error("[Telegram Webhook] TELEGRAM_WEBHOOK_SECRET is not configured.");
      return NextResponse.json(
        { error: "Webhook secret is not configured on server" },
        { status: 503 }
      );
    }

    const provided = request.headers.get("x-telegram-bot-api-secret-token") || "";
    if (!provided || !safeCompare(provided, webhookSecret)) {
      return NextResponse.json({ error: "Unauthorized webhook" }, { status: 401 });
    }

    const body = await request.json();

    // استخراج منشور القناة أو الجروب (سواء جديد أو معدل)
    const post = body.channel_post || body.edited_channel_post || body.message || body.edited_message;
    if (!post) {
      return NextResponse.json({ success: true, message: "No post found in update" });
    }

    // التحقق من أن المنشور قادم من القناة أو الجروب المحدد فقط لحماية البيانات
    const chatId = post.chat?.id;
    if (EXPECTED_CHANNEL_ID && chatId !== EXPECTED_CHANNEL_ID) {
      console.warn(`[Telegram Webhook] Ignored post from chat ID: ${chatId}`);
      return NextResponse.json({ success: true, message: "Ignored unauthorized chat" });
    }

    // التحقق من وجود فيديو في المنشور (سواء فيديو عادي أو ملف فيديو document)
    const video =
      post.video ||
      (post.document && post.document.mime_type?.startsWith("video/") ? post.document : null);
    if (!video || !video.file_id || !TG_FILE_ID_RE.test(String(video.file_id))) {
      return NextResponse.json({ success: true, message: "Post does not contain a valid video" });
    }

    const fileId = video.file_id;
    const caption = post.caption || "";

    // قاموس الكلمات الدلالية لكل تصنيف للتعرف التلقائي بدون أي هاشتاج
    const CATEGORY_KEYWORDS: Record<string, string[]> = {
      "مساجد": ["مسجد", "مساجد", "مكة", "كعبة", "المدينة", "الحرم", "حرم", "اذان", "أذان", "صلاة", "اسلام", "إسلام", "islamic", "mosque", "mecca", "kaaba", "quran", "قرآن", "جامع"],
      "بحار": ["بحر", "بحار", "شاطئ", "شواطئ", "محيط", "محيطات", "أمواج", "موج", "ماء", "مياه", "نهر", "أنهار", "شلال", "شلالات", "sea", "ocean", "beach", "waves", "water", "lake", "بحيرة"],
      "جبال": ["جبل", "جبال", "قمة", "قمم", "صخر", "صخور", "هضاب", "تلال", "mountain", "mountains", "rocks", "hills"],
      "غابات": ["غابة", "غابات", "شجر", "أشجار", "أخضر", "خضار", "حديقة", "حدائق", "نبات", "نباتات", "ورود", "زهور", "forest", "trees", "nature", "green", "jungle"],
      "الثلج": ["ثلج", "ثلوج", "جليد", "شتاء", "صقيع", "برد", "snow", "ice", "winter", "cold", "frost"],
      "غروب": ["غروب", "شروق", "مغيب", "شمس", "أصيل", "شفق", "صباح", "sunset", "sunrise", "sun", "dawn", "dusk"],
      "سماء": ["سماء", "سحب", "سحاب", "غيم", "غيوم", "مطر", "أمطار", "نجوم", "قمر", "فضاء", "ليل", "sky", "clouds", "rain", "stars", "moon", "night"],
      "طبيعة": ["طبيعة", "طبيعي", "مناظر", "landscape", "nature"],
    };

    const normalizeArabic = (text: string) => {
      return text
        .toLowerCase()
        .replace(/#/g, "")
        .replace(/[أإآ]/g, "ا")
        .replace(/ة/g, "ه")
        .replace(/ى/g, "ي")
        .replace(/[ًٌٍَُِّْ]/g, "")
        .trim();
    };

    const normalizedCaption = normalizeArabic(caption);

    let category = "طبيعة";
    for (const [catName, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
      if (keywords.some((kw) => normalizedCaption.includes(normalizeArabic(kw)))) {
        category = catName;
        break;
      }
    }

    let title = caption
      .replace(/#/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (!title) {
      title = `فيديو سحابي ${new Date().toLocaleDateString("ar-EG")}`;
    }

    const tags: string[] = [category, "فيديو"];

    const cleanWords = caption
      .replace(/[#،,.\-_:;!؟?()\[\]{}"'\\/]/g, " ")
      .split(/\s+/)
      .map((w: string) => w.trim())
      .filter(
        (w: string) =>
          w.length > 2 &&
          !["هذا", "هذه", "التي", "الذي", "على", "إلى", "الى", "منه", "معها", "في", "من", "عن", "مع"].includes(w)
      );

    for (const word of cleanWords) {
      if (!tags.includes(word)) {
        tags.push(word);
      }
    }

    const adminDb = admin.firestore(getAdminApp());
    const backgroundsCol = adminDb.collection("backgrounds");

    const querySnap = await backgroundsCol.where("fileId", "==", fileId).limit(1).get();

    const videoWidth = Number(video.width || 0) || null;
    const videoHeight = Number(video.height || 0) || null;
    const orientation =
      videoWidth && videoHeight
        ? videoWidth >= videoHeight
          ? "landscape"
          : "portrait"
        : "landscape";

    const itemData = {
      title,
      type: "video",
      src: `/api/background/${fileId}.mp4`,
      fileId,
      category,
      tags,
      ...(videoWidth ? { width: videoWidth } : {}),
      ...(videoHeight ? { height: videoHeight } : {}),
      orientation,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (!querySnap.empty) {
      const existingDoc = querySnap.docs[0];
      await existingDoc.ref.update(itemData);
      console.log(`[Telegram Webhook] Updated existing background: ${existingDoc.id}`);
      return NextResponse.json({
        success: true,
        message: "Background updated successfully",
        action: "updated",
        id: existingDoc.id,
      });
    } else {
      const newDocRef = await backgroundsCol.add({
        ...itemData,
        fit: "cover",
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      console.log(`[Telegram Webhook] Added new background: ${newDocRef.id}`);
      return NextResponse.json({
        success: true,
        message: "Background added successfully",
        action: "added",
        id: newDocRef.id,
      });
    }
  } catch (error: any) {
    console.error("[Telegram Webhook] Error processing webhook:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

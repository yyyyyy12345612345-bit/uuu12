import { NextResponse } from "next/server";
import * as fs from "fs";
import * as path from "path";
import { verifyAdminRequest } from "@/lib/adminAuth";

function parseRecitersArray(arrayStr: string): any[] {
  try {
    return JSON.parse(arrayStr);
  } catch {
    const withoutComments = arrayStr.replace(
      /"(?:\\.|[^"\\])*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g,
      (match) => (match.startsWith('"') ? match : "")
    );
    const cleaned = withoutComments.replace(/,(\s*[\]}])/g, "$1");
    return JSON.parse(cleaned);
  }
}

export async function POST(req: Request) {
  try {
    // Require verified Admin Firebase ID Token
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const body = await req.json();
    const { name, mp3quranServer, everyAyahFolder, customId } = body;

    if (!name || !mp3quranServer) {
      return NextResponse.json({ error: "يرجى ملء الاسم ورابط السيرفر" }, { status: 400 });
    }

    const filePath = path.join(process.cwd(), "src", "data", "reciters.ts");
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: "ملف القراء غير موجود في الكود" }, { status: 404 });
    }

    const content = fs.readFileSync(filePath, "utf8");
    const markerRegex = /export const RECITERS: Reciter\[\] = (\[[\s\S]*?\]);/;
    const arrayMatch = content.match(markerRegex);
    if (!arrayMatch || arrayMatch.index === undefined) {
      return NextResponse.json({ error: "فشل في قراءة مصفوفة القراء" }, { status: 400 });
    }

    let reciters: any[];
    try {
      reciters = parseRecitersArray(arrayMatch[1]);
      if (!Array.isArray(reciters)) {
        throw new Error("RECITERS is not an array");
      }
    } catch (e: any) {
      return NextResponse.json({ error: `فشل معالجة البيانات: ${e.message}` }, { status: 400 });
    }

    // Extract folder name from server URL (e.g. server7.mp3quran.net/basit -> basit)
    const cleanedServer = String(mp3quranServer).replace(/^https?:\/\//i, "").trim().replace(/\/$/, "");
    const parts = cleanedServer.split("/");
    let folder = parts[parts.length - 1] || "reciter";
    if (folder === "Rewayat-Hafs-A-n-Assem" && parts.length > 2) {
      folder = parts[parts.length - 2];
    }
    folder = folder.split("?")[0].replace(/[^a-zA-Z0-9_]/g, "");

    let id = customId ? String(customId).trim().replace(/[^a-zA-Z0-9_]/g, "") : folder;
    if (!id) id = "reciter";

    const seenIds = new Set(reciters.map((r: any) => r.id));
    let finalId = id;
    let counter = 1;
    while (seenIds.has(finalId)) {
      finalId = `${id}_${counter}`;
      counter++;
    }

    const newReciter = {
      id: finalId,
      name: String(name).trim(),
      folder,
      mp3quranServer: cleanedServer,
      ...(everyAyahFolder ? { everyAyahFolder: String(everyAyahFolder).trim() } : {}),
    };

    reciters.push(newReciter);

    const headerPrefix = content.slice(0, arrayMatch.index);
    const newContent = `${headerPrefix}export const RECITERS: Reciter[] = ${JSON.stringify(reciters, null, 2)};\n`;

    let readOnly = false;
    try {
      fs.writeFileSync(filePath, newContent, "utf8");
    } catch {
      readOnly = true;
    }

    if (readOnly) {
      return NextResponse.json(
        {
          success: false,
          readOnly: true,
          reciter: newReciter,
          error:
            "بيئة التشغيل للقراءة فقط (مثل Vercel) ولا يمكن تعديل الملفات على الخادم. يرجى إضافة القارئ محلياً ثم رفع التحديث إلى GitHub.",
          message: "بيئة قراءة فقط: لم يتم حفظ القارئ على القرص أو في التطبيق.",
        },
        { status: 501 }
      );
    }

    return NextResponse.json({
      success: true,
      readOnly: false,
      reciter: newReciter,
      message: "تم إضافة القارئ بنجاح وتحديث الملف البرمجي!",
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
  }
}

// ticker.mjs - شريط الأحاديث والأذكار المتحرك أسفل البث.
//
// الأحاديث بتيجي من hadith-data.json (متولّد من موقع HadeethEnc بنصوصها المشكولة والراوي والدرجة،
// شوف build-hadith.mjs) - مفيش أي حديث متكتب يدوي. كل دورة (~8 دقايق) الشريط بيتبدل لدفعة أحاديث
// جديدة، فالبث 24/7 مش بيكرر نفس الكلام.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const TICKER_SPEED = 28;           // px / ثانية (لازم تطابق filter الـ overlay)
export const TICKER_CHUNK_W = 14000;      // عرض الدورة ثابت عشان نقدر نبدّل الدفعة بدون قفزة
export const TICKER_CYCLE_SEC = TICKER_CHUNK_W / TICKER_SPEED;
const MAX_TEXT_W = 11400;                 // الباقي (>= 2600px) فراغ بين الدورات = وقت آمن لتبديل الدفعة
const INITIAL_PX_PER_CHAR = 4.6;          // تقدير أولي لعرض الحرف (بالتشكيل) - بيتعاير من أول رسم
const STRIP_H = 42;

// آيات وأذكار ثابتة معروفة (نصوص قرآنية وأذكار مأثورة) تتخلل الأحاديث
const STATIC_ITEMS = [
  "﴿أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ﴾",
  "﴿رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ﴾",
  "﴿وَقُل رَّبِّ زِدْنِي عِلْمًا﴾",
  "﴿فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ﴾",
  "«لا حَوْلَ وَلا قُوَّةَ إِلا بِاللَّهِ» — كنز من كنوز الجنة",
  "«أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لا إِلَهَ إِلا هُوَ الْحَيُّ الْقَيُّومُ وَأَتُوبُ إِلَيْهِ»",
  "«لا إِلَهَ إِلا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ»",
  "«اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى نَبِيِّنَا مُحَمَّدٍ وَعَلَى آلِهِ وَصَحْبِهِ أَجْمَعِينَ»",
  "منصة يقين القرآنية — yaqeenalquran.online — بث مباشر 24/7"
];

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function loadHadith() {
  try {
    const arr = JSON.parse(fs.readFileSync(path.join(__dirname, "hadith-data.json"), "utf8"));
    return Array.isArray(arr) ? arr.filter((h) => h && h.text) : [];
  } catch {
    return [];
  }
}

export class TickerRotator {
  constructor({ log = () => {} } = {}) {
    this.log = log;
    this.hadith = loadHadith();
    this.cursor = this.hadith.length ? Math.floor(Math.random() * this.hadith.length) : 0;
    this.staticCursor = 0;
    this.file = path.join(os.tmpdir(), `yaqeen_live_ticker_${process.pid}.png`);
    this.batches = 0;
    this.pxPerChar = INITIAL_PX_PER_CHAR;
  }

  /** يجهّز نصوص الدفعة التالية (حديث، حديث، ثم ذكر/آية، ...) */
  _pickItems() {
    const items = [];
    let est = 0;
    const add = (t) => {
      const w = t.length * this.pxPerChar + 110;
      if (est + w > MAX_TEXT_W) return false;
      items.push(t);
      est += w;
      return true;
    };
    let guard = 0;
    while (guard++ < 80) {
      let ok = true;
      for (let k = 0; k < 2 && ok; k++) {
        if (!this.hadith.length) break;
        const h = this.hadith[this.cursor % this.hadith.length];
        const t = h.attribution ? `${h.text} — ${h.attribution}` : h.text;
        ok = add(t);
        if (ok) this.cursor++;
      }
      if (!ok) break;
      const s = STATIC_ITEMS[this.staticCursor % STATIC_ITEMS.length];
      if (!add(s)) break;
      this.staticCursor++;
      if (!this.hadith.length && items.length >= STATIC_ITEMS.length) break;
    }
    return items;
  }

  /** يرسم الشريط في ملف PNG (دورتين متطابقتين) ويكتبه بشكل atomic. يرجّع مسار الملف. */
  async render() {
    const sharpModule = await import("sharp");
    const sharp = sharpModule.default || sharpModule;

    let items = this._pickItems();
    let trimmed;
    for (let attempt = 0; attempt < 60; attempt++) {
      const text = esc(items.join("   ✦   ") + "   ✦   ");
      const svg = `<svg width="${TICKER_CHUNK_W}" height="${STRIP_H}" viewBox="0 0 ${TICKER_CHUNK_W} ${STRIP_H}" xmlns="http://www.w3.org/2000/svg"><text x="${TICKER_CHUNK_W / 2}" y="28" font-family="Cairo, Amiri, Arial, sans-serif" font-size="16" font-weight="800" fill="#fef08a" text-anchor="middle">${text}</text></svg>`;
      trimmed = await sharp(Buffer.from(svg)).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
      if (trimmed.info.width <= MAX_TEXT_W || items.length <= 1) break;
      // أطول من المتوقع -> شيل آخر عنصر وارجع الـ cursor
      items.pop();
      if (this.hadith.length) this.cursor = Math.max(0, this.cursor - 1);
    }

    // معايرة تقدير العرض من القياس الفعلي عشان الدفعة الجاية تملا الشريط صح
    const totalChars = items.join("   ✦   ").length + 7;
    if (totalChars > 0) {
      const measured = (trimmed.info.width / totalChars) * 1.03;
      this.pxPerChar = Math.min(10, Math.max(2.5, (this.pxPerChar + measured) / 2));
    }

    const padX = 14;
    const topOffset = Math.max(4, Math.round((STRIP_H - trimmed.info.height) / 2));
    const total = TICKER_CHUNK_W * 2;
    const bg = `<svg width="${total}" height="${STRIP_H}" viewBox="0 0 ${total} ${STRIP_H}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="${total}" height="${STRIP_H}" fill="rgba(4, 9, 20, 0.96)"/><line x1="0" y1="1" x2="${total}" y2="1" stroke="rgba(217, 119, 6, 0.85)" stroke-width="1.5"/></svg>`;

    const tmp = this.file + ".tmp.png";
    const composed = sharp(Buffer.from(bg)).composite([
      { input: trimmed.data, top: topOffset, left: padX },
      { input: trimmed.data, top: topOffset, left: TICKER_CHUNK_W + padX }
    ]);
    const rawObj = await composed.clone().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    this.lastRgba = rawObj.data;
    this.lastWidth = rawObj.info.width;
    this.lastHeight = rawObj.info.height;
    await composed.png().toFile(tmp);
    try {
      fs.renameSync(tmp, this.file);
    } catch {
      fs.copyFileSync(tmp, this.file);
      try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    }
    this.batches++;
    this.log(`📜 شريط الأحاديث: دفعة #${this.batches} (${items.length} نص، عرض ${trimmed.info.width}px، المصدر hadith-data.json: ${this.hadith.length} حديث)`);
    return this.file;
  }
}

// عناصر شريط المعاينة في المتصفح (لوحة التحكم + صفحة العرض): عينة عشوائية من الأحاديث الموثقة
const ICONS = ["✨", "📖", "🌟", "💎", "🕊️", "🌙", "👑", "🛡️", "🌿"];
export function getTickerPreviewItems(count = 40) {
  const pool = loadHadith().sort(() => Math.random() - 0.5).slice(0, count);
  const hs = pool.map((h, i) => ({
    type: "hadith",
    icon: ICONS[i % ICONS.length],
    text: h.attribution ? `${h.text} — ${h.attribution}` : h.text,
    source: h.source
  }));
  const st = STATIC_ITEMS.map((t) => {
    const quran = t.startsWith("﴿");
    const brand = t.startsWith("منصة");
    return { type: quran ? "quran_dua" : brand ? "brand" : "dhikr", icon: quran ? "🤲" : brand ? "🌐" : "🌿", text: t };
  });
  // امزج: حديثين ثم ذكر/آية
  const mixed = [];
  while (hs.length || st.length) {
    if (hs.length) mixed.push(hs.shift());
    if (hs.length) mixed.push(hs.shift());
    if (st.length) mixed.push(st.shift());
  }
  return mixed;
}

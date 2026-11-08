// build-hadith.mjs - بيجيب الأحاديث من موقع "الحديث الموسوعة" HadeethEnc (hadeethenc.com)
// بنصوصها المشكولة كما هي + الراوي/المخرِّج + الدرجة. مفيش أي حديث متكتب من عندنا.
//   node yaqeen-live/build-hadith.mjs
import fs from "node:fs";

const BASE = "https://hadeethenc.com/api/v1";
// الفضائل والآداب / العقيدة / فضائل القرآن / الإيمان باليوم الآخر / الصلاة / الصيام / الإيمان بالله / الصفات الخلقية / الدعوة
const CATEGORIES = [5, 12, 40, 31, 39, 3, 59, 63, 134, 137, 646, 647, 654, 6, 65];
const MAX_CHARS = 420;     // أطول حديث مناسب للشريط
const TARGET = 800;        // العدد المطلوب
const CONCURRENCY = 8;

async function getJson(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (res.ok) return await res.json();
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 500 * (i + 1)));
  }
  return null;
}

const ids = new Set();
for (const cat of CATEGORIES) {
  for (let page = 1; page < 40; page++) {
    const j = await getJson(`${BASE}/hadeeths/list/?language=ar&category_id=${cat}&page=${page}&per_page=50`);
    if (!j?.data?.length) break;
    for (const h of j.data) ids.add(h.id);
    if (j.data.length < 50) break;
  }
  console.log(`category ${cat}: total ids ${ids.size}`);
}

const list = [...ids];
const out = [];
let cursor = 0;
async function worker() {
  while (cursor < list.length && out.length < TARGET * 2) {
    const id = list[cursor++];
    const h = await getJson(`${BASE}/hadeeths/one/?language=ar&id=${id}`);
    if (!h?.hadeeth) continue;
    const text = String(h.hadeeth).replace(/\s+/g, " ").trim();
    const grade = String(h.grade || "").trim();
    if (!/صحيح/.test(grade) || /ضعيف/.test(grade)) continue;
    if (text.length < 40 || text.length > MAX_CHARS) continue;
    out.push({
      id: h.id,
      text,
      attribution: String(h.attribution || "").trim(),
      grade,
      source: `https://hadeethenc.com/ar/browse/hadith/${h.id}`
    });
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

// إزالة التكرار + ترتيب ثابت
const seen = new Set();
const uniq = out.filter((h) => {
  const k = h.text.slice(0, 60);
  if (seen.has(k)) return false;
  seen.add(k);
  return true;
}).slice(0, TARGET);

fs.writeFileSync(new URL("./hadith-data.json", import.meta.url), JSON.stringify(uniq, null, 1));
console.log(`\n✅ تم حفظ ${uniq.length} حديث صحيح في hadith-data.json`);


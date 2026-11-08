// build-reciters.mjs - يولّد reciters-data.json من API موقع mp3quran.net الرسمي.
// كل قارئ بيتسجل بسيرفره الحقيقي وقائمة السور المتاحة فعلاً عنده (surah_list)،
// فمفيش اسم شيخ بيتربط بصوت شيخ تاني ولا سورة ناقصة بتتبث.
//   node yaqeen-live/build-reciters.mjs
import fs from "node:fs";

const API = "https://mp3quran.net/api/v3/reciters?language=ar";

// [id داخلي, id القارئ في mp3quran, (اختياري) اسم عرض]
const WANTED = [
  ["hassan_saleh", 286],
  ["minshawi", 112],
  ["abdulbasit", null, /عبد\s*الباسط/],
  ["husary", 118],
  ["yasser_dossari", 92],
  ["maher_muaiqly", 102],
  ["mishary_afasy", 123],
  ["saad_ghamdi", 30],
  ["fares_abbad", 81],
  ["ahmed_ajmy", 5],
  ["abdulrahman_sudais", 54],
  ["saud_shuraim", 31],
  ["ali_hudhaifi", 74],
  ["abdullah_basfar", 60],
  ["nasser_qatami", 86],
  ["abubakr_shatri", 4],
  ["ahmed_naina", 9],
  ["mahmoud_banna", 121],
  ["mohamed_tablawi", 106],
  ["abdullah_juhani", 62],
  ["khalid_jalil", 20],
  ["mohamed_muhaisni", 108],
  ["nasser_asfour", 248],
  ["nasser_majed", 251]
];

const res = await fetch(API);
if (!res.ok) throw new Error("mp3quran API " + res.status);
const { reciters } = await res.json();

const out = [];
for (const [id, apiId, rx] of WANTED) {
  const r = reciters.find((x) => (apiId ? x.id === apiId : rx.test(x.name)));
  if (!r) { console.warn("غير موجود:", id); continue; }
  // رواية حفص عن عاصم فقط، ونختار الأكمل (أكثر سور)، وبعدها المرتل
  const hafs = r.moshaf.filter((m) => /حفص/.test(m.name) && Number(m.surah_total) > 0);
  hafs.sort((a, b) => b.surah_total - a.surah_total || (/مرتل/.test(b.name) ? 1 : 0) - (/مرتل/.test(a.name) ? 1 : 0) || a.id - b.id);
  const m = hafs[0];
  if (!m) { console.warn("لا يوجد حفص:", id); continue; }
  const surahs = String(m.surah_list).split(",").map(Number).filter((n) => n >= 1 && n <= 114);
  out.push({
    id,
    name: `الشيخ ${r.name.replace(/^(الشيخ|شيخ)\s+/, "")}`,
    server: m.server.replace(/\/+$/, ""),
    type: "mp3quran",
    safe: true,
    riwaya: m.name,
    surahs
  });
  console.log(`${id.padEnd(20)} ${r.name} | ${m.name} | ${surahs.length} سورة`);
}

fs.writeFileSync(new URL("./reciters-data.json", import.meta.url), JSON.stringify(out, null, 1));
console.log(`\n✅ تم حفظ ${out.length} قارئ في reciters-data.json`);

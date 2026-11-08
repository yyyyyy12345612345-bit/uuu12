// verify-reciters.mjs - بيتأكد إن لينك كل سورة متاحة فعلاً عند كل قارئ (HEAD request)
//   node yaqeen-live/verify-reciters.mjs [--all]
import { RECITERS, surahUrl } from "./playlist.mjs";

const all = process.argv.includes("--all");
let bad = 0;
for (const r of RECITERS) {
  const list = all ? r.surahs : [r.surahs[0], r.surahs[r.surahs.length - 1]];
  for (const n of list) {
    const url = surahUrl(r.id, n);
    try {
      const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(20000) });
      const ok = res.ok;
      if (!ok) bad++;
      if (!ok || !all) console.log(`${ok ? "OK " : "BAD"} ${res.status} ${r.id} #${n} ${ok ? "" : url}`);
    } catch (e) {
      bad++;
      console.log(`ERR ${r.id} #${n} ${e.message} ${url}`);
    }
  }
}
console.log(bad ? `\n${bad} رابط مش شغال` : "\nكل الروابط تمام");
process.exit(bad ? 1 : 0);

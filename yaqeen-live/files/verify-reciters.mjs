// node scripts/verify-reciters.mjs  → بيتأكد إن روابط كل القراء شغالة (أول وآخر سورة)
import { RECITERS, surahUrl } from "../playlist.mjs";

let bad = 0;
for (const r of RECITERS) {
  for (const n of [1, 114]) {
    const url = surahUrl(r.id, n);
    try {
      const res = await fetch(url, { headers: { Range: "bytes=0-0" }, signal: AbortSignal.timeout(15000) });
      const ok = res.status === 200 || res.status === 206;
      if (!ok) bad++;
      console.log(`${ok ? "✅" : "❌"} ${res.status} ${r.id} #${n}  ${ok ? "" : url}`);
    } catch (e) {
      bad++;
      console.log(`❌ ERR ${r.id} #${n}  ${e.message}  ${url}`);
    }
  }
}
console.log(bad ? `\n${bad} رابط مش شغال، صلّحهم في playlist.mjs` : "\nكل الروابط تمام ✅");
process.exit(bad ? 1 : 0);

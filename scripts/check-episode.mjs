// Stops the render when an episode is broken or too similar to earlier ones.
// Usage: node scripts/check-episode.mjs ep01-sun [--force]   (--force: similarity problems become warnings)
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.join("public", "episodes");
const id = process.argv[2];
const force = process.argv.includes("--force");
const errors = [];
const similar = [];
const warnings = [];

const load = (ep) => JSON.parse(readFileSync(path.join(ROOT, ep, "video.json"), "utf8"));
if (!id || !existsSync(path.join(ROOT, id, "video.json"))) {
  console.error(`✗ public/episodes/${id}/video.json bulunamadı. Bölüm adını kontrol et.`);
  process.exit(1);
}
let ep;
try {
  ep = load(id);
} catch (e) {
  console.error(`✗ video.json okunamadı (yazım hatası): ${e.message}`);
  process.exit(1);
}
const isTest = (name) => name.startsWith("ep00") || name.endsWith("-pilot");

// ---------- 1) is the file complete? ----------
const ids = (ep.scenes ?? []).map((s) => s.id);
if (!ids.length) errors.push("Hiç sahne yok.");
for (const d of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) errors.push(`Sahne adı iki kez kullanılmış: ${d}`);
const shorts = ep.shorts ?? (ep.short ? [{ id: "a", ...ep.short }] : []);
const shortIds = shorts.map((s) => s.id);
if (new Set(shortIds).size !== shortIds.length) errors.push("İki Short aynı id'yi kullanıyor.");
for (const sh of shorts) {
  if (!/^[a-z0-9-]+$/.test(sh.id ?? "")) errors.push(`Short id'si yalnızca küçük harf, rakam ve tire içerebilir: "${sh.id}"`);
  if (!sh.scenes?.length) errors.push(`Short ${sh.id}: sahne listesi boş.`);
  for (const s of sh.scenes ?? []) if (!ids.includes(s)) errors.push(`Short ${sh.id}: "${s}" adlı sahne yok.`);
  if (new Set(sh.scenes).size !== sh.scenes?.length) errors.push(`Short ${sh.id}: aynı sahne iki kez yazılmış.`);
}
const catalog = [...readFileSync("src/three/bodies.ts", "utf8").matchAll(/^ {2}(\w+): \{ name:/gm)].map((m) => m[1]);
const TYPES = ["title", "image", "fact", "outro", "scene3d", "sky", "film", "clip"];
const FILM = ["starflight", "hill", "hillclose", "camp", "shore", "jet", "pull", "dive", "swallow", "limb", "infrared", "edge", "compare", "cloud", "resize", "point", "cluster", "hrd", "gauge", "sight", "galaxy", "cutaway", "eclipse", "profile"];
const SHOTS = ["ladder", "closeup", "orbit", "rings", "lineup", "crowd", "engulf", "fill"];
for (const s of ep.scenes ?? []) {
  if (!TYPES.includes(s.type)) errors.push(`${s.id}: bilinmeyen sahne türü "${s.type}"`);
  if (!(s.seconds > 0)) errors.push(`${s.id}: "seconds" eksik.`);
  if (s.useAssetOf && !ids.includes(s.useAssetOf)) errors.push(`${s.id}: useAssetOf "${s.useAssetOf}" yok.`);
  if (s.type === "film" && !FILM.includes(s.shot)) errors.push(`${s.id}: bilinmeyen film sahnesi "${s.shot}"`);
  if (s.type === "film" && ep.fps !== 24) errors.push(`${s.id}: film sahnesi olan bölümde "fps" 24 olmalı.`);
  if (s.type === "clip" && !s.query) errors.push(`${s.id}: "query" eksik.`);
  if (s.type === "scene3d") {
    if (!SHOTS.includes(s.shot)) errors.push(`${s.id}: bilinmeyen 3D çekim "${s.shot}"`);
    for (const b of [s.body, s.orbiter, ...(s.bodies ?? [])])
      if (typeof b === "string" && !catalog.includes(b.toLowerCase())) errors.push(`${s.id}: "${b}" gök cismi listede yok.`);
  }
  if (!isTest(id)) {
    if (!s.narration) errors.push(`${s.id}: İngilizce metin (narration) eksik.`);
    if (ep.format !== "short" && !s.narrationDe) errors.push(`${s.id}: Almanca metin (narrationDe) eksik.`);
  }
}
if (!isTest(id) && !existsSync(path.join(ROOT, id, "sources.md"))) errors.push("sources.md yok. Kaynaksız bölüm yayınlanmaz.");

// ---------- 2) variety inside the episode ----------
const sig = (s) => (s.type === "film" ? `film:${s.shot}${s.shot === "starflight" ? `-${s.from ?? 0}` : s.look ? `-${s.look}` : ""}` : s.type === "scene3d" ? `3d:${s.shot}${s.view ? `-${s.view}` : ""}` : s.graphic ? `fact-${s.graphic.kind}` : s.type === "clip" ? `clip:${s.query}` : s.type);
const subject = (s) =>
  [sig(s), s.body, s.orbiter, ...(s.bodies ?? []), s.query, s.nasaId]
    .filter(Boolean)
    .map((x) => (typeof x === "string" ? x : x.name).toLowerCase())
    .join("|");
(ep.scenes ?? []).forEach((s, i) => {
  const prev = ep.scenes[i - 1];
  if (!isTest(id) && prev && s.type === "scene3d" && sig(prev) === sig(s)) similar.push(`${prev.id} ve ${s.id} art arda aynı 3D çekim (${s.shot}).`);
});

// the same picture must not carry the whole video
if (!isTest(id) && ep.format !== "short") {
  const count = {};
  for (const s of ep.scenes) count[sig(s)] = (count[sig(s)] ?? 0) + 1;
  for (const [k, n] of Object.entries(count)) if (n / ep.scenes.length > 0.15) similar.push(`Görüntülerin %${Math.round((n / ep.scenes.length) * 100)}'i aynı türde (${k}). En fazla %15 olmalı.`);
}

// ---------- 3) compared with earlier episodes ----------
const lcs = (a, b) => {
  const m = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) m[i][j] = a[i - 1] === b[j - 1] ? m[i - 1][j - 1] + 1 : Math.max(m[i - 1][j], m[i][j - 1]);
  return m[a.length][b.length];
};
const grams = (e, n = 5) => {
  const w = e.scenes.map((s) => s.narration ?? "").join(" ").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean);
  return new Set(w.slice(0, Math.max(0, w.length - n + 1)).map((_, i) => w.slice(i, i + n).join(" ")));
};
const opening = (e) => subject(e.scenes.find((s) => s.type !== "title") ?? e.scenes[0]);
const openingKind = (e) => sig(e.scenes.find((s) => s.type !== "title") ?? e.scenes[0]);

if (!isTest(id) && !errors.length) {
  const others = readdirSync(ROOT)
    .filter((d) => d !== id && !isTest(d) && existsSync(path.join(ROOT, d, "video.json")))
    .map((d) => ({ d, e: load(d) }))
    .filter(({ e }) => (e.format ?? "long") === (ep.format ?? "long"))
    .filter(({ e }) => (e.episode ?? 0) < (ep.episode ?? Infinity))
    .sort((a, b) => (b.e.episode ?? 0) - (a.e.episode ?? 0));
  const mine = grams(ep);
  const seq = ep.scenes.map(sig);
  others.forEach(({ d, e }, i) => {
    if ((e.title ?? "").trim().toLowerCase() === (ep.title ?? "").trim().toLowerCase()) similar.push(`Başlık ${d} ile aynı.`);
    const theirs = grams(e);
    const shared = [...mine].filter((g) => theirs.has(g)).length / Math.max(1, mine.size);
    if (shared > 0.12) similar.push(`Metnin %${Math.round(shared * 100)}'i ${d} ile aynı cümleler.`);
    if (opening(e) === opening(ep)) similar.push(`Açılış görüntüsü ${d} ile aynı.`);
    if (i < 3) {
      if (openingKind(e) === openingKind(ep) && openingKind(ep).startsWith("3d")) similar.push(`Açılış çekimi (${openingKind(ep)}) son 3 bölümden ${d} ile aynı.`);
      const s2 = e.scenes.map(sig);
      const ratio = (2 * lcs(seq, s2)) / (seq.length + s2.length);
      if (ratio > 0.85) similar.push(`Sahne sırası ${d} ile %${Math.round(ratio * 100)} aynı.`);
    }
  });
}

// ---------- 3a) covers: few words that do not repeat the title ----------
if (!isTest(id)) for (const [c, title, what] of [[ep.cover, ep.title, "uzun video"], ...(ep.shorts ?? []).map((s) => [s.cover, s.title, `Short ${s.id}`])]) {
  const w = (c?.text ?? []).join(" ").toLowerCase().split(/\s+/).filter(Boolean);
  if (!w.length) warnings.push(`${what}: kapak yazısı yok (video.json → cover.text). Kapak yazısız üretilir.`);
  else if (w.length > 3) warnings.push(`${what}: kapak yazısı ${w.length} kelime, en çok 3 olsun.`);
  else if (w.some((x) => x.length > 4 && (title ?? "").toLowerCase().includes(x))) warnings.push(`${what}: kapak yazısı başlığı tekrar ediyor.`);
}

// ---------- 3b) the same composition again and again inside one episode ----------
const FLAGS = ["mode", "view", "look", "ball", "lap", "count", "limit", "halo", "collapse", "out", "drift", "figure"];
const comp = (s) => (s.type === "film" ? [s.shot, ...FLAGS.filter((k) => s[k] !== undefined).map((k) => (typeof s[k] === "string" ? s[k] : k)), s.items ? `x${s.items.length}` : ""].join("/") : null);
if (!isTest(id) && ep.scenes?.length) {
  const where = {};
  ep.scenes.forEach((s, i) => { const c = comp(s); if (c) (where[c] ??= []).push(i); });
  for (const [c, at] of Object.entries(where)) {
    if (at.length > 4) similar.push(`${c} çekimi bu bölümde ${at.length} kez var (en çok 4): ${at.map((i) => ids[i]).join(", ")}. Başka açı ya da film/info.py'den bilgi veren bir sahne seç.`);
    else if (at.length > 2) warnings.push(`${c} çekimi ${at.length} kez var: ${at.map((i) => ids[i]).join(", ")}`);
    at.forEach((i, k) => { if (k && i - at[k - 1] < 3) warnings.push(`${ids[at[k - 1]]} ve ${ids[i]} art arda aynı çekim (${c}).`); });
  }
}

// ---------- 4) length of the Shorts ----------
const timingFile = path.join(ROOT, id, "timing.json");
if (existsSync(timingFile)) {
  const t = JSON.parse(readFileSync(timingFile, "utf8")).scenes;
  for (const s of ep.scenes) if (s.narration && !t[s.id]) errors.push(`${s.id}: ses dosyasında yok. Kaggle'ı güncel video.json ile yeniden çalıştır.`);
  for (const sh of shorts) {
    const sec = (sh.scenes ?? []).reduce((a, s) => a + (t[s]?.duration ?? 0), 0);
    if (sec > 180) errors.push(`Short ${sh.id} ${Math.round(sec)} sn. YouTube Shorts sınırı 180 sn.`);
    else if (sec > 90) warnings.push(`Short ${sh.id} ${Math.round(sec)} sn; hedef 45–90 sn.`);
  }
} else if (process.argv.includes("--before-voice") || isTest(id)) console.log("(ses henüz yok: yalnızca metin ve sahneler denetlendi)");
else if (!isTest(id)) errors.push("timing.json yok. Önce Kaggle'da sesi üret ve dosyaları bu klasöre yükle.");

for (const w of warnings) console.log(`! ${w}`);
for (const s of similar) console.log(`${force ? "!" : "✗"} TEKRAR: ${s}`);
for (const e of errors) console.log(`✗ HATA: ${e}`);
if (errors.length || (similar.length && !force)) {
  console.log(`\nRender durduruldu: ${errors.length} hata, ${similar.length} tekrar. Bu listeyi Claude'a gönder.`);
  process.exit(1);
}
console.log(`✓ ${id}: kontrol tamam (${ids.length} sahne, ${shorts.length || (ep.format === "short" ? 1 : 0)} Short).`);

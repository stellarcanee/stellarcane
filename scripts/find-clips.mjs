// Finds real footage for every "clip" scene by itself: NASA first (free of copyright), then a stock archive with a free licence: Pixabay or Pexels.
// The key is in the GitHub secret PEXELS_API_KEY, whichever of the two it belongs to; its form shows which archive to ask.
// If nothing fits, it falls back to a NASA photo. Every choice is written to credits-clips.md so it can be checked.
// Usage: node scripts/find-clips.mjs ep02-pilot
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";

const dir = path.join("public", "episodes", process.argv[2]);
const ep = JSON.parse(await readFile(path.join(dir, "video.json"), "utf8"));
const file = path.join(dir, "assets.json");
const assets = existsSync(file) ? JSON.parse(await readFile(file, "utf8")) : {};
const SECRET = (process.env.PIXABAY_API_KEY || process.env.PEXELS_API_KEY || "").trim();
const PIXABAY = /^\d+-[0-9a-f]+$/i.test(SECRET) ? SECRET : ""; // Pixabay keys look like 12345678-0a1b2c...
const KEY = PIXABAY ? "" : SECRET;
const NASA = "https://images-api.nasa.gov";
const BLOCK = /astronaut|portrait|crew|people|logo|insignia|interview|briefing|press conference|launch|podcast|trailer|what'?s up|this week|report|skywatching|sounds? (from|of)|sonif|anniversary|webinar|lecture|copyright|©|courtesy of/i;
const DRAWN = /annotated|label(l)?ed|diagram|chart|\bmap\b|inset|infographic|comparison|locator|side.by.side/i;
const notes = [];
const used = new Set();
const get = async (url, headers = {}) => {
  const r = await fetch(url, { headers: { "User-Agent": "stellarcane", ...headers } });
  if (!r.ok) throw new Error(`${r.status} ${url.replace(/key=[^&]+/, "key=***")}`);
  return r.json();
};
const words = (t) => new Set(t.toLowerCase().split(/\W+/).filter((w) => w.length > 2));
const score = (q, t) => { const a = words(q), b = words(t); return [...a].filter((w) => b.has(w)).length / a.size; };
/** "a b c | d e" -> [a b c, d e, a b, a, d]: NASA only answers when every word matches, so shorter versions follow. */
const versions = (q) => {
  const all = q.split("|").map((x) => x.trim().split(/\s+/));
  const out = all.map((w) => w.join(" "));
  for (let n = 3; n >= 2; n--) for (const w of all) if (w.length > n) out.push(w.slice(0, n).join(" "));
  return [...new Set(out)];
};
const nasaItems = async (q, media) => {
  for (const v of versions(q)) {
    const r = await get(`${NASA}/search?q=${encodeURIComponent(v)}&media_type=${media}&page_size=60`);
    if (r.collection.items.length) return { v, items: r.collection.items };
  }
  return { v: q, items: [] };
};
/** Average brightness (0-255) of a picture on the web, to match the dark look of the episode. */
const luma = (url) => {
  const o = execFileSync("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-i", url, "-vf", "scale=32:18,format=gray", "-frames:v", "1", "-f", "rawvideo", "-"]);
  return o.reduce((a, b) => a + b, 0) / Math.max(1, o.length);
};
const save = async (url, name) => {
  const r = await fetch(encodeURI(decodeURI(url.replace(/^http:/, "https:"))));
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  await writeFile(path.join(dir, name), Buffer.from(await r.arrayBuffer()));
};
const probe = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim());
/** Cuts the needed seconds, skipping the title card at the start, and removes the sound. */
const cut = (src, out, need, grade = "") => {
  const len = probe(src);
  if (len < need) throw new Error(`too short: ${len.toFixed(1)} s`);
  const from = Math.min(len - need, len > need + 8 ? len * 0.3 : 0);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(from), "-i", src, "-t", String(need), "-an", "-r", String(ep.fps), "-vf", `scale='min(1920,iw)':-2${grade}`, "-c:v", "libx264", "-crf", "16", "-g", "12", "-pix_fmt", "yuv420p", out]);
};

const text = (d) => `${d.title} ${d.description ?? ""} ${(d.keywords ?? []).join(" ")}`;
const fromNasaVideo = async (s, need) => {
  const { v, items } = s.clipId && !/^pixabay-/.test(s.clipId) ? { v: "", items: (await get(`${NASA}/search?nasa_id=${encodeURIComponent(s.clipId)}`)).collection.items } : await nasaItems(s.query, "video");
  const list = items
    .map((i) => i.data[0])
    .filter((d) => (s.clipId && !/^pixabay-/.test(s.clipId)) || (!BLOCK.test(text(d)) && !used.has(d.nasa_id)))
    .map((d) => ({ d, k: s.clipId ? 1 : score(v, text(d)) + score(v, d.title) }))
    .sort((a, b) => b.k - a.k);
  for (const { d } of list.slice(0, 5)) {
    try {
      const m = await get(`${NASA}/asset/${encodeURIComponent(d.nasa_id)}`);
      const h = m.collection.items.map((i) => i.href);
      const url = ["~large.mp4", "~medium.mp4", "~orig.mp4", ".mp4"].map((e) => h.find((x) => x.endsWith(e))).find(Boolean);
      if (!url) continue;
      await save(url, `tmp-${s.id}.mp4`);
      cut(path.join(dir, `tmp-${s.id}.mp4`), path.join(dir, `clip-${s.id}.mp4`), need);
      return { file: `clip-${s.id}.mp4`, video: true, title: d.title, nasaId: d.nasa_id, credit: `Footage: NASA${d.center ? ` / ${d.center}` : ""}`, real: "NASA FOOTAGE", link: `https://images.nasa.gov/details/${d.nasa_id}` };
    } catch (e) {
      console.warn(`! ${s.id}: ${d.nasa_id}: ${e.message}`);
    } finally {
      await rm(path.join(dir, `tmp-${s.id}.mp4`), { force: true });
    }
  }
};
/** Both archives in one shape: { id, duration, thumb, file, user, link, words }. */
const askPexels = async (q) => {
  const r = await get(`https://api.pexels.com/v1/videos/search?query=${encodeURIComponent(q)}&per_page=30&orientation=landscape&size=large`, { Authorization: KEY });
  return (r.videos ?? []).map((v) => ({
    id: `pexels-${v.id}`, duration: v.duration, thumb: v.image, user: `${v.user.name} / Pexels`, link: v.url, words: v.url,
    file: v.video_files.filter((x) => x.file_type === "video/mp4" && x.width >= 1920 && x.width <= 2600).sort((x, y) => x.width - y.width)[0]?.link,
  }));
};
const askPixabay = async (q, id) => {
  const r = await get(`https://pixabay.com/api/videos/?key=${PIXABAY}&${id ? `id=${id}` : `q=${encodeURIComponent(q.slice(0, 100))}&video_type=film&safesearch=true&min_width=1920&per_page=40`}`);
  await new Promise((ok) => setTimeout(ok, 700)); // stays below 100 questions a minute
  return (r.hits ?? [])
    .filter((v) => !v.isAiGenerated && !/\bai[ -]?generated|midjourney|generative/i.test(`${v.tags} ${v.pageURL}`))
    .map((v) => {
      const f = [v.videos?.medium, v.videos?.large, v.videos?.small].find((x) => x?.url && x.width >= 1920);
      return { id: `pixabay-${v.id}`, duration: v.duration, thumb: v.videos?.tiny?.thumbnail || v.videos?.small?.thumbnail || f?.thumbnail, user: `${v.user} / Pixabay`, link: v.pageURL, words: `${v.tags} ${v.pageURL}`, file: f?.url };
    });
};
const fromStock = async (s, need) => {
  if (!SECRET) return;
  const fixed = /^pixabay-(\d+)$/.exec(s.clipId ?? "")?.[1]; // "clipId": "pixabay-123" = this very clip, already looked at
  const wanted = s.query.split("|").map((x) => x.trim());
  const fits = (v) => Math.max(...wanted.map((w) => score(w, v.words))); // share of the wanted words among the clip's own keywords
  for (const q of fixed && PIXABAY ? ["", ...versions(s.query)] : versions(s.query)) {
    const list = (await (PIXABAY ? askPixabay(q, q ? "" : fixed) : askPexels(q)))
      .filter((v) => v.file && v.duration >= need && !used.has(v.id) && (!q || (fits(v) >= 0.5 && !(s.avoid && new RegExp(s.avoid, "i").test(v.words)))))
      .slice(0, 12);
    // the first results fit the words best; among them a dark picture suits the film look ("tone": "any" switches this off)
    const rank = list.map((v, i) => {
      let l = 90;
      if (s.tone !== "any" && v.thumb) try { l = luma(v.thumb); } catch { /* keep the default */ }
      return { v, k: i * 3 - 100 * fits(v) + (s.tone === "any" ? 0 : 0.4 * Math.max(0, l - 70)) };
    }).sort((x, y) => x.k - y.k).slice((s.pick ?? 1) - 1);
    for (const { v } of rank.slice(0, 4)) {
      try {
        await save(v.file, `tmp-${s.id}.mp4`);
        cut(path.join(dir, `tmp-${s.id}.mp4`), path.join(dir, `clip-${s.id}.mp4`), need, s.tone === "any" ? "" : ",eq=contrast=1.10:brightness=-0.03:saturation=0.90");
        used.add(v.id);
        return { file: `clip-${s.id}.mp4`, video: true, title: q, nasaId: v.id, credit: `Video: ${v.user}`, real: "STOCK FOOTAGE", link: v.link };
      } catch (e) {
        console.warn(`! ${s.id}: ${v.id}: ${e.message.replaceAll(SECRET, "***")}`);
      } finally {
        await rm(path.join(dir, `tmp-${s.id}.mp4`), { force: true });
      }
    }
  }
};
/** A picture chosen by hand: "photo": { "nasaId" } or { "url", "credit", "real", "link", "title" }. */
const fromPhoto = async (s) => {
  if (!s.photo?.url) return;
  await save(s.photo.url, `tmp-${s.id}.jpg`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(dir, `tmp-${s.id}.jpg`), "-vf", "scale='min(3000,iw)':-2", "-q:v", "2", path.join(dir, `img-${s.id}.jpg`)]);
  await rm(path.join(dir, `tmp-${s.id}.jpg`), { force: true });
  const { url, ...rest } = s.photo;
  return { file: `img-${s.id}.jpg`, nasaId: "photo", ...rest, link: s.photo.link ?? url };
};
const fromNasaPhoto = async (s) => {
  let d;
  if (s.photo?.nasaId) d = (await get(`${NASA}/search?nasa_id=${encodeURIComponent(s.photo.nasaId)}`)).collection.items[0]?.data[0];
  if (!d) {
    const { v, items } = await nasaItems(s.fallback ?? s.query, "image");
    d = items
      .map((i) => i.data[0])
      .filter((x) => !BLOCK.test(text(x)) && !DRAWN.test(text(x)) && !used.has(x.nasa_id) && !/artist'?s? (concept|impression|rendering)|illustration/i.test(text(x)))
      .map((x, i) => ({ x, k: 2 * score(v, x.title) + score(v, text(x)) - i * 0.02 }))
      .sort((a, b) => b.k - a.k)[0]?.x;
  }
  if (!d) return;
  used.add(d.nasa_id);
  const m = await get(`${NASA}/asset/${encodeURIComponent(d.nasa_id)}`);
  const h = m.collection.items.map((i) => i.href);
  const url = ["~large.jpg", "~orig.jpg", "~medium.jpg"].map((e) => h.find((x) => x.endsWith(e))).find(Boolean);
  if (!url) return;
  await save(url, `img-${s.id}.jpg`);
  return { file: `img-${s.id}.jpg`, title: d.title, nasaId: d.nasa_id, credit: `Image: NASA${d.center ? ` / ${d.center}` : ""}`, real: "REAL IMAGE · NASA", link: `https://images.nasa.gov/details/${d.nasa_id}` };
};

if (!SECRET && ep.scenes.some((s) => s.source === "pexels")) {
  console.error("✗ Bu bölüm arşiv görüntüsü istiyor ama anahtar bulunamadı (PEXELS_API_KEY adıyla, Pixabay ya da Pexels anahtarı). GitHub'da Settings → Secrets and variables → Actions → New repository secret ile ekle.");
  process.exit(1);
}
await mkdir(dir, { recursive: true });
const timing = existsSync(path.join(dir, "timing.json")) ? JSON.parse(await readFile(path.join(dir, "timing.json"), "utf8")).scenes : {};
let missing = 0;
for (const s of ep.scenes.filter((s) => s.type === "clip")) {
  const need = (timing[s.id]?.duration ?? s.seconds) + 0.8;
  const order = s.photo ? [fromPhoto, fromNasaPhoto] : s.source === "pexels" ? [fromStock, fromNasaVideo, fromNasaPhoto] : [fromNasaVideo, fromStock, fromNasaPhoto];
  let hit;
  for (const f of order) {
    try { hit = await f(s, need); } catch (e) { console.warn(`! ${s.id}: ${e.message}`); }
    if (hit) break;
  }
  if (!hit) { missing += 1; console.warn(`! ${s.id}: "${s.query}" için görüntü bulunamadı`); continue; }
  const { link, ...entry } = hit;
  assets[s.id] = entry;
  notes.push(`- ${s.id}: ${hit.title}. ${hit.credit} — ${link}`);
  console.log(`✓ ${s.id}: ${hit.video ? "video" : "fotoğraf"} ${hit.nasaId} (${hit.title})`);
}
await writeFile(file, JSON.stringify(assets, null, 2));
if (notes.length) await writeFile(path.join(dir, "credits-clips.md"), `${notes.join("\n")}\n`);
const stock = ep.scenes.filter((x) => x.source === "pexels");
if (stock.length && !stock.some((x) => /^(pexels|pixabay)-/.test(assets[x.id]?.nasaId ?? ""))) {
  console.error("✗ Arşivden hiç video gelmedi. Anahtar yanlış kopyalanmış olabilir: GitHub'daki PEXELS_API_KEY değerini kontrol et.");
  process.exit(1);
}
if (missing) console.log(`! ${missing} sahnede gerçek görüntü yok; yıldızlı arka plan kullanılacak.`);

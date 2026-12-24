// Finds real footage for every "clip" scene by itself: NASA first (free of copyright), then Pexels (free licence, needs PEXELS_API_KEY).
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
const KEY = process.env.PEXELS_API_KEY;
const NASA = "https://images-api.nasa.gov";
const BLOCK = /astronaut|portrait|crew|people|logo|insignia|interview|briefing|press conference|launch|podcast|trailer|copyright|©|courtesy of/i;
const notes = [];
const get = async (url, headers = {}) => {
  const r = await fetch(url, { headers: { "User-Agent": "stellarcane", ...headers } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
};
const words = (t) => new Set(t.toLowerCase().split(/\W+/).filter((w) => w.length > 2));
const score = (q, t) => { const a = words(q), b = words(t); return [...a].filter((w) => b.has(w)).length / a.size; };
const save = async (url, name) => {
  const r = await fetch(encodeURI(decodeURI(url.replace(/^http:/, "https:"))));
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  await writeFile(path.join(dir, name), Buffer.from(await r.arrayBuffer()));
};
const probe = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim());
/** Cuts the needed seconds, skipping the title card at the start, and removes the sound. */
const cut = (src, out, need) => {
  const len = probe(src);
  if (len < need) throw new Error(`too short: ${len.toFixed(1)} s`);
  const from = Math.min(len - need, len > need + 8 ? len * 0.3 : 0);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(from), "-i", src, "-t", String(need), "-an", "-r", String(ep.fps), "-vf", "scale='min(1920,iw)':-2", "-c:v", "libx264", "-crf", "16", "-g", "12", "-pix_fmt", "yuv420p", out]);
};

const fromNasaVideo = async (s, need) => {
  const r = s.clipId ? await get(`${NASA}/search?nasa_id=${encodeURIComponent(s.clipId)}`) : await get(`${NASA}/search?q=${encodeURIComponent(s.query)}&media_type=video&page_size=60`);
  const list = r.collection.items
    .map((i) => i.data[0])
    .filter((d) => s.clipId || !BLOCK.test(`${d.title} ${d.description ?? ""} ${(d.keywords ?? []).join(" ")}`))
    .map((d) => ({ d, k: score(s.query, `${d.title} ${d.description ?? ""} ${(d.keywords ?? []).join(" ")}`) }))
    .filter((x) => s.clipId || x.k >= 0.5)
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
const fromPexels = async (s, need) => {
  if (!KEY) return void console.warn(`! ${s.id}: PEXELS_API_KEY yok, Pexels atlandı`);
  const r = await get(`https://api.pexels.com/v1/videos/search?query=${encodeURIComponent(s.query)}&per_page=30&orientation=landscape&size=large`, { Authorization: KEY });
  for (const v of (r.videos ?? []).filter((v) => v.duration >= need).slice(0, 4)) {
    const f = v.video_files.filter((x) => x.file_type === "video/mp4" && x.width >= 1920).sort((a, b) => a.width - b.width)[0];
    if (!f) continue;
    try {
      await save(f.link, `tmp-${s.id}.mp4`);
      cut(path.join(dir, `tmp-${s.id}.mp4`), path.join(dir, `clip-${s.id}.mp4`), need);
      return { file: `clip-${s.id}.mp4`, video: true, title: s.query, nasaId: `pexels-${v.id}`, credit: `Video: ${v.user.name} / Pexels`, real: "REAL FOOTAGE", link: v.url };
    } catch (e) {
      console.warn(`! ${s.id}: pexels ${v.id}: ${e.message}`);
    } finally {
      await rm(path.join(dir, `tmp-${s.id}.mp4`), { force: true });
    }
  }
};
const fromNasaPhoto = async (s) => {
  const q = s.fallback ?? s.query;
  const r = await get(`${NASA}/search?q=${encodeURIComponent(q)}&media_type=image&page_size=60`);
  const d = r.collection.items.map((i) => i.data[0]).find((d) => !BLOCK.test(`${d.title} ${d.description ?? ""}`) && !/artist'?s? (concept|impression|rendering)/i.test(`${d.title} ${d.description ?? ""}`));
  if (!d) return;
  const m = await get(`${NASA}/asset/${encodeURIComponent(d.nasa_id)}`);
  const h = m.collection.items.map((i) => i.href);
  const url = ["~large.jpg", "~orig.jpg", "~medium.jpg"].map((e) => h.find((x) => x.endsWith(e))).find(Boolean);
  if (!url) return;
  await save(url, `img-${s.id}.jpg`);
  return { file: `img-${s.id}.jpg`, title: d.title, nasaId: d.nasa_id, credit: `Image: NASA${d.center ? ` / ${d.center}` : ""}`, real: "REAL IMAGE · NASA", link: `https://images.nasa.gov/details/${d.nasa_id}` };
};

await mkdir(dir, { recursive: true });
const timing = existsSync(path.join(dir, "timing.json")) ? JSON.parse(await readFile(path.join(dir, "timing.json"), "utf8")).scenes : {};
let missing = 0;
for (const s of ep.scenes.filter((s) => s.type === "clip")) {
  const need = (timing[s.id]?.duration ?? s.seconds) + 0.8;
  const order = s.source === "pexels" ? [fromPexels, fromNasaVideo, fromNasaPhoto] : [fromNasaVideo, fromPexels, fromNasaPhoto];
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
if (missing) console.log(`! ${missing} sahnede gerçek görüntü yok; yıldızlı arka plan kullanılacak.`);

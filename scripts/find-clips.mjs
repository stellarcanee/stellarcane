// Finds real footage for every "clip" scene by itself: NASA first (free of copyright), then a stock archive with a free licence: Pixabay or Pexels.
// The key is in the GitHub secret PEXELS_API_KEY, whichever of the two it belongs to; its form shows which archive to ask.
// If nothing fits, it falls back to a NASA photo. Every choice is written to credits-clips.md so it can be checked.
// Usage: node scripts/find-clips.mjs ep02-pilot
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync, spawn } from "node:child_process";
import readline from "node:readline";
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
const again = async (f) => { for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i === 3) throw e; await new Promise((ok) => setTimeout(ok, 4000 * i)); } };
const save = async (url, name) => {
  await again(async () => {
    const r = await fetch(encodeURI(decodeURI(url.replace(/^http:/, "https:"))));
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    await writeFile(path.join(dir, name), Buffer.from(await r.arrayBuffer()));
  });
};
const probe = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim());
/** Cuts the needed seconds, skipping the title card at the start, and removes the sound. */
const cut = (src, out, need, grade = "", fixed = false) => {
  const len = probe(src);
  if (fixed && len < need) {
    const slow = Math.min(1.6, need / len + 0.02); // slower, and if that is not enough also backwards
    const f = `scale='min(1920,iw)':-2${grade},setpts=${slow}*PTS,fps=${ep.fps}`;
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", src, "-t", String(need), "-an", ...(slow * len >= need ? ["-vf", f] : ["-filter_complex", `[0:v]${f},split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1`]), "-c:v", "libx264", "-crf", "16", "-g", "12", "-pix_fmt", "yuv420p", out]);
    return;
  }
  if (len < need) throw new Error(`too short: ${len.toFixed(1)} s`);
  const from = Math.min(len - need, len > need + 8 ? len * 0.3 : 0);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(from), "-i", src, "-t", String(need), "-an", "-r", String(ep.fps), "-vf", `scale='min(1920,iw)':-2${grade}`, "-c:v", "libx264", "-crf", "16", "-g", "12", "-pix_fmt", "yuv420p", out]);
};

/** The eye: scripts/match-clips.py looks at the pictures. It is started only if an episode still has something to search. */
const GOOD = 0.24;
let eye;
const look = async (s, images) => {
  if (!images.length) return [];
  if (!eye) {
    const py = process.env.PYTHON ?? "python3";
    try { execFileSync(py, ["-c", "import open_clip"], { stdio: "ignore" }); } catch {
      try { execFileSync(py, ["-m", "pip", "install", "-q", "torch", "torchvision", "--index-url", "https://download.pytorch.org/whl/cpu"], { stdio: "inherit" }); } catch { /* the normal index has it as well */ }
      execFileSync(py, ["-m", "pip", "install", "-q", "open_clip_torch"], { stdio: "inherit" });
    }
    const { PEXELS_API_KEY, PIXABAY_API_KEY, ...env } = process.env; // the key stays here
    const p = spawn(py, [new URL("./match-clips.py", import.meta.url).pathname], { stdio: ["pipe", "pipe", "inherit"], env });
    eye = { p, lines: readline.createInterface({ input: p.stdout })[Symbol.asyncIterator]() };
    if ((await eye.lines.next()).value !== "ready") throw new Error("match-clips.py did not start");
  }
  eye.p.stdin.write(`${JSON.stringify({ text: s.show ?? s.query.split("|")[0].trim(), not: s.not ?? [], images })}\n`);
  const a = await eye.lines.next();
  if (a.done) throw new Error("match-clips.py stopped");
  return JSON.parse(a.value);
};
/** Pictures of the candidates, scored; the best first, only those that really show the sentence. */
const choose = async (s, list, thumb) => {
  const tmp = [];
  for (const [i, v] of list.entries()) {
    const n = path.join(dir, `eye-${s.id}-${i}.jpg`);
    try { execFileSync("ffmpeg", ["-nostdin", "-y", "-loglevel", "error", "-i", thumb(v), "-vf", "scale=480:-2", "-frames:v", "1", n], { timeout: 30000, stdio: "ignore" }); } catch { /* no picture = score 0 */ }
    tmp.push(n);
  }
  const k = await look(s, tmp);
  const out = list.map((v, i) => {
    let l = 90;
    if (s.tone !== "any" && k[i] >= GOOD) try { l = luma(tmp[i]); } catch { /* keep */ }
    return { v, k: k[i], rank: k[i] - (s.tone === "any" ? 0 : 0.0002 * Math.max(0, l - 70)) };
  });
  for (const n of tmp) await rm(n, { force: true });
  console.log(`  ${s.id}: ${list.length} aday, en iyi uyum ${Math.max(0, ...k).toFixed(2)}`);
  return out.filter((x) => x.k >= GOOD).sort((a, b) => b.rank - a.rank);
};
/** The middle of the finished clip must show the sentence too. */
const checked = async (s, file) => {
  const n = path.join(dir, `eye-${s.id}.jpg`);
  execFileSync("ffmpeg", ["-nostdin", "-y", "-loglevel", "error", "-ss", String(probe(file) / 2), "-i", file, "-vf", "scale=480:-2", "-frames:v", "1", n]);
  const [k] = await look(s, [n]);
  await rm(n, { force: true });
  if (k < GOOD - 0.02) throw new Error(`the clip does not show it (${k})`);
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
      if (!s.clipId) await checked(s, path.join(dir, `clip-${s.id}.mp4`));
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
      return { id: `pixabay-${v.id}`, duration: v.duration, thumb: v.videos?.tiny?.thumbnail || v.videos?.small?.thumbnail || f?.thumbnail, user: `${v.user} / Pixabay`, link: v.pageURL, words: `${v.tags} ${v.pageURL}`, file: f?.url, small: v.videos?.tiny?.url || v.videos?.small?.url };
    });
};
const fromStock = async (s, need) => {
  if (!SECRET) return;
  const fixed = /^pixabay-(\d+)$/.exec(s.clipId ?? "")?.[1]; // "clipId": "pixabay-123" = this very clip, already looked at
  const take = async (v, title) => {
    const grade = s.tone === "any" ? "" : ",eq=contrast=1.10:brightness=-0.03:saturation=0.90";
    try {
      await save(v.file, `tmp-${s.id}.mp4`);
      cut(path.join(dir, `tmp-${s.id}.mp4`), path.join(dir, `clip-${s.id}.mp4`), need, grade, Boolean(fixed));
      if (!fixed) await checked(s, path.join(dir, `clip-${s.id}.mp4`));
      used.add(v.id);
      return { file: `clip-${s.id}.mp4`, video: true, title, nasaId: v.id, credit: `Video: ${v.user}`, real: "STOCK FOOTAGE", link: v.link };
    } catch (e) {
      console.warn(`! ${s.id}: ${v.id}: ${e.message.replaceAll(SECRET, "***")}`);
    } finally {
      await rm(path.join(dir, `tmp-${s.id}.mp4`), { force: true });
    }
  };
  if (fixed) {
    if (!PIXABAY) return void console.warn(`! ${s.id}: sabit video için Pixabay anahtarı gerekir`);
    const v = (await askPixabay("", fixed)).find((x) => x.file);
    return v && take(v, s.query.split("|")[0].trim());
  }
  const bad = s.avoid && new RegExp(s.avoid, "i"), seen = new Map();
  for (const q of versions(s.query)) {
    for (const v of await (PIXABAY ? askPixabay(q) : askPexels(q))) if (v.file && v.duration >= need && !used.has(v.id) && !bad?.test(v.words)) seen.set(v.id, v);
    if (seen.size >= 40) break;
  }
  const best = (await choose(s, [...seen.values()].slice(0, 40), (v) => v.thumb || v.small)).slice((s.pick ?? 1) - 1);
  for (const { v } of best.slice(0, 4)) { const hit = await take(v, s.query.split("|")[0].trim()); if (hit) return hit; }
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
  if (s.photo?.nasaId) { d = (await get(`${NASA}/search?nasa_id=${encodeURIComponent(s.photo.nasaId)}`)).collection.items[0]?.data[0]; if (!d) return; }
  if (!d) {
    const { v, items } = await nasaItems(s.fallback ?? s.query, "image");
    const list = items
      .map((i) => ({ ...i.data[0], preview: i.links?.find((l) => l.rel === "preview")?.href }))
      .filter((x) => x.preview && !BLOCK.test(text(x)) && !DRAWN.test(text(x)) && !used.has(x.nasa_id) && !/artist'?s? (concept|impression|rendering)|illustration/i.test(text(x)))
      .map((x, i) => ({ x, k: 2 * score(v, x.title) + score(v, text(x)) - i * 0.02 }))
      .sort((a, b) => b.k - a.k).slice(0, 24).map((y) => y.x);
    d = (await choose(s, list, (x) => encodeURI(decodeURI(x.preview.replace(/^http:/, "https:")))))[0]?.v;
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
const missing = [];
for (const s of ep.scenes.filter((s) => s.type === "clip")) {
  const need = (timing[s.id]?.duration ?? s.seconds) + 0.8;
  const order = s.photo ? [s.photo.url ? fromPhoto : fromNasaPhoto] : /^pixabay-/.test(s.clipId ?? "") ? [fromStock] : s.clipId ? [fromNasaVideo] : s.source === "pexels" ? [fromStock, fromNasaVideo, fromNasaPhoto] : [fromNasaVideo, fromStock, fromNasaPhoto];
  let hit;
  for (const f of order) {
    try { hit = await f(s, need); } catch (e) { console.warn(`! ${s.id}: ${e.message}`); }
    if (hit) break;
  }
  if (!hit) { missing.push(s.id); console.warn(`! ${s.id}: "${s.query}" için görüntü bulunamadı`); continue; }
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
eye?.p.kill();
if (missing.length) {
  console.error(`✗ Uygun görüntü bulunamayan sahneler: ${missing.join(", ")}. Yanlış görüntü koymak yerine durdum. Bu satırın ekran görüntüsünü Claude'a gönder.`);
  process.exit(1);
}
process.exit(0);

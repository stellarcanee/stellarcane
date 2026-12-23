// One picture of every scene, plus the NASA photos, before the long render starts.
// Usage: node scripts/preview.mjs ep01-sun [--browser=/path/to/chrome]   → out/resimler/index.html
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ensureBrowser, openBrowser, renderStill, selectComposition } from "@remotion/renderer";

const id = process.argv[2];
const browserExecutable = process.argv.find((a) => a.startsWith("--browser="))?.slice(10) ?? null;
const dir = path.join("public", "episodes", id);
const ep = JSON.parse(readFileSync(path.join(dir, "video.json"), "utf8"));
const timing = existsSync(path.join(dir, "timing.json")) ? JSON.parse(readFileSync(path.join(dir, "timing.json"), "utf8")).scenes : {};
const assets = existsSync(path.join(dir, "assets.json")) ? JSON.parse(readFileSync(path.join(dir, "assets.json"), "utf8")) : {};
const byId = Object.fromEntries(ep.scenes.map((s) => [s.id, s]));
const len = (s) => timing[s.id]?.duration ?? s.seconds;
const out = path.join("out", "resimler");
rmSync(out, { recursive: true, force: true });
for (const d of ["uzun", "short", "nasa"]) mkdirSync(path.join(out, d), { recursive: true });

if (!process.env.CI || !existsSync("build")) {
  rmSync("build", { recursive: true, force: true });
  execFileSync("npx", ["remotion", "bundle", "--out-dir=build", "--log=error"], { stdio: "inherit" });
}
const serveUrl = path.resolve("build");
const chromiumOptions = { gl: "swangle" };
const started = Date.now();

const jobs = [];
const add = (comp, folder, scenes, inputProps, prefix) => {
  let t = 0;
  scenes.forEach((s, i) => {
    const file = `${folder}/${prefix}${String(i + 1).padStart(2, "0")}-${s.id}.jpg`;
    jobs.push({ comp, inputProps, frame: Math.floor((t + len(s) * 0.62) * ep.fps), file, scene: s, at: t, prefix });
    t += len(s);
  });
};
const shorts = ep.shorts ?? (ep.short ? [{ id: "a", ...ep.short }] : ep.format === "short" ? [{ id: "a", scenes: ep.scenes.map((s) => s.id) }] : []);
if (ep.format !== "short") add("Long", "uzun", ep.scenes, { episode: id }, "");
for (const sh of shorts) add("Short", "short", sh.scenes.map((x) => byId[x]), { episode: id, short: sh.id }, `${sh.id}-`);

if (!browserExecutable) await ensureBrowser({ logLevel: "error" });
const comps = new Map();
const problems = [];
let next = 0;
const worker = async () => {
  const puppeteerInstance = await openBrowser("chrome", { browserExecutable, chromiumOptions });
  while (next < jobs.length) {
    const j = jobs[next++];
    const key = `${j.comp}${j.inputProps.short ?? ""}`;
    try {
      if (!comps.has(key)) comps.set(key, await selectComposition({ serveUrl, id: j.comp, inputProps: j.inputProps, puppeteerInstance, chromiumOptions, browserExecutable, logLevel: "error" }));
      const composition = comps.get(key);
      await renderStill({
        serveUrl, composition, inputProps: j.inputProps, frame: Math.min(j.frame, composition.durationInFrames - 1), output: path.join(out, j.file),
        imageFormat: "jpeg", jpegQuality: 82, scale: j.comp === "Long" ? 0.5 : 0.4, puppeteerInstance, chromiumOptions, browserExecutable, logLevel: "error",
      });
    } catch (e) {
      problems.push(`${j.file}: ${e.message.split("\n")[0]}`);
    }
  }
  await puppeteerInstance.close({ silent: true });
};
await Promise.all(Array.from({ length: 2 }, worker));

for (const f of readdirSync(dir).filter((f) => /^img-.*\.jpe?g$/i.test(f))) copyFileSync(path.join(dir, f), path.join(out, "nasa", f));

const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const card = (j) => `<a class="${j.comp === "Long" ? "l" : "s"}" href="${j.file}"><img loading="lazy" src="${j.file}"><b>${esc(j.scene.id)} · ${clock(j.at)}</b><span>${esc(j.scene.narrationTr ?? j.scene.narration)}</span></a>`;
const nasa = Object.entries(assets).map(([k, a]) => `<a class="l" href="nasa/${esc(a.file)}"><img loading="lazy" src="nasa/${esc(a.file)}"><b>${esc(k)} · ${esc(a.nasaId)}</b><span>${esc(a.title)}<br>${esc(a.credit)}</span></a>`);
const missing = ep.scenes.filter((s) => (s.query || s.nasaId) && !assets[s.id]).map((s) => s.id);
const note = [...problems.map((p) => `Çizilemedi: ${p}`), ...missing.map((m) => `NASA fotoğrafı bulunamadı: ${m}`)];
writeFileSync(
  path.join(out, "index.html"),
  `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(id)} sahneler</title>
<style>body{margin:0;padding:20px;background:#070a16;color:#fff;font:15px/1.4 system-ui,sans-serif}h1{font-size:24px}h2{margin:32px 0 10px;color:#ffd36b;font-size:19px}
.g{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(270px,1fr))}.v{grid-template-columns:repeat(auto-fill,minmax(160px,1fr))}
a{color:inherit;text-decoration:none;background:#11162b;border-radius:10px;overflow:hidden;display:block}img{width:100%;display:block}b,span{display:block;padding:8px 10px 0}span{padding-bottom:12px;color:#b8c2e6;font-size:13px}
.w{background:#4a1620;padding:12px 16px;border-radius:10px}</style>
<h1>${esc(ep.title)}</h1>${note.length ? `<p class="w">${note.map(esc).join("<br>")}</p>` : ""}
${ep.format === "short" ? "" : `<h2>Uzun video, ${ep.scenes.length} sahne</h2><div class="g">${jobs.filter((j) => j.comp === "Long").map(card).join("")}</div>`}
${shorts.map((sh) => `<h2>Short ${esc(sh.id)}: ${esc(sh.title)}</h2><div class="g v">${jobs.filter((j) => j.comp === "Short" && j.inputProps.short === sh.id).map(card).join("")}</div>`).join("")}
<h2>NASA fotoğrafları, ${nasa.length} tane</h2><div class="g">${nasa.join("")}</div></html>`,
);
for (const n of note) console.log(`! ${n}`);
console.log(`✓ ${jobs.length - problems.length}/${jobs.length} sahne resmi, ${nasa.length} NASA fotoğrafı (${((Date.now() - started) / 60000).toFixed(1)} dk)`);
if (problems.length) process.exit(1);
process.exit(0);

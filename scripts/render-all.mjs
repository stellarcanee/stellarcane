// Renders everything one episode needs: the long video and all its Shorts.
// Usage: node scripts/render-all.mjs ep01-sun [--browser=/path/to/chrome]
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const id = process.argv[2];
const browser = process.argv.find((a) => a.startsWith("--browser="))?.slice(10);
const dir = path.join("public", "episodes", id);
const ep = JSON.parse(readFileSync(path.join(dir, "video.json"), "utf8"));
const isShort = ep.format === "short";
const shorts = ep.shorts ?? (ep.short ? [{ id: "a", ...ep.short }] : isShort ? [{ id: "a" }] : []);

const remotion = (...args) =>
  execFileSync("npx", ["remotion", ...args, ...(browser ? [`--browser-executable=${browser}`] : [])], { stdio: "inherit" });

mkdirSync("out", { recursive: true });
if (!process.env.CI || !existsSync("build")) {
  rmSync("build", { recursive: true, force: true });
  execFileSync("npx", ["remotion", "bundle", "--out-dir=build"], { stdio: "inherit" }); // bundle once, render many
}

const render = (comp, name, props) => {
  const started = Date.now();
  writeFileSync("props.json", JSON.stringify(props));
  remotion("render", "build", comp, `out/${name}.mp4`, "--props=props.json", "--log=error");
  if (existsSync(path.join(dir, "music.json"))) {
    // voice and music were mixed with headroom: bring the finished video to YouTube's loudness (picture is not touched)
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", `out/${name}.mp4`, "-c:v", "copy", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", `out/tmp-${name}.mp4`]);
    renameSync(`out/tmp-${name}.mp4`, `out/${name}.mp4`);
  }
  console.log(`✓ ${name}.mp4 (${((Date.now() - started) / 60000).toFixed(1)} dk)`);
};

for (const s of shorts) render("Short", isShort ? `${id}-short` : `${id}-short-${s.id}`, { episode: id, short: s.id });
if (!isShort) render("Long", `${id}-long`, { episode: id });
if (existsSync(path.join(dir, "credits.md"))) copyFileSync(path.join(dir, "credits.md"), `out/${id}-credits.md`);
if (existsSync(path.join(dir, "credits-clips.md"))) copyFileSync(path.join(dir, "credits-clips.md"), `out/${id}-credits-clips.md`);

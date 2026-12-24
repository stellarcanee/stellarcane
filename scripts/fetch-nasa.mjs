// Downloads one NASA image per scene that has a `query` (or `nasaId`) in video.json.
// Usage: node scripts/fetch-nasa.mjs ep00-test
// Writes: public/episodes/<ep>/img-<scene>.jpg, assets.json, credits.md
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const API = "https://images-api.nasa.gov";
const episode = process.argv[2] ?? "ep00-test";
const dir = path.join("public", "episodes", episode);
const config = JSON.parse(await readFile(path.join(dir, "video.json"), "utf8"));

// Skip results that are likely to show identifiable people, logos or third-party copyright.
const BLOCK = /astronaut|portrait|crew|people|logo|insignia|meatball|copyright|©|courtesy of|artist'?s? (concept|impression|rendering)/i;

const getJson = async (url) => {
  const res = await fetch(url, { headers: { "User-Agent": "stellarcane-asset-fetcher" } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
};

const pickItem = async (scene) => {
  if (scene.nasaId) {
    const r = await getJson(`${API}/search?nasa_id=${encodeURIComponent(scene.nasaId)}`);
    if (r.collection.items[0]) return r.collection.items[0];
    console.warn(`! ${scene.id}: ${scene.nasaId} not found, searching instead`);
    if (!scene.query) return undefined;
  }
  const r = await getJson(`${API}/search?q=${encodeURIComponent(scene.query)}&media_type=image&page_size=40`);
  return r.collection.items.find((it) => {
    const d = it.data?.[0] ?? {};
    const text = `${d.title ?? ""} ${d.description ?? ""} ${(d.keywords ?? []).join(" ")}`;
    return !BLOCK.test(text);
  });
};

const bestFile = async (nasaId) => {
  const m = await getJson(`${API}/asset/${encodeURIComponent(nasaId)}`);
  const hrefs = m.collection.items.map((i) => i.href).filter((h) => /\.jpe?g$/i.test(h));
  return hrefs.find((h) => /~large\.jpe?g$/i.test(h)) ?? hrefs.find((h) => /~medium\.jpe?g$/i.test(h)) ?? hrefs.find((h) => /~orig\.jpe?g$/i.test(h)) ?? hrefs[0];
};

await mkdir(dir, { recursive: true });
const assets = {};
const credits = [];

for (const scene of config.scenes) {
  if (scene.type === "clip" || (!scene.query && !scene.nasaId)) continue;
  try {
    const item = await pickItem(scene);
    if (!item) {
      console.warn(`! ${scene.id}: no usable result for "${scene.query}"`);
      continue;
    }
    const d = item.data[0];
    const url = await bestFile(d.nasa_id);
    const res = await fetch(url.replace(/^http:/, "https:"));
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const file = `img-${scene.id}.jpg`;
    await writeFile(path.join(dir, file), Buffer.from(await res.arrayBuffer()));
    const by = d.secondary_creator || d.photographer || d.center || "";
    assets[scene.id] = { file, title: d.title, nasaId: d.nasa_id, credit: `Image: NASA${by ? ` / ${by}` : ""}` };
    credits.push(`- ${d.title} — https://images.nasa.gov/details/${d.nasa_id}`);
    console.log(`✓ ${scene.id}: ${d.nasa_id} (${d.title})`);
  } catch (err) {
    console.warn(`! ${scene.id}: ${err.message}`);
  }
}

await writeFile(path.join(dir, "assets.json"), JSON.stringify(assets, null, 2));
await writeFile(
  path.join(dir, "credits.md"),
  `Images: NASA Image and Video Library (images.nasa.gov). NASA does not endorse this channel.\n\n${credits.join("\n")}\n`,
);
console.log(`\n${Object.keys(assets).length} images saved to ${dir}`);

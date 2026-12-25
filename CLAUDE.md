# Stellarcane – rules for Claude Code

Channel: Stellarcane, English, space and science explainers for curious adults. Faceless: 3D scenes (Three.js) + real NASA imagery + motion graphics + the owner's cloned voice.

## One episode = one folder
`public/episodes/<id>/video.json` is the single source of truth. Scene types: `title`, `image` (needs `query` or `nasaId`), `fact` (`value`, `label`, optional `query`), `outro` (`text`, `next`), `scene3d` (`shot`: `ladder` with `bodies` small→big · `closeup` with `body` · `orbit` with `body`, `orbiter`, `distance`, `turns` · `rings` with `body`, `showRing`, `limit` · `lineup` with `bodies` · `crowd` with `groups`, `highlight`, `reveal`, `turns` · `engulf` with `body`, `from` · `fill` with `body`, `count`, `dot`, `dotColor`; `closeup` takes `view`: front/limb/side/surface/approach and `flip`). Scene type `sky` (`target`) shows the night sky. `fact` may have an animated `graphic` (see src/types.ts). Bodies come from `src/three/bodies.ts` (true radii in Earth radii, NASA textures in `public/textures/`) or inline `{name, radius, star, color}`. Any scene may have `card: {title, text, kind}`; kind is `CONFIRMED · NASA`, `ESTIMATE · Author Year` or `ILLUSTRATION`. The top-right tag (REAL IMAGE / 3D ANIMATION · TRUE SCALE / NOT TO SCALE) is automatic; set `toScale: false` when sizes or distances are not real. Every scene has `narration` and fallback `seconds`. Top-level `pronounce` maps a written word to how the voice should say it (captions keep the written form), e.g. `{"Stellarcane": "Stellar cane"}`. Every scene also has `narrationDe` (German, similar length, numbers written out); `pronounceDe` is optional. `shorts: [{id, title, scenes}]` lists 2–3 Shorts; scene order is free. `"format": "short"` marks a stand-alone Short episode (no long video, no German).

Generated files in the same folder: `assets.json`, `img-*.jpg`, `credits.md` (scripts/fetch-nasa.mjs); `narration.mp3`, `timing.json`, `captions.json`, `heard.json` (Kaggle notebook).

## Writing rules
- Every number and claim must be checkable against NASA, ESA or a peer-reviewed source. Put the sources in `public/episodes/<id>/sources.md`. No sources, no episode.
- Round honestly ("about 109", "nearly a thousand"). Never invent quotes or events.
- Every episode adds a point of view or comparison the owner chose; never reuse a script template with only the nouns swapped.
- Structure: hook question (≤5 s) → what we see → 3–5 scale facts → twist → bridge to next episode.
- Shorts: each must work alone, hook first, 45–90 s.

## Image rules (NASA Media Usage Guidelines)
- No NASA logos/insignia, no identifiable people, nothing that implies NASA endorses the channel.
- Skip images marked copyrighted or "courtesy of" a third party.
- Paste `credits.md` into the YouTube description.

## Commands
- `node scripts/check-episode.mjs <id>` – completeness and repetition check (runs before every render)
- `node scripts/render-all.mjs <id>` – long video + all Shorts
- `npm run studio` – preview
- `node scripts/fetch-nasa.mjs <id>` – images
- `npx remotion render Long out/<id>-long.mp4 --props='{"episode":"<id>"}'` (same with `Short`)

## 3D rules
- Animate only with `useCurrentFrame()`, never `useFrame()` (renders must be deterministic).
- GitHub runners have no GPU: `remotion.config.ts` sets `swangle`. A 1-minute vertical 3D scene renders in roughly 10 minutes.
- Do not open two episodes in a row with the same shot; never use the same shot twice in a row in a long video.
- New shots go in `src/three/Scene3D.tsx` (add to `SHOTS`) and must be documented here and in the channel handbook.

## Production line ("Bölüm hattı")
One issue per episode, title `Bölüm: <id>`. Opening it draws the scene pictures and posts them. Owner comments: `onay` (voice on Kaggle, then render) · `ses s031 s073` (read these scenes again, then render) · `video` · `resim`. `scripts/kaggle_ses.py` reads only what is missing or changed. `scripts/bekci.py` repeats failed parts (3 attempts) and waits for Kaggle GPU time.
- The owner approves the Turkish text in chat before an episode is pushed, and looks at the pictures before `onay`.
- Without the issue: Actions → Bölüm hattı → Run workflow with `komut` = `kontrol` (key check) or `dene` (voice test, nothing is saved).
- Never put the voice sample or any key into this public repository.

## Scene direction
Read `.claude/skills/stellarcane-yonetmen/SKILL.md` before planning scenes. Explaining scenes (`hrd`, `gauge`, `sight`, `galaxy`, `cutaway`, `eclipse`, `profile`) live in `film/info.py`; `shore` takes `view`. Words on screen are timed with `said("word")`. `scripts/tekrar.py` reports look-alike scenes on the episode card.

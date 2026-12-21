# Stellarcane – rules for Claude Code

Channel: Stellarcane, English, space and science explainers for curious adults. Faceless: NASA imagery + motion graphics + the owner's cloned voice.

## One episode = one folder
`public/episodes/<id>/video.json` is the single source of truth. Scene types: `title`, `image` (needs `query` or `nasaId`), `fact` (`value`, `label`, optional `query`), `outro` (`text`, `next`). Every scene has `narration` and fallback `seconds`. `short.scenes` must be contiguous scene ids (the Short is cut from them).

Generated files in the same folder: `assets.json`, `img-*.jpg`, `credits.md` (scripts/fetch-nasa.mjs); `narration.wav`, `timing.json`, `captions.json` (Kaggle notebook).

## Writing rules
- Every number and claim must be checkable against NASA, ESA or a peer-reviewed source. Put the sources in `public/episodes/<id>/sources.md`. No sources, no episode.
- Round honestly ("about 109", "nearly a thousand"). Never invent quotes or events.
- Every episode adds a point of view or comparison the owner chose; never reuse a script template with only the nouns swapped.
- Structure: hook question (≤5 s) → what we see → 3–5 scale facts → twist → bridge to next episode.
- Shorts: the first 3–4 scenes must work alone; mark them in `short.scenes`.

## Image rules (NASA Media Usage Guidelines)
- No NASA logos/insignia, no identifiable people, nothing that implies NASA endorses the channel.
- Skip images marked copyrighted or "courtesy of" a third party.
- Paste `credits.md` into the YouTube description.

## Commands
- `npm run studio` – preview
- `node scripts/fetch-nasa.mjs <id>` – images
- `npx remotion render Long out/<id>-long.mp4 --props='{"episode":"<id>"}'` (same with `Short`)

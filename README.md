# Stellarcane – video factory (test kit)

| Test | Where | File |
| --- | --- | --- |
| 1. Voice clone + captions | Kaggle (free GPU) | `kaggle/stellarcane_voice.ipynb` |
| 2. NASA images | GitHub Actions → "Test 2 - NASA images" | `scripts/fetch-nasa.mjs` |
| 3. Render long video + Short | GitHub Actions → "Test 3 - Render video + Short" | `src/`, `.github/workflows/render.yml` |
| 4. End-to-end | Upload the 3 files from Test 1 to `public/episodes/ep00-test/`, rerun Test 3, upload to YouTube as Unlisted | – |

Episode config: `public/episodes/ep00-test/video.json`. Rules for Claude Code: `CLAUDE.md`.

Images: NASA Image and Video Library (images.nasa.gov). NASA does not endorse this channel.

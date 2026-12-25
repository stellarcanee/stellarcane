"""Covers for the long video (1280x720) and every Short (1080x1920): python scripts/kapak.py <episode>  → out/kapak/
video.json: "cover": {"scene": "s001", "text": ["WE WERE", "WRONG"], "at": 0.55, "crop": [x, y, width], "pos": "tl"} and the same inside each Short.
Everything may be missing: then the strongest picture is taken and it stays without words."""
import glob, json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont
EP = sys.argv[1]; D = os.environ.get("KAPAK_KAYNAK") or f"public/episodes/{EP}"; OUT = "out/kapak"; os.makedirs(OUT, exist_ok=True)
V = json.load(open(f"public/episodes/{EP}/video.json", encoding="utf-8")); FONT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../film/fonts/inter800.ttf")
def picture(sid, tall, at):
    """Clean picture of a scene, without captions or labels of the video."""
    for f in (f"{D}/film/{sid}-{'tall' if tall else 'wide'}.mp4", f"{D}/clip-{sid}.mp4", f"{D}/film/{sid}-{'wide' if tall else 'tall'}.mp4"):
        if not os.path.exists(f): continue
        n = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], capture_output=True, text=True).stdout or 0)
        for t in (n * at, 0):
            r = subprocess.run(["ffmpeg", "-loglevel", "error", "-ss", f"{t:.3f}", "-i", f, "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"], capture_output=True).stdout
            if r:
                import io; return Image.open(io.BytesIO(r)).convert("RGB")
    for f in sorted(glob.glob(f"{D}/*{sid}*.jpg") + glob.glob(f"{D}/*{sid}*.png")): return Image.open(f).convert("RGB")
def fit(im, w, h, crop=None):
    W, H = im.size
    if crop: x, y, k = crop; cw = W * k; ch = cw * h / w; return im.crop((int(x * W), int(y * H), int(min(W, x * W + cw)), int(min(H, y * H + ch)))).resize((w, h), Image.LANCZOS)
    s = max(w / W, h / H); im = im.resize((round(W * s), round(H * s)), Image.LANCZOS); x, y = (im.width - w) // 2, (im.height - h) // 2; return im.crop((x, y, x + w, y + h))
def strength(im): a = np.asarray(im.resize((160, 160)).convert("RGB"), np.float32); return a.std() + .4 * (a.max(2) - a.min(2)).mean()
def cover(c, ids, w, h, name):
    tall = h > w; c = c or {}; im = picture(c["scene"], tall, c.get("at", .6)) if c.get("scene") else None
    if im is None:
        best = [(strength(p), i, p) for i in ids if (p := picture(i, tall, .6))]
        if not best: return print(f"! {name}: kapak için resim yok")
        _, sid, im = max(best, key=lambda q: q[0]); print(f"  {name}: kare kendiliğinden seçildi ({sid})")
    im = ImageEnhance.Contrast(ImageEnhance.Color(fit(im, w, h, c.get("crop"))).enhance(1.12)).enhance(1.07); lines = [t.upper() for t in c.get("text") or []]
    if lines:
        room = w * (.86 if tall else .50); probe = ImageFont.truetype(FONT, 100); size = [min(h * (.13 if tall else .21), 100 * room / probe.getlength(t)) for t in lines]
        if max(size) > 1.35 * min(size): size = [min(s, 1.35 * min(size)) for s in size]
        fonts = [ImageFont.truetype(FONT, int(s)) for s in size]; hs = [s * 1.02 for s in size]; tw, th = max(f.getlength(t) for f, t in zip(fonts, lines)), sum(hs); m = w * (.07 if tall else .04)
        spots = {"tl": (m, m), "bl": (m, h - th - m), "tr": (w - tw - m, m), "br": (w - tw - m, h - th - m)} if not tall else {"t": ((w - tw) / 2, h * .14), "b": ((w - tw) / 2, h * .64)}
        g = np.asarray(im.convert("L"), np.float32); calm = lambda p: (q := g[int(p[1]):int(p[1] + th), int(p[0]):int(p[0] + tw)]).mean() + 1.5 * q.std()
        x, y = spots.get(c.get("pos")) or min(spots.values(), key=calm); at = []
        for f, t, z in zip(fonts, lines, hs): at.append((x + ((tw - f.getlength(t)) / 2 if tall else 0), y - z * .12)); y += z
        sh = Image.new("L", im.size, 0); d = ImageDraw.Draw(sh)
        for f, t, p in zip(fonts, lines, at): d.text(p, t, font=f, fill=255, stroke_width=int(f.size * .12))
        im.paste((0, 0, 0), (0, 0), sh.filter(ImageFilter.GaussianBlur(w * .014))); d = ImageDraw.Draw(im)
        for i, (f, t, p) in enumerate(zip(fonts, lines, at)): d.text(p, t, font=f, fill="#ffd34d" if i == len(lines) - 1 else "#ffffff", stroke_width=max(2, int(f.size * .035)), stroke_fill="#120604")
    im.save(f"{OUT}/{name}.jpg", quality=92, subsampling=0); print("✓ kapak:", name, os.path.getsize(f"{OUT}/{name}.jpg") // 1000, "KB")
allids = [s["id"] for s in V["scenes"]]
if V.get("format") != "short": cover(V.get("cover"), allids, 1280, 720, f"{EP}-kapak-uzun")
else: cover(V.get("cover"), allids, 1080, 1920, f"{EP}-kapak-short")
for s in V.get("shorts") or []: cover(s.get("cover"), s["scenes"], 1080, 1920, f"{EP}-kapak-short-{s['id']}")

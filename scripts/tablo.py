"""Contact sheets of the scene pictures for the episode card: python scripts/tablo.py <picture folder> <output folder>"""
import glob, os, sys
from PIL import Image, ImageDraw, ImageFont
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
font = ImageFont.load_default(20)
for name, cols, w, h, per in (("uzun", 4, 400, 225, 20), ("short", 6, 260, 462, 12)):
    fs = sorted(glob.glob(f"{src}/{name}/*.jpg"))
    for p in range(0, len(fs), per):
        part = fs[p:p + per]; im = Image.new("RGB", (cols * w, -(-len(part) // cols) * (h + 28)), "#111"); d = ImageDraw.Draw(im)
        for i, f in enumerate(part):
            x, y = i % cols * w, i // cols * (h + 28); im.paste(Image.open(f).convert("RGB").resize((w, h)), (x, y + 28)); d.text((x + 6, y + 2), os.path.basename(f)[:-4], fill="#fff", font=font)
        im.save(f"{out}/{name}-{p // per + 1:02d}.jpg", quality=82)
print(len(os.listdir(out)), "tablo")

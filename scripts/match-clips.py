"""Looks at pictures and says how well each one shows a sentence (OpenCLIP, MIT licence, github.com/mlfoundations/open_clip).
One JSON line in: {"text": "a lighthouse at night", "not": ["a city street"], "images": ["a.jpg", ...]}; one JSON line out: [score, ...].
0.24 and more = the picture shows it; a picture that shows a "not" text better gets 0."""
import hashlib, json, os, sys, urllib.request

URL = "https://github.com/mlfoundations/open_clip/releases/download/v0.2-weights/vit_b_32-quickgelu-laion400m_e32-46683a32.pt"
FILE = os.environ.get("CLIP_MODEL") or os.path.expanduser("~/.cache/stellarcane-clip.pt")
if not os.path.exists(FILE):
    os.makedirs(os.path.dirname(FILE), exist_ok=True)
    urllib.request.urlretrieve(URL, FILE + ".part")
    os.replace(FILE + ".part", FILE)
h = hashlib.sha256()
with open(FILE, "rb") as f:
    for b in iter(lambda: f.read(1 << 20), b""):
        h.update(b)
if not h.hexdigest().startswith("46683a32"):  # the publisher writes the checksum into the file name
    sys.exit("model file is damaged")

import open_clip, torch
from PIL import Image

NAME = "ViT-B-32-quickgelu"
model, _, prep = open_clip.create_model_and_transforms(NAME, pretrained=FILE, weights_only=False)
model.eval()
tok = open_clip.get_tokenizer(NAME)
norm = lambda x: x / x.norm(dim=-1, keepdim=True)
print("ready", flush=True)
for line in sys.stdin:
    q = json.loads(line)
    out, pics, at = [0.0] * len(q["images"]), [], []
    for i, p in enumerate(q["images"]):
        try:
            pics.append(prep(Image.open(p).convert("RGB"))); at.append(i)
        except Exception:
            pass
    if pics:
        with torch.no_grad():
            s = norm(model.encode_image(torch.stack(pics))) @ norm(model.encode_text(tok(["a photo of " + t for t in [q["text"], *q.get("not", [])]]))).T
        for i, r in zip(at, s.tolist()):
            out[i] = 0.0 if len(r) > 1 and max(r[1:]) > r[0] else round(r[0], 4)
    print(json.dumps(out), flush=True)

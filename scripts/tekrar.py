"""Finds scenes that look alike (OpenCLIP, MIT): python scripts/tekrar.py <episode> <picture folder>  → short report for the episode card"""
import glob, hashlib, json, os, re, sys, urllib.request, warnings
warnings.filterwarnings("ignore")
import open_clip, torch
from PIL import Image
EP, SRC = sys.argv[1:3]; LIMIT = 0.93
URL = "https://github.com/mlfoundations/open_clip/releases/download/v0.2-weights/vit_b_32-quickgelu-laion400m_e32-46683a32.pt"; F = os.environ.get("CLIP_MODEL") or "/tmp/clip.pt"
if not os.path.exists(F): urllib.request.urlretrieve(URL, F)
assert hashlib.sha256(open(F, "rb").read()).hexdigest().startswith("46683a32"), "model file is damaged"
S = {s["id"]: s for s in json.load(open(f"public/episodes/{EP}/video.json", encoding="utf-8"))["scenes"]}
pics = {}
for f in sorted(glob.glob(f"{SRC}/*.jpg")):
    m = re.search(r"(s\d{3})", os.path.basename(f))
    if m and m[1] in S: pics.setdefault(m[1], []).append(f)
ids = sorted(pics); model, _, prep = open_clip.create_model_and_transforms("ViT-B-32-quickgelu", pretrained=F, weights_only=False); model.eval()
with torch.no_grad(): v = torch.stack([model.encode_image(torch.stack([prep(Image.open(p).convert("RGB")) for p in pics[i]])).mean(0) for i in ids])
v = v / v.norm(dim=-1, keepdim=True); M = v @ v.T; seen, groups = set(), []
for a in range(len(ids)):
    if a in seen: continue
    g = [b for b in range(a, len(ids)) if b not in seen and M[a, b] > LIMIT]
    if len(g) > 1: groups.append([ids[b] for b in g]); seen |= set(g)
groups.sort(key=len, reverse=True); extra = sum(len(g) - 1 for g in groups); share = round(100 * extra / max(1, len(ids)))
print(f"🔁 **Tekrar kontrolü:** {len(ids)} sahneden {extra} tanesi önceki bir sahneye çok benziyor (%{share}). " + ("Sorun yok." if share <= 12 and all(len(g) < 4 for g in groups) else "⚠️ Fazla. Onaylamadan önce bu listeyi Claude'a gönder."))
for g in groups[:12]: print("- " + ", ".join(f"{i} ({S[i].get('shot') or S[i]['type']})" for i in g))

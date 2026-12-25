"""YouTube subtitle files from the caption times: python scripts/altyazi.py <episode>  → out/<episode>-ingilizce.srt, -almanca.srt"""
import json, os, re, sys
EP = sys.argv[1]; D = f"public/episodes/{EP}"; os.makedirs("out", exist_ok=True)
def ts(t): ms = round(t * 1000); return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"
size = lambda ws: len(" ".join(w["text"] for w in ws))
starts = sorted(s["start"] for s in json.load(open(f"{D}/timing.json"))["scenes"].values()) if os.path.exists(f"{D}/timing.json") else []
for name, out in (("captions", "ingilizce"), ("captions-de", "almanca")):
    if not os.path.exists(f"{D}/{name}.json"): continue
    words = json.load(open(f"{D}/{name}.json", encoding="utf-8")); scene = lambda w: sum(s <= w["start"] + .01 for s in starts)
    cues, sent = [], []
    for i, w in enumerate(words):
        sent.append(w)
        if i + 1 < len(words) and not re.search(r"[.!?…]$", w["text"]) and scene(words[i + 1]) == scene(w): continue
        n = max(-(-size(sent) // 84), int(-(-(sent[-1]["end"] - sent[0]["start"]) // 6)), 1); target, cur = size(sent) / n, []
        for x in sent:
            if cur and n > 1 and size(cur) + len(x["text"]) / 2 >= target: cues.append(cur); cur = []; n -= 1
            cur.append(x)
        cues.append(cur); sent = []
    lines = []
    for i, c in enumerate(cues):
        end = max(c[-1]["end"], c[0]["start"] + .8)
        if i + 1 < len(cues): end = min(end, cues[i + 1][0]["start"])
        t = " ".join(x["text"] for x in c); sp = [m.start() for m in re.finditer(" ", t)]
        if len(t) > 42 and sp: k = min(sp, key=lambda p: abs(p - len(t) / 2)); t = t[:k] + "\n" + t[k + 1:]
        lines.append(f"{i + 1}\n{ts(c[0]['start'])} --> {ts(end)}\n{t}\n")
    open(f"out/{EP}-{out}.srt", "w", encoding="utf-8").write("\n".join(lines)); print(f"✓ {out}: {len(cues)} altyazı")

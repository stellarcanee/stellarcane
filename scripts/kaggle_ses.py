"""Runs the voice notebook on Kaggle and brings the sound into the episode folder.
python scripts/kaggle_ses.py <episode> [s031,s073]   missing or changed sentences are read; the listed scenes are read again in any case
python scripts/kaggle_ses.py <episode> --kontrol     only: is the key accepted, is the voice sample there?
python scripts/kaggle_ses.py <episode> --dene        full test run, result in out/deneme, the episode is not touched
Needs KAGGLE_API_TOKEN, KAGGLE_KULLANICI, optional SES_VERISI (slug of the private dataset with the voice sample)."""
import csv, glob, io, json, os, re, shutil, subprocess, sys, time, zipfile
EP, ARGS = sys.argv[1], sys.argv[2:]
USER, DATA = os.environ.get("KAGGLE_KULLANICI", "").strip().strip("/@").split("/")[-1], (os.environ.get("SES_VERISI") or "stellarcane-voice").strip()
WAIT, TEST = int(os.environ.get("BEKLE", 60)), "--dene" in ARGS
AGAIN = [i for a in ARGS if not a.startswith("--") for i in re.findall(r"s\d+", a)]
KERNEL = f"{USER}/stellarcane-ses{'-deneme' if TEST else ''}"
D, W = f"public/episodes/{EP}", "out/kaggle"
def dur(msg, log=""):
    """Stops and leaves the reason for the owner's comment."""
    os.makedirs("out", exist_ok=True); open("out/ses-hata.md", "w", encoding="utf-8").write(msg); sys.exit(f"✗ {msg}\n{log}")
if not os.environ.get("KAGGLE_API_TOKEN"): dur("GitHub'da `KAGGLE_API_TOKEN` adlı secret bulunamadı.")
if not USER: dur("GitHub'da `KAGGLE_KULLANICI` adlı variable bulunamadı.")
if os.environ.get("CI"): print(f"::add-mask::{USER}")   # the logs of this repository are public
class Again(Exception): pass
def kg(*a, tries=3):
    for i in range(tries):
        r = subprocess.run(["kaggle", *a], capture_output=True, text=True); t = r.stdout + r.stderr
        if r.returncode == 0: return t
        if i + 1 < tries: time.sleep(WAIT)
    dur(f"Kaggle bağlantısı hata verdi ({a[1]}). Anahtar ve kullanıcı adı aynı hesaba ait olmalı.", t.strip()[-800:])
def find_voice():
    """The voice sample must live in this account."""
    ref = "/".join(DATA.split("?")[0].rstrip("/").split("/")[-2:]) if "/" in DATA else f"{USER}/{DATA}"
    out = kg("datasets", "list", "--mine", "--csv")
    mine = [x["ref"] for x in csv.DictReader(io.StringIO(out[out.find("ref,"):]))] if "ref," in out else []
    if ref in mine: return ref
    near = [x for x in mine if re.search(r"stellarcane|voice|ses", x.split("/")[-1])]
    if len(near) == 1: return near[0]
    if len(mine) == 1: return mine[0]   # the notebook checks that it holds a voice recording
    if mine: dur(f"Kaggle hesabında {len(mine)} veri seti var ama ses örneği seçilemedi. Adresinin son kısmını GitHub'da `SES_VERISI` değişkenine yaz.")
    dur("Bu Kaggle hesabında ses örneği yok. Anahtar başka bir hesaptan alınmış olabilir.")
if "--kontrol" in ARGS:
    v = find_voice(); print(f"✓ Kaggle anahtarı çalışıyor, ses örneği bulundu: {v.split('/')[-1]}"); sys.exit()

scenes = [s for s in json.load(open(f"{D}/video.json", encoding="utf-8"))["scenes"] if s.get("narration")]
TEXT = {"en": "narration", **({"de": "narrationDe"} if all(s.get("narrationDe") for s in scenes) else {})}
FILES = {"timing.json", "narration.mp3", "captions.json", "heard.json"} | ({"narration-de.mp3", "captions-de.json"} if "de" in TEXT else set())
def changed(read):
    """Scenes whose sound does not belong to today's text, per language. None = there is no complete sound yet."""
    try:
        got = {f: read(f) for f in FILES}; said = {}
        slots = json.loads(got["timing.json"])["scenes"]
        for r in json.loads(got["heard.json"]): said.setdefault((r["scene"], r["lang"]), []).append(r["script"])
    except (OSError, KeyError, ValueError): return None
    flat = lambda t: " ".join(t.split())
    return {l: [s["id"] for s in scenes if s["id"] not in slots or flat(" ".join(said.get((s["id"], l), []))) != flat(s[k])] for l, k in TEXT.items()}
def fetch(run, quiet=False):
    """Downloads the finished sound of one run. True when it belongs to exactly this text."""
    out = f"{W}/cikti"; shutil.rmtree(out, ignore_errors=True)
    a = ["kernels", "output", run, "-p", out, "-o", r"--file-pattern=-github\.zip$", "--page-size", "200"]
    if quiet:
        if subprocess.run(["kaggle", *a], capture_output=True).returncode: return False
    else: kg(*a)
    z = glob.glob(f"{out}/**/{EP}-github.zip", recursive=True)
    if not z: return False
    with zipfile.ZipFile(z[0]) as f: got = {os.path.basename(n): f.read(n) for n in f.namelist() if os.path.basename(n) in FILES}
    c = changed(lambda n: got[n])
    if c is None or any(c.values()): return False
    to = "out/deneme" if TEST else D; os.makedirs(to, exist_ok=True)
    for n, x in got.items(): open(f"{to}/{n}", "wb").write(x)
    return True
def produce(redo):
    voice = find_voice(); done = 0
    nb = json.load(open("kaggle/stellarcane_voice.ipynb", encoding="utf-8"))
    for c in nb["cells"]:
        s = c["source"] if isinstance(c["source"], str) else "".join(c["source"])
        s, a = re.subn(r"(?m)^EPISODE\s*=.*$", f'EPISODE  = "{EP}"', s)
        s, b = re.subn(r"(?m)^(!rm -rf repo && git clone .*)$", lambda m: m[1] + f"\nimport json, os\n_r, _p = {redo!r}, f'repo/public/episodes/{{EPISODE}}/redo.json'\nif _r: json.dump(_r, open(_p, 'w'))\nelif os.path.exists(_p): os.remove(_p)", s)
        c["source"] = s; done += a + b
    assert done == 2, "Defterde EPISODE veya git clone satırı bulunamadı."
    json.dump(nb, open(f"{W}/ses.ipynb", "w", encoding="utf-8"), ensure_ascii=False)
    json.dump({"id": KERNEL, "title": KERNEL.split("/")[1], "code_file": "ses.ipynb", "language": "python", "kernel_type": "notebook", "is_private": "true", "enable_gpu": "true", "enable_internet": "true", "machine_shape": "NvidiaTeslaT4", "dataset_sources": [voice], "competition_sources": [], "kernel_sources": [], "model_sources": []}, open(f"{W}/kernel-metadata.json", "w"))
    out = kg("kernels", "push", "-p", W, "--accelerator", "NvidiaTeslaT4", "-t", "18000"); print(out.strip())
    if "not valid dataset" in out: dur("Kaggle ses örneğini deftere bağlayamadı.", out[-400:])
    m = re.search(r"version (\d+) successfully", out)
    if not m: raise Again("Kaggle defteri başlatmadı. Haftalık GPU süresi dolmuş ya da başka işler çalışıyor olabilir.")
    run = f"{KERNEL}/{m[1]}"; t0 = time.time(); last = ""
    while True:
        time.sleep(WAIT); st = kg("kernels", "status", run, tries=5); s = (re.search(r'status "(?:\w+\.)?(\w+)"', st) or [0, "?"])[1].upper()
        if s != last: print(f"{int(time.time() - t0) // 60} dk: {s}", flush=True); last = s
        if s == "COMPLETE": break
        if s in ("ERROR", "CANCEL_ACKNOWLEDGED", "CANCEL_REQUESTED"): raise Again("Kaggle defteri hata verdi (Kaggle → Your Work → stellarcane-ses).")
        if time.time() - t0 > 5 * 3600: dur("Kaggle 5 saatte bitmedi.")
    if not fetch(run): raise Again("Ses üretildi ama bu metne uymuyor ya da eksik.")

if __name__ == "__main__":
    shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
    c = None if TEST else changed(lambda n: open(f"{D}/{n}", "rb").read())
    if c is not None and AGAIN: c = {l: sorted({*v, *(i for i in AGAIN if any(s["id"] == i for s in scenes))}) for l, v in c.items()}
    if c is not None and not any(c.values()): print("✓ Ses zaten hazır ve metinle aynı, Kaggle'a gerek yok."); open("out/ses-notu.md", "w", encoding="utf-8").write(""); sys.exit()
    redo = c if c and max(map(len, c.values())) <= len(scenes) / 3 else None   # few changes: only these sentences
    print("Okunacak:", redo or "bütün bölüm", flush=True)
    if not TEST and not AGAIN and fetch(KERNEL, quiet=True): print("Son çalıştırmada üretilen hazır ses kullanıldı.")
    else:
        for i in range(3):
            try: produce(redo); break
            except Again as e:
                print(f"! {i + 1}. deneme: {e}", flush=True)
                if i == 2: dur(str(e))
                time.sleep(WAIT * 5)
    low = [r for r in json.load(open(f"{'out/deneme' if TEST else D}/heard.json", encoding="utf-8")) if r["score"] < .95]
    with open("out/ses-notu.md", "w", encoding="utf-8") as f:
        if low: f.write(f"⚠️ {len(low)} cümlede telaffuz şüpheli. Bu listeyi Claude'a gönder, render devam ediyor:\n" + "\n".join(f"- {r['lang']} {r['scene']}: “{r['script']}” → duyulan: “{r['heard']}”" for r in low[:15]))
        else: f.write("🎙️ Ses hazır, telaffuz kontrolü temiz. Videolar çiziliyor.")
    print("✓ ses hazır")

"""Watchman: continues whatever stopped. A failed drawing job is repeated at once (only the failed parts), a missing Kaggle time is waited for."""
import json, os, re, subprocess, time
from datetime import datetime
REPO, OWNER = os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_REPOSITORY_OWNER"]
gh = lambda *a: subprocess.run(["gh", *a], capture_output=True, text=True, check=True).stdout
hours = lambda t: (time.time() - datetime.fromisoformat(t.replace("Z", "+00:00")).timestamp()) / 3600
issues = {i["number"]: i for i in json.loads(gh("api", f"repos/{REPO}/issues?state=open&per_page=100")) if "pull_request" not in i and i["title"].startswith("Bölüm")}
waiting = {n for n, i in issues.items() if any(l["name"] == "bekliyor-ses" for l in i["labels"])}
seen = set()
for r in json.loads(gh("api", f"repos/{REPO}/actions/workflows/bolum.yml/runs?per_page=40"))["workflow_runs"]:
    n = int((re.search(r"#(\d+)", r["display_title"]) or [0, 0])[1])
    if n in seen or r["conclusion"] == "skipped": continue
    seen.add(n)   # only the newest run of a card counts
    if n in waiting and r["status"] != "completed": waiting.discard(n)
    if r["conclusion"] in ("failure", "timed_out") and r["run_attempt"] < 3 and hours(r["created_at"]) < 20 and n in issues and n not in waiting:
        gh("run", "rerun", str(r["id"]), "-R", REPO, "--failed"); print("yeniden:", n, r["id"])
for n in sorted(waiting):
    com = json.loads(gh("api", f"repos/{REPO}/issues/{n}/comments?per_page=100", "--paginate", "--slurp")); com = [c for p in com for c in p]
    human = max([k for k, c in enumerate(com) if c["user"]["login"] == OWNER], default=-1); tries = sum("🔁" in c["body"] for c in com[human + 1:])
    if com and hours(com[-1]["created_at"]) < 2.7: continue
    if tries >= 60:
        gh("issue", "edit", str(n), "-R", REPO, "--remove-label", "bekliyor-ses"); gh("issue", "comment", str(n), "-R", REPO, "-b", f"@{OWNER} 🆘 Sesi defalarca denedim, olmadı. Bu sayfanın bağlantısını Claude'a gönder."); continue
    gh("issue", "comment", str(n), "-R", REPO, "-b", f"🔁 Sesi kendiliğimden yeniden deniyorum ({tries + 1}/60)."); gh("workflow", "run", "bolum.yml", "-R", REPO, "-f", f"kart={n}", "-f", "komut=ses"); print("ses:", n)

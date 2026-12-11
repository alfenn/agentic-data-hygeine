#!/usr/bin/env python3
"""Copy compact results and benchmark data from agentic-catalog-interface.

Usage (from the agentic-data-hygeine root):
    python3 scripts/sync_results.py [PATH_TO_agentic-catalog-interface]

Writes public/data/results/ and public/data/benchmark/. Only derived JSON, a few small
summary files and the final-report result figures are copied; no raw
trajectories, keys or environment files.
"""
import csv
import glob
import json
import os
import re
import shutil
import subprocess
import sys

SRC = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "../agentic-catalog-interface")
OUT_R = os.path.join("public", "data", "results")
OUT_B = os.path.join("public", "data", "benchmark")
RF = os.path.join(SRC, "experiments", "results_final")
F104 = os.path.join(RF, "full104")
TASKS_VIEW = os.path.join(SRC, "experiments", "final_harbor_eval", "tasks", "heldout")

RUN_DIRS = [
    ("stage0_gha_47973629147", "Stage 0, steward and rules", "1-10"),
    ("stage0_gha_codex_47980365367", "Stage 0, Codex", "1-10"),
    ("stage0_gha_codex_47983257233", "Stage 0, Codex replacement", "1-10"),
    ("stage1_gha_47987954835", "Stage 1", "11-24"),
    ("wave_25_52_gha_48003294178", "Wave 25-52", "25-52"),
    ("wave_53_78_gha_48009385301", "Wave 53-78", "53-78"),
    ("wave_79_104_gha_48013867618", "Wave 79-104", "79-104"),
]
RESULT_FIGS = ["full104_cost_passes", "full104_luna", "full104_actions_score"]


def read_csv(path):
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


def write_json(path, obj):
    with open(path, "w") as f:
        json.dump(obj, f, separators=(",", ":"), sort_keys=False)


def num(v):
    if v in ("", None):
        return None
    try:
        x = float(v)
    except ValueError:
        return v
    return int(x) if x.is_integer() and "." not in v and "e" not in v.lower() else round(x, 6)


def boolish(v):
    return {"True": True, "False": False}.get(v, v if v != "" else None)


def readme_lines(path):
    try:
        with open(path) as f:
            return f.read()
    except FileNotFoundError:
        return ""


def trial_folders():
    found = {}
    for d, _, _ in RUN_DIRS:
        for p in glob.glob(os.path.join(RF, d, "trials", "*", "*")):
            if os.path.isdir(p):
                arm, task = p.split(os.sep)[-2:]
                found[(task, arm)] = "experiments/results_final/%s/trials/%s/%s" % (d, arm, task)
    return found


def sync_results():
    os.makedirs(os.path.join(OUT_R, "figures"), exist_ok=True)
    meta = {r["task"]: r for r in read_csv(os.path.join(F104, "task_meta.csv"))}
    cats = {(r["task"], r["arm"]): r for r in read_csv(os.path.join(F104, "failure_categories.csv"))}
    folders = trial_folders()
    cols = ["wave", "task", "project", "family", "mode", "clean", "arm", "reward", "category",
            "status", "safety_gate", "valid_final_plan", "all_required_complete", "pending_extras",
            "pending_description_reviews", "agent_seconds", "cost_usd", "model_calls",
            "input_tokens", "output_tokens", "run_id", "source", "folder"]
    rows = []
    for r in read_csv(os.path.join(F104, "per_trial.csv")):
        key = (r["task"], r["arm"])
        rec = {
            "wave": r["wave"], "task": r["task"], "project": r["project"], "family": r["family"],
            "mode": meta[r["task"]]["mode"], "clean": int(r["clean"]), "arm": r["arm"],
            "reward": num(r["reward"]), "category": cats.get(key, {}).get("category"),
            "status": r["status"], "safety_gate": r["safety_gate"],
            "valid_final_plan": boolish(r["valid_final_plan"]),
            "all_required_complete": boolish(r["all_required_complete"]),
            "pending_extras": num(r["pending_extras"]),
            "pending_description_reviews": num(r["pending_description_reviews"]),
            "agent_seconds": None if r["agent_seconds"] == "" else round(float(r["agent_seconds"]), 1),
            "cost_usd": None if r["cost_usd"] == "" else round(float(r["cost_usd"]), 6),
            "model_calls": num(r["model_calls"]), "input_tokens": num(r["input_tokens"]),
            "output_tokens": num(r["output_tokens"]), "run_id": r["run_id"], "source": r["source"],
            "folder": folders.get(key),
        }
        rows.append([rec[c] for c in cols])
    write_json(os.path.join(OUT_R, "trials.json"), {
        "source": "experiments/results_final/full104/per_trial.csv + task_meta.csv + failure_categories.csv",
        "provisional": True, "columns": cols, "rows": rows})

    for name in ["stats.json", "summary.json"]:
        shutil.copyfile(os.path.join(F104, name), os.path.join(OUT_R, name))
    write_json(os.path.join(OUT_R, "tool_usage.json"), read_csv(os.path.join(F104, "tool_usage.csv")))

    runs = []
    for d, label, tasks in RUN_DIRS:
        s = json.load(open(os.path.join(RF, d, "summary.json")))
        run_id = d.rsplit("_", 1)[1]
        m = re.search(r"https://github\.com/[^)\s]+/artifacts/\d+", readme_lines(os.path.join(RF, d, "README.md")))
        runs.append({
            "dir": "experiments/results_final/" + d, "label": label, "tasks": tasks, "run_id": run_id,
            "actions_url": "https://github.com/alfenn/agentic-catalog-interface/actions/runs/" + run_id,
            "artifact_url": m.group(0) if m else None,
            "planned_slots": s.get("planned_slots"), "trials_replayed": s.get("trials_replayed"),
            "replay_mismatches": len(s.get("replay_mismatches") or []),
            "ledger_total_usd": s.get("ledger_total_usd"), "ceiling_usd": s.get("ceiling_usd"),
            "problems": len(s.get("problems") or []),
        })
    dev = {}
    for p in sorted(glob.glob(os.path.join(RF, "dev_pilot", "*", "accounting.csv"))):
        arm = p.split(os.sep)[-2]
        acc = read_csv(p)
        dev[arm] = {
            "planned": sum(int(r["planned"]) for r in acc),
            "completed": sum(int(r["completed"]) for r in acc),
            "failed": sum(int(r["failed"]) for r in acc),
            "reward_1": sum(int(r["reward_1"]) for r in acc),
        }
    write_json(os.path.join(OUT_R, "runs.json"), {"runs": runs, "dev_pilot": dev})

    fig_dir = os.path.join(SRC, "writeups", "final_report", "report", "figures")
    for name in RESULT_FIGS:
        pdf = os.path.join(fig_dir, name + ".pdf")
        dst_pdf = os.path.join(OUT_R, "figures", name + ".pdf")
        png = os.path.join(OUT_R, "figures", name + ".png")
        shutil.copyfile(pdf, dst_pdf)
        render_png(dst_pdf, png)


def render_png(pdf, png):
    cmds = []
    if shutil.which("gs"):
        cmds.append(["gs", "-q", "-dSAFER", "-dBATCH", "-dNOPAUSE", "-sDEVICE=png16m", "-r160",
                     "-dTextAlphaBits=4", "-dGraphicsAlphaBits=4", "-dFirstPage=1", "-dLastPage=1",
                     "-sOutputFile=" + png, pdf])
    if shutil.which("pdftoppm"):
        cmds.append(["pdftoppm", "-png", "-r", "160", "-singlefile", pdf, png[:-4]])
    if shutil.which("sips"):
        cmds.append(["sips", "-s", "format", "png", pdf, "--out", png])
    for c in cmds:
        if subprocess.run(c, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0 and os.path.exists(png):
            return
    print("warning: could not render %s to PNG; the page falls back to the PDF" % pdf, file=sys.stderr)


def sync_benchmark():
    os.makedirs(OUT_B, exist_ok=True)
    bank = json.load(open(os.path.join(SRC, "experiments", "ade_suite", "taskbank", "heldout_all104.json")))
    meta = {r["task"]: r for r in read_csv(os.path.join(F104, "task_meta.csv"))}
    trials = read_csv(os.path.join(F104, "per_trial.csv"))
    wave, passed = {}, {}
    for r in trials:
        wave[r["task"]] = r["wave"]
        passed.setdefault(r["task"], {})[r["arm"]] = int(float(r["reward"]))
    instructions, tasks = [], []
    for project, ids in bank["tasks"].items():
        for tid in ids:
            folder = os.path.join(TASKS_VIEW, project, tid)
            pub = json.load(open(os.path.join(folder, "environment", "public", "task.json")))
            instr = pub["instruction"].split("\n\nScope:")[0]
            if instr not in instructions:
                instructions.append(instr)
            m = meta[tid]
            tasks.append({
                "id": tid, "project": project, "mode": pub["mode"], "family": m["family"],
                "clean": int(m["clean"]), "wave": wave.get(tid), "scope": pub["scope"],
                "has_diff": os.path.exists(os.path.join(folder, "environment", "public", "change.diff")),
                "instruction": instructions.index(instr),
                "folder": "experiments/final_harbor_eval/tasks/heldout/%s/%s" % (project, tid),
                "passes": passed.get(tid, {}),
            })
    write_json(os.path.join(OUT_B, "tasks.json"), {
        "source": "experiments/ade_suite/taskbank/heldout_all104.json, experiments/final_harbor_eval/tasks/heldout/*/*/environment/public/task.json, experiments/results_final/full104/task_meta.csv, per_trial.csv",
        "counts": bank["counts"], "instructions": instructions, "tasks": tasks})
    counts = {}
    for p in glob.glob(os.path.join(SRC, "experiments", "ade_suite", "taskbank", "*", "counts.json")):
        counts[p.split(os.sep)[-2]] = json.load(open(p))
    write_json(os.path.join(OUT_B, "pool_counts.json"), counts)


if __name__ == "__main__":
    if not os.path.isdir(F104):
        sys.exit("not found: %s (pass the agentic-catalog-interface path)" % F104)
    sync_results()
    sync_benchmark()
    print("wrote", OUT_R, OUT_B)

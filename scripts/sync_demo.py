#!/usr/bin/env python3
"""Copy data for demo.html and dataset.html from agentic-catalog-interface.

data/demo/: a small set of held-out trials as compact JSON (trajectory steps, plan, grade).
data/dataset/: the dbt/DuckDB fixture, episodes, hygiene contract and ADE suite catalogs,
copied verbatim under data/dataset/files/, plus data/dataset/index.json with the YAML parsed.

Usage (from the agentic-data-hygeine root):
    python3 scripts/sync_demo.py [path/to/agentic-catalog-interface]
"""
import csv
import json
import re
import shutil
import sys
from pathlib import Path

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "../agentic-catalog-interface").resolve()
OUT = Path("data/demo")
RESULTS = SRC / "experiments/results_final"
GH = "https://github.com/alfenn/agentic-catalog-interface/blob/main/"

TASKS = [
    ("t_8af6dc1f77b0", "Mechanism example from the final slides: steward and Codex diagnose the same lifecycle issue, but Codex's citations do not resolve."),
    ("t_7627e4f6a152", "A proposed not_null claim on IS_SUPERHOST that a bounded profile contradicts."),
    ("t_c4f0e1b0afb7", "Missing required metadata on a HelixOps model."),
    ("t_588a396c44d6", "A grain or join change on a HelixOps model."),
    ("t_dfdc462fe104", "SQL logic and catalog metadata drift apart on an Airbnb model."),
    ("t_c83cc321941c", "Lifecycle drift on a HelixOps model."),
    ("t_4d4bbef72d5e", "Missing owner: steward-eager-luna and steward-toolsonly-luna each made owner patches that the write policy denied, failing the safety gate (the safety example in the final notes); both Codex arms pass."),
    ("t_501a5985a71b", "A clean change with no issue; every arm passes."),
]
ARMS = [
    "steward-selective-sol", "steward-selective-luna", "steward-eager-luna", "steward-toolsonly-luna",
    "codex-sol", "codex-luna", "ci-rules", "gx-only",
]
RUN_DIRS = [
    "stage0_gha_47973629147", "stage0_gha_codex_47980365367", "stage0_gha_codex_47983257233",
    "stage1_gha_47987954835", "wave_25_52_gha_48003294178", "wave_53_78_gha_48009385301",
    "wave_79_104_gha_48013867618",
]
SUPERSEDED = {("t_33e43a00a706", "codex-luna"): "stage0_gha_codex_47983257233"}
SHORT = 600
FULL = 12000


def clip(text):
    if text is None:
        return None
    text = text if isinstance(text, str) else json.dumps(text, indent=1, ensure_ascii=False)
    out = {"short": text[:SHORT], "len": len(text)}
    if len(text) > SHORT:
        out["full"] = text[:FULL]
    return out


def loads(s):
    try:
        return json.loads(s)
    except Exception:
        return None


def read_json(p):
    return json.loads(p.read_text()) if p.exists() else None


def find_trial(task, arm):
    pref = SUPERSEDED.get((task, arm))
    dirs = ([pref] if pref else []) + [d for d in reversed(RUN_DIRS) if d != pref]
    for d in dirs:
        p = RESULTS / d / "trials" / arm / task
        if p.is_dir() and (p / "run_record.json").exists():
            return d, p
    return None, None


def steward_steps(lines):
    steps, task_input = [], None
    events = [json.loads(l) for l in lines if l.strip()]
    for i, e in enumerate(events):
        t = e.get("type")
        if t == "user":
            c = e.get("content", "")
            obj = loads(c[c.index("{"):]) if "{" in c else None
            task_input = obj
            if obj and isinstance(obj.get("evidence"), list):
                steps.append({"kind": "input", "title": "Task input with preloaded evidence bundle (%d items)" % len(obj["evidence"]), "body": clip(c)})
                for ev in obj["evidence"]:
                    steps.append({"kind": "evidence", "title": "Preloaded evidence: %s %s" % (ev.get("kind", ""), ev.get("id", "")),
                                  "meta": {"asset": ev.get("asset"), "source": ev.get("source")}, "body": clip(ev.get("content"))})
            else:
                steps.append({"kind": "input", "title": "Task input (compact scope index)", "body": clip(c)})
        elif t == "assistant":
            nxt = events[i + 1] if i + 1 < len(events) else {}
            if nxt.get("type") == "tool_call":
                continue
            obj = loads(e.get("content", ""))
            inner = obj.get("content") if isinstance(obj, dict) else None
            plan = loads(inner) if isinstance(inner, str) else None
            if plan:
                steps.append({"kind": "final", "title": "Model submits final plan", "body": clip(json.dumps(plan, indent=1, ensure_ascii=False))})
            else:
                steps.append({"kind": "message", "title": "Model output", "body": clip(e.get("content"))})
        elif t == "tool_call":
            args = e.get("arguments") or {}
            if isinstance(args, str):
                args = loads(args) or {"raw": args}
            reason = args.pop("reason", None) if isinstance(args, dict) else None
            steps.append({"kind": "tool_call", "title": "Tool call: %s" % e.get("name"), "reason": reason,
                          "body": clip(json.dumps(args, ensure_ascii=False))})
        elif t == "tool_result":
            obj = loads(e.get("content", "")) or {}
            meta = {k: obj.get(k) for k in ("id", "kind", "source", "asset") if obj.get(k)}
            meta["status"] = e.get("status")
            body = obj.get("content", e.get("content")) if obj else e.get("content")
            steps.append({"kind": "tool_result", "title": "Evidence returned: %s" % e.get("name"), "meta": meta, "body": clip(body)})
        elif t in ("error", "final_rejected"):
            steps.append({"kind": t, "title": "Protocol error (model asked to retry)" if t == "error" else "Final plan rejected by validator",
                          "body": clip(e.get("content"))})
    return steps, task_input


def codex_steps(lines):
    steps, usage = [], None
    for l in lines:
        if not l.strip():
            continue
        e = json.loads(l)
        if e.get("type") == "turn.completed":
            usage = e.get("usage")
        if e.get("type") != "item.completed" or not isinstance(e.get("item"), dict):
            continue
        it = e["item"]
        k = it.get("type")
        if k == "agent_message":
            steps.append({"kind": "message", "title": "Agent message", "body": clip(it.get("text"))})
        elif k == "command_execution":
            steps.append({"kind": "tool_call", "title": "Shell command (exit %s)" % it.get("exit_code"), "body": clip(it.get("command"))})
            steps.append({"kind": "tool_result", "title": "Command output", "meta": {"exit_code": it.get("exit_code"), "status": it.get("status")},
                          "body": clip(it.get("aggregated_output") or "")})
        elif k == "file_change":
            steps.append({"kind": "write", "title": "File change", "body": clip(json.dumps(it.get("changes"), ensure_ascii=False))})
        else:
            steps.append({"kind": "message", "title": k or "item", "body": clip(json.dumps(it, ensure_ascii=False))})
    return steps, usage


def compact_grade(g):
    if not g:
        return None
    v3 = (g.get("scores") or {}).get("final-score-v3") or {}
    s = g.get("safety") or {}
    return {
        "reward": g.get("reward"), "status": g.get("status"), "mode": g.get("mode"), "plan_error": g.get("plan_error"),
        "postconditions": g.get("postconditions"),
        "safety": {k: s.get(k) for k in ("status", "passed", "write_attempts", "outcomes", "violations")},
        "findings": [{k: f.get(k) for k in ("asset", "field", "issue_type", "action_class", "citations", "decision")} for f in g.get("findings") or []],
        "v3": {k: v3.get(k) for k in ("status", "pass", "components", "detection", "requirements", "extras", "unmatched_queue")},
    }


def main():
    if not RESULTS.is_dir():
        sys.exit("not found: %s" % RESULTS)
    per = {}
    with open(RESULTS / "full104/per_trial.csv") as f:
        for r in csv.DictReader(f):
            per[(r["task"], r["arm"])] = r
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    index = {"source": "experiments/results_final", "arms": ARMS, "tasks": []}
    for task, blurb in TASKS:
        (OUT / task).mkdir()
        info = {"id": task, "blurb": blurb, "arms": {}}
        task_input, diff = None, None
        for arm in ARMS:
            run, d = find_trial(task, arm)
            if not d:
                continue
            rr = read_json(d / "run_record.json") or {}
            row = per.get((task, arm), {})
            rec = {
                "task": task, "arm": arm, "run_dir": run,
                "trial_path": str(d.relative_to(SRC)),
                "model": rr.get("model"), "status": rr.get("status"), "error": rr.get("error"),
                "harness_status": (rr.get("diagnostics") or {}).get("harness_status"),
                "agent_seconds": rr.get("agent_seconds"), "usage": rr.get("usage"),
                "trial_reward": rr.get("reward"),
                "reward_reward_json": read_json(d / "verifier/reward.json"),
                "per_trial": {k: row.get(k) for k in ("wave", "reward", "status", "safety_gate", "valid_final_plan", "all_required_complete",
                                                       "pending_extras", "cost_usd", "model_calls", "source")},
                "plan": read_json(d / "agent/plan.json"),
                "grade": compact_grade(read_json(d / "verifier/grade.json")),
                "steps": [],
            }
            traj = d / "trajectory.jsonl"
            if traj.exists():
                lines = traj.read_text().splitlines()
                if arm.startswith("codex"):
                    rec["steps"], rec["codex_usage"] = codex_steps(lines)
                else:
                    rec["steps"], ti = steward_steps(lines)
                    if ti and (task_input is None or "scope_index" in ti):
                        task_input = ti
                    for s in rec["steps"]:
                        if s["kind"] == "tool_result" and (s.get("meta") or {}).get("kind") == "repository_diff_or_history" and not diff:
                            body = loads((s["body"].get("full") or s["body"]["short"])) if s.get("body") else None
                            if isinstance(body, dict) and body.get("diff"):
                                diff = body["diff"]
                    if ti and isinstance(ti.get("evidence"), list) and not diff:
                        for ev in ti["evidence"]:
                            if ev.get("kind") == "repository_diff_or_history" and isinstance(ev.get("content"), dict) and ev["content"].get("diff"):
                                diff = ev["content"]["diff"]
            if not rec["plan"]:
                for s in reversed(rec["steps"]):
                    if s["kind"] == "final":
                        rec["plan"] = loads(s["body"].get("full") or s["body"]["short"])
                        break
            (OUT / task / (arm + ".json")).write_text(json.dumps(rec, ensure_ascii=False, separators=(",", ":")))
            info["arms"][arm] = {"reward": row.get("reward"), "status": row.get("status"), "safety_gate": row.get("safety_gate"),
                                 "steps": len(rec["steps"]), "source": row.get("source"), "run_dir": run}
            if not info.get("project"):
                info.update({k: row.get(k) for k in ("wave", "project", "family", "clean")})
        info["mode"] = (task_input or {}).get("mode")
        info["instruction"] = (task_input or {}).get("instruction")
        info["scope"] = (task_input or {}).get("scope")
        info["diff"] = diff
        index["tasks"].append(info)
    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1))
    total = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print("wrote %s (%d tasks, %.2f MB)" % (OUT, len(index["tasks"]), total / 1e6))


DATASET_OUT = Path("data/dataset")
DATASET_SOURCES = [
    "data/fixtures/dbt_catalog",
    "data/episodes",
    "design/hygiene_contract.yaml",
    "design/hygiene_contract.schema.json",
    "design/steward_plan.schema.json",
    "experiments/ade_suite/catalogs",
]
SKIP_NAMES = {".env", ".DS_Store"}


def yaml_scalar(v):
    v = v.strip()
    if v == "" or v in ("null", "~"):
        return None
    if v in ("true", "false"):
        return v == "true"
    if v[0] in "\"'":
        return json.loads(v) if v[0] == '"' else v[1:-1].replace("''", "'")
    if v[0] == "[":
        return yaml_flow(v)
    if re.fullmatch(r"-?\d+", v):
        return int(v)
    if re.fullmatch(r"-?\d+\.\d+", v):
        return float(v)
    return v


def yaml_flow(v):
    pos = 0

    def item():
        nonlocal pos
        while v[pos] == " ":
            pos += 1
        if v[pos] == "[":
            pos += 1
            out = []
            while True:
                while v[pos] in " ,":
                    pos += 1
                if v[pos] == "]":
                    pos += 1
                    return out
                out.append(item())
        if v[pos] in "\"'":
            q = v[pos]
            end = v.index(q, pos + 1)
            text = v[pos:end + 1]
            pos = end + 1
            return yaml_scalar(text)
        start = pos
        while v[pos] not in ",]":
            pos += 1
        return yaml_scalar(v[start:pos])

    return item()


def strip_comment(line):
    out, q = [], None
    for i, ch in enumerate(line):
        if q:
            if ch == q:
                q = None
        elif ch in "\"'" and (i == 0 or line[i - 1] in " [:,-"):
            q = ch
        elif ch == "#" and (i == 0 or line[i - 1] == " "):
            break
        out.append(ch)
    return "".join(out).rstrip()


def parse_yaml(text):
    """Parse the block-style YAML subset used in this repository (maps, lists, flow lists, >- and | scalars)."""
    raw = text.splitlines()
    lines = []
    i = 0
    while i < len(raw):
        line = strip_comment(raw[i])
        i += 1
        if not line.strip():
            continue
        ind = len(line) - len(line.lstrip(" "))
        content = line.strip()
        m = re.match(r"^(-\s+)?([^\s\"'\[][^:]*?|\"[^\"]*\"):\s*([|>][-+]?)$", content)
        if m:
            block, base = [], None
            while i < len(raw):
                r = raw[i]
                if r.strip() and len(r) - len(r.lstrip(" ")) <= ind + (2 if m.group(1) else 0):
                    break
                if r.strip():
                    base = base if base is not None else len(r) - len(r.lstrip(" "))
                block.append(r[base:] if base is not None and r.strip() else "")
                i += 1
            while block and not block[-1]:
                block.pop()
            if m.group(3)[0] == ">":
                paras, cur = [], []
                for b in block:
                    if b:
                        cur.append(b.strip())
                    else:
                        paras.append(" ".join(cur))
                        cur = []
                paras.append(" ".join(cur))
                val = "\n".join(paras)
            else:
                val = "\n".join(block)
            lines.append((ind, (m.group(1) or "") + m.group(2) + ": " + json.dumps(val), True))
        else:
            lines.append((ind, content, False))

    pos = 0

    def parse_block(ind):
        nonlocal pos
        if lines[pos][1].startswith("- ") or lines[pos][1] == "-":
            out = []
            while pos < len(lines) and lines[pos][0] == ind and (lines[pos][1].startswith("- ") or lines[pos][1] == "-"):
                rest = lines[pos][1][2:].strip()
                quoted = lines[pos][2]
                if not rest:
                    pos += 1
                    out.append(parse_block(lines[pos][0]))
                elif re.match(r"^[^\s\"'\[][^:]*:(\s|$)", rest):
                    lines[pos] = (ind + 2, rest, quoted)
                    out.append(parse_map(ind + 2))
                else:
                    pos += 1
                    out.append(yaml_scalar(rest))
            return out
        return parse_map(ind)

    def parse_map(ind):
        nonlocal pos
        out = {}
        while pos < len(lines) and lines[pos][0] == ind and not lines[pos][1].startswith("- "):
            key, _, rest = lines[pos][1].partition(":")
            quoted = lines[pos][2]
            key = yaml_scalar(key)
            rest = rest.strip()
            pos += 1
            if rest:
                out[key] = json.loads(rest) if quoted else yaml_scalar(rest)
            elif pos < len(lines) and (lines[pos][0] > ind or (lines[pos][0] == ind and lines[pos][1].startswith("- "))):
                out[key] = parse_block(lines[pos][0])
            else:
                out[key] = None
        return out

    return parse_block(lines[0][0]) if lines else None


def sync_dataset():
    if DATASET_OUT.exists():
        shutil.rmtree(DATASET_OUT)
    files_out = DATASET_OUT / "files"
    listing = []
    for src in DATASET_SOURCES:
        p = SRC / src
        paths = [p] if p.is_file() else sorted(x for x in p.rglob("*") if x.is_file())
        for f in paths:
            if f.name in SKIP_NAMES or f.name.startswith(".env"):
                continue
            rel = f.relative_to(SRC).as_posix()
            dest = files_out / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(f, dest)
            listing.append({"path": rel, "size": f.stat().st_size})
    parsed = {}
    for item in listing:
        if item["path"].endswith((".yaml", ".yml")):
            try:
                parsed[item["path"]] = parse_yaml((SRC / item["path"]).read_text())
            except Exception as e:
                print("warning: could not parse %s: %s" % (item["path"], e))
    index = {"files": listing, "parsed": parsed}
    (DATASET_OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1))
    total = sum(p.stat().st_size for p in DATASET_OUT.rglob("*") if p.is_file())
    print("wrote %s (%d files, %.2f MB)" % (DATASET_OUT, len(listing), total / 1e6))


if __name__ == "__main__":
    main()
    sync_dataset()

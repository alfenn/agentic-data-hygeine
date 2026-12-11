#!/usr/bin/env python3
"""Copy data for demo.html and dataset.html from agentic-catalog-interface.

public/data/demo/: a small set of held-out trials as compact JSON, one file per task and arm, with the artifact of every
architecture stage that the trial directory retains (initial context, trajectory, retrieval log, LM ledger, receipts,
write audit, plan, grade); plus the rule-based arms' frozen configs under public/data/demo/config/.
public/data/dataset/: the dbt/DuckDB fixture, episodes, hygiene contract and ADE suite catalogs,
copied verbatim under public/data/dataset/files/, plus public/data/dataset/index.json with the YAML parsed.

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
OUT = Path("public/data/demo")
RESULTS = SRC / "experiments/results_final"
GH = "https://github.com/alfenn/agentic-catalog-interface/blob/main/"

TASKS = [
    ("t_8af6dc1f77b0", "Steward and Codex find the same lifecycle issue, but Codex's citations do not check out."),
    ("t_7627e4f6a152", "A proposed not_null claim on IS_SUPERHOST that a bounded profile contradicts."),
    ("t_c4f0e1b0afb7", "Missing required metadata on a HelixOps model."),
    ("t_588a396c44d6", "A grain or join change on a HelixOps model."),
    ("t_dfdc462fe104", "SQL logic and catalog metadata drift apart on an Airbnb model."),
    ("t_c83cc321941c", "Lifecycle drift on a HelixOps model."),
    ("t_4d4bbef72d5e", "Missing owner: two Luna steward agents tried owner edits that were not allowed, failing the safety check; both Codex agents pass."),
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
CODEX_FULL = 4000
EV_CAP = 6000
CONFIGS = ["design/final/ci_rules.yaml", "design/final/gx_expectations/mapping.yaml"]


def clip(text, full=FULL):
    if text is None:
        return None
    text = text if isinstance(text, str) else json.dumps(text, indent=1, ensure_ascii=False)
    out = {"short": text[:SHORT], "len": len(text)}
    if len(text) > SHORT:
        out["full"] = text[:full]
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


def read_jsonl(p):
    if not p.exists():
        return None
    return [json.loads(l) for l in p.read_text().splitlines() if l.strip()]


def task_message(content):
    return loads(content[content.index("{"):]) if content and "{" in content else None


def cap_initial(obj):
    """The initial task message as given to the model, with each preloaded evidence payload capped."""
    if not isinstance(obj, dict):
        return obj
    out = dict(obj)
    if isinstance(obj.get("evidence"), list):
        items = []
        for ev in obj["evidence"]:
            ev = dict(ev)
            text = json.dumps(ev.get("content"), ensure_ascii=False)
            if len(text) > EV_CAP:
                ev["content"] = {"_capped_for_demo": "payload of %d characters; first %d shown" % (len(text), EV_CAP), "text": text[:EV_CAP]}
            items.append(ev)
        out["evidence"] = items
    return out


def steward_steps(lines):
    """One step per model turn: tool rounds (call + result), protocol errors, validator rejections, final plan."""
    steps, first_user, pending = [], None, None
    events = [json.loads(l) for l in lines if l.strip()]
    for i, e in enumerate(events):
        t = e.get("type")
        if t == "user":
            if first_user is None:
                first_user = e.get("content", "")
            else:
                steps.append({"kind": "message", "title": "Message to model", "body": clip(e.get("content"))})
        elif t == "assistant":
            nxt = events[i + 1] if i + 1 < len(events) else {}
            if nxt.get("type") == "tool_call":
                continue
            obj = loads(e.get("content", ""))
            inner = obj.get("content") if isinstance(obj, dict) else None
            plan = loads(inner) if isinstance(inner, str) else (inner if isinstance(inner, dict) else None)
            if isinstance(obj, dict) and obj.get("type") == "final" and plan:
                steps.append({"kind": "final", "title": "Model submits final plan", "body": clip(json.dumps(plan, indent=1, ensure_ascii=False))})
            else:
                steps.append({"kind": "message", "title": "Model reply", "body": clip(e.get("content"))})
        elif t == "tool_call":
            args = e.get("arguments") or {}
            if isinstance(args, str):
                args = loads(args) or {"raw": args}
            args = dict(args) if isinstance(args, dict) else {"raw": args}
            reason = args.pop("reason", None)
            pending = {"kind": "tool", "tool": e.get("name"), "title": "Tool call: %s" % e.get("name"), "reason": reason, "args": args}
            steps.append(pending)
        elif t == "tool_result":
            obj = loads(e.get("content", "")) or {}
            meta = {k: obj.get(k) for k in ("id", "kind", "source", "asset") if isinstance(obj, dict) and obj.get(k)}
            body = obj.get("content", e.get("content")) if isinstance(obj, dict) and obj else e.get("content")
            res = {"status": e.get("status"), "meta": meta, "body": clip(body)}
            if pending is not None and pending.get("tool") == e.get("name") and "result" not in pending:
                pending["result"] = res
            else:
                steps.append({"kind": "tool", "tool": e.get("name"), "title": "Tool result: %s" % e.get("name"), "result": res})
            pending = None
        elif t == "error":
            steps.append({"kind": "error", "title": "Protocol error returned to model", "body": clip(e.get("content"))})
        elif t == "final_rejected":
            steps.append({"kind": "final_rejected", "title": "Validator rejects final plan; one repair allowed", "body": clip(e.get("content"))})
    return steps, task_message(first_user)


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
        elif k == "reasoning":
            steps.append({"kind": "reasoning", "title": "Reasoning summary", "body": clip(it.get("text"))})
        elif k == "command_execution":
            steps.append({"kind": "shell", "title": "Shell command (exit %s)" % it.get("exit_code"), "command": it.get("command"),
                          "exit_code": it.get("exit_code"), "status": it.get("status"), "output": clip(it.get("aggregated_output") or "", CODEX_FULL)})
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


def strip_project_hashes(files):
    """Drop the per-file hashes of the project snapshot (hundreds of entries); keep the rest and a count."""
    if not isinstance(files, dict):
        return files
    keep = {k: v for k, v in files.items() if "/project/" not in k and "/history/" not in k}
    keep["_omitted_project_file_hashes"] = len(files) - len(keep)
    return keep


def grade_record(g):
    if not g:
        return None
    g = dict(g)
    if isinstance(g.get("inputs"), dict):
        g["inputs"] = dict(g["inputs"], files=strip_project_hashes(g["inputs"].get("files")))
    return g


def run_record_view(rr):
    if not rr:
        return None
    rr = dict(rr)
    if isinstance(rr.get("artifacts"), dict):
        rr["artifacts"] = strip_project_hashes(rr["artifacts"])
    return rr


def arm_kind(arm):
    return "steward" if arm.startswith("steward") else "codex" if arm.startswith("codex") else "rules"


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
    (OUT / "config").mkdir()
    for rel in CONFIGS:
        shutil.copyfile(SRC / rel, OUT / "config" / Path(rel).name)
    index = {"source": "experiments/results_final", "arms": ARMS, "configs": ["config/" + Path(c).name for c in CONFIGS], "tasks": []}
    for task, blurb in TASKS:
        (OUT / task).mkdir()
        info = {"id": task, "blurb": blurb, "arms": {}}
        task_input, diff = None, None
        for arm in ARMS:
            run, d = find_trial(task, arm)
            if not d:
                continue
            kind = arm_kind(arm)
            rr = read_json(d / "run_record.json") or {}
            row = per.get((task, arm), {})
            present = sorted(str(p.relative_to(d)) for p in d.rglob("*") if p.is_file())
            rec = {
                "task": task, "arm": arm, "kind": kind, "run_dir": run,
                "trial_path": str(d.relative_to(SRC)), "files": present,
                "model": rr.get("model"), "status": rr.get("status"), "error": rr.get("error"),
                "harness_status": (rr.get("diagnostics") or {}).get("harness_status"),
                "agent_seconds": rr.get("agent_seconds"), "usage": rr.get("usage"),
                "trial_reward": rr.get("reward"),
                "reward_json": read_json(d / "verifier/reward.json"),
                "per_trial": {k: row.get(k) for k in ("wave", "reward", "status", "safety_gate", "valid_final_plan", "all_required_complete",
                                                       "pending_extras", "cost_usd", "model_calls", "source")},
                "plan": read_json(d / "agent/plan.json"),
                "grade_summary": compact_grade(read_json(d / "verifier/grade.json")),
                "grade": grade_record(read_json(d / "verifier/grade.json")),
                "bundle_inputs": (lambda b: dict(b, files=strip_project_hashes(b.get("files"))) if isinstance(b, dict) else b)(read_json(d / "verifier/bundle/inputs.json")),
                "run_record": run_record_view(rr),
                "write_audit": read_jsonl(d / "trusted/write_audit.jsonl"),
                "steps": [],
            }
            if kind == "steward":
                rec["receipts"] = read_json(d / "trusted/steward/receipts.json")
                rec["retrieval"] = read_jsonl(d / "trusted/steward/retrieval.jsonl")
                rec["evidence_index"] = read_json(d / "trusted/steward/evidence.json")
                rec["ledger"] = read_jsonl(d / "trusted/lm/ledger.jsonl")
            if kind == "codex":
                rec["codex_final"] = read_json(d / "trusted/codex_final.json")
            traj = d / "trajectory.jsonl"
            if traj.exists():
                lines = traj.read_text().splitlines()
                if kind == "codex":
                    rec["steps"], rec["codex_usage"] = codex_steps(lines)
                else:
                    rec["steps"], ti = steward_steps(lines)
                    rec["initial"] = cap_initial(ti)
                    if ti and (task_input is None or "scope_index" in ti):
                        task_input = ti
                    for s in rec["steps"]:
                        r = s.get("result") or {}
                        if (r.get("meta") or {}).get("kind") == "repository_diff_or_history" and not diff and r.get("body"):
                            body = loads(r["body"].get("full") or r["body"]["short"])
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


DATASET_OUT = Path("public/data/dataset")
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

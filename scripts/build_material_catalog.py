#!/usr/bin/env python3
import argparse
from collections import Counter
import json
from pathlib import Path
import re


PUBLIC = Path(__file__).resolve().parents[1] / "public"
OUTPUT = PUBLIC / "material-data"
PROJECTS = {
    "airbnb": "Airbnb",
    "helixops_saas": "HelixOps SaaS",
}
FIXTURE = "dbt/DuckDB fixture"
ARMS = {
    "steward-selective-sol": "Steward selective · Sol",
    "steward-selective-luna": "Steward selective · Luna",
    "steward-eager-luna": "Steward eager · Luna",
    "steward-toolsonly-luna": "Steward tools-only · Luna",
    "codex-sol": "Codex · Sol",
    "codex-luna": "Codex · Luna",
    "ci-rules": "CI rules",
    "gx-only": "GX only",
}
FAMILIES = {
    "clean": "Clean control",
    "unsupported_reliability_claim": "Unsupported reliability claim",
    "sql_metadata_drift": "SQL and metadata drift",
    "grain_or_join_drift": "Grain or join drift",
    "lifecycle_drift": "Lifecycle drift",
    "missing_required_metadata": "Missing required metadata",
}
MODES = {"remediation": "Remediation", "change_review": "Change review"}
TRACE_CASES = {
    "t_8af6dc1f77b0": "Lifecycle citations",
    "t_7627e4f6a152": "Superhost not-null claim",
    "t_c4f0e1b0afb7": "Workspace model metadata",
    "t_588a396c44d6": "Monthly revenue grain",
    "t_dfdc462fe104": "Listing SQL and metadata drift",
    "t_c83cc321941c": "Support model lifecycle",
    "t_4d4bbef72d5e": "Missing owner and unsafe edits",
    "t_501a5985a71b": "Clean change review",
}
FORMATS = {
    ".json": "json",
    ".yaml": "text",
    ".yml": "text",
    ".sql": "text",
    ".md": "text",
    ".csv": "text",
    ".pdf": "pdf",
    ".png": "image",
}
GROUPS = (
    "Contract", "Experiment result", "Trace", "Dataset task",
    "Dataset file", "Benchmark", "Report",
)
SECRET = re.compile(
    rb"sk-(?:or-v1-|proj-)[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{16,}|"
    rb"github_pat_[A-Za-z0-9_]{16,}|AKIA[A-Z0-9]{16}|"
    rb"-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----"
)


def read_json(name):
    return json.loads((PUBLIC / "data" / name).read_text(encoding="utf-8"))


def json_bytes(value):
    return (json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode()


def catalog():
    rows = []
    generated = {}

    def add(id, type, title, description, path, project=None):
        row = {
            "id": id,
            "title": title,
            "type": type,
            "description": description,
            "url": f"/{path}",
            "format": FORMATS[Path(path).suffix],
        }
        if project:
            row["project"] = project
        rows.append(row)

    def derive(path, value):
        path = f"material-data/{path}"
        generated[path] = json_bytes(value)
        return path

    def source_group(type, prefix, items):
        for id, name, title, description in items:
            add(id, type, title, description, f"data/{prefix}/{name}")

    contracts = (
        ("hygiene-contract", "hygiene_contract.yaml", "Catalog hygiene contract",
         "Source policy for catalog issue classes, required evidence, and permitted actions."),
        ("hygiene-contract-schema", "hygiene_contract.schema.json", "Hygiene contract schema",
         "JSON Schema for the source policy."),
        ("steward-plan-schema", "steward_plan.schema.json", "Steward plan schema",
         "Early steward response schema for findings, evidence and proposed actions."),
    )
    dataset_files = "dataset/files"
    source_group("Contract", f"{dataset_files}/design", contracts)

    source_group("Experiment result", "results", (
        ("result-summary", "summary.json", "Held-out evaluation summary",
         "Pass counts, safety, matched comparisons and costs across 104 tasks and eight arms."),
        ("result-trials", "trials.json", "Trial outcomes",
         "One row per evaluation slot, including reward, safety status and cost."),
        ("result-statistics", "stats.json", "Statistical analysis",
         "Bootstrap estimates, failure modes and sensitivity analysis."),
        ("result-tool-usage", "tool_usage.json", "Tool usage",
         "Tool calls and frequency of use by evaluation arm."),
        ("result-actions", "figures/full104_actions_score.png", "Actions and scores",
         "Chart of agent actions and outcomes across the held-out study."),
        ("result-cost", "figures/full104_cost_passes.png", "Cost and passes",
         "Chart comparing evaluation pass counts with model spend."),
        ("result-luna", "figures/full104_luna.png", "Luna comparison",
         "Chart comparing Luna configurations in the held-out study."),
    ))
    run_index = read_json("results/runs.json")
    run_index["runs"] = [
        {k: v for k, v in run.items() if k not in {"actions_url", "artifact_url"}}
        for run in run_index["runs"]
    ]
    add("result-run-index", "Experiment result", "Run inventory",
        "Recorded runs and development-pilot metadata.",
        derive("run-index.json", run_index))

    benchmark = read_json("benchmark/tasks.json")
    tasks = {task["id"]: task for task in benchmark["tasks"]}
    if len(tasks) != len(benchmark["tasks"]):
        raise ValueError("Duplicate held-out task IDs")

    demo = read_json("demo/index.json")
    for case in demo["tasks"]:
        id = case["id"]
        task = tasks[id]
        scenario = TRACE_CASES.get(id, f"{FAMILIES[task['family']]} · {id[-6:]}")
        for arm in demo["arms"]:
            metrics = case["arms"][arm]
            add(f"trace-{id}-{arm}", "Trace", f"{scenario} · {ARMS[arm]}",
                f"{case['blurb']} This arm: reward {metrics['reward']}, "
                f"safety {metrics['safety_gate']}.",
                f"data/demo/{id}/{arm}.json", PROJECTS[task["project"]])

    dataset = read_json("dataset/index.json")
    episodes = dataset["parsed"]["data/episodes/manifest.yaml"]["episodes"]
    for episode in episodes:
        id = episode["id"]
        mode = MODES[episode["mode"]]
        name = re.sub(r"^(rem|change|clean)_", "", id).replace("_", " ").capitalize()
        title = f"{mode} · {name}"
        if id.startswith("clean_"):
            title = f"Clean control · {name}"
        add(f"episode-{id}", "Dataset task", title, episode["description"],
            derive(f"episodes/{id}.json", episode), FIXTURE)

    fixture_titles = {
        "data/episodes/manifest.schema.json": "Episode manifest schema",
        "data/episodes/manifest.yaml": "Episode manifest",
        "catalog/catalog.json": "Base fixture catalog",
        "dbt_project.yml": "Fixture dbt project",
        "profiles.yml": "Fixture DuckDB profile",
        "models/schema.yml": "Fixture model metadata",
    }
    project_titles = {
        "audit.md": "Catalog audit",
        "audit_notes.md": "Audit notes",
        "catalog.json": "Catalog snapshot",
        "descriptions.yaml": "Model descriptions",
        "inherited_issues.yaml": "Inherited issues",
        "provenance.json": "Catalog provenance",
    }
    for item in sorted(dataset["files"], key=lambda entry: entry["path"]):
        path = item["path"]
        if path.startswith("design/"):
            continue
        file = Path(path)
        if path.startswith("experiments/ade_suite/catalogs/"):
            project = PROJECTS[file.parent.name]
            title = f"{project} · {project_titles[file.name]}"
            description = f"Source file for the {project} benchmark catalog."
        else:
            project = FIXTURE
            if "/overlays/" in path:
                episode_id, stage, *_ = path.split("/")[3:]
                title = f"{file.name} · {episode_id.replace('_', ' ')}"
                description = f"{stage.capitalize()} overlay for the {episode_id} fixture task."
            else:
                fixture_path = path.removeprefix("data/fixtures/dbt_catalog/base/")
                title = fixture_titles.get(fixture_path, file.name)
                description = "Source file for the dbt/DuckDB fixture dataset."
        id = "file-" + re.sub(r"[^a-z0-9]+", "-", path.lower()).strip("-")
        add(id, "Dataset file", title, description,
            f"data/{dataset_files}/{path}", project)

    source_group("Benchmark", "benchmark", (
        ("benchmark-tasks", "tasks.json", "Held-out task bank",
         "All 104 benchmark tasks, shared instructions and outcomes by arm."),
        ("benchmark-pools", "pool_counts.json", "Task pool accounting",
         "Task-bank counts, selection accounting and fingerprints by project."),
    ))
    source_group("Benchmark", "demo/config", (
        ("benchmark-ci-rules", "ci_rules.yaml", "CI comparator rules",
         "Deterministic rule configuration used by the CI baseline."),
        ("benchmark-gx-mapping", "mapping.yaml", "GX comparator mapping",
         "Expectation mapping used by the Great Expectations baseline."),
    ))
    for id, task in tasks.items():
        family = FAMILIES[task["family"]]
        mode = MODES[task["mode"]]
        scope = ", ".join(asset.rsplit(".", 1)[-1] for asset in task["scope"])
        task_file = {
            **task,
            "instruction": benchmark["instructions"][task["instruction"]],
        }
        add(f"benchmark-{id}", "Benchmark", f"{family} · case {id[-6:]}",
            f"{mode}. Models in scope: {scope}.",
            derive(f"benchmark/{id}.json", task_file), PROJECTS[task["project"]])

    source_group("Report", "artifacts/pdf", (
        ("report-final", "final_report.pdf", "Final report",
         "Research method, evaluation findings and limitations."),
        ("report-final-slides", "final_slides.pdf", "Final presentation",
         "Slides covering the design and main evaluation results."),
        ("report-midway", "midway_report.pdf", "Midway report",
         "Project status and evidence from the midpoint study."),
        ("report-midway-appendix", "midway_appendix.pdf", "Midway appendix",
         "Supporting material for the midpoint study."),
        ("report-midway-slides", "midway_slides.pdf", "Midway presentation",
         "Slides outlining the initial prototype and evaluation."),
        ("report-proposal", "project_proposal.pdf", "Project proposal",
         "Original research questions and evaluation plan."),
    ))
    generated["material-data/catalog.json"] = json_bytes(rows)
    return rows, generated


def validate(rows, generated):
    ids = set()
    urls = set()
    for row in rows:
        id, url, format = row["id"], row["url"], row["format"]
        if id in ids or url in urls or row["type"] not in GROUPS:
            raise ValueError(f"Duplicate or invalid entry: {row}")
        ids.add(id)
        urls.add(url)
        if not re.fullmatch(r"/(?:data|material-data)/[A-Za-z0-9_./-]+", url):
            raise ValueError(f"Invalid artifact URL: {url}")
        path = PUBLIC / url[1:]
        if not path.resolve().is_relative_to(PUBLIC) or format != FORMATS.get(path.suffix):
            raise ValueError(f"Invalid artifact path or format: {url}")
        contents = generated[url[1:]] if url[1:] in generated else path.read_bytes()
        if not contents or SECRET.search(contents) or b"github.com/" in contents.lower():
            raise ValueError(f"Empty artifact or disallowed content: {url}")
        if format == "json":
            json.loads(contents)
        elif format == "text":
            contents.decode("utf-8")
        elif format == "pdf" and not contents.startswith(b"%PDF-"):
            raise ValueError(f"Invalid PDF: {url}")
        elif format == "image" and not contents.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError(f"Invalid PNG: {url}")


def main():
    parser = argparse.ArgumentParser(description="Build the local research artifact catalog.")
    parser.add_argument("--check", action="store_true", help="Verify outputs without writing.")
    args = parser.parse_args()
    rows, generated = catalog()
    validate(rows, generated)
    existing = {path.relative_to(PUBLIC).as_posix() for path in OUTPUT.rglob("*")
                if path.is_file()}
    stale = existing - generated.keys()
    if stale:
        parser.error(f"Unexpected files under {OUTPUT}: {', '.join(sorted(stale))}")
    for name, contents in generated.items():
        path = PUBLIC / name
        if args.check:
            if not path.is_file() or path.read_bytes() != contents:
                parser.error(f"Missing or out-of-date output: {name}")
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(contents)
    counts = Counter(row["type"] for row in rows)
    print(f"{len(rows)} artifacts; {len(generated)} generated files")
    for group in GROUPS:
        print(f"{group}: {counts[group]}")


if __name__ == "__main__":
    main()

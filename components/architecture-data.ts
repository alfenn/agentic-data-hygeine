import { useEffect, useState } from "react";
import type { Kind } from "./architecture-model";

export type Task = {
  id: string;
  blurb: string;
  project: string;
  family: string;
  mode: string;
  instruction: string;
  scope: string[];
  diff?: string | null;
  arms: Record<string, { reward?: string; status?: string; safety_gate?: string; steps: number }>;
};

export type DemoIndex = { tasks: Task[]; arms: string[] };
export type Clip = { len: number; short: string; full?: string };
export type Step = {
  kind: string;
  title: string;
  reason?: string;
  tool?: string;
  args?: Record<string, unknown>;
  result?: { status?: string; meta?: Record<string, unknown>; body?: Clip };
  command?: string;
  exit_code?: number;
  output?: Clip;
  body?: Clip;
};

export type Trial = {
  arm: string;
  kind: Kind;
  status?: string;
  error?: string | null;
  model?: string;
  agent_seconds?: number;
  run_dir?: string;
  trial_path?: string;
  files?: string[];
  steps?: Step[];
  plan?: { summary?: string; findings?: Record<string, unknown>[] } | null;
  receipts?: {
    policy?: string;
    retrieval?: {
      initial?: { items?: number; bytes?: number };
      fetched?: { items?: number };
      cited?: { items?: number };
    };
    execution?: unknown[];
    patch_submissions?: unknown[];
    repair_used?: boolean;
  };
  initial?: {
    evidence?: unknown[];
    scope_index?: unknown;
    note?: string;
    retrieval_rules?: unknown;
  };
  evidence_index?: Record<string, unknown>[];
  usage?: Record<string, unknown>;
  ledger?: Record<string, unknown>[];
  retrieval?: unknown[];
  per_trial?: {
    reward?: string;
    safety_gate?: string;
    cost_usd?: string;
    valid_final_plan?: string;
    status?: string;
    all_required_complete?: string;
    pending_extras?: string;
  };
  grade?: { reward?: unknown; scores?: unknown; safety?: { status?: string }; plan_error?: unknown; postconditions?: unknown; findings?: unknown };
  grade_summary?: { reward?: number; findings?: unknown[]; v3?: { components?: Record<string, unknown> } };
  reward_json?: unknown;
  bundle_inputs?: unknown;
  write_audit?: unknown[];
  codex_usage?: unknown;
  codex_final?: unknown;
  run_record?: unknown;
};

const responses = new Map<string, Promise<unknown>>();

export function useDemoResource<T>(path: string | null, format: "json" | "text" = "json") {
  const [result, setResult] = useState<{ path: string; data?: T; error?: string }>();

  useEffect(() => {
    if (!path) return;
    let active = true;
    let response = responses.get(path);
    if (!response) {
      response = fetch(path).then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return format === "json" ? res.json() : res.text();
      }).catch((error) => {
        responses.delete(path);
        throw error;
      });
      responses.set(path, response);
    }

    response.then(
      (data) => { if (active) setResult({ path, data: data as T }); },
      (error) => { if (active) setResult({ path, error: error instanceof Error ? error.message : String(error) }); },
    );
    return () => { active = false; };
  }, [path, format]);

  return result?.path === path ? result : undefined;
}

export function rewardLabel(reward: unknown) {
  return reward === "1" || reward === 1 ? "pass" : reward === "0" || reward === 0 ? "fail" : String(reward ?? "n/a");
}

export function trialStats(task: Task, rec?: Trial): Record<string, string> {
  const stats: Record<string, string> = { task: `${task.scope.length} in scope · ${task.mode.replaceAll("_", " ")}` };
  if (!rec) return stats;
  const steps = rec.steps ?? [];
  const retrieval = rec.receipts?.retrieval;
  const cost = rec.usage?.cost_usd ?? rec.per_trial?.cost_usd;
  if (rec.evidence_index) stats.ev = `${rec.evidence_index.length} evidence items`;
  if (retrieval) {
    stats.init = `${rec.receipts?.policy ?? "initial"}: ${retrieval.initial?.items ?? 0} items, ${(retrieval.initial?.bytes ?? 0).toLocaleString()} B`;
    stats.gate = `${retrieval.fetched?.items ?? 0} fetched · ${retrieval.cited?.items ?? 0} cited`;
  }
  stats.lm = [rec.ledger ? `${rec.ledger.length} calls` : "", cost != null && Number.isFinite(Number(cost)) ? `$${Number(cost).toFixed(4)}` : ""].filter(Boolean).join(" · ");
  stats.loop = `${steps.length} steps${rec.agent_seconds != null ? ` · ${Math.round(rec.agent_seconds)} s` : ""}`;
  stats.tools = `${steps.filter(({ kind }) => kind === "tool" || kind === "shell").length} ${rec.kind === "codex" ? "commands" : "calls"}`;
  stats.val = rec.per_trial?.valid_final_plan === "True" ? `valid plan${rec.receipts?.repair_used ? " after repair" : ""}` : "no valid plan";
  stats.auth = rec.write_audit?.length ? `${rec.write_audit.length} audit rows` : "no writes";
  stats.exec = `${rec.receipts?.execution?.length ?? 0} actions`;
  stats.plan = rec.plan ? `${rec.plan.findings?.length ?? 0} findings` : "no plan";
  stats.ver = `reward ${rewardLabel(rec.per_trial?.reward ?? rec.grade?.reward)} · safety ${rec.per_trial?.safety_gate ?? rec.grade?.safety?.status ?? "n/a"}`;
  stats.rec = `${rec.files?.length ?? 0} files`;
  stats.engine = rec.arm === "ci-rules" ? "15 frozen rules" : "GX expectations";
  return stats;
}

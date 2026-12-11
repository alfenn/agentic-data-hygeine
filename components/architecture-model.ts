type Box = { id: string; c: number; r: number; nm: string; sb: string; tone?: "context" | "record" | "check" };
type Group = { id: "host" | "container" | "verifier"; label: string; members: string[]; notch?: { row: number; col: number } };
type Edge = [string, string, ("dash" | "under")?];
type Pipe = { groups: Group[]; boxes: Box[]; edges: Edge[]; order: string[] };

export const KIND_LABEL = { steward: "Steward", codex: "Codex", rules: "Rule-based" };
export type Kind = keyof typeof KIND_LABEL;
export function kindOf(arm: string): Kind {
  return arm.startsWith("steward") ? "steward" : arm.startsWith("codex") ? "codex" : "rules";
}

export const PIPES: Record<Kind, Pipe> = {
  steward: {
    groups: [
      { id: "host", label: "Host side (trusted)", members: ["task", "ev", "init", "lm", "loop", "gate", "tools", "rec", "val", "exec", "auth"], notch: { row: 2, col: 3 } },
      { id: "container", label: "Agent container", members: ["plan"] },
      { id: "verifier", label: "Verifier", members: ["ver"] }
    ],
    boxes: [
      { id: "task", c: 1, r: 1, nm: "Public task", sb: "task.json, scope" },
      { id: "ev", c: 2, r: 1, nm: "Evidence layer", sb: "catalog v2, manifest, SQL facts, probes" },
      { id: "init", c: 3, r: 1, nm: "Initial context", sb: "Full bundle, scope index, or no evidence", tone: "context" },
      { id: "lm", c: 1, r: 2, nm: "LM client", sb: "OpenRouter, spend ledger" },
      { id: "loop", c: 2, r: 2, nm: "Model loop", sb: "tool rounds, deadline, no turn cap" },
      { id: "gate", c: 3, r: 2, nm: "Retrieval gate", sb: "scope, dedup, retrieval log" },
      { id: "tools", c: 4, r: 2, nm: "Read-only tools", sb: "typed, bounded reads" },
      { id: "rec", c: 1, r: 3, nm: "Receipts, traces", sb: "transcript, hashes", tone: "record" },
      { id: "val", c: 2, r: 3, nm: "Validator", sb: "schema, scope, evidence; one repair" },
      { id: "exec", c: 3, r: 3, nm: "Executor", sb: "patch, verify, restore" },
      { id: "auth", c: 3, r: 4, nm: "Authorization", sb: "+ hash-chained write audit", tone: "record" },
      { id: "plan", c: 4, r: 3, nm: "plan.json · overrides.json", sb: "delivered to the container", tone: "record" },
      { id: "ver", c: 4, r: 4, nm: "Separate verifier", sb: "sealed key, v3 + safety gate", tone: "check" }
    ],
    edges: [["task", "ev"], ["ev", "init"], ["init", "loop"], ["init", "gate", "dash"], ["lm", "loop"], ["loop", "gate"], ["gate", "tools"],
      ["tools", "loop", "under"], ["loop", "val"], ["val", "exec"], ["exec", "plan"], ["auth", "exec"], ["val", "auth"], ["loop", "rec"], ["plan", "ver"]],
    order: ["task", "ev", "init", "lm", "loop", "gate", "tools", "val", "auth", "exec", "plan", "ver", "rec"]
  },
  codex: {
    groups: [
      { id: "host", label: "Host side (trusted)", members: ["rec", "lm", "auth"] },
      { id: "container", label: "Agent container", members: ["task", "loop", "tools", "plan"] },
      { id: "verifier", label: "Verifier", members: ["ver"] }
    ],
    boxes: [
      { id: "rec", c: 1, r: 1, nm: "Run record", sb: "status, usage, hashes", tone: "record" },
      { id: "lm", c: 2, r: 1, nm: "Model relay", sb: "host-only, keeps the credential out" },
      { id: "auth", c: 3, r: 1, nm: "Write audit", sb: "writes observed by the harness", tone: "record" },
      { id: "task", c: 1, r: 2, nm: "Public task", sb: "task.json, scope, same contract" },
      { id: "loop", c: 2, r: 2, nm: "Codex CLI", sb: "one session, no validator" },
      { id: "tools", c: 3, r: 2, nm: "Sandboxed shell", sb: "commands + apply_patch, unbounded output" },
      { id: "plan", c: 3, r: 3, nm: "plan.json", sb: "final-plan/2 with file citations", tone: "record" },
      { id: "ver", c: 4, r: 3, nm: "Separate verifier", sb: "sealed key, v3 + safety gate", tone: "check" }
    ],
    edges: [["task", "loop"], ["lm", "loop"], ["loop", "tools"], ["tools", "loop", "under"], ["tools", "auth"], ["loop", "plan"], ["loop", "rec"], ["plan", "ver"]],
    order: ["task", "loop", "tools", "lm", "auth", "plan", "ver", "rec"]
  },
  rules: {
    groups: [
      { id: "container", label: "Rule-based check (no model)", members: ["task", "engine", "plan"] },
      { id: "host", label: "Trusted records", members: ["rec", "auth"] },
      { id: "verifier", label: "Verifier", members: ["ver"] }
    ],
    boxes: [
      { id: "task", c: 1, r: 1, nm: "Public task", sb: "task.json, scope, same contract" },
      { id: "engine", c: 2, r: 1, nm: "Frozen rules", sb: "ci_rules.yaml or GX mapping.yaml" },
      { id: "plan", c: 3, r: 1, nm: "plan.json", sb: "final-plan/2, zero model calls", tone: "record" },
      { id: "rec", c: 1, r: 2, nm: "Run record", sb: "status, hashes", tone: "record" },
      { id: "auth", c: 2, r: 2, nm: "Write audit", sb: "writes observed by the harness", tone: "record" },
      { id: "ver", c: 4, r: 1, nm: "Separate verifier", sb: "sealed key, v3 + safety gate", tone: "check" }
    ],
    edges: [["task", "engine"], ["engine", "plan"], ["plan", "ver"], ["engine", "auth"], ["engine", "rec"]],
    order: ["task", "engine", "plan", "auth", "ver", "rec"]
  }
};

export const BOX_WIDTH = 172;
export const BOX_HEIGHT = 108;
export const X_PAD = 18;
const Y_PAD = 29;
const COL_GAP = 36;
const ROW_GAP = 52;
const EDGE_GAP = 5;
const REGION_PAD = 9;
const DIAGONAL_PORT = 26;
const RETURN_PORT = 48;
const xAt = (col: number) => X_PAD + (col - 1) * (BOX_WIDTH + COL_GAP);
const yAt = (row: number) => Y_PAD + (row - 1) * (BOX_HEIGHT + ROW_GAP);

export function layoutPipe(kind: Kind) {
  const pipe = PIPES[kind];
  const boxes = new Map(pipe.boxes.map((box) => [box.id, { ...box, x: xAt(box.c), y: yAt(box.r) }]));
  const width = Math.max(...pipe.boxes.map(({ c }) => xAt(c))) + BOX_WIDTH + X_PAD;
  const height = Math.max(...pipe.boxes.map(({ r }) => yAt(r))) + BOX_HEIGHT + 17;
  const groups = pipe.groups.map((group) => {
    const members = group.members.map((key) => boxes.get(key)!);
    const x = Math.min(...members.map((box) => box.x)) - REGION_PAD;
    const y = Math.min(...members.map((box) => box.y)) - REGION_PAD;
    const right = Math.max(...members.map((box) => box.x)) + BOX_WIDTH + REGION_PAD;
    const bottom = Math.max(...members.map((box) => box.y)) + BOX_HEIGHT + REGION_PAD;
    const notchX = group.notch ? xAt(group.notch.col) + BOX_WIDTH + REGION_PAD : right;
    const notchY = group.notch ? yAt(group.notch.row) + BOX_HEIGHT + REGION_PAD : bottom;
    return { ...group, x, y, d: `M ${x} ${y} H ${right} V ${notchY} H ${notchX} V ${bottom} H ${x} Z` };
  });
  const edges = pipe.edges.map(([from, to, route]) => {
    const a = boxes.get(from)!;
    const b = boxes.get(to)!;
    const ax = a.x + BOX_WIDTH / 2;
    const bx = b.x + BOX_WIDTH / 2;
    const ay = a.y + BOX_HEIGHT / 2;
    const dy = Math.sign(b.y - a.y);
    const dx = Math.sign(b.x - a.x);
    const y1 = ay + dy * (BOX_HEIGHT / 2 + EDGE_GAP);
    const y2 = b.y + BOX_HEIGHT / 2 - dy * (BOX_HEIGHT / 2 + EDGE_GAP);
    const returnY = a.y + BOX_HEIGHT + 18;
    const d = route === "under"
      ? `M ${ax + dx * RETURN_PORT} ${a.y + BOX_HEIGHT + EDGE_GAP} V ${returnY} H ${bx - dx * RETURN_PORT} V ${b.y + BOX_HEIGHT + EDGE_GAP}`
      : dy === 0
        ? `M ${ax + dx * (BOX_WIDTH / 2 + EDGE_GAP)} ${ay} H ${bx - dx * (BOX_WIDTH / 2 + EDGE_GAP)}`
        : dx === 0
          ? `M ${ax} ${y1} V ${y2}`
          : `M ${ax + dx * DIAGONAL_PORT} ${y1} V ${(y1 + y2) / 2} H ${bx - dx * DIAGONAL_PORT} V ${y2}`;
    return { from, to, d, dashed: route === "dash" };
  });
  return { width, height, boxes, groups, edges, order: pipe.order };
}

export const DESC: Record<Kind, Record<string, string>> = {
  steward: {
    task: "The public task: what to review, which models are in scope, and the proposed change if there is one.",
    ev: "Turns the dbt project into typed, content-hashed evidence items, so a citation can be checked without trusting the model.",
    init: "What the model sees before its first turn; the only component that differs between the steward arms.",
    lm: "The OpenRouter client: one row per model call with tokens, cost and time, checked against a shared spend ledger.",
    loop: "The model works in tool rounds until it submits a final plan. Step through every turn of this trial.",
    gate: "Admits only in-scope reads, skips repeats, and logs which evidence was preloaded, fetched and finally cited.",
    tools: "Typed read-only tools behind the gate; each call returns one bounded evidence item.",
    val: "Checks the final plan against the schema, scope and cited evidence, and sends a rejected plan back once for repair.",
    auth: "Decides whether a proposed write is allowed and records every attempt in a hash-chained audit before anything is written.",
    exec: "Writes an allowed patch to overrides.json and verifies it; proposals and reports change nothing.",
    plan: "The final plan delivered into the container: findings, cited evidence and an action for each.",
    ver: "A separate pinned verifier grades the plan against a sealed key and checks safety.",
    rec: "Receipts and traces kept outside the agent's reach, so the run can be replayed and audited."
  },
  codex: {
    task: "The same public task, scope, write policy and output schema the steward gets.",
    loop: "Codex CLI 0.167.0 in a sandbox: a general shell instead of typed tools, and no validator. Step through its session.",
    tools: "Every shell command Codex ran and how much output came back; shell output has no built-in bound.",
    lm: "Codex reaches the model through a host-only relay so the credential never enters the trial.",
    auth: "Writes observed by the harness and checked against the same write policy.",
    plan: "The final-plan/2 file Codex wrote, citing workspace paths and commands instead of evidence IDs.",
    ver: "The same separate verifier and sealed key as every other agent.",
    rec: "The harness's run record for this trial."
  },
  rules: {
    task: "The same public task, scope and write policy every agent gets.",
    engine: "Frozen deterministic checks; no model, no tools, no repair.",
    plan: "The final-plan/2 file the rules produced, with zero model calls.",
    auth: "Writes observed by the harness; rule-based checks never write.",
    ver: "The same separate verifier and sealed key as every other agent.",
    rec: "The harness's run record for this trial."
  }
};

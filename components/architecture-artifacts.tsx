import { useEffect, useState, type ReactNode } from "react";
import { CodeBlock, JsonTree } from "@/components/artifact-view";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { rewardLabel, useDemoResource, type Clip, type Step, type Task, type Trial } from "./architecture-data";

const stepLabels: Record<string, string> = {
  tool: "tool round", shell: "shell", error: "protocol error", final_rejected: "validator rejection",
  final: "final plan", message: "message", reasoning: "reasoning", write: "file change",
};

function Note({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

function Json({ value, empty = "Not recorded." }: { value: unknown; empty?: string }) {
  return value == null ? <Note>{empty}</Note> : <JsonTree value={value} />;
}

function Text({ value, empty = "Not recorded." }: { value?: string | null; empty?: string }) {
  return value ? <CodeBlock code={value} /> : <Note>{empty}</Note>;
}

function Fields({ rows }: { rows: [string, unknown][] }) {
  return (
    <dl className="grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[max-content_minmax(0,1fr)]">
      {rows.filter(([, value]) => value != null && value !== "").map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="font-medium text-muted-foreground">{label}</dt>
          <dd className="min-w-0 break-words">{String(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Clipped({ clip }: { clip?: Clip }) {
  const [expanded, setExpanded] = useState(false);
  if (!clip) return <Note>No output recorded.</Note>;
  const available = clip.full ?? clip.short;
  const text = expanded ? available : clip.short;
  const complete = text.length >= clip.len;
  let content = <CodeBlock code={complete ? text : `${text} …`} />;
  if (complete && /^\s*[\[{]/.test(text)) {
    try { content = <JsonTree value={JSON.parse(text)} />; } catch {}
  }
  if (clip.short.length >= clip.len) return content;
  return (
    <div className="space-y-2">
      {content}
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {available.length > clip.short.length &&
          <Button size="sm" variant="outline" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? "Show less" : "Show more"}
          </Button>}
        {text.length.toLocaleString()} of {clip.len.toLocaleString()} characters{available.length < clip.len ? `; the demo keeps the first ${available.length.toLocaleString()}` : ""}
      </div>
    </div>
  );
}

function Trajectory({ steps, index, onStep }: { steps: Step[]; index: number; onStep: (step: number) => void }) {
  const [playing, setPlaying] = useState(false);
  const step = steps[index];
  const last = steps.length - 1;
  const atEnd = index >= last;

  useEffect(() => {
    if (!playing || atEnd) return;
    const timer = window.setTimeout(() => {
      onStep(index + 1);
      if (index + 1 >= last) setPlaying(false);
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [playing, atEnd, index, last, onStep]);

  if (!step) return <Note>No trajectory was recorded for this trial.</Note>;
  function go(n: number) {
    setPlaying(false);
    onStep(n);
  }

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-1">
        <Button size="sm" variant="outline" disabled={index === 0} onClick={() => go(0)}>First</Button>
        <Button size="sm" variant="outline" disabled={index === 0} onClick={() => go(index - 1)}>Previous</Button>
        <Button size="sm" disabled={last === 0} onClick={() => {
          if (playing) setPlaying(false);
          else { if (atEnd) onStep(0); setPlaying(true); }
        }}>{playing ? "Pause" : "Play"}</Button>
        <Button size="sm" variant="outline" disabled={atEnd} onClick={() => go(index + 1)}>Next</Button>
        <Button size="sm" variant="outline" disabled={atEnd} onClick={() => go(last)}>Last</Button>
        <span className="ml-2 text-sm tabular-nums text-muted-foreground" aria-live="polite">Step {index + 1} of {steps.length}</span>
      </div>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Trajectory steps">
        {steps.map((item, i) => (
          <Button key={i} variant={i === index ? "default" : "outline"} size="sm" aria-current={i === index ? "step" : undefined}
            aria-label={`Step ${i + 1}: ${item.title}`} title={item.title} onClick={() => go(i)}>
            {i + 1}
          </Button>
        ))}
      </div>
      <div key={index} className="min-w-0 space-y-2 rounded-md border p-3">
        <h4 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          {index + 1}. {step.title}
          <Badge variant={["error", "final_rejected"].includes(step.kind) ? "destructive" : "secondary"}>{stepLabels[step.kind] ?? step.kind}</Badge>
        </h4>
        {step.reason && <Note>Reason given: {step.reason}</Note>}
        {step.kind === "tool" ? (
          <>
            {step.args && <><Note>Arguments through the retrieval gate</Note><Json value={step.args} /></>}
            <Note>Result from the read-only tool</Note>
            {step.result && <Fields rows={[
              ["Evidence ID", step.result.meta?.id], ["Kind", step.result.meta?.kind],
              ["Asset", step.result.meta?.asset], ["Source", step.result.meta?.source], ["Status", step.result.status],
            ]} />}
            <Clipped clip={step.result?.body} />
          </>
        ) : step.kind === "shell" ? (
          <>
            <Note>Command</Note>
            <Text value={step.command} />
            <Note>Output{step.exit_code == null ? "" : ` (exit ${step.exit_code})`}</Note>
            <Clipped clip={step.output} />
          </>
        ) : <Clipped clip={step.body} />}
      </div>
    </div>
  );
}

function StepLog({ steps, kinds, onStep }: { steps: Step[]; kinds: string[]; onStep: (index: number) => void }) {
  const matches = steps.map((step, index) => ({ step, index })).filter(({ step }) => kinds.includes(step.kind));
  if (!matches.length) return <Note>No matching events were recorded.</Note>;
  return (
    <Table>
      <TableHeader><TableRow><TableHead>Step</TableHead><TableHead>Event</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
      <TableBody>
        {matches.map(({ step, index }) => (
          <TableRow key={index}>
            <TableCell>
              <Button size="sm" variant="outline" aria-label={`Open step ${index + 1} in the trajectory`} onClick={() => onStep(index)}>{index + 1}</Button>
            </TableCell>
            <TableCell className="whitespace-normal break-all">{step.tool || step.title}</TableCell>
            <TableCell className="whitespace-normal">{step.result?.status ?? (step.exit_code == null ? stepLabels[step.kind] : `exit ${step.exit_code}`)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Config({ name }: { name: string }) {
  const response = useDemoResource<string>(`/data/demo/config/${name}`, "text");
  if (response?.error) return <Note>Could not load {name}: {response.error}</Note>;
  if (!response) return <Note>Loading {name}…</Note>;
  return <Text value={response.data} />;
}

function Findings({ plan }: { plan: Trial["plan"] }) {
  if (!plan) return <Note>No valid final plan was recorded.</Note>;
  const findings = plan.findings ?? [];
  return (
    <div className="space-y-2">
      {plan.summary && <p className="text-sm">{plan.summary}</p>}
      {findings.length ? (
        <Accordion type="multiple" defaultValue={["0"]}>
          {findings.map((finding, index) => (
            <AccordionItem key={index} value={String(index)}>
              <AccordionTrigger>{index + 1}. {String(finding.issue_type ?? "Finding")} · {String(finding.asset ?? "")}</AccordionTrigger>
              <AccordionContent className="space-y-2">
                {finding.claim != null && <p>{String(finding.claim)}</p>}
                <Json value={finding} />
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      ) : <Note>No findings.</Note>}
    </div>
  );
}

type Tab = [label: string, body: ReactNode];
type ArtifactProps = {
  task: Task;
  rec: Trial;
  stage: string;
  index: number;
  onStep: (index: number) => void;
  onJump: (index: number) => void;
};

function artifactTabs({ task, rec, stage, onJump }: ArtifactProps): Tab[] {
  const receipts = rec.receipts;
  const steps = rec.steps ?? [];
  switch (stage) {
    case "task": return [
      ["Task", <div className="space-y-3">
        <Fields rows={[["Task", task.id], ["Project", task.project], ["Issue type", task.family],
          ["Mode", task.mode.replaceAll("_", " ")], ["What happens", task.blurb]]} />
        <Note>Models in scope</Note>
        <div className="flex flex-wrap gap-1">{task.scope.map((asset) => <Badge variant="outline" className="max-w-full break-all whitespace-normal" key={asset}>{asset}</Badge>)}</div>
        <Note>Only the hash of task.json is kept in the trial record, under the verifier’s inputs. These fields come from the task message the steward received.</Note>
      </div>],
      ["Instruction", <Text value={task.instruction} />],
      ["change.diff", <Text value={task.diff} empty="No proposed change. In remediation mode the agent fixes the project as it is." />],
    ];
    case "ev": return [["trusted/steward/evidence.json", <Json value={rec.evidence_index} />]];
    case "init": {
      const initial = rec.initial;
      return [
        ...(initial?.evidence ? [["Full bundle (eager)", <Json value={initial.evidence} />] as Tab]
          : initial?.scope_index ? [["Scope index (selective)", <Json value={initial.scope_index} />] as Tab]
          : initial ? [["Nothing preloaded (tools-only)", <Text value={initial.note} />] as Tab] : []),
        ...(initial?.retrieval_rules ? [["Selective retrieval rules", typeof initial.retrieval_rules === "string"
          ? <Text value={initial.retrieval_rules} /> : <Json value={initial.retrieval_rules} />] as Tab] : []),
        ["Task message as sent", <Json value={initial} />],
        ["receipts: retrieval.initial", <Json value={receipts?.retrieval?.initial} />],
      ];
    }
    case "lm": return [
      ["Usage", <div className="space-y-2">
        <Fields rows={[["Model", rec.model], ["Input tokens", rec.usage?.input_tokens], ["Output tokens", rec.usage?.output_tokens],
          ["Cost (USD)", rec.usage?.cost_usd ?? rec.per_trial?.cost_usd]]} />
        <Json value={rec.usage} />
      </div>],
      rec.kind === "steward" ? ["trusted/lm/ledger.jsonl", <Json value={rec.ledger} />] :
        ["turn.completed usage", <Json value={rec.codex_usage} />],
    ];
    case "gate": return [
      ["Preloaded, fetched, cited", <Json value={receipts?.retrieval} />],
      ["trusted/steward/retrieval.jsonl", <Json value={rec.retrieval} />],
    ];
    case "tools": return [
      [rec.kind === "codex" ? "Commands" : "Tool calls", <StepLog steps={steps} kinds={["tool", "shell", "write"]} onStep={onJump} />],
    ];
    case "val": return [
      ["Outcome", <Fields rows={[
        ["Result", rec.per_trial?.valid_final_plan === "True" ? "Accepted" : "No valid final plan"],
        ["Repair used", receipts?.repair_used], ["Run status", rec.per_trial?.status ?? rec.status], ["Verifier plan error", rec.grade?.plan_error ?? "none"],
      ]} />],
      ["Rejections and errors", <StepLog steps={steps} kinds={["error", "final_rejected"]} onStep={onJump} />],
    ];
    case "auth": return [
      ["trusted/write_audit.jsonl", rec.write_audit?.length ? <Json value={rec.write_audit} /> : <Note>No writes were recorded.</Note>],
      ...(receipts ? [["receipts: patch_submissions", <Json value={receipts.patch_submissions} />] as Tab] : []),
      ["Safety check (grade.json)", <Json value={rec.grade?.safety} />],
    ];
    case "exec": return [
      ["receipts: execution", <div className="space-y-2">
        {receipts?.execution?.length ? <Json value={receipts.execution} /> : <Note>No actions executed.</Note>}
        <Note>overrides.json is not kept in the trial record. The execution list and the write audit are what remain.</Note>
      </div>],
      ["Postconditions (grade.json)", <Json value={rec.grade?.postconditions} />],
    ];
    case "plan": return [
      ["Findings", <Findings plan={rec.plan} />],
      ["agent/plan.json", <Json value={rec.plan} empty="No plan.json in this trial record." />],
      ...(rec.codex_final ? [["Codex final message", <Json value={rec.codex_final} />] as Tab] : []),
    ];
    case "ver": return [
      ["Result", <div className="space-y-2">
        <Fields rows={[
          ["Reward (provisional)", rewardLabel(rec.per_trial?.reward ?? rec.grade?.reward)],
          ["Safety gate", rec.per_trial?.safety_gate ?? rec.grade?.safety?.status],
          ["Valid final plan", rec.per_trial?.valid_final_plan],
          ["All required findings complete", rec.per_trial?.all_required_complete],
          ["Pending extras", rec.per_trial?.pending_extras],
          ["reward.json", rec.reward_json == null ? null : JSON.stringify(rec.reward_json)],
        ]} />
        {rec.per_trial?.reward != null && rec.grade_summary?.reward != null && String(rec.grade_summary.reward) !== rec.per_trial.reward &&
          <Note>The reward above is from a later regrade. The grade.json recorded with the trial says {rec.grade_summary.reward}.</Note>}
        <Json value={rec.grade_summary?.v3?.components ?? rec.grade?.scores} />
      </div>],
      ["Citation checks", <Json value={rec.grade_summary?.findings ?? rec.grade?.findings} />],
      ["verifier/grade.json", <Json value={rec.grade} />],
      ["verifier/bundle/inputs.json", <Json value={rec.bundle_inputs} />],
    ];
    case "rec": return [
      ...(receipts ? [["trusted/steward/receipts.json", <Json value={receipts} />] as Tab] : []),
      ["run_record.json", <Json value={rec.run_record} />],
      ["Trial files", <div className="space-y-2">
        {rec.trial_path && <p className="text-sm break-all"><a className="text-primary underline" href={`https://github.com/alfenn/agentic-catalog-interface/tree/main/${rec.trial_path}`}>{rec.trial_path}</a></p>}
        <div className="flex flex-wrap gap-1">{rec.files?.map((file) => <Badge variant="outline" className="max-w-full break-all whitespace-normal" key={file}>{file}</Badge>)}</div>
        <Note>Project-file hashes in run_record.json, grade.json and inputs.json are omitted in the demo; trajectory outputs are capped.</Note>
      </div>],
    ];
    case "engine": {
      const name = rec.arm === "ci-rules" ? "ci_rules.yaml" : "mapping.yaml";
      return [
        [name, <Config name={name} />],
        ["What fired", <div className="space-y-2">
          <Fields rows={[["Model", "none"], ["Model calls", rec.usage?.llm_calls ?? 0], ["Seconds", rec.agent_seconds]]} />
          <Findings plan={rec.plan} />
          <Note>No separate rule trace is kept. The plan’s evidence lists what fired.</Note>
        </div>],
      ];
    }
    default: return [];
  }
}

export function ArchitectureArtifact(props: ArtifactProps) {
  if (props.stage === "loop") return <Trajectory steps={props.rec.steps ?? []} index={props.index} onStep={props.onStep} />;
  const tabs = artifactTabs(props);
  if (!tabs.length) return <Note>No artifact is available for this stage.</Note>;
  if (tabs.length === 1) return <>{tabs[0][1]}</>;
  return (
    <Tabs key={props.stage} defaultValue={tabs[0][0]}>
      <TabsList aria-label="Stage artifacts" className="h-auto w-fit max-w-full flex-wrap justify-start">
        {tabs.map(([label]) => <TabsTrigger key={label} value={label} className="h-auto whitespace-normal">{label}</TabsTrigger>)}
      </TabsList>
      {tabs.map(([label, body]) => <TabsContent className="min-w-0 pt-2" key={label} value={label}>{body}</TabsContent>)}
    </Tabs>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArchitectureArtifact } from "./architecture-artifacts";
import { rewardLabel, trialStats, useDemoResource, type DemoIndex, type Task, type Trial } from "./architecture-data";
import { ArchitectureDiagram } from "./architecture-diagram";
import { DESC, KIND_LABEL, PIPES, kindOf, type Kind } from "./architecture-model";

type Selection = { task: string; arm: string; stage: string; step: number; cmp: string | null; stepB: number };
const kinds: Kind[] = ["steward", "codex", "rules"];

function normalize(index: DemoIndex, state: Selection): Selection {
  const task = index.tasks.find(({ id }) => id === state.task) ?? index.tasks[0];
  const available = index.arms.filter((arm) => task.arms[arm]);
  const arm = available.includes(state.arm) ? state.arm : available[0];
  const cmp = state.cmp && state.cmp !== arm && available.includes(state.cmp) ? state.cmp : null;
  const stage = PIPES[kindOf(arm)].order.includes(state.stage) ? state.stage : "task";
  return { ...state, task: task.id, arm, cmp, stage };
}

function hashSelection(index: DemoIndex, hash: string) {
  const params = new URLSearchParams(hash.slice(1));
  const step = (name: string) => Math.max(0, Number.parseInt(params.get(name) ?? "0", 10) || 0);
  return normalize(index, {
    task: params.get("task") ?? "",
    arm: params.get("arm") ?? "steward-selective-sol",
    stage: params.get("stage") ?? "task",
    step: step("step"),
    cmp: params.get("cmp"),
    stepB: step("stepB"),
  });
}

function trialUrl(task: string, arm: string) {
  return `/data/demo/${encodeURIComponent(task)}/${encodeURIComponent(arm)}.json`;
}

function StageCard({ task, arm, stage, index, onStep, onJump, resource }: {
  task: Task;
  arm: string;
  stage: string;
  index: number;
  onStep: (index: number) => void;
  onJump: (index: number) => void;
  resource?: { data?: Trial; error?: string };
}) {
  const kind = kindOf(arm);
  const box = PIPES[kind].boxes.find(({ id }) => id === stage);
  return (
    <section className="min-w-0 space-y-4">
      <header className="space-y-2">
        <h3 className="font-semibold text-heading">{box?.nm ?? "Stage unavailable"}</h3>
        <div className="space-y-2 text-sm text-muted-foreground">
          <span className="flex flex-wrap gap-1">
            <Badge variant="secondary">{arm}</Badge>
            <Badge variant="secondary" className={task.arms[arm].reward === "1" ? "tone-sage" : "tone-clay"}>{rewardLabel(task.arms[arm].reward)}</Badge>
          </span>
          <span className="block">{DESC[kind][stage] ?? `${KIND_LABEL[kind]} does not have this stage.`}</span>
        </div>
      </header>
      {box && <div className="min-w-0">
        {resource?.error ? <p role="alert">Could not load trial: {resource.error}</p>
          : resource?.data ? <ArchitectureArtifact task={task} rec={resource.data} stage={stage} index={index} onStep={onStep} onJump={onJump} />
          : <p role="status" className="text-sm text-muted-foreground">Loading trial…</p>}
      </div>}
    </section>
  );
}

function Demo({ index }: { index: DemoIndex }) {
  const [state, setState] = useState(() => hashSelection(index, window.location.hash));
  const task = index.tasks.find(({ id }) => id === state.task)!;
  const kind = kindOf(state.arm);
  const pipe = PIPES[kind];
  const stageIndex = pipe.order.indexOf(state.stage);
  const alternatives = index.arms.filter((arm) => arm !== state.arm && task.arms[arm]);
  const primary = useDemoResource<Trial>(trialUrl(task.id, state.arm));
  const secondary = useDemoResource<Trial>(state.cmp ? trialUrl(task.id, state.cmp) : null);
  const currentStep = Math.min(state.step, Math.max(0, (primary?.data?.steps?.length ?? 0) - 1));
  const compareStep = Math.min(state.stepB, Math.max(0, (secondary?.data?.steps?.length ?? 0) - 1));
  const details = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (details.current) details.current.scrollTop = 0;
  }, [state.task, state.arm, state.stage]);

  const change = useCallback((patch: Partial<Selection>) => {
    setState((current) => normalize(index, { ...current, ...patch }));
  }, [index]);
  const selectStage = useCallback((stage: string) => change({ stage }), [change]);
  const moveStage = useCallback((direction: number) => {
    const next = pipe.order[stageIndex + direction];
    if (next) selectStage(next);
  }, [pipe, selectStage, stageIndex]);
  const setStep = useCallback((step: number) => change({ step }), [change]);
  const setCompareStep = useCallback((stepB: number) => change({ stepB }), [change]);
  const jumpToStep = useCallback((step: number) => change({ stage: "loop", step }), [change]);
  const jumpToCompareStep = useCallback((stepB: number) => change({ stage: "loop", stepB }), [change]);

  useEffect(() => {
    function restoreState() {
      if (new URLSearchParams(window.location.hash.slice(1)).has("task")) setState(hashSelection(index, window.location.hash));
    }
    window.addEventListener("hashchange", restoreState);
    return () => window.removeEventListener("hashchange", restoreState);
  }, [index]);

  useEffect(() => {
    const hash = new URLSearchParams({ task: state.task, arm: state.arm, stage: state.stage });
    if (state.stage === "loop" || state.stage === "tools") hash.set("step", String(primary?.data ? currentStep : state.step));
    if (state.cmp) {
      hash.set("cmp", state.cmp);
      if (state.stage === "loop" || state.stage === "tools") hash.set("stepB", String(secondary?.data ? compareStep : state.stepB));
    }
    window.history.replaceState(window.history.state, "", `#${hash}`);
  }, [state, currentStep, compareStep, primary?.data, secondary?.data]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest("input, select, textarea, [role='tab'], [role='combobox'], [contenteditable='true']")) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        moveStage(event.key === "ArrowLeft" ? -1 : 1);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [moveStage]);

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor="architecture-task">Task</Label>
        <Select value={state.task} onValueChange={(task) => change({ task, step: 0, stepB: 0 })}>
          <SelectTrigger id="architecture-task" className="w-full min-w-0 sm:max-w-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            {index.tasks.map((task) => <SelectItem key={task.id} value={task.id}>{task.project} · {task.family} ({task.id})</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <p className="text-sm text-muted-foreground">
        {task.blurb} <strong className="font-medium text-foreground">{task.project} · {task.family} · {task.mode.replaceAll("_", " ")}</strong>
      </p>
      <div className="flex flex-wrap gap-3" role="group" aria-label="Agent variants">
        {kinds.map((group) => {
          const arms = index.arms.filter((arm) => kindOf(arm) === group && task.arms[arm]);
          if (!arms.length) return null;
          return (
            <div key={group} className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted-foreground">{KIND_LABEL[group]}</span>
              {arms.map((arm) => (
                <Button key={arm} variant="ghost" size="sm" aria-pressed={state.arm === arm}
                  className={state.arm === arm ? (group === "steward" ? "tone-sage" : group === "codex" ? "tone-blue" : "tone-clay") : undefined}
                  onClick={() => change({ arm, step: 0, stepB: 0 })}>
                  {arm.replace(/^steward-/, "")} <span className="text-xs opacity-85">{rewardLabel(task.arms[arm].reward)}</span>
                </Button>
              ))}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor="architecture-compare" className="text-sm">Compare the same stage with</Label>
        <Select value={state.cmp ?? "none"} disabled={!alternatives.length} onValueChange={(arm) => change({ cmp: arm === "none" ? null : arm, stepB: 0 })}>
          <SelectTrigger id="architecture-compare" className="w-fit min-w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No comparison</SelectItem>
            {alternatives.map((arm) => <SelectItem key={arm} value={arm}>{arm} ({rewardLabel(task.arms[arm].reward)})</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="mt-8 grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] xl:items-start">
        <section className="min-w-0 space-y-3 xl:sticky xl:top-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="architecture" className="scroll-mt-10 text-xl font-semibold text-heading">Architecture</h2>
            <Button variant="ghost" size="sm" className="xl:hidden" onClick={() => {
              document.getElementById("step-details")?.scrollIntoView();
              document.getElementById("step-details")?.focus({ preventScroll: true });
            }}>See step details</Button>
          </div>
          <ArchitectureDiagram kind={kind} stage={state.stage} stepKind={primary?.data?.steps?.[currentStep]?.kind}
            stats={trialStats(task, primary?.data)} onSelect={selectStage} />
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Stage navigation">
            <Button variant="ghost" size="sm" disabled={stageIndex === 0} onClick={() => moveStage(-1)}>Previous stage</Button>
            <span className="text-sm tabular-nums text-muted-foreground" aria-live="polite">{stageIndex + 1} of {pipe.order.length}</span>
            <Button variant="secondary" size="sm" className="tone-blue" disabled={stageIndex === pipe.order.length - 1} onClick={() => moveStage(1)}>Next stage</Button>
          </div>
        </section>
        <section className="min-w-0 space-y-3 xl:sticky xl:top-4">
          <h2 id="step-details" tabIndex={-1} className="scroll-mt-10 text-xl font-semibold text-heading">Step details</h2>
          <div ref={details} data-demo-detail className="min-w-0 space-y-6 border-t pt-4 xl:max-h-[calc(100dvh-5rem)] xl:overflow-y-auto xl:overscroll-contain xl:border-l xl:border-t-0 xl:py-1 xl:pr-2 xl:pl-4">
            <StageCard key={`${state.task}/${state.arm}/${state.stage}`} task={task} arm={state.arm} stage={state.stage}
              resource={primary} index={currentStep} onStep={setStep} onJump={jumpToStep} />
            {state.cmp && <div className="border-t pt-5">
              <StageCard key={`${state.task}/${state.cmp}/${state.stage}`} task={task} arm={state.cmp} stage={state.stage}
                resource={secondary} index={compareStep} onStep={setCompareStep} onJump={jumpToCompareStep} />
            </div>}
          </div>
        </section>
      </div>
    </div>
  );
}

export function ArchitectureDemo() {
  const resource = useDemoResource<DemoIndex>("/data/demo/index.json");
  if (resource?.error) return <p role="alert">Could not load demo trials: {resource.error}</p>;
  if (!resource?.data) return <p role="status">Loading demo trials…</p>;
  if (!resource.data.tasks.length) return <p>No demo trials were found.</p>;
  return <Demo index={resource.data} />;
}

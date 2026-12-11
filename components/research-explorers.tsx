"use client"

import { useEffect, useId, useMemo, useState, type ReactNode } from "react"
import { CodeBlock } from "@/components/artifact-view"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

const repo = "https://github.com/alfenn/agentic-catalog-interface/tree/main/"
const arms = [
  ["steward-selective-sol", "Steward harness on Sol; starts from a short index and fetches evidence with read-only tools."],
  ["steward-selective-luna", "Same harness on the smaller Luna model."],
  ["steward-eager-luna", "Steward on Luna with all evidence loaded up front."],
  ["codex-sol", "Codex CLI with a shell over the task files, on Sol."],
  ["ci-rules", "Fixed rule-based checks; no model."],
  ["steward-toolsonly-luna", "Steward on Luna with nothing preloaded; tools only."],
  ["codex-luna", "Codex CLI on Luna."],
  ["gx-only", "Great Expectations data checks; no model."],
] as const
const categoryOrder = [
  "pass", "invalid_final", "safety_gate_fail", "postcondition_fail", "blocking_extra", "inadmissible_action",
  "pending_review_scored_0", "missed_required", "detected_evidence_not_ok", "detected_repair_or_value_not_ok", "incomplete_other",
]
const grid = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,10.5rem),1fr))] gap-4"
const link = "text-primary underline underline-offset-4"
const numeric = "text-right tabular-nums"

type ArmStats = {
  passes: number
  seeded_passes: number
  seeded_n: number
  clean_passes: number
  clean_n: number
  model_arm: boolean
  cost_usd_mean: number
  cost_coverage: string
  agent_seconds_mean: number
}
type Trial = {
  task: string
  arm: string
  project: string
  mode: string
  family: string
  wave: string
  category: string
  reward: number
  agent_seconds: number | null
  cost_usd: number | null
  folder: string | null
}
type TaskSource = {
  id: string
  project: string
  mode: string
  family: string
  wave: string
  scope: string[]
  folder: string
  instruction: number
  passes: Record<string, number>
}
type Task = TaskSource & { n: number; passed: number }
type Filters = Record<string, string>
type Sort<T> = { key: keyof T; direction: 1 | -1 }
type Column<T> = { key: keyof T; label: string; numeric?: boolean; sortable?: boolean }

const trialColumns: Column<Trial>[] = [
  { key: "task", label: "Task" }, { key: "arm", label: "Arm" }, { key: "project", label: "Project" },
  { key: "mode", label: "Mode" }, { key: "family", label: "Family" }, { key: "reward", label: "Result" },
  { key: "category", label: "Category" }, { key: "agent_seconds", label: "Seconds", numeric: true },
  { key: "cost_usd", label: "USD", numeric: true }, { key: "folder", label: "Files" },
]
const taskColumns: Column<Task>[] = [
  { key: "n", label: "#", numeric: true }, { key: "id", label: "Task" },
  { key: "passed", label: "Arms passed", numeric: true }, { key: "project", label: "Project" },
  { key: "mode", label: "Mode" }, { key: "family", label: "Family" },
  { key: "scope", label: "Scope", sortable: false }, { key: "folder", label: "Files", sortable: false },
]
const taskFields = ["q", "project", "mode", "family"]
const trialFields = ["task", "arm", "project", "mode", "family", "outcome", "category", "wave"]
const waves = ["1-24", "25-52", "53-78", "79-104"]

function useData<T>(path: string) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState("")
  useEffect(() => {
    const controller = new AbortController()
    fetch(`/data/${path}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`${path}: ${response.status}`)
        return response.json() as Promise<T>
      })
      .then(setData)
      .catch((reason: Error) => {
        if (reason.name !== "AbortError") setError(`Could not load data: ${reason.message}`)
      })
    return () => controller.abort()
  }, [path])
  return { data, error }
}

function useHashFilters(fields: string[], anchor: string, taskSearch = false) {
  const [filters, setFilters] = useState<Filters>({})
  useEffect(() => {
    function read() {
      const params = new URLSearchParams(window.location.hash.slice(1))
      const next: Filters = Object.fromEntries(fields.flatMap((field) => {
        const value = (taskSearch && field === "q" && params.get("task")) || params.get(field)
        return value ? [[field, value]] : []
      }))
      setFilters(next)
      if (Object.keys(next).length) document.getElementById(anchor)?.scrollIntoView()
    }
    read()
    window.addEventListener("hashchange", read)
    return () => window.removeEventListener("hashchange", read)
  }, [fields, anchor, taskSearch])

  function update(next: Filters) {
    const params = new URLSearchParams()
    for (const field of fields) {
      const value = next[field]?.trim()
      if (!value) continue
      params.set(taskSearch && field === "q" && /^t_[0-9a-f]{12}$/.test(value) ? "task" : field, value)
    }
    window.history.replaceState(
      window.history.state, "", params.size ? `#${params}` : window.location.pathname + window.location.search,
    )
    setFilters(next)
  }
  return { filters, update }
}

function options<T>(rows: T[], key: keyof T) {
  return [...new Set(rows.map((row) => row[key]).filter((value): value is T[keyof T] & string => typeof value === "string"))].sort()
}

function FilterSelect({ label, values, value, onChange }: {
  label: string
  values: readonly string[]
  value?: string
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value && values.includes(value) ? value : "__all"} onValueChange={(next) => onChange(next === "__all" ? "" : next)}>
        <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value="__all">all</SelectItem>
          {values.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

function FilterFooter({ count, reset }: { count: string; reset: () => void }) {
  return (
    <CardFooter className="flex-wrap justify-between gap-3">
      <span className="text-sm text-muted-foreground" aria-live="polite">{count}</span>
      <Button variant="outline" size="sm" onClick={reset}>Reset</Button>
    </CardFooter>
  )
}

function sortRows<T>(rows: T[], sort: Sort<T> | undefined) {
  if (!sort) return rows
  return rows.sort((a, b) => {
    const x = a[sort.key]
    const y = b[sort.key]
    if (x == null) return y == null ? 0 : 1
    if (y == null) return -1
    return (x < y ? -1 : x > y ? 1 : 0) * sort.direction
  })
}

function DataTable<T>({ label, columns, rows, rowKey, cell, sort, setSort }: {
  label: string
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  cell: (row: T, key: keyof T) => ReactNode
  sort?: Sort<T>
  setSort: (sort: Sort<T>) => void
}) {
  return (
    <Card className="gap-0 py-0">
      <Table aria-label={label}>
        <TableHeader>
          <TableRow>
            {columns.map(({ key, label, numeric: number, sortable }) => {
              const active = sort?.key === key
              return (
                <TableHead key={String(key)} scope="col" className={number ? numeric : undefined}
                  aria-sort={active ? sort.direction === 1 ? "ascending" : "descending" : undefined}>
                  {sortable === false ? label : (
                    <Button variant="ghost" size="sm" className="-mx-2"
                      onClick={() => setSort({ key, direction: active && sort.direction === 1 ? -1 : 1 })}>
                      {label}{active && <span aria-hidden="true">{sort.direction === 1 ? "▲" : "▼"}</span>}
                    </Button>
                  )}
                </TableHead>
              )
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={rowKey(row)}>
              {columns.map(({ key, numeric: number }) => (
                <TableCell key={String(key)} className={number ? `${numeric} align-top` : "align-top"}>{cell(row, key)}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  )
}

export function ArmSummary() {
  const { data, error } = useData<{ arms_summary: Record<string, ArmStats> }>("results/summary.json")
  return (
    <Card>
      {data ? (
        <Table aria-label="Headline results">
          <TableHeader>
            <TableRow>
              {["Arm", "What it is", "Passed (of 104)", "Faulty tasks", "Clean tasks", "Cost per task (USD)", "Seconds per task"].map((heading, i) => (
                <TableHead key={heading} scope="col" className={i > 1 ? numeric : undefined}>{heading}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {arms.map(([arm, description]) => {
              const x = data.arms_summary[arm]
              return (
                <TableRow key={arm}>
                  <TableCell><a className={link} href={`#arm=${arm}`}>{arm}</a></TableCell>
                  <TableCell className="min-w-52 whitespace-normal">{description}</TableCell>
                  <TableCell className={numeric}>{x.passes}</TableCell>
                  <TableCell className={numeric}>{x.seeded_passes}/{x.seeded_n}</TableCell>
                  <TableCell className={numeric}>{x.clean_passes}/{x.clean_n}</TableCell>
                  <TableCell className={numeric}>{x.model_arm ? `${x.cost_usd_mean}${x.cost_coverage === "104/104" ? "" : "*"}` : "0"}</TableCell>
                  <TableCell className={numeric}>{x.agent_seconds_mean.toFixed(1)}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      ) : <CardContent role="status">{error || "Loading…"}</CardContent>}
      <CardFooter className="text-sm text-muted-foreground">* Codex cost is averaged over the 50 trials that recorded it.</CardFooter>
    </Card>
  )
}

export function FailureModes() {
  const { data, error } = useData<{ failure_modes: Record<string, { categories: Record<string, number> }> }>("results/stats.json")
  const counts = data?.failure_modes
  const categories = new Set(counts && arms.flatMap(([arm]) => Object.keys(counts[arm].categories)))
  const ordered = [...categoryOrder.filter((category) => categories.delete(category)), ...categories]
  return (
    <Card id="failures" className="py-0">
      <CardContent>
        <Accordion type="single" collapsible>
          <AccordionItem value="failures">
            <AccordionTrigger>Why trials failed, by arm</AccordionTrigger>
            <AccordionContent>
              <p className="mb-3 text-muted-foreground">Each trial gets one outcome category. Click a count to open those trials.</p>
              {counts ? (
                <Table aria-label="Trial outcomes by arm">
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Category</TableHead>
                      {arms.map(([arm]) => <TableHead key={arm} scope="col" className={numeric}>{arm.replace(/^steward-/, "")}</TableHead>)}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ordered.map((category) => (
                      <TableRow key={category}>
                        <TableCell><code>{category}</code></TableCell>
                        {arms.map(([arm]) => {
                          const count = counts[arm].categories[category]
                          return (
                            <TableCell key={arm} className={numeric}>
                              {count ? <a className={link} href={`#arm=${arm}&category=${category}`}>{count}</a> : <span className="text-muted-foreground">0</span>}
                            </TableCell>
                          )
                        })}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : <span role="status">{error || "Loading…"}</span>}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  )
}

export function TrialExplorer() {
  const { data, error } = useData<{ columns: string[]; rows: (string | number | boolean | null)[][] }>("results/trials.json")
  const trials = useMemo(() => data?.rows.map((row) => (
    Object.fromEntries(data.columns.map((column, i) => [column, row[i]])) as Trial
  )) ?? [], [data])
  const { filters, update } = useHashFilters(trialFields, "explorer")
  const [sort, setSort] = useState<Sort<Trial>>()
  const [expandedFilters, setExpandedFilters] = useState<Filters>()
  const showAll = expandedFilters === filters
  const taskId = useId()
  const listId = useId()
  const result = filters.outcome
  const task = filters.task?.trim()
  const matchFields = ["arm", "project", "mode", "family", "wave", "category"] as const
  const rows = sortRows(trials.filter((row) =>
    (!task || row.task.includes(task)) &&
    (!result || (result === "pass") === (row.reward === 1)) &&
    matchFields.every((key) => !filters[key] || filters[key] === row[key])
  ), sort)
  const passes = rows.filter((row) => row.reward === 1).length
  const rate = rows.length ? ` (${(100 * passes / rows.length).toFixed(1)}%)` : ""
  const count = data ? `${rows.length} trials, ${passes} passed${rate}.` : error || "Loading…"
  const limit = 150

  function select(field: string, label: string, values: readonly string[]) {
    return <FilterSelect label={label} values={values} value={filters[field]} onChange={(value) => update({ ...filters, [field]: value })} />
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent>
          <div className={grid}>
            <div className="grid gap-2">
              <Label htmlFor={taskId}>Task</Label>
              <Input id={taskId} list={listId} placeholder="t_…" value={filters.task || ""} onChange={(event) => update({ ...filters, task: event.target.value })} />
              <datalist id={listId}>{options(trials, "task").map((id) => <option key={id} value={id} />)}</datalist>
            </div>
            {select("arm", "Arm", arms.map(([arm]) => arm))}
            {select("project", "Project", options(trials, "project"))}
            {select("mode", "Mode", options(trials, "mode"))}
            {select("family", "Family", options(trials, "family"))}
            {select("outcome", "Result", ["pass", "fail"])}
          </div>
          <Accordion type="single" collapsible>
            <AccordionItem value="filters">
              <AccordionTrigger>More filters</AccordionTrigger>
              <AccordionContent>
                <div className={grid}>
                  {select("category", "Category", options(trials, "category"))}
                  {select("wave", "Wave", options(trials, "wave"))}
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </CardContent>
        <FilterFooter count={count} reset={() => update({})} />
      </Card>
      <DataTable label="Per-trial results" columns={trialColumns} rows={showAll ? rows : rows.slice(0, limit)}
        rowKey={(row) => `${row.task}:${row.arm}`} sort={sort} setSort={setSort}
        cell={(row, key) => {
          switch (key) {
            case "task": return <a className={link} href={`/benchmark#task=${row.task}`}>{row.task}</a>
            case "folder": return row.folder && <a className={link} href={repo + row.folder}>trial</a>
            case "reward": return <Badge variant={row.reward === 1 ? "default" : "outline"}>{row.reward === 1 ? "pass" : "fail"}</Badge>
            case "mode": return <Badge variant="secondary">{row.mode}</Badge>
            default: return row[key]
          }
        }}
      />
      {!showAll && rows.length > limit && <Button variant="outline" onClick={() => setExpandedFilters(filters)}>Show all {rows.length} rows</Button>}
    </div>
  )
}

export function BenchmarkExplorer({ children }: { children: ReactNode }) {
  const { data, error } = useData<{ tasks: TaskSource[]; instructions: string[] }>("benchmark/tasks.json")
  const tasks = useMemo(() => (data?.tasks.slice().sort((a, b) =>
    waves.indexOf(a.wave) - waves.indexOf(b.wave) || a.project.localeCompare(b.project) || a.id.localeCompare(b.id)
  ).map((task, i) => ({ ...task, n: i + 1, passed: Object.values(task.passes).filter((value) => value === 1).length })) ?? []), [data])
  const modes = new Map(tasks.map(({ instruction, mode }) => [instruction, mode]))
  const { filters, update } = useHashFilters(taskFields, "list", true)
  const [sort, setSort] = useState<Sort<Task>>({ key: "n", direction: 1 })
  const searchId = useId()
  const query = filters.q?.trim().toLowerCase()
  const fields = [["project", "Project"], ["mode", "Mode"], ["family", "Family"]] as const
  const rows = sortRows(tasks.filter((task) =>
    (!query || task.id.includes(query) || task.scope.join(" ").toLowerCase().includes(query)) &&
    fields.every(([name]) => !filters[name] || filters[name] === task[name])
  ), sort)

  return (
    <>
      <Card id="instructions" className="mt-6">
        <CardHeader>
          <CardTitle>Instruction the agent sees</CardTitle>
          <CardDescription>One instruction per task mode.</CardDescription>
        </CardHeader>
        <CardContent>
          {data ? (
            <Tabs defaultValue="0">
              <TabsList>
                {data.instructions.map((_, index) => <TabsTrigger key={index} value={String(index)}>{modes.get(index) || "task"}</TabsTrigger>)}
              </TabsList>
              {data.instructions.map((instruction, index) => <TabsContent key={index} value={String(index)}><CodeBlock code={instruction} /></TabsContent>)}
            </Tabs>
          ) : <span role="status">{error || "Loading…"}</span>}
        </CardContent>
      </Card>

      {children}

      <div className="space-y-4">
        <Card>
          <CardContent className={grid}>
            <div className="grid gap-2">
              <Label htmlFor={searchId}>Search</Label>
              <Input id={searchId} placeholder="task id or model" value={filters.q || ""} onChange={(event) => update({ ...filters, q: event.target.value })} />
            </div>
            {fields.map(([name, label]) => (
              <FilterSelect key={name} label={label} values={options(tasks, name)} value={filters[name]}
                onChange={(value) => update({ ...filters, [name]: value })} />
            ))}
          </CardContent>
          <FilterFooter count={data ? `${rows.length} of ${tasks.length} tasks.` : error || "Loading…"} reset={() => update({})} />
        </Card>
        <DataTable label="Benchmark tasks" columns={taskColumns} rows={rows} rowKey={(row) => row.id} sort={sort} setSort={setSort}
          cell={(row, key) => {
            switch (key) {
              case "n":
              case "project": return row[key]
              case "id": return <code id={row.id}>{row.id}</code>
              case "passed": return <a className={link} href={`/results#task=${row.id}`}>{row.passed}/8</a>
              case "mode": return <Badge variant="secondary">{row.mode}</Badge>
              case "family": return <Badge variant={row.family === "clean" ? "outline" : "secondary"}>{row.family}</Badge>
              case "scope": return <ul className="list-disc pl-4">{row.scope.map((model) => <li key={model}>{model.replace(/^model\.[^.]+\./, "")}</li>)}</ul>
              case "folder": return <a className={link} href={repo + row.folder}>task files</a>
              default: return null
            }
          }}
        />
      </div>
    </>
  )
}

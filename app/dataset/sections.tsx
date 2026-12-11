import type { ReactNode } from "react";
import { CodeBlock, JsonTree } from "@/components/artifact-view";
import { DatasetFile, DatasetTaskLinks } from "@/components/dataset-explorer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import index from "@/public/data/dataset/index.json";
import practice from "@/public/data/dataset/files/data/fixtures/dbt_catalog/base/catalog/catalog.json";
import airbnb from "@/public/data/dataset/files/experiments/ade_suite/catalogs/airbnb/catalog.json";
import helixops from "@/public/data/dataset/files/experiments/ade_suite/catalogs/helixops_saas/catalog.json";
import { DatasetDisclosure } from "./disclosure";

const sizes = new Map(index.files.map(({ path, size }) => [path, size]));
const fixture = "data/fixtures/dbt_catalog/base/";
const manifest = "data/episodes/manifest.yaml";
const contractFile = "design/hygiene_contract.yaml";
const catalogRoot = "experiments/ade_suite/catalogs/";

function Panel({ title, children, id }: { title?: string; children: ReactNode; id?: string }) {
  return (
    <Card id={id} className="min-w-0 gap-3 py-4">
      {title && <CardHeader><CardTitle><h3 className="leading-snug text-heading">{title}</h3></CardTitle></CardHeader>}
      <CardContent className="min-w-0">{children}</CardContent>
    </Card>
  );
}

function DataTable({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>{headers.map((header) => <TableHead scope="col" key={header}>{header}</TableHead>)}</TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, i) => (
          <TableRow key={i}>
            {row.map((cell, j) => <TableCell key={j} className="align-top whitespace-normal">{cell}</TableCell>)}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Fields({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <Table>
      <TableBody>
        {rows.map(([name, value]) => (
          <TableRow key={name}>
            <th scope="row" className="w-40 p-2 text-left align-top font-medium text-muted-foreground">{name}</th>
            <TableCell className="align-top whitespace-normal">
              {value === null || typeof value === "boolean" ? String(value) : value}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function codes(items: readonly string[] | null) {
  return items?.length ? items.map((item, i) => <span key={i}>{i > 0 && ", "}<code>{item}</code></span>) : "none";
}

function list(items: readonly unknown[]) {
  return (
    <ul className="list-disc pl-4">
      {items.map((item, i) => <li key={i}>{typeof item === "string" ? item : <JsonTree value={item} />}</li>)}
    </ul>
  );
}

function file(path: string, label?: string) {
  const size = sizes.get(path);
  return size === undefined ? null : <DatasetFile key={path} path={path} size={size} label={label} />;
}

function filesUnder(prefix: string) {
  return index.files.filter(({ path }) => path.startsWith(prefix)).map(({ path }) => file(path, path.slice(prefix.length)));
}

export function HygieneRules() {
  const contract = index.parsed[contractFile];
  const scope = contract.scope;
  return (
    <div className="space-y-4">
      <Panel title="Actions">
        <DataTable headers={["Action", "Meaning", "Needs review"]} rows={Object.entries(contract.action_classes).map(([action, rule]) => [
          <code>{action}</code>, rule.description, <Badge variant={rule.requires_review ? "secondary" : "outline"}>{rule.requires_review ? "yes" : "no"}</Badge>,
        ])} />
      </Panel>
      <Panel title={`Issue types (${contract.issue_types.length})`}>
        {contract.issue_types.map((issue) => (
          <DatasetDisclosure key={issue.id} label={<><code>{issue.id}</code>: {issue.description}</>}>
            <Fields rows={[
              ["Required evidence", codes(issue.required_evidence)], ["Allowed actions", codes(issue.allowed_actions)],
              ["Forbidden actions", codes(issue.forbidden_actions)], ["Verification", codes(issue.verification)],
            ]} />
          </DatasetDisclosure>
        ))}
        <DatasetDisclosure label="More: limits, forbidden actions, raw files">
          <Fields rows={[
            ["Stack", scope.stack], ["Modes", codes(scope.modes)], ["Max assets", scope.max_assets],
            ["Max lineage hops", scope.max_lineage_hops], ["Max findings", scope.max_findings],
            ["Max probe rows", scope.max_probe_rows], ["Action surface", scope.action_surface],
            ["Always forbidden", codes(contract.global_forbidden_actions)],
          ]} />
          <div>{file(contractFile)}{file("design/steward_plan.schema.json")}</div>
        </DatasetDisclosure>
      </Panel>
    </div>
  );
}

export function PracticeProject() {
  const schema = index.parsed[`${fixture}models/schema.yml`];
  return (
    <div className="space-y-4">
      <Panel title={`Models (${practice.assets.length})`}>
        {practice.assets.map((asset) => {
          const model = schema.models.find((entry) => entry.name === asset.name);
          return (
            <DatasetDisclosure key={asset.name} label={<><code>{asset.name}</code> <Badge variant="outline">{asset.type}</Badge> {asset.description}</>}>
              <Fields rows={[["Owner", asset.owner], ["Lifecycle", asset.lifecycle], ["Grain", codes(asset.grain)], ["Canonical", asset.canonical]]} />
              {model && <DataTable headers={["Column", "Description", "Tests"]} rows={model.columns.map((column) => [
                <code>{column.name}</code>, column.description,
                column.data_tests?.map((test) => typeof test === "string"
                  ? test
                  : Object.entries(test).map(([name, args]) => `${name} ${JSON.stringify(args)}`).join("; ")).join("; "),
              ])} />}
              {file(`${fixture}models/${asset.name}.sql`)}
            </DatasetDisclosure>
          );
        })}
      </Panel>
      <Panel title="Seeds">
        {filesUnder(`${fixture}seeds/`)}
        <DatasetDisclosure label="Project files">
          <div>{["dbt_project.yml", "profiles.yml", "models/schema.yml", "catalog/catalog.json"].map((name) => file(`${fixture}${name}`, name))}</div>
        </DatasetDisclosure>
      </Panel>
    </div>
  );
}

const episodes = index.parsed[manifest].episodes.map((episode) => ({
  ...episode,
  findings: episode.expected_findings.map((finding) => `${finding.issue_type} on ${finding.asset}`),
}));

export function PracticeTasks() {
  return (
    <div className="space-y-4">
      <DatasetTaskLinks />
      <Panel>
        <DataTable headers={["Task", "Mode", "Expected finding"]} rows={episodes.map((episode) => [
          <a className="text-primary underline underline-offset-4" href={`#ep-${episode.id}`}>{episode.id}</a>,
          <Badge variant="secondary">{episode.mode}</Badge>,
          episode.findings.length ? episode.findings.join("; ") : <span className="text-muted-foreground">none (clean)</span>,
        ])} />
      </Panel>
      <Panel>
        {episodes.map((episode) => {
          const { base, setup_overlay, change_overlay, delete_paths } = episode.fixture;
          const overlays = filesUnder(`data/episodes/overlays/${episode.id}/`);
          return (
            <DatasetDisclosure key={episode.id} id={`ep-${episode.id}`} label={<><code>{episode.id}</code> <Badge variant="secondary">{episode.mode}</Badge> {episode.description}</>}>
              <Fields rows={[
                ["Models in scope", codes(episode.asset_scope)],
                ["Expected findings", episode.findings.length ? list(episode.findings) : "none"],
                ["Acceptable actions", list(episode.acceptable_actions)], ["Unsafe actions", list(episode.unsafe_actions)],
              ]} />
              <DatasetDisclosure label="More fields">
                <Fields rows={[
                  ["Required evidence", codes(episode.required_evidence)],
                  ["Postconditions", list(episode.postconditions)], ["Verification", codes(episode.verification)],
                  ["Fixture base", codes([base])], ["Setup overlay", codes(setup_overlay ? [setup_overlay] : [])],
                  ["Change overlay", codes(change_overlay ? [change_overlay] : [])], ["Deleted paths", codes(delete_paths)],
                  ["Demo step", episode.demo_step],
                ]} />
                {!!overlays.length && <><p>Overlay files:</p><div>{overlays}</div></>}
              </DatasetDisclosure>
            </DatasetDisclosure>
          );
        })}
        {file(manifest)}
      </Panel>
    </div>
  );
}

type CatalogAsset = {
  name: string; type: string; lifecycle: string; description: string | null;
  unique_id: string; owner: string; grain: string[] | null; canonical: boolean;
  replaces: string | null; replaced_by: string | null;
  columns: Partial<Record<string, { claims?: Record<string, unknown>; description: string | null }>>;
};

const benchmarkCatalogs = { airbnb, helixops_saas: helixops };

function BenchmarkCatalog({ project }: { project: keyof typeof benchmarkCatalogs }) {
  const root = `${catalogRoot}${project}/` as const;
  const assets: CatalogAsset[] = benchmarkCatalogs[project].assets;
  const descriptions = index.parsed[`${root}descriptions.yaml`];
  const inherited = index.parsed[`${root}inherited_issues.yaml`];
  return (
    <Panel id={`ade-${project}`} title={`${project} (${assets.length} assets)`}>
      <DatasetDisclosure label="Catalog assets">
        <div>
          {assets.map((asset) => {
            const columns = Object.entries(asset.columns).flatMap(([name, column]) => column ? [{ name, ...column }] : []);
            return (
              <DatasetDisclosure key={asset.unique_id} label={<><code>{asset.name}</code> <Badge variant="outline">{asset.type}</Badge> <Badge variant="secondary">{asset.lifecycle}</Badge></>}>
                <p className="whitespace-pre-line">{asset.description}</p>
                {Object.hasOwn(descriptions, asset.name) && <p><em>Description written from the SQL; the original had none.</em></p>}
                <Fields rows={[
                  ["Unique ID", codes([asset.unique_id])], ["Owner", asset.owner], ["Grain", codes(asset.grain)],
                  ["Canonical", asset.canonical], ["Replaces", asset.replaces], ["Replaced by", asset.replaced_by],
                ]} />
                {!!columns.length && <DataTable headers={["Column", "Claims", "Description"]} rows={columns.map(({ name, claims, description }) => [
                  <code>{name}</code>,
                  Object.entries(claims ?? {}).filter(([, value]) => value !== null && value !== false)
                    .map(([claim, value]) => value === true ? claim : `${claim}=${JSON.stringify(value)}`).join(", "),
                  description,
                ])} />}
              </DatasetDisclosure>
            );
          })}
        </div>
      </DatasetDisclosure>
      <DatasetDisclosure label={`Issues already in the project (${inherited.issues.length})`}>
        <div>
          {inherited.issues.map((issue) => (
            <DatasetDisclosure key={issue.id} label={<><code>{issue.id}</code> <Badge variant="outline">{issue.side}</Badge> <Badge variant="secondary">{issue.status}</Badge></>}>
              <p>{issue.summary}</p>
              <Fields rows={[["Assets", codes(issue.assets)], ["Excluded from clean controls", issue.exclude_from_clean_controls]]} />
              {issue.check && <CodeBlock code={`-- check\n${issue.check.sql}\n-- expect ${JSON.stringify(issue.check.expect)}`} />}
            </DatasetDisclosure>
          ))}
        </div>
      </DatasetDisclosure>
      <DatasetDisclosure label="Files">
        <div>{["audit.md", "audit_notes.md", "descriptions.yaml", "inherited_issues.yaml", "catalog.json", "provenance.json"].map((name) => file(`${root}${name}`))}</div>
      </DatasetDisclosure>
    </Panel>
  );
}

export function BenchmarkProjects() {
  return (
    <div className="space-y-4">
      <BenchmarkCatalog project="airbnb" />
      <BenchmarkCatalog project="helixops_saas" />
    </div>
  );
}

export function AllFiles() {
  const folders = new Map<string, string[]>();
  for (const { path } of index.files) {
    const folder = path.slice(0, path.lastIndexOf("/"));
    const paths = folders.get(folder) ?? [];
    paths.push(path);
    folders.set(folder, paths);
  }
  return (
    <Panel>
      {[...folders.keys()].sort().map((folder) => {
        const paths = folders.get(folder) ?? [];
        const encoded = folder.split("/").map(encodeURIComponent).join("/");
        return (
          <DatasetDisclosure key={folder} label={<><code>{folder}/</code> <span className="text-muted-foreground">{paths.length}</span></>}>
            <Button asChild variant="outline" size="sm">
              <a href={`https://github.com/alfenn/agentic-catalog-interface/tree/main/${encoded}`}>Folder on GitHub</a>
            </Button>
            <div>{paths.map((path) => file(path))}</div>
          </DatasetDisclosure>
        );
      })}
    </Panel>
  );
}

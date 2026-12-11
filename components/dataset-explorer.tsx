"use client";

import { useEffect, useState } from "react";
import { DatasetDisclosure } from "@/app/dataset/disclosure";
import { CodeBlock, JsonTree } from "@/components/artifact-view";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const datasetGitHub = "https://github.com/alfenn/agentic-catalog-interface";

const fileRequests = new Map<string, Promise<string>>();

function getFile(url: string) {
  const cached = fileRequests.get(url);
  if (cached) return cached;

  const request = fetch(url).then(async (response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.text();
  }).catch((error) => {
    fileRequests.delete(url);
    throw error;
  });
  fileRequests.set(url, request);
  return request;
}

function CsvPreview({ text }: { text: string }) {
  const [headers, ...rows] = text.trim().split(/\r?\n/).map((line) => line.split(","));
  return (
    <Table>
      <TableHeader>
        <TableRow>{headers.map((value, i) => <TableHead key={i} scope="col">{value}</TableHead>)}</TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, i) => (
          <TableRow key={i}>{row.map((value, j) => <TableCell key={j}>{value}</TableCell>)}</TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

type Preview = { text: string; json?: { value: unknown } } | { error: string };

export function DatasetFile({ path, size, label }: { path: string; size: number; label?: string }) {
  const [preview, setPreview] = useState<Preview>();
  const [loading, setLoading] = useState(false);
  const filename = path.split("/").at(-1);
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const url = `/data/dataset/files/${encodedPath}`;

  async function load() {
    if (loading || (preview && !("error" in preview))) return;
    setLoading(true);
    setPreview(undefined);
    try {
      const text = await getFile(url);
      setPreview(path.endsWith(".json") ? { text, json: { value: JSON.parse(text) } } : { text });
    } catch (error) {
      setPreview({ error: error instanceof Error ? error.message : String(error) });
    } finally {
      setLoading(false);
    }
  }

  return (
    <DatasetDisclosure
      label={<>{label ?? filename} <span className="text-muted-foreground">{size < 1024 ? `${size} B` : `${(size / 1024).toFixed(1)} KB`}</span></>}
      onToggle={(event) => {
        if (event.target === event.currentTarget && event.currentTarget.open) void load();
      }}
    >
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm"><a href={url} download={filename}>Download</a></Button>
        <Button asChild variant="outline" size="sm"><a href={`${datasetGitHub}/blob/main/${encodedPath}`}>GitHub</a></Button>
      </div>
      {loading && <p className="text-sm text-muted-foreground" role="status">Loading…</p>}
      {preview && ("error" in preview
        ? <p className="text-sm text-destructive" role="alert">Could not load: {preview.error}</p>
        : preview.json
          ? <JsonTree value={preview.json.value} />
          : path.endsWith(".csv") ? <CsvPreview text={preview.text} /> : <CodeBlock code={preview.text} />)}
    </DatasetDisclosure>
  );
}

export function DatasetTaskLinks() {
  useEffect(() => {
    function openTask() {
      const id = window.location.hash.slice(1);
      if (!id.startsWith("ep-")) return;
      const task = document.getElementById(id);
      if (!(task instanceof HTMLDetailsElement)) return;
      task.open = true;
      task.scrollIntoView();
    }
    openTask();
    window.addEventListener("hashchange", openTask);
    return () => window.removeEventListener("hashchange", openTask);
  }, []);
  return null;
}

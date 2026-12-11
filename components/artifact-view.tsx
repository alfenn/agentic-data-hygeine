"use client";

import { useState } from "react";
import { Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

function JsonBranch({ value, name, root = false }: { value: unknown; name?: string; root?: boolean }) {
  const [open, setOpen] = useState(root);
  const key = name === undefined ? null : <><span className="text-foreground">{name}</span>: </>;
  if (value === null || typeof value !== "object") {
    return (
      <div className="break-all whitespace-pre-wrap">
        {key}<span className={typeof value === "string" ? "text-[var(--json-string)]" : value === null ? "text-muted-foreground" : "text-[var(--json-number)]"}>
          {JSON.stringify(value) ?? String(value)}
        </span>
      </div>
    );
  }
  const array = Array.isArray(value);
  const entries = Object.entries(value);
  return (
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer rounded-sm px-1 hover:bg-background/60">
        {key}<span className="text-muted-foreground">{array ? `[${entries.length} items]` : `{${entries.length} keys}`}</span>
      </summary>
      {open && (
        <div className="ml-2 space-y-1 border-l py-1 pl-3">
          {entries.map(([child, item]) => <JsonBranch key={child} name={child} value={item} />)}
        </div>
      )}
    </details>
  );
}

export function JsonTree({ value }: { value: unknown }) {
  return <div className="max-h-[32rem] overflow-auto rounded-lg border bg-code p-4 font-mono text-xs leading-relaxed"><JsonBranch value={value} root /></div>;
}

export function CodeBlock({ code, children, copy }: { code?: string; children?: React.ReactNode; copy?: boolean }) {
  const [status, setStatus] = useState("Copy");
  return (
    <div className="relative">
      <pre className={`max-h-[32rem] overflow-auto rounded-lg border bg-code p-4 text-xs leading-relaxed ${copy ? "pt-12" : ""}`}>{code === undefined ? children : <code>{code}</code>}</pre>
      {copy && code !== undefined && (
        <Button className="absolute top-2 right-2" type="button" size="sm" variant="outline" onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setStatus("Copied");
          } catch {
            setStatus("Could not copy");
          }
        }}>{status}</Button>
      )}
    </div>
  );
}

export function Figure({ src, alt, caption }: { src: string; alt: string; caption?: React.ReactNode }) {
  return (
    <figure className="not-prose m-0 overflow-hidden rounded-xl border bg-card">
      <Dialog>
        <DialogTrigger asChild>
          <button type="button" aria-label={`Enlarge: ${alt}`} className="group relative grid w-full cursor-zoom-in place-items-center p-3 focus-visible:outline-2 focus-visible:outline-ring">
            <img src={src} alt={alt} loading="lazy" className="m-0 max-h-80 max-w-full rounded-sm bg-white object-contain" />
            <span className="absolute right-4 bottom-4 rounded-md border bg-background p-2 text-foreground opacity-70 group-hover:opacity-100"><Maximize2 aria-hidden="true" className="size-4" /></span>
          </button>
        </DialogTrigger>
        <DialogContent className="gap-0 p-4 sm:max-w-[min(92vw,76rem)]" data-lightbox="">
          <DialogTitle className="sr-only">{alt}</DialogTitle>
          <img src={src} alt={alt} className="mx-auto max-h-[76dvh] max-w-full rounded-sm bg-white object-contain" />
          <DialogDescription className={caption ? "mt-3 text-center text-sm text-foreground" : "sr-only"}>{caption ?? alt}</DialogDescription>
        </DialogContent>
      </Dialog>
      {caption && <figcaption className="border-t px-4 py-3 text-sm text-muted-foreground">{caption}</figcaption>}
    </figure>
  );
}

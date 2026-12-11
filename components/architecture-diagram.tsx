import { useEffect, useId, useRef, useState } from "react";
import { BOX_HEIGHT, BOX_WIDTH, KIND_LABEL, X_PAD, layoutPipe, type Kind } from "./architecture-model";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const regionStyles = {
  host: "fill-[color-mix(in_srgb,var(--tone-sage)_35%,var(--background))] stroke-(--tone-sage-ink)/25",
  container: "fill-[color-mix(in_srgb,var(--tone-blue)_35%,var(--background))] stroke-(--tone-blue-ink)/25",
  verifier: "fill-[color-mix(in_srgb,var(--tone-clay)_35%,var(--background))] stroke-(--tone-clay-ink)/25",
};

const nodeStyles = {
  context: "border-(--tone-clay-ink)/30 bg-(--tone-clay)",
  record: "border-(--tone-sage-ink)/30 bg-(--tone-sage)",
  check: "border-(--tone-blue-ink)/30 bg-(--tone-blue)",
};

type Props = {
  kind: Kind;
  stage: string;
  stepKind?: string;
  stats: Record<string, string>;
  onSelect: (stage: string) => void;
};

export function ArchitectureDiagram({ kind, stage, stepKind, stats, onSelect }: Props) {
  const id = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const selectedBox = useRef<HTMLButtonElement>(null);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [fit, setFit] = useState(true);
  const { boxes, edges, groups, height, order, width } = layoutPipe(kind);
  const canFit = availableWidth >= 570 && availableWidth < width;
  const scale = canFit && fit ? availableWidth / width : 1;
  const overflowing = availableWidth > 0 && availableWidth < width && scale === 1;
  const related = stage !== "loop" ? [] :
    stepKind === "tool" ? ["gate", "tools"] :
    stepKind === "shell" || stepKind === "write" ? ["tools"] :
    stepKind === "final" || stepKind === "final_rejected" ? [kind === "steward" ? "val" : "plan"] :
    stepKind ? ["lm"] : [];
  const active = new Set([stage, ...related]);

  useEffect(() => {
    const scroller = viewport.current;
    if (!scroller) return;
    const measure = () => setAvailableWidth(scroller.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const scroller = viewport.current;
    const box = selectedBox.current;
    if (!scroller || !box) return;
    if (scale < 1) {
      scroller.scrollLeft = 0;
      return;
    }
    const left = box.offsetLeft - X_PAD;
    const right = box.offsetLeft + box.offsetWidth + X_PAD;
    if (left < scroller.scrollLeft) scroller.scrollLeft = left;
    else if (right > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = right - scroller.clientWidth;
  }, [kind, stage, scale]);

  return (
    <div className="min-w-0">
      <div ref={viewport} className="max-w-full overflow-x-auto overscroll-x-contain rounded-lg border bg-background focus-visible:outline-2 focus-visible:outline-ring"
        role="region" aria-label={`${KIND_LABEL[kind]} pipeline diagram`} aria-describedby={overflowing ? `${id}-scroll` : undefined} tabIndex={0}>
        <div className="relative mx-auto overflow-clip" style={{ width: width * scale, height: height * scale }}>
          <div className="absolute top-0 left-0 origin-top-left" style={{ width, height, transform: `scale(${scale})` }}>
          <svg className="pointer-events-none absolute inset-0" width={width} height={height} aria-hidden="true">
            <defs>
              {["normal", "active"].map((tone) => (
                <marker key={tone} id={`${id}-${tone}`} viewBox="0 0 8 8" refX="8" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
                  <path d="M 0 0 L 8 4 L 0 8 Z" className={tone === "active" ? "fill-primary" : "fill-muted-foreground/75"} />
                </marker>
              ))}
            </defs>
            {groups.map(({ id, d }) => (
              <path key={id} d={d} strokeDasharray="4 4" strokeLinejoin="round" className={regionStyles[id]} />
            ))}
            {edges.map(({ from, to, d, dashed }) => {
              const hot = related.length ? active.has(from) && active.has(to) : to === stage;
              return (
                <path key={`${from}-${to}`} data-diagram-edge={`${from}-${to}`} d={d} fill="none"
                  strokeWidth={hot ? 2 : 1.3} strokeDasharray={dashed ? "4 3" : undefined} strokeLinejoin="round"
                  className={hot ? "stroke-primary" : "stroke-muted-foreground/75"} markerEnd={`url(#${id}-${hot ? "active" : "normal"})`} />
              );
            })}
          </svg>
          {groups.map(({ id, label, x, y }) => (
            <span key={id} className="pointer-events-none absolute -translate-y-1/2 whitespace-nowrap rounded-sm bg-background px-1 text-xs text-muted-foreground"
              style={{ left: x + 8, top: y }}>{label}</span>
          ))}
          {order.map((key) => {
            const box = boxes.get(key)!;
            const selected = stage === key;
            return (
              <Button key={key} data-diagram-node={key} ref={selected ? selectedBox : undefined} type="button"
                variant="ghost" aria-pressed={selected} onClick={() => onSelect(key)}
                className={cn("absolute flex flex-col items-start justify-start gap-1 whitespace-normal border px-3 py-2.5 text-left leading-tight transition-colors",
                  "hover:border-primary/60 hover:bg-[color-mix(in_srgb,var(--tone-blue)_68%,var(--card))]",
                  selected ? "border-primary/75 bg-[color-mix(in_srgb,var(--primary)_14%,var(--tone-blue))]" : box.tone ? nodeStyles[box.tone] : "border-border bg-card",
                  !selected && active.has(key) && "border-primary/55 ring-1 ring-primary/45")}
                style={{ left: box.x, top: box.y, width: BOX_WIDTH, height: BOX_HEIGHT }}>
                <span className="text-sm leading-tight font-semibold text-heading">{box.nm}</span>
                <span className="text-xs leading-tight font-normal text-muted-foreground">{box.sb}</span>
                {stats[key] && <span className="mt-auto text-xs leading-tight tabular-nums">{stats[key]}</span>}
              </Button>
            );
          })}
          </div>
        </div>
      </div>
      {(overflowing || canFit) && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2">
          {overflowing && <p id={`${id}-scroll`} className="text-xs text-muted-foreground">Scroll horizontally to see all stages.</p>}
          {canFit && <Button variant="ghost" size="xs" className="ml-auto" onClick={() => setFit(!fit)}>{fit ? "Actual size" : "Fit diagram"}</Button>}
        </div>
      )}
    </div>
  );
}

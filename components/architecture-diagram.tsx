import { useEffect, useId, useRef } from "react";
import { KIND_LABEL, PIPES, type Kind } from "./architecture-model";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const BOX_WIDTH = 146;
const BOX_HEIGHT = 112;
const DX = 176;
const DY = 142;
const X_PAD = 17;
const Y_PAD = 27;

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
  const pipe = PIPES[kind];
  const width = 2 * X_PAD + (pipe.cols - 1) * DX + BOX_WIDTH;
  const height = Y_PAD + (Math.max(...pipe.boxes.map(({ r }) => r)) - 1) * DY + BOX_HEIGHT + 19;
  const boxes = new Map(pipe.boxes.map((box) => [box.id, {
    ...box, x: X_PAD + (box.c - 1) * DX, y: Y_PAD + (box.r - 1) * DY,
  }]));
  const related = stage !== "loop" ? [] :
    stepKind === "tool" ? ["gate", "tools"] :
    stepKind === "shell" || stepKind === "write" ? ["tools"] :
    stepKind === "final" || stepKind === "final_rejected" ? [kind === "steward" ? "val" : "plan"] :
    stepKind ? ["lm"] : [];
  const active = new Set([stage, ...related]);

  useEffect(() => {
    const scroller = viewport.current;
    const box = selectedBox.current;
    if (!scroller || !box) return;
    const left = box.offsetLeft - X_PAD;
    const right = box.offsetLeft + box.offsetWidth + X_PAD;
    if (left < scroller.scrollLeft) scroller.scrollLeft = left;
    else if (right > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = right - scroller.clientWidth;
  }, [kind, stage]);

  return (
    <div ref={viewport} className="overflow-x-auto rounded-lg border bg-background" role="region" aria-label={`${KIND_LABEL[kind]} pipeline diagram`} tabIndex={0}>
      <div className="relative" style={{ width, height }}>
        {pipe.groups.map((group) => {
          const members = group.members.map((key) => boxes.get(key)!);
          const x = Math.min(...members.map((box) => box.x)) - 8;
          const y = Math.min(...members.map((box) => box.y)) - 9;
          const right = Math.max(...members.map((box) => box.x)) + BOX_WIDTH + 8;
          const bottom = Math.max(...members.map((box) => box.y)) + BOX_HEIGHT + 9;
          return (
            <div key={group.id} className={cn("pointer-events-none absolute rounded-lg border border-dashed", group.id === "host" && "bg-muted/40")}
              style={{ left: x, top: y, width: right - x, height: bottom - y }}>
              <span className="absolute -top-2.5 left-2 whitespace-nowrap bg-background px-1 text-xs text-muted-foreground">{group.label}</span>
            </div>
          );
        })}
        <svg className="pointer-events-none absolute inset-0" width={width} height={height} aria-hidden="true">
          <defs>
            {["normal", "active"].map((tone) => (
              <marker key={tone} id={`${id}-${tone}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M 0 0 L 8 4 L 0 8 Z" className={tone === "active" ? "fill-primary" : "fill-muted-foreground"} />
              </marker>
            ))}
          </defs>
          {pipe.edges.map(([from, to, route]) => {
            const a = boxes.get(from)!;
            const b = boxes.get(to)!;
            const ax = a.x + BOX_WIDTH / 2;
            const bx = b.x + BOX_WIDTH / 2;
            const ay = a.y + BOX_HEIGHT / 2;
            const by = b.y + BOX_HEIGHT / 2;
            const direction = Math.sign(b.x - a.x);
            const vertical = Math.sign(b.y - a.y);
            const y1 = ay + vertical * BOX_HEIGHT / 2;
            const y2 = by - vertical * (BOX_HEIGHT / 2 + 2);
            const x1 = ax + direction * BOX_WIDTH / 2;
            const x2 = bx - direction * (BOX_WIDTH / 2 + 2);
            const mid = (y1 + y2) / 2;
            const path = route === "under" ? `M ${ax} ${a.y + BOX_HEIGHT} v 15 H ${bx} V ${b.y + BOX_HEIGHT + 2}` :
              a.y === b.y ? `M ${x1} ${ay} H ${x2}` :
              a.x === b.x ? `M ${ax} ${y1} V ${y2}` :
              `M ${ax} ${y1} V ${mid} H ${bx} V ${y2}`;
            const hot = related.length ? active.has(from) && active.has(to) : to === stage;
            return (
              <path key={`${from}-${to}`} d={path} fill="none" strokeWidth={hot ? 2 : 1.2} strokeDasharray={route === "dash" ? "4 3" : undefined}
                className={hot ? "stroke-primary" : "stroke-muted-foreground/70"} markerEnd={`url(#${id}-${hot ? "active" : "normal"})`} />
            );
          })}
        </svg>
        {pipe.order.map((key) => {
          const box = boxes.get(key)!;
          const selected = stage === key;
          return (
            <Button key={key} ref={selected ? selectedBox : undefined} variant={selected ? "default" : "outline"} aria-pressed={selected} onClick={() => onSelect(key)}
              className={cn("absolute flex flex-col items-start justify-start gap-0.5 whitespace-normal p-2 text-left leading-tight",
                !selected && (box.trust ? "bg-muted" : "bg-card"),
                !selected && box.accent && "border-chart-5",
                !selected && active.has(key) && "ring-2 ring-primary")}
              style={{ left: box.x, top: box.y, width: BOX_WIDTH, height: BOX_HEIGHT }}>
              <span className="text-sm font-semibold">{box.nm}</span>
              <span className={cn("text-xs font-normal", !selected && "text-muted-foreground")}>{box.sb}</span>
              {stats[key] && <span className="mt-auto text-xs tabular-nums">{stats[key]}</span>}
            </Button>
          );
        })}
      </div>
    </div>
  );
}

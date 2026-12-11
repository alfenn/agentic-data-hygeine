import { ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

export function DatasetDisclosure({
  label,
  children,
  ...props
}: ComponentProps<"details"> & { label: ReactNode }) {
  return (
    <details className="border-b last:border-b-0 open:[&>summary>svg]:rotate-180" {...props}>
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 py-3 text-sm font-medium marker:content-none [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 wrap-anywhere">{label}</span>
        <ChevronDown aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      </summary>
      <div className="min-w-0 space-y-3 border-l pb-3 pl-3">{children}</div>
    </details>
  );
}

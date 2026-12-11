import type { MDXComponents } from "mdx/types";
import { CodeBlock, Figure } from "@/components/artifact-view";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function useMDXComponents(): MDXComponents {
  return {
    Figure,
    CodeBlock,
    h1: (props) => <h1 className="mb-4 text-3xl leading-tight font-semibold tracking-tight text-heading sm:text-4xl" {...props} />,
    h2: (props) => <h2 className="mt-9 mb-4 border-b pb-2 text-xl font-semibold tracking-tight text-heading" {...props} />,
    h3: (props) => <h3 className="mt-5 mb-2 text-base font-semibold text-heading" {...props} />,
    p: (props) => <p className="my-3 leading-relaxed" {...props} />,
    ul: (props) => <ul className="my-3 list-disc space-y-1 pl-5" {...props} />,
    ol: (props) => <ol className="my-3 list-decimal space-y-1 pl-5" {...props} />,
    a: (props) => <a className="text-black underline decoration-current/40 underline-offset-4 hover:decoration-current dark:text-heading" {...props} />,
    pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
    table: (props) => <Table {...props} />,
    thead: TableHeader,
    tbody: TableBody,
    tr: TableRow,
    th: TableHead,
    td: TableCell,
  };
}

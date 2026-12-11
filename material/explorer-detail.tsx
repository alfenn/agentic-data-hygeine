"use client";

import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import { artifactCategories, artifactFilename, formatNames, type Artifact } from "./explorer-catalog";

type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
type PreviewState =
  | { status: "loading" | "error" }
  | { status: "json"; data: JsonValue }
  | { status: "text"; data: string };

const monospace = 'ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace';
const childPageSize = 50;

const codeTokens: Record<string, RegExp> = {
  sql: /(--[^\n]*|'(?:''|[^'\n])*'|\b(?:select|from|as|where|case|when|then|else|end|join|on|with|group by|order by|and|or|null|is|union|distinct|having)\b)/gi,
  yaml: /(#.*$|^\s*(?:-\s+)?[\w.-]+(?=:\s|:$)|"(?:\\.|[^"\\])*"|'(?:''|[^'])*'|\b(?:true|false|null)\b)/gi,
  md: /(^#{1,6}\s.*$|`[^`]+`)/g,
};

function TextPreview({ text, filename }: { text: string; filename: string }) {
  const extension = filename.split(".").at(-1)?.toLowerCase() ?? "";
  const tokens = codeTokens[extension === "yml" ? "yaml" : extension];
  return (
    <Box component="pre" sx={{ m: 0, font: "inherit", tabSize: 2 }}>
      {text.split("\n").map((line, index) => (
        <Box component="span" key={index} sx={{ display: "block", minHeight: "1.6em" }}>
          <Box component="span" aria-hidden="true" sx={{ display: "inline-block", minWidth: "4ch", pr: 1, color: "text.secondary", userSelect: "none" }}>{index + 1}</Box>
          {tokens ? line.split(tokens).map((value, i) => i % 2 === 0 ? value : (
            <Box component="span" key={i} sx={{ color: /^--|^#[^#]/.test(value) && extension !== "md"
              ? "text.secondary" : /^['"`]/.test(value) ? "success.main" : "primary.main" }}>{value}</Box>
          )) : index === 0 && extension === "csv" ? <Box component="span" sx={{ color: "primary.main" }}>{line}</Box> : line}
        </Box>
      ))}
    </Box>
  );
}

function JsonNode({ name, value, root = false }: { name?: string; value: JsonValue; root?: boolean }) {
  const [expanded, setExpanded] = useState(root);
  const [limit, setLimit] = useState(childPageSize);
  const label = name !== undefined ? (
    <Box component="span" sx={{ color: "primary.main" }}>
      {JSON.stringify(name)}:{" "}
    </Box>
  ) : null;

  if (value === null || typeof value !== "object") {
    return (
      <Box sx={{ pl: 2, overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>
        {label}
        <Box component="span" sx={{ color: typeof value === "string" ? "success.main" : typeof value === "number" ? "secondary.main" : value === null ? "text.secondary" : "text.primary" }}>
          {JSON.stringify(value)}
        </Box>
      </Box>
    );
  }

  const array = Array.isArray(value);
  const count = array ? value.length : Object.keys(value).length;
  const bracket = array ? ["[", "]"] : ["{", "}"];
  const children = expanded
    ? array
      ? value.slice(0, limit).map((child, index) => [String(index), child] as const)
      : Object.keys(value).slice(0, limit).map((key) => [key, value[key]] as const)
    : [];

  if (!count) {
    return <Box sx={{ pl: 2 }}>{label}{bracket.join("")}</Box>;
  }

  return (
    <Box>
      <ButtonBase
        onClick={() => setExpanded((previous) => !previous)}
        aria-expanded={expanded}
        aria-label={`${expanded ? "Collapse" : "Expand"} ${name ?? `JSON ${array ? "array" : "object"}`}`}
        sx={{
          borderRadius: 1,
          display: "flex",
          gap: 0.5,
          justifyContent: "start",
          maxWidth: "100%",
          px: 0.5,
          py: 0.25,
          textAlign: "left",
          "&:hover, &.Mui-focusVisible": { bgcolor: "action.hover" },
        }}
      >
        <Box component="span" aria-hidden sx={{ width: 12, flexShrink: 0 }}>
          {expanded ? "▾" : "▸"}
        </Box>
        <Box component="span" sx={{ overflowWrap: "anywhere" }}>
          {label}{bracket[0]}
          {!expanded && <Box component="span" sx={{ color: "text.secondary" }}> … {bracket[1]} · {count}</Box>}
        </Box>
      </ButtonBase>
      {expanded && (
        <>
          <Box sx={{ borderLeft: 1, borderColor: "divider", ml: 1.25, pl: 1 }}>
            {children.map(([key, child]) => <JsonNode key={key} name={key} value={child} />)}
            {count > limit && (
              <Button
                size="small"
                onClick={() => setLimit((previous) => previous + childPageSize)}
                sx={{ textTransform: "none" }}
              >
                Show {Math.min(childPageSize, count - limit)} more ({count - limit} remaining)
              </Button>
            )}
          </Box>
          <Box sx={{ pl: 2 }}>{bracket[1]}</Box>
        </>
      )}
    </Box>
  );
}

function CodePreview({ artifact }: { artifact: Artifact }) {
  const [preview, setPreview] = useState<PreviewState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(artifact.url, { signal: controller.signal, redirect: "error" });
        if (!response.ok) throw new Error("Preview unavailable.");
        const content: PreviewState = artifact.format === "json"
          ? { status: "json", data: await response.json() }
          : { status: "text", data: await response.text() };
        if (!controller.signal.aborted) setPreview(content);
      } catch {
        if (!controller.signal.aborted) setPreview({ status: "error" });
      }
    }
    void load();
    return () => controller.abort();
  }, [artifact.format, artifact.url, attempt]);

  if (preview.status === "loading") return <LinearProgress aria-label="Loading artifact preview" />;
  if (preview.status === "error") {
    return (
      <Alert
        severity="warning"
        action={
          <Button color="inherit" size="small" onClick={() => {
            setPreview({ status: "loading" });
            setAttempt((previous) => previous + 1);
          }}>
            Retry
          </Button>
        }
      >
        Couldn’t load this preview.
      </Alert>
    );
  }

  return (
    <Box sx={{ bgcolor: "background.default", maxHeight: "55vh", overflow: "auto", p: 1.5, fontFamily: monospace, fontSize: 13, lineHeight: 1.6 }}>
      {preview.status === "json" && <JsonNode value={preview.data} root />}
      {preview.status === "text" && (
        <TextPreview text={preview.data} filename={artifactFilename(artifact.url)} />
      )}
    </Box>
  );
}

function ImagePreview({ artifact }: { artifact: Artifact }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <Alert severity="warning">Couldn’t load this image.</Alert>;

  return (
    <Box
      component="img"
      src={artifact.url}
      alt={artifact.title}
      onError={() => setFailed(true)}
      sx={{ display: "block", width: "100%", maxHeight: "62vh", objectFit: "contain" }}
    />
  );
}

export default function ArtifactDetail({ artifact, onClose }: { artifact: Artifact; onClose: () => void }) {
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="lg" aria-labelledby="artifact-detail-title">
      <DialogTitle id="artifact-detail-title">{artifact.title}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: "wrap" }}>
            <Chip size="small" label={artifact.type} />
            {artifact.project && <Chip size="small" variant="outlined" label={artifact.project} />}
          </Stack>
          <Typography>{artifact.description}</Typography>
          <Typography color="text.secondary" variant="body2">
            {artifactCategories[artifact.type]}
          </Typography>
          <Box sx={{ border: 1, borderColor: "divider", borderRadius: 2, overflow: "hidden" }}>
            <Stack direction="row" spacing={1} sx={{ px: 1.5, py: 1, alignItems: "center", borderBottom: 1, borderColor: "divider" }}>
              <Typography variant="caption" sx={{ fontWeight: 700 }}>{formatNames[artifact.format]}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ fontFamily: monospace, overflowWrap: "anywhere" }}>
                {artifactFilename(artifact.url)}
              </Typography>
            </Stack>
            {artifact.format === "pdf" && (
              <Box
                component="iframe"
                title={`${artifact.title} PDF preview`}
                src={artifact.url}
                sx={{ display: "block", border: 0, width: "100%", height: "58vh" }}
              />
            )}
            {artifact.format === "image" && <ImagePreview artifact={artifact} />}
            {(artifact.format === "json" || artifact.format === "text") && <CodePreview artifact={artifact} />}
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button href={artifact.url} target="_blank" rel="noopener noreferrer">Open file</Button>
        <Button onClick={onClose} autoFocus>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
} from "@mui/material";
import {
  artifactCategories,
  artifactFilename,
  artifactFormats,
  formatNames,
  parseCatalog,
  type Artifact,
  type ArtifactFormat,
  type ArtifactType,
} from "./explorer-catalog";
import ArtifactDetail from "./explorer-detail";

type SortKey = "title" | "type" | "format" | "project";
type CatalogState = { status: "loading" | "error" } | { status: "ready"; artifacts: Artifact[] };

const categories = Object.keys(artifactCategories) as ArtifactType[];
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const projectColumn = { display: { xs: "none", md: "table-cell" } } as const;
const columns: { key: SortKey; label: string }[] = [
  { key: "title", label: "Artifact" },
  { key: "type", label: "Category" },
  { key: "project", label: "Project" },
  { key: "format", label: "Format" },
];

export default function ArtifactExplorer() {
  const [catalog, setCatalog] = useState<CatalogState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [category, setCategory] = useState<ArtifactType | "">("");
  const [query, setQuery] = useState("");
  const [project, setProject] = useState("");
  const [format, setFormat] = useState<ArtifactFormat | "">("");
  const [sort, setSort] = useState<{ key: SortKey; order: "asc" | "desc" }>({ key: "title", order: "asc" });
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [selected, setSelected] = useState<Artifact | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/material-data/catalog.json", { signal: controller.signal });
        if (!response.ok) throw new Error("Catalog unavailable.");
        const artifacts = parseCatalog(await response.json());
        if (!controller.signal.aborted) setCatalog({ status: "ready", artifacts });
      } catch {
        if (!controller.signal.aborted) setCatalog({ status: "error" });
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  const { entries, projects, counts } = useMemo(() => {
    const artifacts = catalog.status === "ready" ? catalog.artifacts : [];
    const projectNames = new Set<string>();
    const categoryCounts = new Map<ArtifactType, number>();
    const searchable = artifacts.map((artifact) => {
      if (artifact.project) projectNames.add(artifact.project);
      categoryCounts.set(artifact.type, (categoryCounts.get(artifact.type) ?? 0) + 1);
      return {
        artifact,
        searchText: [
          artifact.title,
          artifact.description,
          artifact.type,
          artifact.id,
          artifact.project,
          artifactFilename(artifact.url),
          formatNames[artifact.format],
        ].join(" ").toLowerCase(),
      };
    });
    return { entries: searchable, projects: Array.from(projectNames).sort(collator.compare), counts: categoryCounts };
  }, [catalog]);

  const filtered = useMemo(() => {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return entries
      .filter(({ artifact, searchText }) =>
        (!category || artifact.type === category) &&
        (!project || artifact.project === project) &&
        (!format || artifact.format === format) &&
        terms.every((term) => searchText.includes(term)),
      )
      .map(({ artifact }) => artifact)
      .sort((a, b) => {
        const order = collator.compare(a[sort.key] ?? "", b[sort.key] ?? "");
        return (sort.order === "asc" ? order : -order) || collator.compare(a.title, b.title);
      });
  }, [entries, query, category, project, format, sort]);

  const shown = filtered.slice(page * rowsPerPage, (page + 1) * rowsPerPage);
  const filtersActive = Boolean(query || category || project || format);

  function clearFilters() {
    setQuery("");
    setCategory("");
    setProject("");
    setFormat("");
    setPage(0);
  }

  return (
    <Stack component="section" spacing={2.5} aria-labelledby="artifact-explorer-title">
      <Box>
        <Typography id="artifact-explorer-title" component="h2" variant="h5" sx={{ fontWeight: 700 }}>
          Browse artifacts
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>
          Look up the rules, inputs, and records behind the steward experiment.
        </Typography>
      </Box>
      {catalog.status === "loading" && <LinearProgress aria-label="Loading artifact catalog" />}
      {catalog.status === "error" && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => {
              setCatalog({ status: "loading" });
              setAttempt((previous) => previous + 1);
            }}>
              Retry
            </Button>
          }
        >
          Couldn’t load the artifact catalog.
        </Alert>
      )}
      {catalog.status === "ready" && (
        <>
          <Stack spacing={1.5}>
            <Stack role="group" aria-label="Artifact categories" direction="row" useFlexGap spacing={1} sx={{ flexWrap: "wrap" }}>
              {(["", ...categories] as const).map((value) => {
                const active = category === value;
                const count = value ? counts.get(value) ?? 0 : entries.length;
                return (
                  <Chip
                    key={value}
                    label={`${value || "All categories"} (${count})`}
                    aria-pressed={active}
                    color={active ? "primary" : "default"}
                    variant={active ? "filled" : "outlined"}
                    onClick={() => {
                      setCategory(value);
                      setPage(0);
                    }}
                  />
                );
              })}
            </Stack>
            {category && <Typography color="text.secondary" variant="body2">{artifactCategories[category]}</Typography>}
          </Stack>
          <Paper variant="outlined" sx={{ overflow: "hidden", borderRadius: 2 }}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1.5}
              sx={{ p: 2, alignItems: { sm: "center" } }}
            >
              <TextField
                label="Search artifacts"
                placeholder="Title, description, or file"
                type="search"
                size="small"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(0);
                }}
                sx={{ flex: 1 }}
              />
              <TextField
                id="artifact-project-filter"
                label="Project"
                select
                size="small"
                value={project}
                onChange={(event) => {
                  setProject(event.target.value);
                  setPage(0);
                }}
                slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                sx={{ minWidth: 144 }}
              >
                <MenuItem value="">All projects</MenuItem>
                {projects.map((value) => <MenuItem key={value} value={value}>{value}</MenuItem>)}
              </TextField>
              <TextField
                id="artifact-format-filter"
                label="Format"
                select
                size="small"
                value={format}
                onChange={(event) => {
                  setFormat(event.target.value as ArtifactFormat | "");
                  setPage(0);
                }}
                slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                sx={{ minWidth: 122 }}
              >
                <MenuItem value="">All formats</MenuItem>
                {artifactFormats.map((value) => <MenuItem key={value} value={value}>{formatNames[value]}</MenuItem>)}
              </TextField>
              {filtersActive && <Button onClick={clearFilters} sx={{ flexShrink: 0 }}>Clear filters</Button>}
            </Stack>
            <TableContainer sx={{ borderTop: 1, borderColor: "divider" }}>
              <Table size="small" aria-label="Research artifacts">
                <TableHead sx={{ bgcolor: "action.hover" }}>
                  <TableRow>
                    {columns.map(({ key, label }) => (
                      <TableCell
                        key={key}
                        sortDirection={sort.key === key ? sort.order : false}
                        sx={key === "project" ? projectColumn : undefined}
                      >
                        <TableSortLabel
                          active={sort.key === key}
                          direction={sort.key === key ? sort.order : "asc"}
                          onClick={() => {
                            setSort((previous) => ({
                              key,
                              order: previous.key === key && previous.order === "asc" ? "desc" : "asc",
                            }));
                            setPage(0);
                          }}
                        >
                          {label}
                        </TableSortLabel>
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {shown.map((artifact) => (
                    <TableRow key={artifact.id} hover>
                      <TableCell component="th" scope="row" sx={{ py: 1.25, width: "60%", minWidth: 150 }}>
                        <Button
                          onClick={() => setSelected(artifact)}
                          aria-haspopup="dialog"
                          sx={{ minWidth: 0, p: 0, textTransform: "none", fontWeight: 700, textAlign: "left", justifyContent: "start", overflowWrap: "anywhere", display: "inline" }}
                        >
                          {artifact.title}
                        </Button>
                        <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
                          {artifact.description}
                        </Typography>
                      </TableCell>
                      <TableCell>{artifact.type}</TableCell>
                      <TableCell sx={projectColumn}>{artifact.project || "—"}</TableCell>
                      <TableCell>{formatNames[artifact.format]}</TableCell>
                    </TableRow>
                  ))}
                  {!shown.length && (
                    <TableRow>
                      <TableCell colSpan={columns.length} align="center" sx={{ py: 4 }}>
                        <Typography color="text.secondary">
                          {entries.length ? "No artifacts match these filters." : "No artifacts are available."}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={filtered.length}
              page={page}
              rowsPerPage={rowsPerPage}
              rowsPerPageOptions={[10, 25, 50]}
              onPageChange={(_, nextPage) => setPage(nextPage)}
              onRowsPerPageChange={(event) => {
                setRowsPerPage(Number(event.target.value));
                setPage(0);
              }}
              labelRowsPerPage="Per page:"
              showFirstButton
              showLastButton
              sx={{
                "& .MuiTablePagination-toolbar": { flexWrap: "wrap", justifyContent: "flex-end" },
                "& .MuiTablePagination-actions": { ml: 1 },
                "& .MuiTablePagination-select": { mr: 1 },
              }}
            />
          </Paper>
        </>
      )}
      {selected && <ArtifactDetail key={selected.id} artifact={selected} onClose={() => setSelected(null)} />}
    </Stack>
  );
}

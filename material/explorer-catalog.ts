export const artifactCategories = {
  Contract: "Rules and schemas define what the steward may inspect or write and what the harness can validate.",
  "Experiment result": "Run summaries, scores, and comparisons show how the steward and baselines performed on the same tasks.",
  Trace: "Trial records show what an arm saw, which tools it used, and how its findings and writes were checked.",
  "Dataset task": "A task gives one arm a scoped catalog repair or change review to complete.",
  "Dataset file": "dbt models, catalog metadata, and fixture files are the inputs the steward examines for evidence.",
  Benchmark: "Task inventories and pool counts show what was tested and how cases were distributed.",
  Report: "Reports, slides, and figures explain the system design, evaluation method, and findings.",
};

export const artifactFormats = ["json", "text", "pdf", "image"] as const;

export type ArtifactType = keyof typeof artifactCategories;
export type ArtifactFormat = (typeof artifactFormats)[number];

export interface Artifact {
  id: string;
  title: string;
  type: ArtifactType;
  description: string;
  url: string;
  format: ArtifactFormat;
  project?: string;
}

export const formatNames: Record<ArtifactFormat, string> = {
  json: "JSON",
  text: "Text",
  pdf: "PDF",
  image: "Image",
};

function isLocalPath(path: string) {
  return /^\/(?![/\\])/.test(path.replace(/[\t\n\r]/g, ""));
}

export function parseCatalog(value: unknown): Artifact[] {
  if (!Array.isArray(value)) throw new Error("Expected an artifact list.");

  return value.map((entry: unknown) => {
    if (
      !entry ||
      typeof entry !== "object" ||
      !("id" in entry) ||
      typeof entry.id !== "string" ||
      !("title" in entry) ||
      typeof entry.title !== "string" ||
      !("type" in entry) ||
      typeof entry.type !== "string" ||
      !Object.prototype.hasOwnProperty.call(artifactCategories, entry.type) ||
      !("description" in entry) ||
      typeof entry.description !== "string" ||
      !("url" in entry) ||
      typeof entry.url !== "string" ||
      !isLocalPath(entry.url) ||
      !("format" in entry) ||
      !artifactFormats.some((format) => format === entry.format) ||
      ("project" in entry && typeof entry.project !== "string")
    ) {
      throw new Error("An artifact is missing required catalog metadata.");
    }
    return entry as Artifact;
  });
}

export function artifactFilename(url: string) {
  const name = url.split(/[?#]/)[0].split("/").pop() || "artifact";
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

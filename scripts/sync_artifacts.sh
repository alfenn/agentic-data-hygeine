#!/usr/bin/env bash
# Copy final-report PDFs and figures from agentic-catalog-interface into public/data/artifacts/.
# Usage (from the agentic-data-hygeine root): scripts/sync_artifacts.sh [path-to-agentic-catalog-interface]
# PDF figures are rasterized to PNG with ImageMagick, pdftoppm or sips (macOS), whichever is available.
set -euo pipefail

SRC="${1:-../agentic-catalog-interface}"
DEST="public/data/artifacts"
MAX_BYTES=$((10 * 1024 * 1024))

if [ ! -f "$SRC/writeups/final_report/report/report.md" ]; then
  echo "error: $SRC does not look like an agentic-catalog-interface checkout" >&2
  exit 1
fi
if [ ! -f "vercel.json" ]; then
  echo "error: run from the agentic-data-hygeine root" >&2
  exit 1
fi

mkdir -p "$DEST/pdf" "$DEST/figures"

copy() {
  local from="$SRC/$1" to="$DEST/$2"
  if [ ! -f "$from" ]; then
    echo "skip (missing): $1" >&2
    return
  fi
  local size
  size=$(wc -c < "$from")
  if [ "$size" -gt "$MAX_BYTES" ]; then
    echo "skip (>10MB, link to GitHub instead): $1" >&2
    return
  fi
  cp "$from" "$to"
  echo "copied $1 -> $to"
}

rasterize() {
  local pdf="$DEST/$1" png="$DEST/$2"
  if command -v magick >/dev/null 2>&1; then
    magick -density 200 "$pdf[0]" -background white -flatten "$png"
  elif command -v pdftoppm >/dev/null 2>&1; then
    pdftoppm -png -r 200 -singlefile "$pdf" "${png%.png}"
  elif command -v sips >/dev/null 2>&1; then
    sips -s format png "$pdf" --out "$png" >/dev/null
  else
    echo "warn: no rasterizer for $1; page links to the PDF only" >&2
    return
  fi
  echo "rasterized $1 -> $png"
}

copy writeups/final_report/report/report.pdf pdf/final_report.pdf
copy writeups/final_report/demo/slides.pdf pdf/final_slides.pdf
copy writeups/midway_report/report.pdf pdf/midway_report.pdf
copy writeups/midway_report/appendix.pdf pdf/midway_appendix.pdf
copy writeups/midway_report/demo/slides.pdf pdf/midway_slides.pdf
copy writeups/project_proposal/Agentic_Data_Lake_Metadata_Discovery___project_proposal.pdf pdf/project_proposal.pdf

copy writeups/final_report/report/figures/fig0_mechanism.png figures/fig0_mechanism.png
for f in full104_cost_passes full104_luna full104_actions_score; do
  copy "writeups/final_report/report/figures/$f.pdf" "figures/$f.pdf"
  if [ -f "$DEST/figures/$f.pdf" ]; then rasterize "figures/$f.pdf" "figures/$f.png"; fi
done
for f in architecture full104_matched_pairs luna_eager_selective_slide outcome_grid success_by_category findings_vs_false_alarms; do
  copy "writeups/final_report/demo/figures/$f.png" "figures/slides_$f.png"
done

mkdir -p "$DEST/demo"
copy writeups/final_report/demo/assets/steward_input_trace.html demo/steward_input_trace.html

du -sh "$DEST"

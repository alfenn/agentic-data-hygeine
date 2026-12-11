"use client";

import Link from "next/link";
import { Button, Stack } from "@mui/material";

export function HomeActions() {
  return (
    <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1.5, mt: 3 }}>
      <Button component={Link} href="/demo" variant="contained">Run through the demo</Button>
      <Button component={Link} href="/artifacts" variant="outlined">Browse artifacts</Button>
      <Button href="https://github.com/alfenn/agentic-catalog-interface">GitHub</Button>
    </Stack>
  );
}

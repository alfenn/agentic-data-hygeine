import type { MDXComponents } from "mdx/types";
import { Typography } from "@mui/material";

export function useMDXComponents(): MDXComponents {
  return {
    h1: ({ children, id }) => <Typography id={id} component="h1" variant="h4" gutterBottom>{children}</Typography>,
    p: ({ children }) => <Typography component="p" color="text.secondary" sx={{ mb: 2, maxWidth: "70ch" }}>{children}</Typography>,
  };
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AppBar, Box, Button, Container, CssBaseline, Stack, ToggleButton, ToggleButtonGroup,
  Toolbar, Typography,
} from "@mui/material";
import { createTheme, ThemeProvider, useColorScheme } from "@mui/material/styles";

const theme = createTheme({
  colorSchemes: { light: true, dark: true },
  cssVariables: { colorSchemeSelector: "data" },
  typography: { fontFamily: '"Roboto Variable", Roboto, sans-serif' },
});

const legacyUrl = "https://agentic-data-hygeine-legacy.vercel.app";
const routes = [
  { label: "Home", href: "/" },
  { label: "Interactive demo", href: "/demo" },
  { label: "Artifacts", href: "/artifacts" },
];

function ThemeControl() {
  const { mode, systemMode, setMode } = useColorScheme();
  const active = mode === "system" ? systemMode : mode;
  return (
    <ToggleButtonGroup
      aria-label="Color theme" exclusive size="small" value={active ?? null}
      onChange={(_, value: "light" | "dark" | null) => { if (value) setMode(value); }}
    >
      <ToggleButton value="light">Light</ToggleButton>
      <ToggleButton value="dark">Dark</ToggleButton>
    </ToggleButtonGroup>
  );
}

function Navigation() {
  const path = usePathname();
  return (
    <AppBar position="static" color="default" elevation={0} sx={{ borderBottom: 1, borderColor: "divider" }}>
      <Container maxWidth="lg">
        <Toolbar disableGutters sx={{ flexWrap: "wrap", gap: 1.5, py: 1.5 }}>
          <Typography component="div" variant="subtitle1" sx={{ flexGrow: 1, fontWeight: 600 }}>
            Data Hygeine Steward
          </Typography>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <ThemeControl />
            <Button href={legacyUrl} color="inherit" size="small" variant="outlined">Old version</Button>
          </Stack>
          <Box component="nav" aria-label="Main navigation" sx={{ flexBasis: "100%", display: "flex", flexWrap: "wrap", gap: 0.5 }}>
            {routes.map(({ label, href }) => (
              <Button component={Link} key={href} href={href} color={path === href ? "primary" : "inherit"} aria-current={path === href ? "page" : undefined}
                sx={{ borderRadius: 0, borderBottom: "2px solid", borderColor: path === href ? "primary.main" : "transparent" }}>
                {label}
              </Button>
            ))}
          </Box>
        </Toolbar>
      </Container>
    </AppBar>
  );
}

export function MaterialShell({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider theme={theme} defaultMode="system" disableTransitionOnChange>
      <CssBaseline />
      <Navigation />
      <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, md: 5 } }}>{children}</Container>
    </ThemeProvider>
  );
}

import type { Metadata } from "next";
import InitColorSchemeScript from "@mui/material/InitColorSchemeScript";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import { MaterialShell } from "@/material/site-shell";
import "@fontsource-variable/roboto";

export const metadata: Metadata = {
  title: { default: "Data Hygeine Steward", template: "%s · Data Hygeine Steward" },
  description: "Replay a benchmark run and explore the research artifacts behind Data Hygeine Steward.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <InitColorSchemeScript attribute="data" defaultMode="system" />
        <AppRouterCacheProvider>
          <MaterialShell>{children}</MaterialShell>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}

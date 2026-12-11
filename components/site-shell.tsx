"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeProvider, useTheme } from "next-themes";
import { ChartNoAxesColumn, Database, FolderOpen, House, ListChecks, Moon, PlaySquare, Sun } from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent,
  SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem,
  SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

const pages = [
  { path: "/", name: "Overview", icon: House },
  { path: "/artifacts", name: "Artifacts", icon: FolderOpen },
  { path: "/demo", name: "Interactive demo", icon: PlaySquare },
  { path: "/results", name: "Experiment results", icon: ChartNoAxesColumn },
  { path: "/benchmark", name: "Benchmark", icon: ListChecks },
  { path: "/dataset", name: "Dataset", icon: Database },
];

function Navigation() {
  const path = usePathname();
  const { setOpenMobile } = useSidebar();
  const { resolvedTheme, setTheme } = useTheme();
  const [sections, setSections] = useState<{ id: string; name: string }[]>([]);
  const [active, setActive] = useState("");

  useEffect(() => {
    const main = document.querySelector("#site-content");
    if (!main) return;
    let heads: HTMLElement[] = [];
    function syncActive() {
      let id = "";
      for (const heading of heads) {
        if (heading.getBoundingClientRect().top > 125) break;
        id = heading.id;
      }
      setActive(id);
    }
    function syncSections() {
      heads = Array.from(main!.querySelectorAll<HTMLElement>("h2[id]"));
      const next = heads.map((heading) => ({ id: heading.id, name: heading.textContent?.trim() ?? heading.id }));
      setSections((previous) => previous.length === next.length &&
        previous.every(({ id, name }, index) => id === next[index].id && name === next[index].name) ? previous : next);
      syncActive();
    }
    syncSections();
    const observer = new MutationObserver(syncSections);
    const page = main.querySelector(".page-content");
    if (page) observer.observe(page, { childList: true, subtree: true });
    window.addEventListener("scroll", syncActive, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", syncActive);
    };
  }, [path]);

  return (
    <Sidebar>
      <SidebarHeader className="px-4 pt-5 pb-3">
        <Link href="/" className="font-semibold text-heading" onClick={() => setOpenMobile(false)}>Data Hygeine Steward</Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Project</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {pages.map(({ path: href, name, icon: Icon }) => (
                <SidebarMenuItem key={href}>
                  <SidebarMenuButton asChild isActive={path === href}>
                    <Link href={href} aria-current={path === href ? "page" : undefined} onClick={() => setOpenMobile(false)}><Icon /><span>{name}</span></Link>
                  </SidebarMenuButton>
                  {path === href && sections.length > 0 && (
                    <SidebarMenuSub>
                      {sections.map(({ id, name }) => (
                        <SidebarMenuSubItem key={id}>
                          <SidebarMenuSubButton asChild isActive={active === id}>
                            <a href={`#${id}`} onClick={(event) => {
                              if (window.location.hash.includes("=")) {
                                event.preventDefault();
                                document.getElementById(id)?.scrollIntoView();
                              }
                              setOpenMobile(false);
                            }}>{name}</a>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  )}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
              <Moon className="dark:hidden" /><Sun className="hidden dark:block" /><span>Toggle theme</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipProvider>
        <SidebarProvider>
          <Navigation />
          <SidebarInset id="site-content" className="min-w-0 gap-5 px-5 pt-4 pb-16 sm:px-8 md:px-10 md:pt-10 lg:px-14">
            <SidebarTrigger className="md:hidden" />
            <div className="page-content mx-auto w-full max-w-6xl">{children}</div>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    </ThemeProvider>
  );
}

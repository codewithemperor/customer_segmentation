"use client";

import { LayoutDashboard, Database, Info, Users, X } from "lucide-react";
import { Button } from "@heroui/react";
import { useAppStore, type Section } from "@/stores/app-store";

const NAV_ITEMS: { key: Section; label: string; icon: typeof Database }[] = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "datasets", label: "Datasets", icon: Database },
  // { key: "about", label: "About", icon: Info },
];

/**
 * Sidebar — rendered on a solid primary (teal) background.
 *
 * Text and icons use translucent white so they read clearly on teal and adapt
 * automatically when the primary color flips between light/dark themes. The
 * active nav item gets a brighter white pill; inactive items lighten on hover.
 */
export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const section = useAppStore((s) => s.section);
  const setSection = useAppStore((s) => s.setSection);

  function handleNav(key: Section) {
    setSection(key);
    onNavigate?.();
  }

  return (
    <div className="flex h-full flex-col text-white">
      {/* Brand */}
      <div className="flex h-16 shrink-0 items-center gap-3 px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
          <Users className="h-5 w-5 text-white" />
        </div>
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-semibold">Segmentation</span>
          <span className="text-[11px] text-white/70">Analytics Suite</span>
        </div>
        {onNavigate && (
          <Button
            isIconOnly
            variant="ghost"
            size="sm"
            className="ml-auto text-white md:hidden"
            onPress={onNavigate}
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </Button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 scrollbar-thin">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-white/60">
          Workspace
        </p>
        <ul className="flex flex-col gap-1">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = section === key;
            return (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => handleNav(key)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                    active
                      ? "bg-white font-semibold text-primary shadow-sm"
                      : "text-white/90 hover:bg-white/10 hover:text-white"
                  }`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Footer mini */}
      <div className="shrink-0 px-5 py-3">
        <p className="text-[11px] text-white/60">v1.0 · Academic Project</p>
      </div>
    </div>
  );
}

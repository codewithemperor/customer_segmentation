"use client";

import {
  LayoutDashboard,
  Database,
  Scissors,
  Gauge,
  Info,
  Users,
  X,
} from "lucide-react";
import { Button } from "@heroui/react";
import { useAppStore, type Section } from "@/stores/app-store";

const NAV_ITEMS: { key: Section; label: string; icon: typeof Database }[] = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "datasets", label: "Datasets", icon: Database },
  { key: "segmentation", label: "Segmentation", icon: Scissors },
  { key: "evaluation", label: "Evaluation", icon: Gauge },
  { key: "about", label: "About", icon: Info },
];

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const section = useAppStore((s) => s.section);
  const setSection = useAppStore((s) => s.setSection);

  function handleNav(key: Section) {
    setSection(key);
    onNavigate?.();
  }

  return (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex items-center gap-3 px-5 h-16 border-b border-default-200 shrink-0">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Users className="h-5 w-5" />
        </div>
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-semibold">Segmentation</span>
          <span className="text-[11px] text-default-400">Analytics Suite</span>
        </div>
        {onNavigate && (
          <Button
            isIconOnly
            variant="light"
            size="sm"
            className="ml-auto md:hidden"
            onPress={onNavigate}
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </Button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 scrollbar-thin">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-default-400">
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
                  className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors text-left ${
                    active
                      ? "bg-primary/10 text-primary font-medium"
                      : "text-default-600 hover:bg-default-100 hover:text-default-900"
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
      <div className="border-t border-default-200 px-5 py-3 shrink-0">
        <p className="text-[11px] text-default-400">v1.0 · Academic Project</p>
      </div>
    </div>
  );
}

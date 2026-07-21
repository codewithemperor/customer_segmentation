"use client";

import {
  Avatar,
  Button,
  Dropdown,
  Chip,
} from "@heroui/react";
import { Moon, Sun, LogOut, Menu, Database, User as UserIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { signOut, useSession } from "next-auth/react";
import { useIsHydrated } from "@heroui/react";
import { useAppStore } from "@/stores/app-store";

export function Topbar({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  const { theme, setTheme } = useTheme();
  const { data: session } = useSession();
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);
  const isHydrated = useIsHydrated();

  const isDark = isHydrated && theme === "dark";
  const user = session?.user;
  const initials = (user?.name || user?.email || "U")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-default-200 bg-background/80 px-4 backdrop-blur-md md:px-6">
      {/* Mobile menu */}
      <Button
        isIconOnly
        variant="light"
        size="sm"
        className="md:hidden"
        onPress={onOpenSidebar}
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </Button>

      {/* Active dataset chip */}
      {activeDatasetId ? (
        <Chip
          variant="flat"
          color="primary"
          size="sm"
          className="hidden sm:flex items-center gap-1"
        >
          <Database className="h-3.5 w-3.5" />
          Active dataset loaded
        </Chip>
      ) : (
        <Chip variant="flat" color="warning" size="sm" className="hidden sm:flex">
          No dataset
        </Chip>
      )}

      <div className="ml-auto flex items-center gap-2">
        {/* Theme toggle */}
        <Button
          isIconOnly
          variant="light"
          size="sm"
          onPress={() => setTheme(isDark ? "light" : "dark")}
          aria-label="Toggle theme"
        >
          {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </Button>

        {/* User menu */}
        <Dropdown.Root>
          <Dropdown.Trigger>
            <Button
              variant="light"
              className="flex items-center gap-2 px-2 py-1 h-auto min-w-0"
              aria-label="User menu"
            >
              <Avatar size="sm" color="primary" className="shrink-0">
                <Avatar.Fallback>{initials}</Avatar.Fallback>
              </Avatar>
              <div className="hidden sm:flex flex-col items-start leading-tight min-w-0">
                <span className="text-xs font-medium truncate max-w-[120px]">
                  {user?.name || "Analyst"}
                </span>
                <span className="text-[10px] text-default-400 truncate max-w-[120px]">
                  {user?.email}
                </span>
              </div>
            </Button>
          </Dropdown.Trigger>
          <Dropdown.Popover placement="bottom end">
            <Dropdown.Menu
              onAction={(key) => {
                if (key === "logout") signOut({ callbackUrl: "/" });
              }}
            >
              <Dropdown.Item key="profile" isDisabled>
                <div className="flex flex-col">
                  <span className="text-sm font-medium">{user?.name || "Analyst"}</span>
                  <span className="text-xs text-default-400">{user?.email}</span>
                </div>
              </Dropdown.Item>
              <Dropdown.Item key="role" isDisabled>
                <span className="flex items-center gap-2 text-sm">
                  <UserIcon className="h-4 w-4" />
                  Role: {((user as { role?: string })?.role) || "analyst"}
                </span>
              </Dropdown.Item>
              <Dropdown.Item key="logout">
                <span className="flex items-center gap-2 text-sm text-danger">
                  <LogOut className="h-4 w-4" />
                  Sign out
                </span>
              </Dropdown.Item>
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown.Root>
      </div>
    </header>
  );
}

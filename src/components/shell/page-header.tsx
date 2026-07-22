"use client";

import type { LucideIcon } from "lucide-react";

/**
 * PageHeader — a consistent title block for each top-level page.
 *
 *   ┌──────┐  Title
 *   │ icon │  One-line description
 *   └──────┘
 *
 * Used by the Dashboard, Datasets, and About pages so every page opens with
 * the same visual rhythm. Optional `actions` render on the right (flush on
 * mobile).
 */
export function PageHeader({
  icon: Icon,
  title,
  description,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-0.5 text-sm text-default-500">{description}</p>
        </div>
      </div>
      {actions && (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      )}
    </div>
  );
}

"use client";

import { Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

/**
 * ConfirmDialog — a reusable confirmation modal built on the shadcn
 * AlertDialog (Radix). Radix portals to <body>, so it centers correctly
 * regardless of the app shell's overflow-hidden / h-screen layout — unlike
 * HeroUI's Modal, which was being clipped by the scroll container.
 *
 * Controlled via `open` + `onOpenChange`. `onConfirm` may be async; while it
 * runs the action button shows a spinner and is disabled.
 */
export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "default" renders a primary (teal) button; "danger" renders red. */
  tone?: "default" | "danger";
  onConfirm: () => void | Promise<void>;
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "default",
  onConfirm,
  loading = false,
}: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              // Prevent Radix from auto-closing — let onConfirm decide
              // (e.g. stay open on error, or close on success).
              e.preventDefault();
              onConfirm();
            }}
            disabled={loading}
            className={cn(
              tone === "danger" &&
                "bg-danger text-danger-foreground hover:bg-danger/90 focus-visible:ring-danger"
            )}
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

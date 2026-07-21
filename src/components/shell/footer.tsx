"use client";

import { Heart } from "lucide-react";
import { useAppStore } from "@/stores/app-store";

export function Footer() {
  const section = useAppStore((s) => s.section);
  const activeDatasetId = useAppStore((s) => s.activeDatasetId);

  const year = new Date().getFullYear();

  return (
    <footer className="mt-auto border-t border-default-200 bg-content1/50 backdrop-blur-sm">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-4 md:px-6 py-3 text-xs text-default-500">
        <div className="flex items-center gap-1.5">
          <span>© {year} Customer Segmentation System</span>
          <span className="text-default-300">·</span>
          <span className="flex items-center gap-1">
            Built for academic project
            <Heart className="h-3 w-3 fill-danger text-danger" />
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="capitalize">
            Section: <span className="text-default-700 font-medium">{section}</span>
          </span>
          <span className="text-default-300">·</span>
          <span>
            Dataset:{" "}
            <span
              className={
                activeDatasetId ? "text-primary font-medium" : "text-warning"
              }
            >
              {activeDatasetId ? "loaded" : "none"}
            </span>
          </span>
        </div>
      </div>
    </footer>
  );
}

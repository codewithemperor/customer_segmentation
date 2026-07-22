"use client";

import { Heart } from "lucide-react";

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-8 border-t border-default-200 bg-content1/50 backdrop-blur-sm">
      <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 px-4 md:px-6 py-3 text-xs text-default-400">
        <span>
          © {year} Customer Segmentation System
        </span>
        <span className="hidden sm:inline text-default-300">·</span>
        <span className="flex items-center gap-1">
          Academic project
          <Heart className="h-3 w-3 fill-danger text-danger" />
        </span>
      </div>
    </footer>
  );
}

"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Section =
  | "dashboard"
  | "datasets"
  | "segmentation"
  | "evaluation"
  | "about";

interface AppState {
  // Active navigation section (single-route app)
  section: Section;
  setSection: (s: Section) => void;

  // Active dataset id (shared across all views)
  activeDatasetId: string | null;
  setActiveDataset: (id: string | null) => void;

  // Active segmentation method on dashboard/evaluation
  activeMethod: "rfm" | "kmeans";
  setActiveMethod: (m: "rfm" | "kmeans") => void;

  // K-Means params
  kmeansK: number;
  setKmeansK: (k: number) => void;
  kmeansSeed: number;
  setKmeansSeed: (s: number) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      section: "dashboard",
      setSection: (section) => set({ section }),

      activeDatasetId: null,
      setActiveDataset: (activeDatasetId) => set({ activeDatasetId }),

      activeMethod: "rfm",
      setActiveMethod: (activeMethod) => set({ activeMethod }),

      kmeansK: 4,
      setKmeansK: (kmeansK) => set({ kmeansK }),

      kmeansSeed: 42,
      setKmeansSeed: (kmeansSeed) => set({ kmeansSeed }),
    }),
    {
      name: "css-app-store",
      partialize: (s) => ({
        section: s.section,
        activeDatasetId: s.activeDatasetId,
        activeMethod: s.activeMethod,
        kmeansK: s.kmeansK,
        kmeansSeed: s.kmeansSeed,
      }),
    }
  )
);

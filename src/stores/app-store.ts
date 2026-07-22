"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * Top-level navigation sections.
 *
 * The segmentation + evaluation workflow now lives INSIDE the dashboard as a
 * staged flow (see `WorkflowStage`), so the sidebar only needs three entries.
 */
export type Section = "dashboard" | "datasets" | "about";

/**
 * Stages of the dashboard segmentation workflow.
 *
 * The flow is strictly forward:
 *   idle → choose → segmenting → result → evaluation
 *
 * Any stage can advance to the next; the only way back is `resetWorkflow()`,
 * which returns to `idle` and clears the active dataset. "Skipping" the
 * evaluation step simply means stopping at `result`.
 */
export type WorkflowStage =
  | "idle"
  | "choose"
  | "segmenting"
  | "result"
  | "evaluation";

interface AppState {
  // ── Navigation ─────────────────────────────────────────────────────────
  section: Section;
  setSection: (s: Section) => void;

  // ── Shared dataset ─────────────────────────────────────────────────────
  activeDatasetId: string | null;
  setActiveDataset: (id: string | null) => void;

  // ── K-Means params ─────────────────────────────────────────────────────
  kmeansK: number;
  setKmeansK: (k: number) => void;
  kmeansSeed: number;
  setKmeansSeed: (s: number) => void;

  // ── Dashboard workflow ─────────────────────────────────────────────────
  stage: WorkflowStage;
  setStage: (s: WorkflowStage) => void;
  /** Return to `idle` and clear the active dataset. */
  resetWorkflow: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      section: "dashboard",
      setSection: (section) => set({ section }),

      activeDatasetId: null,
      setActiveDataset: (activeDatasetId) => set({ activeDatasetId }),

      kmeansK: 4,
      setKmeansK: (kmeansK) => set({ kmeansK }),
      kmeansSeed: 42,
      setKmeansSeed: (kmeansSeed) => set({ kmeansSeed }),

      stage: "idle",
      setStage: (stage) => set({ stage }),
      resetWorkflow: () =>
        set({ stage: "idle", activeDatasetId: null }),
    }),
    {
      name: "css-app-store",
      partialize: (s) => ({
        section: s.section,
        activeDatasetId: s.activeDatasetId,
        kmeansK: s.kmeansK,
        kmeansSeed: s.kmeansSeed,
        stage: s.stage,
      }),
    }
  )
);

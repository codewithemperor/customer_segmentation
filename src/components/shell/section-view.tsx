"use client";

import { DatasetsSection } from "@/components/datasets/datasets-section";
import { DashboardSection } from "@/components/dashboard/dashboard-section";
import { AboutSection } from "@/components/about/about-section";
import type { Section } from "@/stores/app-store";

/**
 * SectionView — renders the active top-level page.
 *
 * The segmentation + evaluation workflow lives inside the dashboard now, so
 * only three sections remain.
 */
export function SectionView({ section }: { section: Section }) {
  if (section === "about") return <AboutSection />;
  if (section === "datasets") return <DatasetsSection />;
  return <DashboardSection />;
}

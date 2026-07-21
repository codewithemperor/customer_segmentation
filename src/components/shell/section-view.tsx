"use client";

import { Card } from "@heroui/react";
import {
  LayoutDashboard,
  Database,
  Scissors,
  Gauge,
  Info,
  Construction,
} from "lucide-react";
import type { Section } from "@/stores/app-store";
import { DatasetsSection } from "@/components/datasets/datasets-section";
import { SegmentationSection } from "@/components/segmentation/segmentation-section";
import { DashboardSection } from "@/components/dashboard/dashboard-section";
import { EvaluationSection } from "@/components/evaluation/evaluation-section";
import { AboutSection } from "@/components/about/about-section";

const META: Record<Section, { title: string; icon: typeof Database; description: string }> = {
  dashboard: {
    title: "Dashboard",
    icon: LayoutDashboard,
    description:
      "KPIs, segment distribution, RFM heatmap, cluster scatter, optimal-k diagnostics, and the master customer table.",
  },
  datasets: {
    title: "Datasets",
    icon: Database,
    description:
      "Upload CSV transactional data or load the UCI-style sample dataset.",
  },
  segmentation: {
    title: "Segmentation",
    icon: Scissors,
    description:
      "Preprocess, compute RFM, then segment customers via RFM quintile scoring or K-Means++ clustering with optimal-k diagnostics.",
  },
  evaluation: {
    title: "Evaluation",
    icon: Gauge,
    description:
      "Intrinsic metrics, RFM vs K-Means comparison, crossover matrix, and rule-based segment narratives.",
  },
  about: {
    title: "About",
    icon: Info,
    description:
      "Methodology, algorithms, and design notes for the Customer Segmentation System.",
  },
};

function PlaceholderSection({ section }: { section: Section }) {
  const meta = META[section];
  const Icon = meta.icon;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{meta.title}</h1>
          <p className="text-sm text-default-500">{meta.description}</p>
        </div>
      </div>

      <Card className="border-dashed border-2 border-default-200">
        <Card.Content className="flex flex-col items-center justify-center py-16 gap-4 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-default-100">
            <Construction className="h-8 w-8 text-default-400" />
          </div>
          <div>
            <p className="text-lg font-medium">{meta.title} — under construction</p>
            <p className="text-sm text-default-500 mt-1 max-w-md">
              This section is part of an upcoming development phase. The foundation
              (authentication, layout, navigation) is now in place.
            </p>
          </div>
        </Card.Content>
      </Card>
    </div>
  );
}

export function SectionView({ section }: { section: Section }) {
  if (section === "about") return <AboutSection />;
  if (section === "dashboard") return <DashboardSection />;
  if (section === "datasets") return <DatasetsSection />;
  if (section === "segmentation") return <SegmentationSection />;
  if (section === "evaluation") return <EvaluationSection />;
  return <PlaceholderSection section={section} />;
}

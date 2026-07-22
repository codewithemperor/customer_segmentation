"use client";

import { LayoutDashboard } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { SegmentationWorkflow } from "./segmentation-workflow";

/**
 * DashboardSection — the home of the segmentation workflow.
 *
 * The dashboard IS the workflow now: pick a dataset → segment → evaluate, all
 * in place, forward-only. The sidebar removed the separate Segmentation and
 * Evaluation tabs because they live here as stages.
 */
export function DashboardSection() {
  return (
    <div className="space-y-6">
      <PageHeader
        icon={LayoutDashboard}
        title="Dashboard"
        description="Cluster your customers with K-Means, then explore the results."
      />
      <SegmentationWorkflow />
    </div>
  );
}

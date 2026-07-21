"use client";

import { useState } from "react";
import { Card } from "@heroui/react";
import { Award, Boxes } from "lucide-react";
import { RfmScoringView } from "./rfm-scoring-view";
import { KmeansView } from "./kmeans-view";

type Method = "rfm" | "kmeans";

/**
 * Scoring panel — tabbed container for the two segmentation methods.
 * Phase 4, F4.4.
 */
export function ScoringPanel() {
  const [method, setMethod] = useState<Method>("rfm");

  return (
    <Card className="border border-default-200">
      <Card.Content className="px-6 py-4 space-y-4">
        {/* Tab selector */}
        <div className="flex items-center gap-1 rounded-lg bg-default-100 p-1 w-full sm:w-auto sm:inline-flex">
          <TabButton
            active={method === "rfm"}
            onClick={() => setMethod("rfm")}
            icon={<Award className="h-3.5 w-3.5" />}
            label="RFM Scoring"
          />
          <TabButton
            active={method === "kmeans"}
            onClick={() => setMethod("kmeans")}
            icon={<Boxes className="h-3.5 w-3.5" />}
            label="K-Means"
          />
        </div>

        {method === "rfm" ? <RfmScoringView /> : <KmeansView />}
      </Card.Content>
    </Card>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
        active
          ? "bg-background text-primary shadow-sm"
          : "text-default-500 hover:text-default-700"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

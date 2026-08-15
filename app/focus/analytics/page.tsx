import type { Metadata } from "next";
import { FocusAnalyticsView } from "@/components/focus/analytics/focus-analytics-view";

export const metadata: Metadata = {
  title: "Focus analytics",
};

export default function FocusAnalyticsPage() {
  return <FocusAnalyticsView />;
}

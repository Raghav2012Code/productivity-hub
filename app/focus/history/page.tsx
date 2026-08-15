import type { Metadata } from "next";
import { FocusHistoryView } from "@/components/pomodoro/focus-history-view";

export const metadata: Metadata = {
  title: "Focus history",
};

export default function FocusHistoryPage() {
  return <FocusHistoryView />;
}

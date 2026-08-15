import type { Metadata } from "next";
import { PomodoroView } from "@/components/pomodoro/pomodoro-view";

export const metadata: Metadata = {
  title: "Focus",
};

export default function FocusPage() {
  return <PomodoroView />;
}

"use client";

import { useEffect } from "react";
import { startReminderScheduler } from "@/lib/notifications";
import { getAllHabits } from "@/lib/db";

/**
 * Mounts the foreground reminder scheduler for the app's lifetime. Checks
 * for due habit reminders on an interval while the app is open. Renders
 * nothing.
 */
export function ReminderScheduler() {
  useEffect(() => {
    const stop = startReminderScheduler(() => getAllHabits());
    return stop;
  }, []);

  return null;
}

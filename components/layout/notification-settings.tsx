"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Bell, BellOff, Check, Clock } from "lucide-react";
import type { Habit, HabitReminder } from "@/types";
import { useAllHabits } from "@/hooks/use-all-habits";
import { saveHabit } from "@/lib/db";
import {
  getNotificationPermission,
  getRemindersEnabled,
  isNotificationSupported,
  requestNotificationPermission,
  setRemindersEnabled,
  type NotificationPermissionState,
} from "@/lib/notifications";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Notification settings: permission status, the reminders master switch, and
 * per-habit reminder configuration. Reminder settings are persisted on each
 * habit via `saveHabit`, so they survive refresh and PWA restarts.
 */
export function NotificationSettings() {
  const { habits, state, setHabits } = useAllHabits();
  const [permission, setPermission] = useState<NotificationPermissionState>(
    () => getNotificationPermission(),
  );
  const [remindersEnabled, setRemindersEnabledState] = useState(() =>
    getRemindersEnabled(),
  );

  async function handleRequestPermission() {
    const result = await requestNotificationPermission();
    setPermission(result);
    if (result === "granted") {
      toast.success("Notifications enabled", {
        description: "Habit reminders will appear on time.",
      });
    } else if (result === "denied") {
      toast.error("Notifications blocked", {
        description:
          "Enable notifications in your browser settings to receive reminders.",
      });
    }
  }

  function handleMasterToggle() {
    const next = !remindersEnabled;
    setRemindersEnabled(next);
    setRemindersEnabledState(next);
    if (next) {
      toast.success("Reminders enabled", {
        description: "Habit reminders are turned on.",
      });
    } else {
      toast.success("Reminders disabled", {
        description: "Habit reminders are turned off.",
      });
    }
  }

  async function updateHabitReminder(
    habit: Habit,
    reminder: HabitReminder | undefined,
  ) {
    const updated = { ...habit, reminder, updatedAt: new Date().toISOString() };
    setHabits((prev) => prev.map((h) => (h.id === habit.id ? updated : h)));
    await saveHabit(updated);
  }

  function handleReminderToggle(habit: Habit) {
    if (habit.reminder) {
      void updateHabitReminder(habit, {
        ...habit.reminder,
        enabled: !habit.reminder.enabled,
      });
    } else {
      void updateHabitReminder(habit, { enabled: true, time: "20:00" });
    }
  }

  function handleReminderTime(habit: Habit, time: string) {
    if (!habit.reminder) return;
    void updateHabitReminder(habit, { ...habit.reminder, time });
  }

  const unsupported = !isNotificationSupported();
  const activeHabits = habits.filter((h) => h.status === "active");

  return (
    <Card size="sm" className="rounded-2xl">
      <CardContent className="grid gap-6 py-4">
        <section className="grid gap-3">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <Bell className="size-4" />
            Habit reminders
          </h2>

          {/* Permission status */}
          <div className="grid gap-2 rounded-lg bg-muted/50 p-3">
            {unsupported ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <BellOff className="size-4" />
                Notifications aren&apos;t supported in this browser.
              </p>
            ) : permission === "granted" ? (
              <p className="flex items-center gap-2 text-sm">
                <Check className="size-4 text-emerald-500" />
                Notifications are enabled.
              </p>
            ) : permission === "denied" ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <BellOff className="size-4" />
                Notifications are blocked by your browser. Enable them in
                browser settings to receive reminders.
              </p>
            ) : (
              <div className="grid gap-2">
                <p className="text-sm text-muted-foreground">
                  Enable notifications to receive habit reminders.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-fit"
                  onClick={handleRequestPermission}
                >
                  <Bell className="size-3.5" />
                  Enable notifications
                </Button>
              </div>
            )}
          </div>

          {/* Master switch */}
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="grid gap-0.5">
              <span className="text-sm font-medium">Remind me of habits</span>
              <span className="text-xs text-muted-foreground">
                Only while the app is open.
              </span>
            </span>
            <Checkbox
              checked={remindersEnabled}
              onCheckedChange={handleMasterToggle}
              aria-label="Toggle habit reminders"
            />
          </label>
        </section>

        {/* Per-habit reminders */}
        {state === "ready" && activeHabits.length > 0 && (
          <section className="grid gap-2">
            <h3 className="text-xs font-medium text-muted-foreground">
              Per habit
            </h3>
            <div className="grid gap-2">
              {activeHabits.map((habit) => {
                const reminder = habit.reminder;
                const checked = reminder?.enabled ?? false;
                return (
                  <div
                    key={habit.id}
                    className="grid gap-2 rounded-lg border border-border p-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate text-sm font-medium">
                        {habit.name}
                      </span>
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => handleReminderToggle(habit)}
                        aria-label={`Remind me to ${habit.name}`}
                      />
                    </div>
                    {checked && reminder && (
                      <div className="flex items-center gap-2">
                        <Clock className="size-4 text-muted-foreground" />
                        <Label htmlFor={`reminder-time-${habit.id}`} className="sr-only">
                          Reminder time
                        </Label>
                        <Input
                          id={`reminder-time-${habit.id}`}
                          type="time"
                          value={reminder.time}
                          onChange={(event) =>
                            handleReminderTime(habit, event.target.value)
                          }
                          className="w-32"
                        />
                        <span className="text-xs text-muted-foreground">
                          {reminderHint(habit)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </CardContent>
    </Card>
  );
}

/** Describes when a habit's reminder applies, based on its frequency. */
function reminderHint(habit: Habit): string {
  if (habit.frequency.kind === "everyDay") return "Daily";
  if (habit.frequency.kind === "weekdays") {
    const labels: Record<string, string> = {
      mon: "Mon",
      tue: "Tue",
      wed: "Wed",
      thu: "Thu",
      fri: "Fri",
      sat: "Sat",
      sun: "Sun",
    };
    return habit.frequency.weekdays.map((d) => labels[d]).join(", ");
  }
  return `${habit.frequency.count}× per week`;
}

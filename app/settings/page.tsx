import type { Metadata } from "next";
import { NotificationSettings } from "@/components/layout/notification-settings";

export const metadata: Metadata = {
  title: "Settings",
};

export default function SettingsPage() {
  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="font-heading text-2xl font-medium tracking-tight">
          Settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Reminders and notification preferences.
        </p>
      </header>
      <NotificationSettings />
    </div>
  );
}

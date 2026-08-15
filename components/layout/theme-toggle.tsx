"use client";

import * as React from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type Theme } from "@/lib/theme";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const THEME_OPTIONS: { value: Theme; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
];

function ThemeTriggerIcon({ className }: { className?: string }) {
  const { theme, resolvedTheme } = useTheme();
  const active = THEME_OPTIONS.find((option) => option.value === theme);
  const Icon =
    active?.Icon ??
    (resolvedTheme === "dark" ? THEME_OPTIONS[1].Icon : THEME_OPTIONS[0].Icon);
  return <Icon className={className} />;
}

/**
 * Theme selector for the desktop sidebar. Shows the current theme icon and
 * opens a dropdown with Light / Dark / System. Fully keyboard accessible via
 * the Base UI dropdown primitives.
 */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label="Change theme"
            className="w-full justify-start gap-2.5 px-2.5"
          >
            <ThemeTriggerIcon className="size-4" />
            <span className="text-sm font-medium">Theme</span>
          </Button>
        }
      />
      <DropdownMenuContent align="start" side="right" sideOffset={8}>
        <p className="px-1.5 py-1 text-xs font-medium text-muted-foreground">
          Appearance
        </p>
        <DropdownMenuSeparator />
        {THEME_OPTIONS.map(({ value, label, Icon }) => {
          const selected = theme === value;
          return (
            <DropdownMenuItem
              key={value}
              onClick={() => setTheme(value)}
              className="justify-between"
            >
              <span className="flex items-center gap-2">
                <Icon className="size-4" />
                {label}
              </span>
              {selected && <Check className="size-4 text-primary" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

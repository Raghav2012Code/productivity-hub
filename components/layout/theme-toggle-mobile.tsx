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
 * Compact theme selector for the mobile bottom bar. The bottom bar already
 * has five entries, so this adds a small "Theme" button that opens the same
 * Light / Dark / System menu above it (aligned to the bottom edge).
 */
export function ThemeToggleMobile() {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label="Change theme"
            className="flex h-16 flex-1 flex-col items-center justify-center gap-1 rounded-none text-[11px] font-medium text-muted-foreground hover:text-foreground"
          >
            <ThemeTriggerIcon className="size-5" />
            Theme
          </Button>
        }
      />
      <DropdownMenuContent align="center" side="top" sideOffset={8}>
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

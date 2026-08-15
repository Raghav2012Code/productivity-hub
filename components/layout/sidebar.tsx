"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { NAV_ITEMS } from "./nav-config"
import { ThemeToggle } from "./theme-toggle"
import { DataTransfer } from "./data-transfer"
import { cn } from "@/lib/utils"

/**
 * Persistent left sidebar for desktop (≥ lg). Renders the same navigation
 * entries as the mobile bottom bar plus Tasks, marking the active section
 * with `aria-current`.
 */
export function Sidebar() {
  const pathname = usePathname()

  return (
    <aside className="hidden lg:flex lg:w-56 lg:shrink-0 lg:flex-col lg:border-r lg:border-border">
      <div className="sticky top-0 flex h-dvh flex-col gap-6 px-3 py-6">
        <p className="px-2 font-heading text-sm font-medium tracking-tight">
          Productivity Hub
        </p>
        <nav aria-label="Primary" className="flex flex-col gap-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href)
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                  active
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="size-4" />
                {label}
              </Link>
            )
          })}
        </nav>
        <div className="mt-auto">
          <ThemeToggle />
          <DataTransfer />
        </div>
      </div>
    </aside>
  )
}

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)
}

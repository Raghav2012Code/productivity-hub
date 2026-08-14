"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { MOBILE_NAV_ITEMS } from "./nav-config"
import { ThemeToggleMobile } from "./theme-toggle-mobile"
import { cn } from "@/lib/utils"

/**
 * Fixed bottom navigation for mobile/tablet (< lg). Four entries: Dashboard,
 * Habits, Calendar, Statistics, plus a theme selector. The active section is
 * marked with `aria-current` and styled with the primary foreground.
 */
export function BottomNav() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background/95 backdrop-blur lg:hidden"
    >
      <div className="mx-auto flex h-16 max-w-lg items-stretch justify-around px-2">
        {MOBILE_NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href)
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                active ? "text-foreground" : "text-muted-foreground"
              )}
            >
              <Icon className="size-5" />
              {label}
            </Link>
          )
        })}
        <ThemeToggleMobile />
      </div>
    </nav>
  )
}

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)
}

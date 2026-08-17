import {
  CalendarDays,
  ClipboardList,
  Gauge,
  House,
  ListTodo,
  Repeat,
  Settings,
  Timer,
  TrendingUp,
  type LucideIcon,
} from "lucide-react"

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  /** Shown in the mobile bottom bar (4 items; Tasks is hidden there and Today takes its slot). */
  mobile: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: House, mobile: true },
  { href: "/today", label: "Today", icon: ClipboardList, mobile: true },
  { href: "/habits", label: "Habits", icon: Repeat, mobile: true },
  { href: "/tasks", label: "Tasks", icon: ListTodo, mobile: false },
  { href: "/focus", label: "Focus", icon: Timer, mobile: false },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, mobile: true },
  { href: "/statistics", label: "Statistics", icon: TrendingUp, mobile: false },
  { href: "/productivity", label: "Productivity", icon: Gauge, mobile: false },
  { href: "/settings", label: "Settings", icon: Settings, mobile: false },
]

export const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) => item.mobile)

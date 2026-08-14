import {
  CalendarDays,
  House,
  ListTodo,
  Repeat,
  TrendingUp,
  type LucideIcon,
} from "lucide-react"

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  /** Shown in the mobile bottom bar (4 items; Tasks is omitted). */
  mobile: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: House, mobile: true },
  { href: "/habits", label: "Habits", icon: Repeat, mobile: true },
  { href: "/tasks", label: "Tasks", icon: ListTodo, mobile: false },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, mobile: true },
  { href: "/statistics", label: "Statistics", icon: TrendingUp, mobile: true },
]

export const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) => item.mobile)

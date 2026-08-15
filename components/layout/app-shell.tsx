import { BottomNav } from "./bottom-nav"
import { Sidebar } from "./sidebar"
import { ReminderScheduler } from "./reminder-scheduler"

interface AppShellProps {
  children: React.ReactNode
}

/**
 * Reusable application frame: a persistent left sidebar on desktop (≥ lg)
 * and a fixed bottom navigation on smaller screens, with the route content
 * in between. New sections (Tasks, Calendar, Statistics) slot into this shell.
 */
export function AppShell({ children }: AppShellProps) {
  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="flex-1 px-4 pb-24 pt-6 sm:px-6 sm:pt-10 lg:px-10 lg:pb-10">
          <div className="mx-auto w-full max-w-2xl">{children}</div>
        </main>
        <BottomNav />
      </div>
      <ReminderScheduler />
    </div>
  )
}

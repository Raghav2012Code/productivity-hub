import { AlertCircle, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

export function DataLoading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="grid gap-3" aria-label={label} role="status">
      <div className="h-5 w-32 rounded bg-muted" />
      <div className="h-24 rounded-2xl bg-muted" />
      <span className="sr-only">{label}…</span>
    </div>
  )
}

export function DataError({
  onRetry,
  description = "Your local data could not be loaded. Try again, or check that browser storage is available.",
}: {
  onRetry: () => void
  description?: string
}) {
  return (
    <Card className="rounded-2xl border-destructive/40">
      <CardContent className="grid gap-3 p-6 text-center">
        <AlertCircle className="mx-auto size-5 text-destructive" aria-hidden />
        <div className="grid gap-1">
          <p className="text-sm font-medium">Could not load your data</p>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <Button variant="outline" size="sm" onClick={onRetry} className="mx-auto">
          <RefreshCw />
          Try again
        </Button>
      </CardContent>
    </Card>
  )
}

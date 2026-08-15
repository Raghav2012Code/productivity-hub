"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Download, Upload, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import {
  buildExportEnvelope,
  buildExportFilename,
  serializeExport,
  validateImportPayload,
  type ExportEnvelope,
} from "@/lib/data-transfer";
import { readAllData, replaceAllData } from "@/lib/db/transfer";

/**
 * Data export / import controls. Export serializes the complete dataset to a
 * versioned JSON file; import validates the selected file with Zod, shows a
 * confirmation dialog when it is a valid backup, and only then replaces the
 * persisted data. Nothing is written until the user confirms.
 */
export function DataTransfer() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<ExportEnvelope | null>(
    null,
  );
  const [importSummary, setImportSummary] = useState<{
    habits: number;
    tasks: number;
    focusSessions: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleExport() {
    setBusy(true);
    try {
      const data = await readAllData();
      const envelope = buildExportEnvelope(data);
      const json = serializeExport(envelope);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = buildExportFilename();
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("Data exported", {
        description: "Your backup was downloaded successfully.",
      });
    } catch {
      toast.error("Export failed", {
        description: "Something went wrong while exporting your data.",
      });
    } finally {
      setBusy(false);
    }
  }

  function handleFileSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Reset so the same file can be selected again.
    event.target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === "string" ? reader.result : "";
      const result = validateImportPayload(raw);
      if (!result.ok) {
        toast.error("Import failed", {
          description: result.message,
        });
        return;
      }
      const { data } = result.envelope;
      setImportSummary({
        habits: data.habits.length,
        tasks: data.tasks.length,
        focusSessions: data.focusSessions.length,
      });
      setPendingImport(result.envelope);
    };
    reader.onerror = () => {
      toast.error("Import failed", {
        description: "The file could not be read.",
      });
    };
    reader.readAsText(file);
  }

  async function handleConfirmImport() {
    if (!pendingImport) return;
    setBusy(true);
    try {
      await replaceAllData(pendingImport.data);
      setPendingImport(null);
      setImportSummary(null);
      toast.success("Data imported", {
        description: "Your backup was restored successfully.",
      });
      router.refresh();
    } catch {
      toast.error("Import failed", {
        description:
          "Something went wrong while importing your data. Your current data was not changed.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Separator className="my-4" />
      <section className="grid gap-2" aria-label="Data">
        <p className="px-2 text-xs font-medium text-muted-foreground">Data</p>
        <div className="grid gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleExport}
            disabled={busy}
            className="w-full justify-start gap-2.5 px-2.5"
          >
            <Download className="size-4" />
            <span className="text-sm font-medium">Export data</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
            className="w-full justify-start gap-2.5 px-2.5"
          >
            <Upload className="size-4" />
            <span className="text-sm font-medium">Import data</span>
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleFileSelected}
          />
        </div>
      </section>

      <Dialog
        open={pendingImport !== null}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setPendingImport(null);
            setImportSummary(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-500" />
              Replace current data?
            </DialogTitle>
            <DialogDescription>
              Importing this backup will replace your current Habit Tracker
              data with the backup&apos;s contents.
            </DialogDescription>
          </DialogHeader>
          {importSummary && (
            <div className="grid gap-1.5 rounded-lg bg-muted/50 p-3 text-sm">
              <p className="text-xs font-medium text-muted-foreground">
                The backup contains:
              </p>
              <p>
                {importSummary.habits} habit
                {importSummary.habits === 1 ? "" : "s"} ·{" "}
                {importSummary.tasks} task
                {importSummary.tasks === 1 ? "" : "s"} ·{" "}
                {importSummary.focusSessions} focus session
                {importSummary.focusSessions === 1 ? "" : "s"}
              </p>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setPendingImport(null);
                setImportSummary(null);
              }}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleConfirmImport} disabled={busy}>
              Replace data
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

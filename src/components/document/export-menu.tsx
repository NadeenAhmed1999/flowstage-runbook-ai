import type { ReactNode } from "react";
import { ChevronDown, Download } from "lucide-react";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { EventData } from "@/components/event-context";
import { exportEventToExcel } from "@/lib/excel-io";
import { exportEventToWord } from "@/lib/word-io";

type RunSheetArg = Parameters<typeof exportEventToWord>[1];

/** One "Export" button for Excel, Word and print. Word includes the AI summary only when it exists. */
export function ExportMenu({ event, runSheet, className, align = "end" }: { event: EventData; runSheet: RunSheetArg; className: string; align?: "start" | "end" }): ReactNode {
  const excel = () => {
    try { exportEventToExcel(event); } catch { toast.error("Could not export Excel. Please try again."); }
  };
  const word = async () => {
    try { await exportEventToWord(event, runSheet); } catch { toast.error("Could not export Word. Please try again."); }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={className}>
          <Download className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          Export
          <ChevronDown className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align}>
        <DropdownMenuItem className="min-h-11" onClick={excel}>Excel (.xlsx)</DropdownMenuItem>
        <DropdownMenuItem className="min-h-11" onClick={() => void word()}>Word (.docx)</DropdownMenuItem>
        <DropdownMenuItem className="min-h-11" onClick={() => window.print()}>PDF (print)</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

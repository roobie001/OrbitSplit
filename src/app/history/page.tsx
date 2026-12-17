import { Suspense } from "react";
import { HistoryView } from "@/components/history/history-view";

export default function HistoryPage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 rounded-2xl border border-slate-800 bg-[#0A1226] animate-pulse" />
      }
    >
      <HistoryView />
    </Suspense>
  );
}

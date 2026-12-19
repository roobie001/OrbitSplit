import { Suspense } from "react";
import { HistoryView } from "@/components/history/history-view";

export default function HistoryPage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 rounded-2xl border border-slate-200 bg-slate-100 animate-pulse" />
      }
    >
      <HistoryView />
    </Suspense>
  );
}

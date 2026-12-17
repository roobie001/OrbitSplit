import { Suspense } from "react";
import { RecipientsView } from "@/components/recipients/recipients-view";

export default function RecipientsPage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 rounded-2xl border border-slate-800 bg-[#0A1226] animate-pulse" />
      }
    >
      <RecipientsView />
    </Suspense>
  );
}

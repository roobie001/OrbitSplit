import { Suspense } from "react";
import { RecipientsView } from "@/components/recipients/recipients-view";

export default function RecipientsPage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 rounded-2xl border border-slate-200 bg-slate-100 animate-pulse" />
      }
    >
      <RecipientsView />
    </Suspense>
  );
}

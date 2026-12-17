import { Suspense } from "react";
import { EscrowView } from "@/components/escrow/escrow-view";

export default function EscrowPage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 rounded-2xl border border-slate-800 bg-[#0A1226] animate-pulse" />
      }
    >
      <EscrowView />
    </Suspense>
  );
}

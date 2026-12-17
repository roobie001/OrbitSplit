import { Suspense } from "react";
import { CreateDistributionView } from "@/components/create/create-distribution-view";

export default function CreatePage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 rounded-2xl border border-slate-800 bg-[#0A1226] animate-pulse" />
      }
    >
      <CreateDistributionView />
    </Suspense>
  );
}

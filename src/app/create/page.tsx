import { Suspense } from "react";
import { CreateDistributionView } from "@/components/create/create-distribution-view";

export default function CreatePage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 rounded-2xl border border-slate-200 bg-slate-100 animate-pulse" />
      }
    >
      <CreateDistributionView />
    </Suspense>
  );
}

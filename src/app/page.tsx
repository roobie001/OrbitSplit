import { Suspense } from "react";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 rounded-2xl border border-slate-800 bg-[#0A1226] animate-pulse" />
      }
    >
      <DashboardView />
    </Suspense>
  );
}

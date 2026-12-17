import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export const metadata: Metadata = {
  title: "Dashboard — OrbitSplit",
  description:
    "Manage Stellar Testnet treasury allocations, direct bulk payments, and Soroban escrow batches.",
};

export default function AppDashboardPage() {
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

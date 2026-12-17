"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  ShieldCheck,
  Unlock,
} from "lucide-react";

const REVIEW_ROWS = [
  { name: "Project Lead", addr: "GB2BZO...SV35WS", pct: "30%", amt: "1,500.00" },
  { name: "Designer", addr: "GA7M4Q...9KLP", pct: "25%", amt: "1,250.00" },
  { name: "Backend Developer", addr: "GC9W2T...4RXM", pct: "20%", amt: "1,000.00" },
  { name: "Frontend Developer", addr: "GD4V8N...7HQA", pct: "15%", amt: "750.00" },
  { name: "Tester", addr: "GB6K1P...2TYZ", pct: "10%", amt: "500.00" },
];

const ESCROW_ROWS = [
  { addr: "GB2BZO...SV35WS", amt: "1,500.00 USDC", status: "Claimed" },
  { addr: "GA7M4Q...9KLP", amt: "1,250.00 USDC", status: "Claimed" },
  { addr: "GC9W2T...4RXM", amt: "1,000.00 USDC", status: "Claimable" },
  { addr: "GD4V8N...7HQA", amt: "750.00 USDC", status: "Claimable" },
  { addr: "GB6K1P...2TYZ", amt: "500.00 USDC", status: "Claimed" },
];

export function ProductShowcase() {
  const [tab, setTab] = useState<"review" | "escrow">("review");

  return (
    <div className="rounded-3xl border border-slate-800/90 bg-[#080F22]/90 p-5 sm:p-8 shadow-2xl shadow-black/50">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-800/80 pb-6">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Product Showcase
          </span>
          <h3 className="mt-1 text-xl sm:text-2xl font-bold text-white">
            Built for review clarity and on-chain control
          </h3>
        </div>

        <div
          role="tablist"
          aria-label="Product showcase views"
          className="inline-flex rounded-xl border border-slate-800 bg-[#050916] p-1 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "review"}
            onClick={() => setTab("review")}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              tab === "review"
                ? "bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Distribution Review
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "escrow"}
            onClick={() => setTab("escrow")}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              tab === "escrow"
                ? "bg-gradient-to-r from-blue-600 to-violet-500 text-white shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Soroban Escrow Console
          </button>
        </div>
      </div>

      {tab === "review" ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3 min-w-0 rounded-2xl border border-slate-800 bg-[#050916]/90 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3 text-xs">
              <span className="font-semibold text-white">
                Review &amp; Approve Distribution
              </span>
              <span className="text-slate-400">
                Horizon Preflight: <span className="text-emerald-300">Passed</span>
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/70 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Recipient</th>
                    <th className="px-4 py-2.5 font-medium">Address</th>
                    <th className="px-4 py-2.5 font-medium text-right">Share</th>
                    <th className="px-4 py-2.5 font-medium text-right">
                      Amount (USDC)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {REVIEW_ROWS.map((row) => (
                    <tr key={row.name}>
                      <td className="px-4 py-2.5 font-medium text-slate-200">
                        {row.name}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-400">
                        {row.addr}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-300">
                        {row.pct}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-cyan-300">
                        {row.amt}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-2 min-w-0 flex flex-col justify-between rounded-2xl border border-blue-500/25 bg-[#0A132A] p-5 space-y-4">
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Payment Mode</span>
                <span className="font-semibold text-white">
                  Direct Bulk Payment
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Network</span>
                <span className="font-semibold text-cyan-300">
                  Stellar Testnet
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Est. Network Fee</span>
                <span className="font-mono text-slate-200">~0.00010 XLM</span>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 flex items-start gap-2.5 text-[11px] text-slate-300">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  I have verified all recipient addresses, individual stroop
                  amounts, and network fees before signing in Varial.
                </span>
              </div>
            </div>

            <Link
              href="/create"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2.5 text-xs font-semibold text-white hover:from-blue-500 hover:to-cyan-400 transition-all"
            >
              Try Distribution Builder
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#050916]/90 p-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-white">
                  Batch #1 • Contributor Sprint Escrow
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-medium text-cyan-300">
                  Partially Claimed
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400 font-mono">
                Contract: CA5LMN...C7OMOZ
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-300">
                <Unlock className="h-3.5 w-3.5 text-emerald-400" />
                Released by Owner
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-300">
                <Clock className="h-3.5 w-3.5 text-cyan-400" />
                7d Expiry Guard
              </span>
            </div>
          </div>

          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 text-xs">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <span className="text-slate-400">Total Funded</span>
              <p className="mt-1 font-mono text-sm font-bold text-white tabular-nums">
                5,000.00 USDC
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <span className="text-slate-400">Claimed (3/5)</span>
              <p className="mt-1 font-mono text-sm font-bold text-emerald-300 tabular-nums">
                3,250.00 USDC
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <span className="text-slate-400">Remaining</span>
              <p className="mt-1 font-mono text-sm font-bold text-cyan-300 tabular-nums">
                1,750.00 USDC
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <span className="text-slate-400">Refund Policy</span>
              <p className="mt-1 text-sm font-semibold text-violet-300">
                Post-Expiry O(1)
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#050916]/90 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/70 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Recipient</th>
                    <th className="px-4 py-2.5 font-medium text-right">
                      Allocation
                    </th>
                    <th className="px-4 py-2.5 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {ESCROW_ROWS.map((row) => (
                    <tr key={row.addr}>
                      <td className="px-4 py-2.5 font-mono text-slate-300 whitespace-nowrap">
                        {row.addr}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                        {row.amt}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {row.status === "Claimed" ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] text-emerald-300">
                            <ShieldCheck className="h-3 w-3" />
                            Claimed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/15 px-2.5 py-0.5 text-[11px] text-cyan-300">
                            <Lock className="h-3 w-3" />
                            Claimable
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end">
            <Link
              href="/escrow"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-2 text-xs font-semibold text-white hover:border-cyan-400/50 transition-colors"
            >
              Open Escrow Console
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

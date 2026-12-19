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
    <div className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-8 shadow-[0_8px_32px_-8px_rgba(15,23,42,0.08)]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-6">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            Product Showcase
          </span>
          <h3 className="mt-1 text-xl sm:text-2xl font-bold text-slate-900">
            Built for review clarity and on-chain control
          </h3>
        </div>

        <div
          role="tablist"
          aria-label="Product showcase views"
          className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "review"}
            onClick={() => setTab("review")}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              tab === "review"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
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
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Soroban Escrow Console
          </button>
        </div>
      </div>

      {tab === "review" ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3 min-w-0 rounded-2xl border border-slate-200 bg-slate-50/50 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 text-xs">
              <span className="font-semibold text-slate-900">
                Review &amp; Approve Distribution
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Recipients &amp; trustlines checked
              </span>
            </div>
            <div className="overflow-x-auto bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Recipient</th>
                    <th className="px-4 py-2.5 font-semibold">Address</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Share</th>
                    <th className="px-4 py-2.5 font-semibold text-right">
                      Amount (USDC)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {REVIEW_ROWS.map((row) => (
                    <tr key={row.name} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                        {row.name}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                        {row.addr}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600 whitespace-nowrap">
                        {row.pct}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-blue-700 whitespace-nowrap">
                        {row.amt}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-2 min-w-0 flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/80 p-5 space-y-4">
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Payment Mode</span>
                <span className="font-semibold text-slate-900">
                  Direct Bulk Payment
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Network</span>
                <span className="font-semibold text-blue-700">
                  Stellar Testnet
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Est. Network Fee</span>
                <span className="font-mono font-medium text-slate-800">
                  ~0.00010 XLM
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3 flex items-start gap-2.5 text-[11px] text-slate-600 leading-relaxed">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  I have verified every recipient address, individual amount,
                  and fee before authorizing in my Varial wallet.
                </span>
              </div>
            </div>

            <Link
              href="/create"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              Open Distribution Builder
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  Batch #1 • Contributor Sprint Escrow
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700">
                  Partially Claimed
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 font-mono">
                Contract: CA5LMN...C7OMOZ
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-medium text-emerald-700">
                <Unlock className="h-3.5 w-3.5" />
                Released by Owner
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700">
                <Clock className="h-3.5 w-3.5 text-blue-600" />
                7d Claim Window
              </span>
            </div>
          </div>

          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 text-xs">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <span className="text-slate-500">Total Funded</span>
              <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                5,000.00 USDC
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <span className="text-slate-500">Claimed (3/5)</span>
              <p className="mt-1 font-mono text-sm font-bold text-emerald-700 tabular-nums">
                3,250.00 USDC
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <span className="text-slate-500">Remaining</span>
              <p className="mt-1 font-mono text-sm font-bold text-blue-700 tabular-nums">
                1,750.00 USDC
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <span className="text-slate-500">Unclaimed Funds</span>
              <p className="mt-1 text-sm font-semibold text-indigo-700">
                Owner Refundable
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Recipient</th>
                    <th className="px-4 py-2.5 font-semibold text-right">
                      Allocation
                    </th>
                    <th className="px-4 py-2.5 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ESCROW_ROWS.map((row) => (
                    <tr key={row.addr} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                        {row.addr}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-medium tabular-nums text-slate-900 whitespace-nowrap">
                        {row.amt}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {row.status === "Claimed" ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                            <ShieldCheck className="h-3 w-3" />
                            Claimed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-700">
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
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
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

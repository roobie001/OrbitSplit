"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Lock, Send, ShieldCheck, Sparkles } from "lucide-react";

interface PresetScenario {
  id: string;
  label: string;
  asset: "USDC" | "XLM";
  mode: "Direct Payout" | "Soroban Escrow";
  defaultTotal: number;
  prompt: string;
  rows: Array<{ role: string; address: string; pct: number; color: string }>;
}

const PRESETS: PresetScenario[] = [
  {
    id: "payroll",
    label: "Team Split",
    asset: "USDC",
    mode: "Direct Payout",
    defaultTotal: 5000,
    prompt:
      "Distribute 5,000 USDC among five contributors: 30% project lead, 25% designer, 20% backend, 15% frontend, 10% tester.",
    rows: [
      { role: "Project Lead", address: "GB2BZO...35WS", pct: 30, color: "bg-blue-600" },
      { role: "Designer", address: "GA7M4Q...9KLP", pct: 25, color: "bg-indigo-500" },
      { role: "Backend Developer", address: "GC9W2T...4RXM", pct: 20, color: "bg-sky-500" },
      { role: "Frontend Developer", address: "GD4V8N...7HQA", pct: 15, color: "bg-blue-500" },
      { role: "Tester", address: "GB6K1P...2TYZ", pct: 10, color: "bg-indigo-400" },
    ],
  },
  {
    id: "bounty",
    label: "Hackathon Prizes",
    asset: "XLM",
    mode: "Direct Payout",
    defaultTotal: 2500,
    prompt:
      "Split 2,500 XLM across top 3 winners: 50% first place, 30% second place, 20% third place.",
    rows: [
      { role: "1st Place Team", address: "GAA92L...8QPR", pct: 50, color: "bg-blue-600" },
      { role: "2nd Place Team", address: "GBD14M...2KTX", pct: 30, color: "bg-indigo-500" },
      { role: "3rd Place Team", address: "GC7P9V...5NMW", pct: 20, color: "bg-sky-500" },
    ],
  },
  {
    id: "escrow",
    label: "Milestone Escrow",
    asset: "USDC",
    mode: "Soroban Escrow",
    defaultTotal: 8000,
    prompt:
      "Lock 8,000 USDC in Soroban escrow for 4 grant teams (40%, 25%, 20%, 15%) with 7-day claim window.",
    rows: [
      { role: "Core Protocol", address: "GCH38K...4VBN", pct: 40, color: "bg-indigo-600" },
      { role: "Wallet SDK", address: "GD2T7R...9LQA", pct: 25, color: "bg-blue-600" },
      { role: "Docs & QA", address: "GB8N3F...1ZXY", pct: 20, color: "bg-sky-500" },
      { role: "Design Audit", address: "GA5M6C...7WPK", pct: 15, color: "bg-indigo-400" },
    ],
  },
];

export function HeroDistributionPreview() {
  const [presetId, setPresetId] = useState<string>("payroll");
  const [customTotal, setCustomTotal] = useState<string>("5000");

  const activePreset = useMemo(
    () => PRESETS.find((p) => p.id === presetId) ?? PRESETS[0],
    [presetId]
  );

  const numericTotal = useMemo(() => {
    const parsed = Number(customTotal);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : activePreset.defaultTotal;
  }, [activePreset.defaultTotal, customTotal]);

  const handleSelectPreset = (preset: PresetScenario) => {
    setPresetId(preset.id);
    setCustomTotal(String(preset.defaultTotal));
  };

  return (
    <div className="relative rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-6 shadow-[0_12px_40px_-12px_rgba(15,23,42,0.12)]">
      {/* Header + Interactive Preset Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Sample payout presets">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={p.id === activePreset.id}
              onClick={() => handleSelectPreset(p)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                p.id === activePreset.id
                  ? "bg-blue-50 text-blue-700 border border-blue-200"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-800 border border-transparent"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
          <CheckCircle2 className="h-3 w-3" />
          100% Exact Split
        </span>
      </div>

      {/* Parsed Instruction Bar */}
      <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-indigo-700 mb-1">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            AI Draft Ready for Review
          </span>
          <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
            {activePreset.mode === "Soroban Escrow" ? (
              <Lock className="h-3 w-3 text-indigo-600" />
            ) : (
              <Send className="h-3 w-3 text-blue-600" />
            )}
            {activePreset.mode}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-slate-700">
          &ldquo;{activePreset.prompt}&rdquo;
        </p>
      </div>

      {/* Live Editable Total + Metrics */}
      <div className="mt-4 grid grid-cols-1 min-[420px]:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 sm:p-3">
          <label
            htmlFor="hero-preview-total"
            className="block text-[11px] font-medium text-slate-500"
          >
            Total ({activePreset.asset}) — Try editing
          </label>
          <input
            id="hero-preview-total"
            type="number"
            min="1"
            step="any"
            value={customTotal}
            onChange={(e) => setCustomTotal(e.target.value)}
            className="mt-0.5 w-full bg-transparent font-mono text-sm font-bold text-slate-900 tabular-nums focus:outline-none border-b border-dashed border-slate-300 focus:border-blue-600"
          />
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 sm:p-3">
          <span className="text-[11px] font-medium text-slate-500">Recipients</span>
          <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
            {activePreset.rows.length}{" "}
            <span className="text-[11px] font-normal text-slate-500">verified</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 sm:p-3">
          <span className="text-[11px] font-medium text-slate-500">Precision</span>
          <p className="mt-0.5 font-mono text-sm font-bold text-emerald-700 tabular-nums">
            7 decimals
          </p>
        </div>
      </div>

      {/* Live Calculated Recipient Rows */}
      <div className="mt-4 space-y-2">
        {activePreset.rows.map((row) => {
          const payout = ((numericTotal * row.pct) / 100).toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          });
          return (
            <div
              key={row.role}
              className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 transition-colors hover:border-slate-300"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-slate-900 truncate">
                    {row.role}
                  </span>
                  <span className="hidden sm:inline font-mono text-[11px] text-slate-400">
                    {row.address}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                    {row.pct}%
                  </span>
                  <span className="font-mono font-bold text-blue-700">
                    {payout} {activePreset.asset}
                  </span>
                </div>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${row.color} transition-all duration-300`}
                  style={{ width: `${Math.min(100, row.pct * 2)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Approval guard footer */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px]">
        <span className="inline-flex items-center gap-1.5 text-slate-600">
          <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
          Est. Network Fee: <span className="font-mono font-semibold text-slate-900">~0.00010 XLM</span>
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
          <Lock className="h-3 w-3 text-indigo-600" />
          Wallet signs only after you approve
        </span>
      </div>
    </div>
  );
}

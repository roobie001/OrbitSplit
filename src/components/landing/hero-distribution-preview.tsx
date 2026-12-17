import { CheckCircle2, Lock, ShieldCheck, Sparkles } from "lucide-react";

const SAMPLE_SPLIT = [
  {
    role: "Project Lead",
    address: "GB2BZO...35WS",
    pct: 30,
    amount: "1,500.00",
    barClass: "from-blue-500 to-cyan-400",
  },
  {
    role: "Designer",
    address: "GA7M4Q...9KLP",
    pct: 25,
    amount: "1,250.00",
    barClass: "from-indigo-500 to-blue-400",
  },
  {
    role: "Backend Developer",
    address: "GC9W2T...4RXM",
    pct: 20,
    amount: "1,000.00",
    barClass: "from-violet-500 to-indigo-400",
  },
  {
    role: "Frontend Developer",
    address: "GD4V8N...7HQA",
    pct: 15,
    amount: "750.00",
    barClass: "from-cyan-500 to-blue-400",
  },
  {
    role: "Tester",
    address: "GB6K1P...2TYZ",
    pct: 10,
    amount: "500.00",
    barClass: "from-blue-400 to-violet-400",
  },
];

export function HeroDistributionPreview() {
  return (
    <div className="relative rounded-2xl border border-slate-800/90 bg-[#080F22]/90 p-5 sm:p-6 shadow-2xl shadow-black/60 backdrop-blur-xl">
      {/* Subtle top-edge highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent"
      />

      {/* Window bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3.5">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
          <span className="ml-2 text-xs font-medium text-slate-400">
            Distribution Allocation Engine
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
          <CheckCircle2 className="h-3 w-3" />
          100% Validated
        </span>
      </div>

      {/* Natural Language Input Preview */}
      <div className="mt-4 rounded-xl border border-blue-500/25 bg-[#050916]/90 p-3.5">
        <div className="flex items-center justify-between text-[11px] text-cyan-300 font-medium mb-1.5">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            AI Instruction Parsed
          </span>
          <span className="font-mono text-slate-400">USDC • Stellar Testnet</span>
        </div>
        <p className="text-xs leading-relaxed text-slate-300">
          &ldquo;Distribute 5,000 USDC among five contributors: 30% project lead,
          25% designer, 20% backend, 15% frontend, 10% tester.&rdquo;
        </p>
      </div>

      {/* Summary metrics */}
      <div className="mt-4 grid grid-cols-1 min-[400px]:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-2.5 sm:p-3">
          <span className="text-[11px] text-slate-400">Total Split</span>
          <p className="mt-0.5 font-mono text-xs sm:text-sm font-bold text-white tabular-nums">
            5,000.00 <span className="text-cyan-300">USDC</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-2.5 sm:p-3">
          <span className="text-[11px] text-slate-400">Recipients</span>
          <p className="mt-0.5 text-xs sm:text-sm font-bold text-white tabular-nums">
            5 <span className="text-[11px] font-normal text-slate-400">verified</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-2.5 sm:p-3">
          <span className="text-[11px] text-slate-400">Stroop Drift</span>
          <p className="mt-0.5 font-mono text-xs sm:text-sm font-bold text-emerald-300 tabular-nums">
            0.0000000
          </p>
        </div>
      </div>

      {/* Recipient Rows */}
      <div className="mt-4 space-y-2.5">
        {SAMPLE_SPLIT.map((row) => (
          <div
            key={row.role}
            className="rounded-xl border border-slate-800/80 bg-slate-900/45 px-3.5 py-2.5"
          >
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-medium text-slate-100 truncate">
                  {row.role}
                </span>
                <span className="hidden sm:inline font-mono text-[11px] text-slate-500">
                  {row.address}
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0 tabular-nums">
                <span className="text-slate-400">{row.pct}%</span>
                <span className="font-mono font-semibold text-cyan-300">
                  {row.amount} USDC
                </span>
              </div>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${row.barClass}`}
                style={{ width: `${row.pct * 2.6}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Approval guard footer */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-500/25 bg-violet-950/20 px-3.5 py-2.5 text-[11px]">
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <ShieldCheck className="h-3.5 w-3.5 text-violet-300" />
          Est. Fee: <span className="font-mono text-white">~0.00010 XLM</span>
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-cyan-300">
          <Lock className="h-3 w-3" />
          Awaiting Explicit Varial Signature
        </span>
      </div>
    </div>
  );
}

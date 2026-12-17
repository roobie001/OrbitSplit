import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Coins,
  ExternalLink,
  FileCheck2,
  Layers,
  Lock,
  Orbit,
  Percent,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wallet,
} from "lucide-react";
import { HeroDistributionPreview } from "@/components/landing/hero-distribution-preview";
import { LandingNav } from "@/components/landing/landing-nav";
import { ProductShowcase } from "@/components/landing/product-showcase";
import { STELLAR_CONFIG } from "@/lib/stellar/config";

export const metadata: Metadata = {
  title: "OrbitSplit — Payments, Intelligently Distributed on Stellar",
  description:
    "Turn complex payment distributions into simple, transparent workflows on Stellar Testnet. Let AI prepare the allocation, review every recipient, and approve with your Varial wallet.",
};

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Describe",
    description:
      "Enter recipients, amounts, or percentage allocations. AI can help prepare the distribution.",
    detail: "Natural-language parsing or manual entry with saved Address Book lookup.",
    icon: Sparkles,
    accent: "text-cyan-300 border-cyan-500/30 bg-cyan-500/10",
  },
  {
    step: "02",
    title: "Review",
    description:
      "Validate recipients, inspect allocations, and see the complete distribution before approval.",
    detail: "Deterministic 7-decimal stroop math, duplicate checks, and Horizon trustline validation.",
    icon: FileCheck2,
    accent: "text-blue-300 border-blue-500/30 bg-blue-500/10",
  },
  {
    step: "03",
    title: "Approve",
    description:
      "Connect your wallet and authorize the transaction.",
    detail: "Sign explicitly in Varial for instant bulk payout or Soroban escrow lock.",
    icon: Wallet,
    accent: "text-violet-300 border-violet-500/30 bg-violet-500/10",
  },
];

const FEATURES = [
  {
    tag: "AI Allocation",
    title: "AI-assisted allocation",
    description:
      "Describe your split in plain English. Our provider-independent server parser extracts recipients, assets, and shares into Zod-validated JSON—flagging missing addresses or conflicting totals while never inventing keys or signing transactions.",
    highlights: [
      "Strict Zod schema validation",
      "Zero fabricated G... addresses",
      "Manual builder always works offline",
    ],
    icon: Sparkles,
    gradient: "from-cyan-500/15 via-blue-500/5 to-transparent",
    border: "border-cyan-500/25",
    iconColor: "text-cyan-300",
  },
  {
    tag: "Horizon Settlement",
    title: "Bulk direct payments",
    description:
      "Execute up to 100 Stellar payment operations inside a single atomic wallet-approved transaction. OrbitSplit checks sender reserves, destination accounts, and Testnet USDC trustlines before building.",
    highlights: [
      "One operation per recipient",
      "Preflight Horizon verification",
      "Confirmed ledger hash tracking",
    ],
    icon: Send,
    gradient: "from-blue-500/15 via-indigo-500/5 to-transparent",
    border: "border-blue-500/25",
    iconColor: "text-blue-300",
  },
  {
    tag: "Deterministic Math",
    title: "Percentage-based distribution",
    description:
      "Every split is recalculated in integer bigint stroops at 7-decimal Stellar precision. Percentage allocations require an exact 100% total and resolve indivisible remainder stroops deterministically.",
    highlights: [
      "Zero floating-point drift",
      "Largest-remainder rounding",
      "Duplicate & StrKey checks",
    ],
    icon: Percent,
    gradient: "from-indigo-500/15 via-violet-500/5 to-transparent",
    border: "border-indigo-500/25",
    iconColor: "text-indigo-300",
  },
  {
    tag: "Soroban Smart Contract",
    title: "Programmable Soroban escrow",
    description:
      "Lock batch funds inside OrbitSplit's Rust Soroban escrow contract on Stellar Testnet. Owners authorize release when milestones are met, recipients claim individually, and unclaimed funds are refundable after expiry.",
    highlights: [
      "Owner release & O(1) claims",
      "Expiry-gated unclaimed refunds",
      "Bounded 25-recipient batches",
    ],
    icon: Lock,
    gradient: "from-violet-500/15 via-blue-500/5 to-transparent",
    border: "border-violet-500/25",
    iconColor: "text-violet-300",
  },
];

export default function LandingPage() {
  const escrowContractId =
    STELLAR_CONFIG.escrowContractId ||
    "CA5LMNJNMWR5E6TIDQMU27F2JLQCJZQXBVFT26ENHOJ5HKQIJQC7OMOZ";

  return (
    <div className="min-h-screen bg-[#040712] bg-landing-ambient text-slate-100 flex flex-col">
      <LandingNav />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden pt-14 pb-20 sm:pt-20 sm:pb-28">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
              <div className="lg:col-span-6 min-w-0 space-y-7 animate-fade-up">
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1.5 text-xs font-medium text-blue-200">
                  <span className="h-2 w-2 rounded-full bg-cyan-400" />
                  Built on Stellar Testnet • Soroban Escrow &amp; Varial Signing
                </div>

                <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.08]">
                  Payments,{" "}
                  <span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-violet-400 bg-clip-text text-transparent">
                    intelligently distributed.
                  </span>
                </h1>

                <p className="max-w-xl text-base sm:text-lg leading-relaxed text-slate-300">
                  Turn complex payment distributions into simple, transparent
                  workflows. Let AI prepare the allocation, review every
                  recipient, and approve the entire distribution yourself.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <Link
                    href="/app"
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-6 py-3.5 text-sm font-semibold text-white shadow-xl shadow-blue-950/50 transition-all hover:from-blue-500 hover:to-cyan-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70"
                  >
                    Start distributing
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <a
                    href="#how-it-works"
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/60 px-6 py-3.5 text-sm font-semibold text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800/70 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
                  >
                    See how it works
                  </a>
                </div>

                <div className="grid grid-cols-1 min-[430px]:grid-cols-3 gap-4 border-t border-slate-800/80 pt-6 text-xs">
                  <div>
                    <p className="font-mono text-base sm:text-lg font-bold text-white tabular-nums">
                      7-decimal
                    </p>
                    <p className="mt-0.5 text-slate-400">
                      Integer stroop precision
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-base sm:text-lg font-bold text-white tabular-nums">
                      100 ops
                    </p>
                    <p className="mt-0.5 text-slate-400">
                      Atomic direct bulk payouts
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-base sm:text-lg font-bold text-white">
                      Non-custodial
                    </p>
                    <p className="mt-0.5 text-slate-400">
                      Varial wallet approval
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 min-w-0 animate-fade-up-delay-1">
                <HeroDistributionPreview />
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="border-t border-slate-800/70 py-20 sm:py-24 bg-[#050A18]/60"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                How it works
              </span>
              <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Three clear steps from intent to verified settlement
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-400">
                AI prepares structured drafts; OrbitSplit recalculates every
                stroop deterministically; your wallet holds sole signing
                authority.
              </p>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {HOW_IT_WORKS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="group relative rounded-2xl border border-slate-800/90 bg-[#081024]/85 p-6 transition-all hover:border-slate-700"
                  >
                    <div className="flex items-center justify-between">
                      <div
                        className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${item.accent}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        STEP {item.step}
                      </span>
                    </div>
                    <h3 className="mt-5 text-lg font-semibold text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      {item.description}
                    </p>
                    <p className="mt-4 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
                      {item.detail}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="border-t border-slate-800/70 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">
                Capabilities
              </span>
              <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Precision allocation meets programmable Stellar settlement
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-400">
                Every capability in OrbitSplit is backed by live Testnet
                infrastructure, Zod validation, and tested smart contracts.
              </p>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-2">
              {FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className={`rounded-2xl border ${feat.border} bg-gradient-to-br ${feat.gradient} bg-[#080F22]/85 p-6 sm:p-7 transition-all hover:border-slate-600/80`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="inline-flex items-center gap-2.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/90">
                          <Icon className={`h-5 w-5 ${feat.iconColor}`} />
                        </div>
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          {feat.tag}
                        </span>
                      </div>
                    </div>

                    <h3 className="mt-5 text-xl font-semibold text-white">
                      {feat.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                      {feat.description}
                    </p>

                    <ul className="mt-5 grid gap-2 border-t border-slate-800/80 pt-4 text-xs text-slate-300 sm:grid-cols-3">
                      {feat.highlights.map((h) => (
                        <li key={h} className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Product Showcase */}
        <section className="border-t border-slate-800/70 py-20 sm:py-24 bg-[#050A18]/60">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <ProductShowcase />
          </div>
        </section>

        {/* Stellar & Soroban Ecosystem Section */}
        <section id="about" className="border-t border-slate-800/70 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-10 lg:grid-cols-12 items-center">
              <div className="lg:col-span-6 min-w-0 space-y-5">
                <span className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                  Stellar &amp; Soroban Infrastructure
                </span>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  Built on Stellar, powered by Soroban smart contracts
                </h2>
                <p className="text-sm sm:text-base leading-relaxed text-slate-300">
                  OrbitSplit leverages Stellar&apos;s native payment operations
                  for fast, low-fee multi-recipient settlement alongside a
                  dedicated Rust Soroban smart contract for programmable escrow
                  batches via Stellar Asset Contracts (SAC).
                </p>

                <div className="grid gap-3 sm:grid-cols-2 pt-2 text-xs">
                  <div className="rounded-xl border border-slate-800 bg-[#081024] p-4 space-y-1">
                    <div className="flex items-center gap-2 text-cyan-300 font-semibold">
                      <Coins className="h-4 w-4" />
                      Classic + SAC Assets
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      Supports native XLM and Circle Testnet USDC with automatic
                      Horizon trustline validation.
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#081024] p-4 space-y-1">
                    <div className="flex items-center gap-2 text-violet-300 font-semibold">
                      <ShieldCheck className="h-4 w-4" />
                      Non-Custodial Varial
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      Transactions are simulated via Soroban RPC and signed
                      exclusively in your Varial wallet.
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 min-w-0 rounded-2xl border border-slate-800/90 bg-[#080F22]/90 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-white">
                    <Terminal className="h-4 w-4 text-cyan-400" />
                    Verified Stellar Testnet Deployment
                  </span>
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                    Live on Testnet
                  </span>
                </div>

                <div className="space-y-3 text-xs">
                  <InfoRow
                    label="Network Passphrase"
                    value="Test SDF Network ; September 2015"
                  />
                  <InfoRow
                    label="Escrow Contract ID"
                    value={escrowContractId}
                    mono
                    href={`https://stellar.expert/explorer/testnet/contract/${encodeURIComponent(escrowContractId)}`}
                  />
                  <InfoRow
                    label="Testnet USDC SAC"
                    value={STELLAR_CONFIG.usdcSacAddress}
                    mono
                  />
                  <InfoRow
                    label="USDC Classic Issuer"
                    value={STELLAR_CONFIG.usdcIssuer}
                    mono
                  />
                  <InfoRow
                    label="Contract Limits"
                    value="25 recipients/batch • O(1) claim & refund"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="border-t border-slate-800/70 py-20 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-3xl border border-blue-500/30 bg-gradient-to-br from-[#0D1A3B] via-[#091229] to-[#121132] px-6 py-14 sm:px-12 text-center shadow-2xl shadow-black/50">
              <div className="mx-auto max-w-2xl space-y-5">
                <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
                  <Layers className="h-3.5 w-3.5" />
                  Ready on Stellar Testnet
                </div>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  Your next distribution starts here.
                </h2>
                <p className="text-sm sm:text-base text-slate-300">
                  Launch the OrbitSplit workspace to parse allocations with AI,
                  verify recipients on Horizon, and settle via Direct or Soroban
                  Escrow payouts.
                </p>
                <div className="pt-2 flex flex-wrap justify-center gap-3">
                  <Link
                    href="/app"
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-7 py-3.5 text-sm font-semibold text-white shadow-xl shadow-blue-950/60 transition-all hover:from-blue-500 hover:to-cyan-400"
                  >
                    Launch OrbitSplit
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/create"
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-6 py-3.5 text-sm font-semibold text-slate-200 hover:bg-slate-800 hover:text-white transition-colors"
                  >
                    Create Distribution
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-[#040712] py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-12">
            <div className="md:col-span-5 space-y-3">
              <Link href="/" className="inline-flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400">
                  <Orbit className="h-4 w-4 text-slate-950" />
                </div>
                <span className="text-base font-bold text-white">
                  OrbitSplit
                </span>
              </Link>
              <p className="text-xs leading-relaxed text-slate-400 max-w-sm">
                AI-assisted payment allocation, atomic bulk distribution, and
                programmable Soroban escrow built on Stellar Testnet.
              </p>
            </div>

            <div className="md:col-span-4 space-y-2.5 text-xs">
              <p className="font-semibold uppercase tracking-wider text-slate-300">
                Application
              </p>
              <ul className="grid grid-cols-2 gap-2 text-slate-400">
                <li>
                  <Link href="/app" className="hover:text-white">
                    Dashboard
                  </Link>
                </li>
                <li>
                  <Link href="/create" className="hover:text-white">
                    Create Distribution
                  </Link>
                </li>
                <li>
                  <Link href="/escrow" className="hover:text-white">
                    Escrow Console
                  </Link>
                </li>
                <li>
                  <Link href="/history" className="hover:text-white">
                    Transaction History
                  </Link>
                </li>
                <li>
                  <Link href="/recipients" className="hover:text-white">
                    Address Book
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-2.5 text-xs">
              <p className="font-semibold uppercase tracking-wider text-slate-300">
                Resources
              </p>
              <ul className="space-y-2 text-slate-400">
                <li>
                  <a
                    href="https://github.com/roobie001/OrbitSplit"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-white"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                      className="h-3.5 w-3.5"
                    >
                      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                    </svg>
                    GitHub Repository
                  </a>
                </li>
                <li>
                  <a
                    href={`https://stellar.expert/explorer/testnet/contract/${encodeURIComponent(escrowContractId)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Testnet Escrow Contract
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 border-t border-slate-800/80 pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-slate-500">
            <p>
              Stellar Testnet prototype only — no mainnet assets or real-money
              settlement. Soroban escrow contract is untested by third-party
              auditors.
            </p>
            <p className="shrink-0">OrbitSplit • Non-custodial Varial signing</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function InfoRow({
  label,
  value,
  mono,
  href,
}: {
  label: string;
  value: string;
  mono?: boolean;
  href?: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-800/80 bg-[#050916]/80 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-3">
      <span className="text-slate-400 shrink-0">{label}</span>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="min-w-0 inline-flex items-center gap-1.5 font-mono text-cyan-300 hover:text-cyan-200"
        >
          <span className="truncate">{value}</span>
          <ExternalLink className="h-3 w-3 shrink-0" />
        </a>
      ) : (
        <span
          className={`min-w-0 text-slate-200 truncate ${mono ? "font-mono" : "font-medium"}`}
        >
          {value}
        </span>
      )}
    </div>
  );
}

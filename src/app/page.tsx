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
    detail: "Use plain English, manual rows, or your saved Address Book.",
    icon: Sparkles,
    accent: "text-indigo-700 border-indigo-200 bg-indigo-50",
  },
  {
    step: "02",
    title: "Review",
    description:
      "Validate recipients, inspect allocations, and see the complete distribution before approval.",
    detail: "Automatic duplicate detection, 7-decimal rounding, and fee preview.",
    icon: FileCheck2,
    accent: "text-blue-700 border-blue-200 bg-blue-50",
  },
  {
    step: "03",
    title: "Approve",
    description: "Connect your wallet and authorize the transaction.",
    detail: "Sign explicitly in Varial for instant bulk payout or Soroban escrow.",
    icon: Wallet,
    accent: "text-emerald-700 border-emerald-200 bg-emerald-50",
  },
];

const FEATURES = [
  {
    tag: "AI Preparation",
    title: "AI-assisted allocation",
    description:
      "Describe a payout in plain language and get a structured recipient split ready to review. OrbitSplit highlights missing wallet addresses or conflicting percentages and never invents addresses or signs transactions.",
    highlights: [
      "Plain-English split parsing",
      "Flags missing addresses",
      "Manual mode always works",
    ],
    icon: Sparkles,
    iconBg: "border-indigo-200 bg-indigo-50 text-indigo-700",
  },
  {
    tag: "Instant Settlement",
    title: "Bulk direct payments",
    description:
      "Send up to 100 individual Stellar payments in a single wallet-approved transaction. OrbitSplit checks your balance, recipient accounts, and USDC trustlines before you sign.",
    highlights: [
      "Up to 100 recipients per tx",
      "Pre-send trustline checks",
      "Verified Explorer hashes",
    ],
    icon: Send,
    iconBg: "border-blue-200 bg-blue-50 text-blue-700",
  },
  {
    tag: "Exact Precision",
    title: "Percentage-based distribution",
    description:
      "Every split is calculated with exact integer arithmetic down to 7 decimal places. Percentages must total 100%, and remainder stroops are assigned deterministically so nothing is lost to rounding.",
    highlights: [
      "Zero floating-point drift",
      "Exact 100% validation",
      "Duplicate address guard",
    ],
    icon: Percent,
    iconBg: "border-sky-200 bg-sky-50 text-sky-700",
  },
  {
    tag: "Programmable Escrow",
    title: "Programmable Soroban escrow",
    description:
      "Lock a distribution batch inside OrbitSplit's Soroban smart contract on Stellar Testnet. Release funds when milestones are met, let recipients claim individually, and reclaim unclaimed balances after expiry.",
    highlights: [
      "Owner-controlled release",
      "Individual recipient claims",
      "Post-expiry refunds",
    ],
    icon: Lock,
    iconBg: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
];

export default function LandingPage() {
  const escrowContractId =
    STELLAR_CONFIG.escrowContractId ||
    "CA5LMNJNMWR5E6TIDQMU27F2JLQCJZQXBVFT26ENHOJ5HKQIJQC7OMOZ";

  return (
    <div className="min-h-screen bg-[#F8FAFC] bg-landing-ambient text-slate-900 flex flex-col">
      <LandingNav />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden pt-12 pb-16 sm:pt-20 sm:pb-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-6 min-w-0 space-y-6 animate-fade-up">
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-700">
                  <span className="h-2 w-2 rounded-full bg-blue-600" />
                  Built on Stellar Testnet • Non-Custodial Varial Signing
                </div>

                <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl lg:text-[54px] leading-[1.07]">
                  Payments,{" "}
                  <span className="text-blue-600">
                    intelligently distributed.
                  </span>
                </h1>

                <p className="max-w-xl text-base sm:text-lg leading-relaxed text-slate-600">
                  Turn complex payment distributions into simple, transparent
                  workflows. Let AI prepare the allocation, review every
                  recipient, and approve the entire distribution yourself.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/app"
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-all hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                  >
                    Start distributing
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <a
                    href="#how-it-works"
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                  >
                    See how it works
                  </a>
                </div>

                <div className="grid grid-cols-1 min-[430px]:grid-cols-3 gap-4 border-t border-slate-200 pt-6 text-xs">
                  <div>
                    <p className="font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums">
                      7-decimal
                    </p>
                    <p className="mt-0.5 text-slate-500">
                      Exact Stellar precision
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums">
                      100 ops
                    </p>
                    <p className="mt-0.5 text-slate-500">
                      Atomic bulk payouts
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-base sm:text-lg font-bold text-slate-900">
                      Non-custodial
                    </p>
                    <p className="mt-0.5 text-slate-500">
                      You hold signing control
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
          className="border-t border-slate-200/80 bg-white py-18 sm:py-24"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                How it works
              </span>
              <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
                Three clear steps from intent to verified settlement
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-600">
                AI prepares structured drafts; OrbitSplit recalculates every
                amount deterministically; your wallet holds sole approval power.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {HOW_IT_WORKS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-slate-200 bg-[#F8FAFC]/70 p-6 transition-all hover:border-slate-300 hover:bg-white hover:shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <div
                        className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${item.accent}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-400">
                        STEP {item.step}
                      </span>
                    </div>
                    <h3 className="mt-5 text-lg font-semibold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {item.description}
                    </p>
                    <p className="mt-4 border-t border-slate-200/80 pt-3 text-xs text-slate-500">
                      {item.detail}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="border-t border-slate-200/80 py-18 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Capabilities
              </span>
              <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
                Precision allocation meets programmable Stellar settlement
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-600">
                Designed for treasuries, teams, and grant programs that want
                spreadsheet simplicity without spreadsheet mistakes.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-2">
              {FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-slate-300 hover:shadow-md"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl border ${feat.iconBg}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        {feat.tag}
                      </span>
                    </div>

                    <h3 className="mt-5 text-xl font-semibold text-slate-900">
                      {feat.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                      {feat.description}
                    </p>

                    <ul className="mt-5 grid gap-2 border-t border-slate-100 pt-4 text-xs text-slate-700 sm:grid-cols-3">
                      {feat.highlights.map((h) => (
                        <li key={h} className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-blue-600 shrink-0" />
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
        <section className="border-t border-slate-200/80 bg-white py-18 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <ProductShowcase />
          </div>
        </section>

        {/* Stellar & Soroban Ecosystem Section */}
        <section id="about" className="border-t border-slate-200/80 py-18 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-10 lg:grid-cols-12 items-center">
              <div className="lg:col-span-6 min-w-0 space-y-5">
                <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                  Stellar &amp; Soroban Infrastructure
                </span>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
                  Built on Stellar, powered by Soroban smart contracts
                </h2>
                <p className="text-sm sm:text-base leading-relaxed text-slate-600">
                  OrbitSplit pairs Stellar&apos;s native payment operations for
                  instant multi-recipient payouts with a deployed Rust Soroban
                  escrow contract for milestone releases, individual claims, and
                  post-expiry refunds.
                </p>

                <div className="grid gap-3 sm:grid-cols-2 pt-2 text-xs">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
                    <div className="flex items-center gap-2 text-blue-700 font-semibold">
                      <Coins className="h-4 w-4" />
                      Classic + SAC Assets
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      Supports native XLM and Circle Testnet USDC with automatic
                      trustline verification.
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
                    <div className="flex items-center gap-2 text-indigo-700 font-semibold">
                      <ShieldCheck className="h-4 w-4" />
                      Non-Custodial Varial
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      Every transaction is simulated on-chain and signed
                      exclusively inside your Varial wallet.
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <Terminal className="h-4 w-4 text-blue-600" />
                    Verified Stellar Testnet Deployment
                  </span>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    Live on Testnet
                  </span>
                </div>

                <div className="space-y-2.5 text-xs">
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
        <section className="border-t border-slate-200/80 bg-white py-18 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <div className="rounded-3xl border border-slate-800 bg-slate-900 px-6 py-14 sm:px-12 text-center shadow-xl shadow-slate-900/15">
              <div className="mx-auto max-w-2xl space-y-5">
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/15 px-3 py-1 text-xs font-medium text-blue-200">
                  <Layers className="h-3.5 w-3.5" />
                  Ready on Stellar Testnet
                </div>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  Your next distribution starts here.
                </h2>
                <p className="text-sm sm:text-base text-slate-300">
                  Open OrbitSplit to prepare allocations with AI, validate
                  every recipient, and settle via Direct or Soroban Escrow
                  batches.
                </p>
                <div className="pt-2 flex flex-wrap justify-center gap-3">
                  <Link
                    href="/app"
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-950/50 transition-all hover:bg-blue-500"
                  >
                    Launch OrbitSplit
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/create"
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-6 py-3.5 text-sm font-semibold text-slate-100 hover:bg-slate-700 transition-colors"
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
      <footer className="border-t border-slate-200 bg-[#F8FAFC] py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-12">
            <div className="md:col-span-5 space-y-3">
              <Link href="/" className="inline-flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600">
                  <Orbit className="h-4 w-4 text-white" />
                </div>
                <span className="text-base font-bold text-slate-900">
                  OrbitSplit
                </span>
              </Link>
              <p className="text-xs leading-relaxed text-slate-500 max-w-sm">
                AI-assisted payment allocation, atomic bulk distribution, and
                programmable Soroban escrow built on Stellar Testnet.
              </p>
            </div>

            <div className="md:col-span-4 space-y-2.5 text-xs">
              <p className="font-semibold uppercase tracking-wider text-slate-800">
                Application
              </p>
              <ul className="grid grid-cols-2 gap-2 text-slate-600">
                <li>
                  <Link href="/app" className="hover:text-slate-900">
                    Dashboard
                  </Link>
                </li>
                <li>
                  <Link href="/create" className="hover:text-slate-900">
                    Create Distribution
                  </Link>
                </li>
                <li>
                  <Link href="/escrow" className="hover:text-slate-900">
                    Escrow Console
                  </Link>
                </li>
                <li>
                  <Link href="/history" className="hover:text-slate-900">
                    Transaction History
                  </Link>
                </li>
                <li>
                  <Link href="/recipients" className="hover:text-slate-900">
                    Address Book
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-2.5 text-xs">
              <p className="font-semibold uppercase tracking-wider text-slate-800">
                Resources
              </p>
              <ul className="space-y-2 text-slate-600">
                <li>
                  <a
                    href="https://github.com/roobie001/OrbitSplit"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-slate-900"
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
                    className="inline-flex items-center gap-1.5 hover:text-slate-900"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Testnet Escrow Contract
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 border-t border-slate-200 pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-slate-500">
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
    <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-3">
      <span className="text-slate-500 shrink-0">{label}</span>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="min-w-0 inline-flex items-center gap-1.5 font-mono text-blue-700 hover:text-blue-800"
        >
          <span className="truncate">{value}</span>
          <ExternalLink className="h-3 w-3 shrink-0" />
        </a>
      ) : (
        <span
          className={`min-w-0 text-slate-900 truncate ${mono ? "font-mono" : "font-medium"}`}
        >
          {value}
        </span>
      )}
    </div>
  );
}

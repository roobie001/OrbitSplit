"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BookUser,
  Coins,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Orbit,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";
import { useWallet } from "@/components/providers/wallet-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { STELLAR_CONFIG } from "@/lib/stellar/config";
import { cn, shortenAddress } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard },
  { href: "/create", label: "Create Distribution", icon: Sparkles },
  { href: "/escrow", label: "Escrow Management", icon: ShieldCheck },
  { href: "/history", label: "Transaction History", icon: History },
  { href: "/recipients", label: "Address Book", icon: BookUser },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [fundingTestnet, setFundingTestnet] = useState(false);
  const [fundMsg, setFundMsg] = useState<string | null>(null);

  const {
    installed,
    connected,
    address,
    network,
    networkMismatch,
    connecting,
    loadingBalances,
    balances,
    error,
    connect,
    disconnect,
    refreshBalances,
    clearError,
  } = useWallet();

  if (pathname === "/") {
    return <>{children}</>;
  }

  const handleFriendbotFund = async () => {
    if (!address) return;
    setFundingTestnet(true);
    setFundMsg(null);
    try {
      const res = await fetch(
        `${STELLAR_CONFIG.friendbotUrl}?addr=${encodeURIComponent(address)}`
      );
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || "Friendbot request failed.");
      }
      await refreshBalances();
      setFundMsg("Funded 10,000 Testnet XLM via Friendbot.");
    } catch (err) {
      setFundMsg(
        err instanceof Error
          ? err.message
          : "Account may already be funded on Testnet."
      );
    } finally {
      setFundingTestnet(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050914] bg-orbit-grid text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800/80 bg-[#070D1D]/95 backdrop-blur-xl">
        <Link
          href="/"
          className="flex h-16 items-center gap-3 px-6 border-b border-slate-800/80 hover:bg-slate-900/50 transition-colors"
          title="Back to OrbitSplit Homepage"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-cyan-400 shadow-lg shadow-blue-950/60">
            <Orbit className="h-5 w-5 text-slate-950" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-white">
              OrbitSplit
            </span>
            <p className="text-[11px] font-medium text-cyan-400/90">
              Stellar Testnet
            </p>
          </div>
        </Link>

        <nav className="flex-1 space-y-1.5 px-3 py-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/app"
                ? pathname === "/app"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
                  active
                    ? "bg-gradient-to-r from-blue-600/20 to-cyan-500/10 text-white border border-blue-500/30 shadow-inner"
                    : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-100 border border-transparent"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4",
                    active ? "text-cyan-400" : "text-slate-500"
                  )}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Network Guard</span>
              <Badge variant="cyan" className="text-[10px]">
                TESTNET ONLY
              </Badge>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-400">
              AI prepares & validates instructions only. Funds never move without
              your explicit Varial signature.
            </p>
          </div>
          <Link href="/create" className="block">
            <Button className="w-full" size="sm">
              <PlusCircle className="h-4 w-4" />
              New Distribution
            </Button>
          </Link>
          <Link
            href="/"
            className="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium text-slate-400 hover:bg-slate-800/60 hover:text-slate-200 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Homepage
          </Link>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 bg-[#070D1D] border-r border-slate-800 p-5 flex flex-col">
            <div className="flex items-center justify-between pb-5 border-b border-slate-800">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400">
                  <Orbit className="h-4 w-4 text-slate-950" />
                </div>
                <span className="font-bold text-white">OrbitSplit</span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="mt-5 space-y-1.5 flex-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/app"
                    ? pathname === "/app"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium",
                      active
                        ? "bg-blue-600/20 text-white border border-blue-500/30"
                        : "text-slate-400 hover:bg-slate-800/50 hover:text-white"
                    )}
                  >
                    <Icon className="h-4 w-4 text-cyan-400" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-68 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#050914]/85 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <Link
                href="/"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-800/80 bg-slate-900/50 px-2.5 py-1 text-xs font-medium text-slate-400 hover:text-white hover:border-slate-700 transition-colors"
              >
                <ArrowLeft className="h-3 w-3" />
                Home
              </Link>
              <div className="hidden sm:flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/70 px-3 py-1 text-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-slate-300 font-medium">
                  Stellar Testnet
                </span>
                <span className="text-slate-600">•</span>
                <span className="text-slate-400 font-mono text-[11px]">
                  USDC SAC Ready
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {connected && address ? (
                <div className="flex items-center gap-2">
                  {balances && (
                    <div className="hidden md:flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs tabular-nums">
                      <span className="flex items-center gap-1.5 text-cyan-300 font-medium">
                        <Coins className="h-3.5 w-3.5" />
                        {Number(balances.usdcBalance).toFixed(2)} USDC
                      </span>
                      <span className="text-slate-700">|</span>
                      <span className="text-slate-300">
                        {Number(balances.xlmBalance).toFixed(2)} XLM
                      </span>
                      <button
                        type="button"
                        onClick={() => void refreshBalances()}
                        title="Refresh Testnet balances"
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <RefreshCw
                          className={cn(
                            "h-3.5 w-3.5",
                            loadingBalances && "animate-spin"
                          )}
                        />
                      </button>
                    </div>
                  )}

                  {balances && !balances.exists && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleFriendbotFund()}
                      disabled={fundingTestnet}
                    >
                      {fundingTestnet ? "Funding..." : "Fund Testnet XLM"}
                    </Button>
                  )}

                  <div className="flex items-center gap-2 rounded-xl border border-blue-500/30 bg-blue-950/30 px-3 py-1.5 text-xs">
                    <span className="h-2 w-2 rounded-full bg-cyan-400" />
                    <span className="font-mono text-slate-100">
                      {shortenAddress(address, 5)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void disconnect()}
                      title="Disconnect Varial wallet"
                      className="ml-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <Button
                  size="sm"
                  onClick={() => void connect()}
                  disabled={connecting}
                >
                  <Wallet className="h-4 w-4" />
                  {connecting
                    ? "Connecting..."
                    : installed
                    ? "Connect Varial"
                    : "Connect Wallet"}
                </Button>
              )}
            </div>
          </div>

          {networkMismatch && (
            <div className="border-t border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
              <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                  Varial is set to <strong>{network || "unknown"}</strong>.
                  OrbitSplit supports <strong>Stellar Testnet</strong> only —
                  switch network in Varial settings before signing.
                </span>
              </div>
            </div>
          )}

          {error && (
            <div className="border-t border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
              <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
                <span>{error}</span>
                <div className="flex items-center gap-3">
                  {!installed && (
                    <a
                      href="https://www.varialwallet.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-300 underline"
                    >
                      Install Varial <ArrowUpRight className="h-3 w-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={clearError}
                    className="text-rose-300 hover:text-white cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          )}

          {fundMsg && (
            <div className="border-t border-cyan-500/30 bg-cyan-500/10 px-4 py-2 text-xs text-cyan-200">
              <div className="mx-auto flex max-w-7xl items-center justify-between">
                <span>{fundMsg}</span>
                <button
                  type="button"
                  onClick={() => setFundMsg(null)}
                  className="text-cyan-300 hover:text-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
        </header>

        <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

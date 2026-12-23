"use client";

import React, { useEffect, useState } from "react";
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
    authenticated,
    authenticating,
    address,
    network,
    networkMismatch,
    connecting,
    loadingBalances,
    balances,
    error,
    connect,
    disconnect,
    authenticate,
    refreshBalances,
    clearError,
  } = useWallet();

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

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
    <div className="min-h-screen bg-[#F8FAFC] bg-orbit-grid text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200/90 bg-white">
        <Link
          href="/"
          className="flex h-16 items-center gap-3 px-6 border-b border-slate-100 hover:bg-slate-50 transition-colors"
          title="Back to OrbitSplit Homepage"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 shadow-sm shadow-blue-600/20">
            <Orbit className="h-5 w-5 text-white" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-slate-900">
              OrbitSplit
            </span>
            <p className="text-[11px] font-semibold text-blue-600">
              Stellar Testnet
            </p>
          </div>
        </Link>

        <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Workspace navigation">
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
                    ? "bg-blue-50 text-blue-700 border border-blue-200/80 shadow-2xs"
                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 border border-transparent"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4",
                    active ? "text-blue-600" : "text-slate-400"
                  )}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">Non-Custodial</span>
              <Badge variant="default" className="text-[10px]">
                TESTNET
              </Badge>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              AI prepares drafts only. Every payout requires your explicit
              Varial signature.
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
            className="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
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
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 bg-white border-r border-slate-200 p-5 flex flex-col shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600">
                  <Orbit className="h-4 w-4 text-white" />
                </div>
                <span className="font-bold text-slate-900">OrbitSplit</span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {connected && balances && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between text-slate-500">
                  <span>Wallet Balances</span>
                  <button
                    type="button"
                    onClick={() => void refreshBalances()}
                    className="text-blue-600 hover:text-blue-700"
                  >
                    Refresh
                  </button>
                </div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums">
                  {Number(balances.usdcBalance).toFixed(2)} USDC •{" "}
                  {Number(balances.xlmBalance).toFixed(2)} XLM
                </div>
                {!balances.exists && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full mt-1"
                    onClick={() => void handleFriendbotFund()}
                    disabled={fundingTestnet}
                  >
                    {fundingTestnet ? "Funding..." : "Fund Testnet XLM"}
                  </Button>
                )}
              </div>
            )}

            <nav className="mt-4 space-y-1 flex-1" aria-label="Mobile workspace navigation">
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
                        ? "bg-blue-50 text-blue-700 border border-blue-200/80"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4",
                        active ? "text-blue-600" : "text-slate-400"
                      )}
                    />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="pt-3 border-t border-slate-100">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Homepage
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-68 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <Link
                href="/"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              >
                <ArrowLeft className="h-3 w-3" />
                Home
              </Link>
              <div className="hidden sm:flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span className="text-emerald-800 font-semibold">
                  Stellar Testnet
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {connected && address ? (
                <div className="flex items-center gap-2">
                  {balances && (
                    <div className="hidden md:flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs tabular-nums">
                      <span className="flex items-center gap-1.5 text-blue-700 font-semibold">
                        <Coins className="h-3.5 w-3.5" />
                        {Number(balances.usdcBalance).toFixed(2)} USDC
                      </span>
                      <span className="text-slate-300">|</span>
                      <span className="text-slate-700 font-medium">
                        {Number(balances.xlmBalance).toFixed(2)} XLM
                      </span>
                      <button
                        type="button"
                        onClick={() => void refreshBalances()}
                        title="Refresh Testnet balances"
                        className="text-slate-400 hover:text-slate-800 cursor-pointer"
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

                  {!authenticated && !networkMismatch && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void authenticate()}
                      disabled={authenticating}
                    >
                      {authenticating ? "Verifying..." : "Verify Session"}
                    </Button>
                  )}

                  <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs">
                    <span className="h-2 w-2 rounded-full bg-blue-600" />
                    <span className="font-mono font-semibold text-slate-900">
                      {shortenAddress(address, 4)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void disconnect()}
                      title="Disconnect Varial wallet"
                      className="ml-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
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
            <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
              <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  Varial is set to <strong>{network || "unknown"}</strong>.
                  OrbitSplit supports <strong>Stellar Testnet</strong> only —
                  switch network in Varial settings before signing.
                </span>
              </div>
            </div>
          )}

          {error && (
            <div className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-800">
              <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
                <span>{error}</span>
                <div className="flex items-center gap-3">
                  {!installed && (
                    <a
                      href="https://www.varialwallet.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-blue-700 underline"
                    >
                      Install Varial <ArrowUpRight className="h-3 w-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={clearError}
                    className="font-medium text-rose-700 hover:text-rose-900 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          )}

          {fundMsg && (
            <div className="border-t border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800">
              <div className="mx-auto flex max-w-7xl items-center justify-between">
                <span>{fundMsg}</span>
                <button
                  type="button"
                  onClick={() => setFundMsg(null)}
                  className="font-medium text-emerald-700 hover:text-emerald-900 cursor-pointer"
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

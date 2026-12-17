"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { STELLAR_CONFIG } from "@/lib/stellar/config";
import {
  fetchAccountBalances,
  type AccountBalances,
} from "@/lib/stellar/horizon";
import {
  connectVarialWallet,
  disconnectVarialWallet,
  getWalletSnapshot,
  WatchWalletChanges,
  type WalletState,
} from "@/lib/stellar/wallet";

interface WalletContextValue extends WalletState {
  connecting: boolean;
  loadingBalances: boolean;
  balances: AccountBalances | null;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  refreshBalances: () => Promise<void>;
  clearError: () => void;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [wallet, setWallet] = useState<WalletState>({
    installed: false,
    connected: false,
    address: null,
    network: null,
    networkPassphrase: null,
    networkMismatch: false,
  });
  const [connecting, setConnecting] = useState(false);
  const [loadingBalances, setLoadingBalances] = useState(false);
  const [balances, setBalances] = useState<AccountBalances | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBalancesFor = useCallback(async (address: string | null) => {
    if (!address) {
      setBalances(null);
      return;
    }
    setLoadingBalances(true);
    try {
      const bal = await fetchAccountBalances(address);
      setBalances(bal);
    } catch {
      setBalances(null);
    } finally {
      setLoadingBalances(false);
    }
  }, []);

  const refreshBalances = useCallback(async () => {
    await loadBalancesFor(wallet.address);
  }, [loadBalancesFor, wallet.address]);

  useEffect(() => {
    let active = true;
    (async () => {
      const snap = await getWalletSnapshot();
      if (!active) return;
      setWallet(snap);
      if (snap.address) {
        await loadBalancesFor(snap.address);
      }
    })();

    const watcher = new WatchWalletChanges(4000);
    watcher.watch(({ address, network, networkPassphrase }) => {
      if (!active) return;
      const cleanAddr = address || null;
      const mismatch = Boolean(
        cleanAddr &&
          networkPassphrase &&
          networkPassphrase !== STELLAR_CONFIG.networkPassphrase
      );
      setWallet((prev) => {
        if (
          prev.address === cleanAddr &&
          prev.networkPassphrase === (networkPassphrase || null)
        ) {
          return prev;
        }
        if (cleanAddr !== prev.address) {
          void loadBalancesFor(cleanAddr);
        }
        return {
          installed: true,
          connected: Boolean(cleanAddr),
          address: cleanAddr,
          network: network || null,
          networkPassphrase: networkPassphrase || null,
          networkMismatch: mismatch,
        };
      });
    });

    return () => {
      active = false;
      watcher.stop();
    };
  }, [loadBalancesFor]);

  const connect = useCallback(async () => {
    setConnecting(true);
    setError(null);
    try {
      const state = await connectVarialWallet();
      setWallet(state);
      await loadBalancesFor(state.address);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to connect Varial wallet."
      );
    } finally {
      setConnecting(false);
    }
  }, [loadBalancesFor]);

  const disconnect = useCallback(async () => {
    await disconnectVarialWallet();
    setWallet((prev) => ({
      ...prev,
      connected: false,
      address: null,
      networkMismatch: false,
    }));
    setBalances(null);
    setError(null);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return (
    <WalletContext.Provider
      value={{
        ...wallet,
        connecting,
        loadingBalances,
        balances,
        error,
        connect,
        disconnect,
        refreshBalances,
        clearError,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error("useWallet must be used within WalletProvider.");
  }
  return ctx;
}

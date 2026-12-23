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
  signWithVarial,
  WatchWalletChanges,
  type WalletState,
} from "@/lib/stellar/wallet";

interface WalletContextValue extends WalletState {
  connecting: boolean;
  authenticating: boolean;
  authenticated: boolean;
  loadingBalances: boolean;
  balances: AccountBalances | null;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  authenticate: () => Promise<boolean>;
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
  const [authenticating, setAuthenticating] = useState(false);
  const [sessionWallet, setSessionWallet] = useState<string | null>(null);
  const [loadingBalances, setLoadingBalances] = useState(false);
  const [balances, setBalances] = useState<AccountBalances | null>(null);
  const [error, setError] = useState<string | null>(null);

  const authenticated = Boolean(
    wallet.connected &&
      wallet.address &&
      !wallet.networkMismatch &&
      sessionWallet === wallet.address
  );

  const syncServerSession = useCallback(async (expectedAddress: string | null) => {
    if (!expectedAddress) {
      setSessionWallet(null);
      return null;
    }
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) {
        setSessionWallet(null);
        return null;
      }
      const data = (await res.json()) as {
        authenticated?: boolean;
        wallet?: string | null;
      };
      if (data.authenticated && data.wallet === expectedAddress) {
        setSessionWallet(data.wallet);
        return data.wallet;
      }
      setSessionWallet(null);
      return null;
    } catch {
      setSessionWallet(null);
      return null;
    }
  }, []);

  const authenticateFor = useCallback(
    async (targetAddress?: string | null): Promise<boolean> => {
      const activeAddress = targetAddress ?? wallet.address;
      if (!activeAddress) {
        setError("Connect your Varial wallet before verifying ownership.");
        return false;
      }
      setAuthenticating(true);
      setError(null);
      try {
        const challengeRes = await fetch("/api/auth/challenge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ wallet: activeAddress }),
        });
        const challengeData = (await challengeRes.json()) as {
          challengeXdr?: string;
          challengeToken?: string;
          error?: string;
        };
        if (
          !challengeRes.ok ||
          !challengeData.challengeXdr ||
          !challengeData.challengeToken
        ) {
          throw new Error(
            challengeData.error || "Failed to generate wallet sign-in challenge."
          );
        }

        const { signedTxXdr } = await signWithVarial(
          challengeData.challengeXdr,
          activeAddress
        );

        const verifyRes = await fetch("/api/auth/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            wallet: activeAddress,
            challengeToken: challengeData.challengeToken,
            signedChallengeXdr: signedTxXdr,
          }),
        });
        const verifyData = (await verifyRes.json()) as {
          authenticated?: boolean;
          wallet?: string;
          error?: string;
        };
        if (!verifyRes.ok || !verifyData.authenticated) {
          throw new Error(
            verifyData.error || "Failed to verify wallet signature."
          );
        }

        setSessionWallet(verifyData.wallet || activeAddress);
        return true;
      } catch (err) {
        setSessionWallet(null);
        setError(
          err instanceof Error
            ? err.message
            : "Wallet signature verification was cancelled."
        );
        return false;
      } finally {
        setAuthenticating(false);
      }
    },
    [wallet.address]
  );

  const authenticate = useCallback(async () => {
    return authenticateFor(wallet.address);
  }, [authenticateFor, wallet.address]);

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
        await Promise.all([
          loadBalancesFor(snap.address),
          syncServerSession(snap.address),
        ]);
      } else {
        setSessionWallet(null);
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
          if (!cleanAddr) {
            setSessionWallet(null);
            void fetch("/api/auth/session", { method: "DELETE" }).catch(
              () => {}
            );
          } else {
            void syncServerSession(cleanAddr);
          }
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
  }, [loadBalancesFor, syncServerSession]);

  const connect = useCallback(async () => {
    setConnecting(true);
    setError(null);
    try {
      const state = await connectVarialWallet();
      setWallet(state);
      await loadBalancesFor(state.address);
      if (state.address && !state.networkMismatch) {
        const existing = await syncServerSession(state.address);
        if (existing !== state.address) {
          await authenticateFor(state.address);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to connect Varial wallet."
      );
    } finally {
      setConnecting(false);
    }
  }, [authenticateFor, loadBalancesFor, syncServerSession]);

  const disconnect = useCallback(async () => {
    await disconnectVarialWallet();
    await fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
    setSessionWallet(null);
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
        authenticating,
        authenticated,
        loadingBalances,
        balances,
        error,
        connect,
        disconnect,
        authenticate,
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

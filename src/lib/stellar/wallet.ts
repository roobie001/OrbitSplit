"use client";

import {
  disconnect as varialDisconnect,
  getAddress,
  getNetworkDetails,
  isConnected,
  requestAccess,
  signTransaction,
  WatchWalletChanges,
} from "@stellar/varial-sdk";
import { STELLAR_CONFIG } from "./config";

export interface WalletState {
  installed: boolean;
  connected: boolean;
  address: string | null;
  network: string | null;
  networkPassphrase: string | null;
  networkMismatch: boolean;
}

export class WalletError extends Error {
  code:
    | "NOT_INSTALLED"
    | "DISCONNECTED"
    | "REJECTED"
    | "NETWORK_MISMATCH"
    | "UNKNOWN";

  constructor(
    message: string,
    code:
      | "NOT_INSTALLED"
      | "DISCONNECTED"
      | "REJECTED"
      | "NETWORK_MISMATCH"
      | "UNKNOWN" = "UNKNOWN"
  ) {
    super(message);
    this.name = "WalletError";
    this.code = code;
  }
}

export function isTestnetPassphrase(passphrase?: string | null): boolean {
  if (!passphrase) return false;
  return passphrase === STELLAR_CONFIG.networkPassphrase;
}

export async function getWalletSnapshot(): Promise<WalletState> {
  if (typeof window === "undefined") {
    return {
      installed: false,
      connected: false,
      address: null,
      network: null,
      networkPassphrase: null,
      networkMismatch: false,
    };
  }

  try {
    const conn = await isConnected();
    if (!conn.isConnected) {
      return {
        installed: false,
        connected: false,
        address: null,
        network: null,
        networkPassphrase: null,
        networkMismatch: false,
      };
    }

    const [addrRes, netRes] = await Promise.all([
      getAddress(),
      getNetworkDetails(),
    ]);

    const address = addrRes.address || null;
    const network = netRes.network || null;
    const networkPassphrase = netRes.networkPassphrase || null;
    const networkMismatch = Boolean(
      address && networkPassphrase && !isTestnetPassphrase(networkPassphrase)
    );

    return {
      installed: true,
      connected: Boolean(address),
      address,
      network,
      networkPassphrase,
      networkMismatch,
    };
  } catch {
    return {
      installed: false,
      connected: false,
      address: null,
      network: null,
      networkPassphrase: null,
      networkMismatch: false,
    };
  }
}

export async function connectVarialWallet(): Promise<WalletState> {
  const conn = await isConnected();
  if (!conn.isConnected) {
    throw new WalletError(
      "Varial wallet extension was not detected. Install the Varial browser extension and unlock it to continue.",
      "NOT_INSTALLED"
    );
  }

  const access = await requestAccess();
  if (access.error) {
    const msg = access.error.message || "Wallet connection request failed.";
    if (msg.toLowerCase().includes("reject")) {
      throw new WalletError("Wallet connection request was rejected.", "REJECTED");
    }
    throw new WalletError(msg, "DISCONNECTED");
  }

  if (!access.address) {
    throw new WalletError(
      "Varial did not return a public key. Unlock your wallet and try again.",
      "DISCONNECTED"
    );
  }

  const net = await getNetworkDetails();
  const networkPassphrase = net.networkPassphrase || null;
  const networkMismatch = !isTestnetPassphrase(networkPassphrase);

  return {
    installed: true,
    connected: true,
    address: access.address,
    network: net.network || null,
    networkPassphrase,
    networkMismatch,
  };
}

export async function disconnectVarialWallet(): Promise<void> {
  try {
    await varialDisconnect();
  } catch {
    // Some wallet versions may already be disconnected; ignore cleanly.
  }
}

export async function signWithVarial(
  transactionXdr: string,
  expectedAddress?: string
): Promise<{ signedTxXdr: string; signerAddress: string }> {
  const snapshot = await getWalletSnapshot();
  if (!snapshot.installed) {
    throw new WalletError(
      "Varial wallet extension is not available.",
      "NOT_INSTALLED"
    );
  }
  if (!snapshot.connected || !snapshot.address) {
    throw new WalletError(
      "Wallet is disconnected. Please connect Varial before signing.",
      "DISCONNECTED"
    );
  }
  if (snapshot.networkMismatch) {
    throw new WalletError(
      `Varial is currently set to "${snapshot.network ?? "unknown"}". Switch Varial to Stellar Testnet before signing.`,
      "NETWORK_MISMATCH"
    );
  }

  const result = await signTransaction(transactionXdr, {
    networkPassphrase: STELLAR_CONFIG.networkPassphrase,
    address: expectedAddress || snapshot.address,
  });

  if (result.error) {
    const msg = result.error.message || "Transaction signing failed.";
    const lower = msg.toLowerCase();
    if (lower.includes("reject") || lower.includes("cancel") || lower.includes("declin")) {
      throw new WalletError("Signing request was rejected in Varial.", "REJECTED");
    }
    if (lower.includes("network") || lower.includes("switch")) {
      throw new WalletError(msg, "NETWORK_MISMATCH");
    }
    throw new WalletError(msg, "UNKNOWN");
  }

  if (!result.signedTxXdr) {
    throw new WalletError(
      "Varial returned an empty signed transaction XDR.",
      "UNKNOWN"
    );
  }

  return {
    signedTxXdr: result.signedTxXdr,
    signerAddress: result.signerAddress || snapshot.address,
  };
}

export { WatchWalletChanges };

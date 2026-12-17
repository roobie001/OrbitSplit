"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BookUser, Plus, Trash2, Wallet } from "lucide-react";
import { useWallet } from "@/components/providers/wallet-provider";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { isValidStellarPublicKey } from "@/lib/allocation/engine";
import type { SavedRecipientRecord } from "@/lib/db/types";
import { shortenAddress } from "@/lib/utils";

export function RecipientsView() {
  const { connected, address, connect } = useWallet();
  const [recipients, setRecipients] = useState<SavedRecipientRecord[]>([]);
  const [name, setName] = useState("");
  const [walletAddress, setWalletAddress] = useState("");
  const [roleLabel, setRoleLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRecipients = useCallback(async () => {
    const qs = address ? `?wallet=${encodeURIComponent(address)}` : "";
    const res = await fetch(`/api/recipients${qs}`, { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as {
        recipients: SavedRecipientRecord[];
      };
      setRecipients(data.recipients || []);
    }
  }, [address]);

  useEffect(() => {
    let active = true;
    const qs = address ? `?wallet=${encodeURIComponent(address)}` : "";
    fetch(`/api/recipients${qs}`, { cache: "no-store" })
      .then(async (res) => {
        if (!active || !res.ok) return;
        const data = (await res.json()) as {
          recipients: SavedRecipientRecord[];
        };
        if (active) setRecipients(data.recipients || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [address]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!address) {
      setError("Connect your Varial wallet to save recipients under your address.");
      return;
    }
    if (!name.trim()) {
      setError("Recipient name is required.");
      return;
    }
    if (!isValidStellarPublicKey(walletAddress.trim())) {
      setError("Enter a valid Stellar public key starting with G...");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/recipients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerWallet: address,
          name: name.trim(),
          walletAddress: walletAddress.trim(),
          roleLabel: roleLabel.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to save recipient.");
      }
      setName("");
      setWalletAddress("");
      setRoleLabel("");
      await loadRecipients();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save recipient.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/recipients?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await loadRecipients();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Recipient Address Book
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Store verified public Stellar Testnet contributor addresses so AI and
          manual distributions can reference them safely.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="h-4 w-4 text-cyan-400" />
              Add Saved Recipient
            </CardTitle>
            <CardDescription>
              Only public Stellar G... addresses are stored
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!connected ? (
              <div className="space-y-3 text-xs text-slate-400">
                <p>
                  Connect your Varial wallet to associate saved recipients with
                  your public address.
                </p>
                <Button onClick={() => void connect()} className="w-full">
                  <Wallet className="h-4 w-4" />
                  Connect Varial
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSave} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Name
                  </label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Project Lead"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Role / Tag (optional)
                  </label>
                  <Input
                    value={roleLabel}
                    onChange={(e) => setRoleLabel(e.target.value)}
                    placeholder="e.g. Engineering"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Stellar Public Key (G...)
                  </label>
                  <Input
                    value={walletAddress}
                    onChange={(e) => setWalletAddress(e.target.value)}
                    placeholder="G..."
                    className="font-mono text-xs"
                  />
                </div>
                {error && <p className="text-xs text-rose-300">{error}</p>}
                <Button type="submit" className="w-full" disabled={saving}>
                  {saving ? "Saving..." : "Save Recipient"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BookUser className="h-4 w-4 text-blue-400" />
              Saved Contributors ({recipients.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recipients.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-500">
                No saved recipients yet. Add team members or contributors on the
                left to reuse them in AI and manual distributions.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {recipients.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        {rec.name}
                        {rec.roleLabel && (
                          <span className="ml-2 text-slate-400 font-normal">
                            • {rec.roleLabel}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 font-mono text-slate-400">
                        {shortenAddress(rec.walletAddress, 10)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(rec.id)}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-800 hover:text-rose-400 cursor-pointer"
                      title="Delete recipient"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

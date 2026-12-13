"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import type { Invoice } from "@/lib/invoices";

export default function MerchantDashboardPage() {
  const { publicKey, connected } = useWallet();

  const [mounted, setMounted] = useState(false);
  const [merchantLabel, setMerchantLabel] = useState("");
  const [merchantWallet, setMerchantWallet] = useState("");
  const [amountUsd, setAmountUsd] = useState("25.00");
  const [memo, setMemo] = useState("");

  const [isCreating, setIsCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdInvoice, setCreatedInvoice] = useState<Invoice | null>(null);
  const [recentInvoices, setRecentInvoices] = useState<Invoice[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (connected && publicKey && !merchantWallet) {
      setMerchantWallet(publicKey.toBase58());
    }
  }, [connected, publicKey, merchantWallet]);

  const fetchRecentInvoices = useCallback(async () => {
    try {
      const res = await fetch("/api/invoices");
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.invoices)) {
        setRecentInvoices(data.invoices);
      }
    } catch {
      // Ignore transient fetch errors on initial load
    }
  }, []);

  useEffect(() => {
    fetchRecentInvoices();
  }, [fetchRecentInvoices]);

  const getOrigin = () => {
    if (typeof window !== "undefined") return window.location.origin;
    return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  };

  const buildCheckoutUrl = (id: string) => `${getOrigin()}/pay/${id}`;

  const buildBlinkUrl = (id: string) => {
    const actionUrl = `${getOrigin()}/api/actions/pay/${id}`;
    return `https://dial.to/?action=solana-action:${encodeURIComponent(
      actionUrl
    )}`;
  };

  const handleCopy = (key: string, text: string) => {
    if (typeof navigator === "undefined") return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2200);
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    setFormError(null);

    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          merchantLabel,
          merchantWallet,
          amountUsd: Number(amountUsd),
          memo,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not create invoice.");
      }

      setCreatedInvoice(data.invoice);
      setMemo("");
      await fetchRecentInvoices();
    } catch (err: any) {
      setFormError(err?.message || "Failed to create invoice.");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <h1 className="text-2xl font-bold tracking-tight text-white">
                SafePay Guard
              </h1>
              <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                Solana + CoinGecko
              </span>
            </div>
            <p className="text-sm text-slate-400 mt-1">
              Accept any Solana token safely — automatically audited for liquidity
              &amp; whale risk and settled in USDC.
            </p>
          </div>

          <div className="shrink-0">{mounted && <WalletMultiButton />}</div>
        </header>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl">
          <h2 className="text-base font-semibold text-white">
            Create a Protected USDC Payment Link
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-5">
            Payers can pay with any SPL token; CoinGecko onchain guardrails
            block illiquid or rug-risk tokens before swap execution.
          </p>

          <form onSubmit={handleCreateInvoice} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Merchant / Freelancer Name
                </label>
                <input
                  type="text"
                  required
                  value={merchantLabel}
                  onChange={(e) => setMerchantLabel(e.target.value)}
                  placeholder="e.g. Jino Engineering Studio"
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Invoice Amount (USD)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-sm text-slate-400">
                    $
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.10"
                    required
                    value={amountUsd}
                    onChange={(e) => setAmountUsd(e.target.value)}
                    placeholder="25.00"
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-7 pr-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-slate-300">
                  Merchant Receiving Wallet (Settles in USDC)
                </label>
                {connected && publicKey && (
                  <button
                    type="button"
                    onClick={() => setMerchantWallet(publicKey.toBase58())}
                    className="text-xs text-emerald-400 hover:underline"
                  >
                    Use Connected Wallet
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                value={merchantWallet}
                onChange={(e) => setMerchantWallet(e.target.value)}
                placeholder="Paste Solana wallet address (must hold or initialize USDC)"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Invoice Memo / Description
              </label>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="e.g. Smart Contract Audit & Frontend Integration"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            {formError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                {formError}
              </div>
            )}

            <button
              type="submit"
              disabled={isCreating}
              className="w-full py-3 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition shadow-lg"
            >
              {isCreating
                ? "Generating SafePay Link & Blink..."
                : "Generate Protected Payment Link & Blink"}
            </button>
          </form>
        </section>

        {createdInvoice && (
          <section className="rounded-2xl border border-emerald-500/40 bg-emerald-950/20 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Invoice Ready
                </span>
                <h3 className="text-lg font-bold text-white">
                  ${createdInvoice.amountUsd.toFixed(2)} —{" "}
                  {createdInvoice.merchantLabel}
                </h3>
              </div>
              <Link
                href={`/pay/${createdInvoice.id}`}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition"
              >
                Open Checkout Page →
              </Link>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-medium text-slate-400">
                    Shareable Web Checkout URL
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy("web", buildCheckoutUrl(createdInvoice.id))
                    }
                    className="text-xs font-semibold text-emerald-400 hover:underline"
                  >
                    {copiedKey === "web" ? "Copied!" : "Copy Link"}
                  </button>
                </div>
                <p className="text-xs font-mono text-slate-200 truncate">
                  {buildCheckoutUrl(createdInvoice.id)}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-medium text-slate-400">
                    Solana Blink URL (dial.to / X / Backpack)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy("blink", buildBlinkUrl(createdInvoice.id))
                    }
                    className="text-xs font-semibold text-emerald-400 hover:underline"
                  >
                    {copiedKey === "blink" ? "Copied!" : "Copy Blink URL"}
                  </button>
                </div>
                <p className="text-xs font-mono text-slate-200 truncate">
                  {buildBlinkUrl(createdInvoice.id)}
                </p>
              </div>
            </div>
          </section>
        )}

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Active &amp; Demo Invoices
            </h3>
            <span className="text-xs text-slate-500">
              Click any invoice to test CoinGecko token auditing
            </span>
          </div>

          <div className="space-y-2.5">
            {recentInvoices.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white text-sm">
                      {inv.merchantLabel}
                    </span>
                    <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-400">
                      ${inv.amountUsd.toFixed(2)} USDC
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">{inv.memo}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(`blink-${inv.id}`, buildBlinkUrl(inv.id))
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 text-xs text-slate-300 transition"
                  >
                    {copiedKey === `blink-${inv.id}` ? "Copied!" : "Copy Blink"}
                  </button>
                  <Link
                    href={`/pay/${inv.id}`}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition"
                  >
                    Pay / Test Audit
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        <footer className="pt-4 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            SafePay Guard — Pre-Trade Risk Guardrails for Solana Payments
          </span>
          <span>
            Market &amp; security data powered by{" "}
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="text-emerald-400 hover:underline"
            >
              CoinGecko API
            </a>
          </span>
        </footer>
      </div>
    </main>
  );
}
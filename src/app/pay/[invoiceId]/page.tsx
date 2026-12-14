// src/app/pay/[invoiceId]/page.tsx
"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { VersionedTransaction } from "@solana/web3.js";
import type { GuardAuditResult } from "@/lib/coingecko-guard";

interface InvoiceSummary {
  id: string;
  merchantLabel: string;
  merchantWallet: string;
  amountUsd: number;
  memo: string;
}

const PRESET_TOKENS = [
  {
    symbol: "SOL",
    label: "Solana",
    mint: "So11111111111111111111111111111111111111112",
  },
  {
    symbol: "USDC",
    label: "USD Coin",
    mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  },
  {
    symbol: "BONK",
    label: "Bonk",
    mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  },
  {
    symbol: "JUP",
    label: "Jupiter",
    mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  },
];

function formatCompactUsd(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(2)}`;
}

function PayInvoiceContent() {
  const params = useParams<{ invoiceId: string }>();
  const invoiceId = params?.invoiceId;

  const { connection } = useConnection();
  const { publicKey, sendTransaction, connected } = useWallet();

  const [mounted, setMounted] = useState(false);
  const [invoice, setInvoice] = useState<InvoiceSummary | null>(null);
  const [selectedMint, setSelectedMint] = useState<string>(
    PRESET_TOKENS[0].mint
  );
  const [customMintInput, setCustomMintInput] = useState<string>("");

  const [audit, setAudit] = useState<GuardAuditResult | null>(null);
  const [isAuditing, setIsAuditing] = useState<boolean>(true);
  const [auditError, setAuditError] = useState<string | null>(null);

  const [isPaying, setIsPaying] = useState<boolean>(false);
  const [txSignature, setTxSignature] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);
  const [copiedBlink, setCopiedBlink] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const runLiveAudit = useCallback(
    async (mintToAudit: string) => {
      if (!invoiceId || !mintToAudit.trim()) return;

      setIsAuditing(true);
      setAuditError(null);
      setTxError(null);

      try {
        const res = await fetch(
          `/api/audit?invoiceId=${encodeURIComponent(
            invoiceId
          )}&token=${encodeURIComponent(mintToAudit.trim())}`
        );
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Unable to audit this token.");
        }

        if (data.invoice) {
          setInvoice(data.invoice);
        }
        setAudit(data.audit);
      } catch (err: unknown) {
        setAudit(null);
        setAuditError(
          err instanceof Error
            ? err.message
            : "Token not found or unsupported on Solana."
        );
      } finally {
        setIsAuditing(false);
      }
    },
    [invoiceId]
  );

  useEffect(() => {
    runLiveAudit(selectedMint);
  }, [selectedMint, runLiveAudit]);

  const handleCustomMintChange = (value: string) => {
    setCustomMintInput(value);
    const trimmed = value.trim();
    if (trimmed.length >= 32 && trimmed.length <= 44) {
      setSelectedMint(trimmed);
    }
  };

  const handleManualAuditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customMintInput.trim()) return;
    setSelectedMint(customMintInput.trim());
  };

  const handleCopyBlink = () => {
    if (typeof window === "undefined" || !invoiceId) return;
    const actionUrl = `${window.location.origin}/api/actions/pay/${invoiceId}`;
    const blinkUrl = `https://dial.to/?action=solana-action:${encodeURIComponent(
      actionUrl
    )}`;
    navigator.clipboard.writeText(blinkUrl);
    setCopiedBlink(true);
    setTimeout(() => setCopiedBlink(false), 2500);
  };

  const handleExecuteGuardedPayment = async () => {
    if (!publicKey || !invoiceId || !audit || audit.status === "BLOCK") return;

    setIsPaying(true);
    setTxError(null);
    setTxSignature(null);

    try {
      const res = await fetch(
        `/api/actions/pay/${encodeURIComponent(
          invoiceId
        )}?token=${encodeURIComponent(audit.token.address)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ account: publicKey.toBase58() }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "SafePay Guard blocked transaction.");
      }

      const txBuffer = Uint8Array.from(atob(data.transaction), (c) =>
        c.charCodeAt(0)
      );
      const versionedTx = VersionedTransaction.deserialize(txBuffer);

      const signature = await sendTransaction(versionedTx, connection, {
        skipPreflight: false,
        preflightCommitment: "confirmed",
      });

      const latestBlockhash = await connection.getLatestBlockhash("confirmed");
      await connection.confirmTransaction(
        {
          signature,
          blockhash: latestBlockhash.blockhash,
          lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
        },
        "confirmed"
      );

      setTxSignature(signature);
    } catch (err: unknown) {
      setTxError(
        err instanceof Error ? err.message : "Transaction cancelled or failed."
      );
    } finally {
      setIsPaying(false);
    }
  };

  const statusStyles = {
    PASS: {
      badge: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
      border: "border-emerald-500/30",
      dot: "bg-emerald-400",
      label: "PASS — SAFE TO SETTLE",
    },
    WARN: {
      badge: "bg-amber-500/15 text-amber-400 border-amber-500/30",
      border: "border-amber-500/30",
      dot: "bg-amber-400",
      label: "WARN — PROCEED WITH CAUTION",
    },
    BLOCK: {
      badge: "bg-rose-500/15 text-rose-400 border-rose-500/30",
      border: "border-rose-500/40",
      dot: "bg-rose-400",
      label: "BLOCKED — HIGH RISK TOKEN",
    },
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 py-10 px-4">
      <div className="max-w-xl mx-auto space-y-6">
        <header className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <h1 className="text-lg font-bold tracking-tight">
                SafePay Guard
              </h1>
            </div>
            <p className="text-xs text-slate-400">
              Pre-Trade Risk Protected Solana Checkout
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyBlink}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 transition"
            >
              {copiedBlink ? "Blink Copied!" : "Copy Blink"}
            </button>
            {mounted && <WalletMultiButton />}
          </div>
        </header>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl">
          {invoice ? (
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400">
                  Invoice From
                </p>
                <h2 className="text-xl font-semibold text-white mt-0.5">
                  {invoice.merchantLabel}
                </h2>
                <p className="text-sm text-slate-300 mt-1">{invoice.memo}</p>
                <p className="text-xs font-mono text-slate-500 mt-2">
                  Settles in USDC to {invoice.merchantWallet.slice(0, 6)}...
                  {invoice.merchantWallet.slice(-6)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs uppercase tracking-wider text-slate-400">
                  Amount Due
                </p>
                <p className="text-3xl font-bold text-white mt-0.5">
                  ${invoice.amountUsd.toFixed(2)}
                </p>
                <span className="inline-block mt-1 text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  USDC Exact Settlement
                </span>
              </div>
            </div>
          ) : (
            <div className="animate-pulse space-y-2">
              <div className="h-4 w-28 bg-slate-800 rounded" />
              <div className="h-7 w-48 bg-slate-800 rounded" />
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-200 mb-2">
              1. Select a Token or Paste Any Solana SPL Mint Address
            </label>
            <div className="grid grid-cols-4 gap-2">
              {PRESET_TOKENS.map((t) => {
                const active = selectedMint === t.mint;
                return (
                  <button
                    key={t.mint}
                    type="button"
                    onClick={() => {
                      setCustomMintInput("");
                      setSelectedMint(t.mint);
                    }}
                    className={`py-2.5 px-3 rounded-xl border text-sm font-semibold transition ${
                      active
                        ? "border-emerald-400 bg-emerald-500/10 text-emerald-300"
                        : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    {t.symbol}
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleManualAuditSubmit} className="flex gap-2">
            <input
              type="text"
              value={customMintInput}
              onChange={(e) => handleCustomMintChange(e.target.value)}
              placeholder="Paste custom Solana token address (e.g. DezXAZ8z...)"
              className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isAuditing || !customMintInput.trim()}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-sm font-medium text-white transition"
            >
              Audit
            </button>
          </form>
        </section>

        <section
          className={`rounded-2xl border bg-slate-900/90 p-6 shadow-xl transition ${
            audit ? statusStyles[audit.status].border : "border-slate-800"
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                CoinGecko Pre-Trade Risk Receipt
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time onchain liquidity, holder &amp; security audit
              </p>
            </div>

            {audit && !isAuditing && (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                  statusStyles[audit.status].badge
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    statusStyles[audit.status].dot
                  }`}
                />
                {statusStyles[audit.status].label}
              </span>
            )}
          </div>

          {isAuditing && (
            <div className="py-10 text-center space-y-2">
              <div className="inline-block w-6 h-6 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-slate-300">
                Auditing Solana pool depth &amp; top-10 holders via CoinGecko...
              </p>
            </div>
          )}

          {!isAuditing && auditError && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
              <p className="font-semibold">Audit Failed</p>
              <p className="mt-1 text-xs text-rose-200/90">{auditError}</p>
            </div>
          )}

          {!isAuditing && audit && (
            <div className="mt-4 space-y-5">
              <div className="flex items-center justify-between rounded-xl bg-slate-950/80 border border-slate-800/80 p-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-white">
                      {audit.token.symbol}
                    </span>
                    <span className="text-xs text-slate-400">
                      {audit.token.name}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Spot Price: $
                    {audit.token.priceUsd < 0.01
                      ? audit.token.priceUsd.toExponential(3)
                      : audit.token.priceUsd.toFixed(4)}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-xs text-slate-400">Est. You Pay</p>
                  <p className="text-base font-mono font-semibold text-white">
                    ~{audit.estimatedInputAmount} {audit.token.symbol}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3">
                  <p className="text-[11px] text-slate-400">Pool Liquidity</p>
                  <p className="text-sm font-bold text-white mt-0.5">
                    {formatCompactUsd(audit.metrics.liquidityUsd)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {audit.metrics.liquidityToPaymentRatio.toFixed(0)}x invoice
                  </p>
                </div>

                <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3">
                  <p className="text-[11px] text-slate-400">24h Volume</p>
                  <p className="text-sm font-bold text-white mt-0.5">
                    {formatCompactUsd(audit.metrics.volume24hUsd)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">DEX pools</p>
                </div>

                <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3">
                  <p className="text-[11px] text-slate-400">Top-10 Holders</p>
                  <p className="text-sm font-bold text-white mt-0.5">
                    {audit.metrics.top10HoldersPct !== null
                      ? `${audit.metrics.top10HoldersPct.toFixed(1)}%`
                      : "N/A"}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Supply share
                  </p>
                </div>

                <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3">
                  <p className="text-[11px] text-slate-400">Risk Score</p>
                  <p className="text-sm font-bold text-white mt-0.5">
                    {audit.riskScore} / 100
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {audit.metrics.gtScore !== null
                      ? `GT ${audit.metrics.gtScore.toFixed(0)}/100`
                      : "Lower = safer"}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Guardrail Findings
                </p>
                <ul className="space-y-1.5">
                  {audit.reasons.map((reason, idx) => (
                    <li
                      key={idx}
                      className={`text-xs rounded-lg px-3 py-2 border ${
                        audit.status === "BLOCK"
                          ? "bg-rose-950/40 border-rose-500/20 text-rose-200"
                          : audit.status === "WARN"
                          ? "bg-amber-950/30 border-amber-500/20 text-amber-200"
                          : "bg-emerald-950/30 border-emerald-500/20 text-emerald-200"
                      }`}
                    >
                      {reason}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                <span>{audit.attribution}</span>
                <a
                  href="https://www.coingecko.com/en/api"
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-400 hover:underline"
                >
                  CoinGecko API
                </a>
              </div>
            </div>
          )}
        </section>

        <section className="space-y-3">
          {!connected ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-center text-sm text-slate-300">
              Connect your Solana wallet above to execute the guarded payment.
            </div>
          ) : (
            <button
              type="button"
              onClick={handleExecuteGuardedPayment}
              disabled={
                isPaying || isAuditing || !audit || audit.status === "BLOCK"
              }
              className={`w-full py-3.5 px-5 rounded-xl font-semibold text-sm transition shadow-lg ${
                audit?.status === "BLOCK"
                  ? "bg-rose-950 text-rose-400 border border-rose-500/30 cursor-not-allowed"
                  : "bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950"
              }`}
            >
              {isPaying
                ? "Building & Confirming Guarded Swap..."
                : audit?.status === "BLOCK"
                ? `Payment Blocked (${audit.token.symbol} Failed Risk Check)`
                : audit
                ? `Swap ~${audit.estimatedInputAmount} ${
                    audit.token.symbol
                  } & Pay $${invoice?.amountUsd.toFixed(2) ?? ""} USDC`
                : "Select a Token to Continue"}
            </button>
          )}

          {txError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-300">
              {txError}
            </div>
          )}

          {txSignature && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200 space-y-1">
              <p className="font-semibold">
                Payment Settled in Merchant USDC!
              </p>
              <a
                href={`https://solscan.io/tx/${txSignature}`}
                target="_blank"
                rel="noreferrer"
                className="inline-block text-xs font-mono text-emerald-400 underline"
              >
                View on Solscan: {txSignature.slice(0, 12)}...
                {txSignature.slice(-12)}
              </a>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function PayInvoicePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-950 text-slate-100 py-10 px-4">
          <div className="max-w-xl mx-auto rounded-2xl border border-slate-800 bg-slate-900/70 p-6 text-center text-sm text-slate-400">
            Loading SafePay Guard checkout...
          </div>
        </main>
      }
    >
      <PayInvoiceContent />
    </Suspense>
  );
}
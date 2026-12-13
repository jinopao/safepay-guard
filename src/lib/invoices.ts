import { PublicKey } from "@solana/web3.js";
import crypto from "crypto";

export interface Invoice {
  id: string;
  merchantLabel: string;
  merchantWallet: string;
  amountUsd: number;
  memo: string;
  createdAt: string;
}

export interface CreateInvoiceInput {
  merchantLabel: string;
  merchantWallet: string;
  amountUsd: number;
  memo?: string;
}

declare global {
  
  var __safepayInvoices: Map<string, Invoice> | undefined;
}

function getStore(): Map<string, Invoice> {
  if (!globalThis.__safepayInvoices) {
    const store = new Map<string, Invoice>();

    
    store.set("demo-1", {
      id: "demo-1",
      merchantLabel: "Arthia Digital Studio",
      merchantWallet: "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin",
      amountUsd: 15,
      memo: "UI/UX Sprint Milestone #1",
      createdAt: new Date().toISOString(),
    });

    globalThis.__safepayInvoices = store;
  }
  return globalThis.__safepayInvoices;
}

export async function createInvoice(
  input: CreateInvoiceInput
): Promise<Invoice> {
  const merchantLabel = input.merchantLabel?.trim();
  const merchantWallet = input.merchantWallet?.trim();
  const memo = input.memo?.trim() || "SafePay Guard USDC Invoice";
  const amountUsd = Number(input.amountUsd);

  if (!merchantLabel || merchantLabel.length < 2) {
    throw new Error("Merchant or business name must be at least 2 characters.");
  }

  if (!merchantWallet) {
    throw new Error("Merchant Solana wallet address is required.");
  }

  try {
    new PublicKey(merchantWallet);
  } catch {
    throw new Error("Invalid Solana merchant wallet address.");
  }

  if (!Number.isFinite(amountUsd) || amountUsd <= 0 || amountUsd > 1_000_000) {
    throw new Error("Invoice amount must be between $0.01 and $1,000,000.");
  }

  const id = `inv_${crypto.randomBytes(4).toString("hex")}`;
  const invoice: Invoice = {
    id,
    merchantLabel,
    merchantWallet,
    amountUsd: Math.round(amountUsd * 100) / 100,
    memo,
    createdAt: new Date().toISOString(),
  };

  const store = getStore();
  store.set(id, invoice);
  return invoice;
}

export async function getInvoiceById(id: string): Promise<Invoice | null> {
  if (!id) return null;
  const store = getStore();
  return store.get(id.trim()) ?? null;
}

export async function listInvoices(): Promise<Invoice[]> {
  const store = getStore();
  return Array.from(store.values()).reverse();
}
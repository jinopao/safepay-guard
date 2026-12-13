import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { auditTokenForPayment } from "@/lib/coingecko-guard";
import { getInvoiceById } from "@/lib/invoices";

const DEFAULT_SOL_MINT = "So11111111111111111111111111111111111111112";

function validateMintAddress(address: string): string {
  const trimmed = address.trim();
  try {
    const pubkey = new PublicKey(trimmed);
    return pubkey.toBase58();
  } catch {
    throw new Error("Invalid Solana SPL token mint address.");
  }
}

async function handleAuditRequest(params: {
  tokenAddress?: string | null;
  invoiceId?: string | null;
  amountUsd?: number | null;
}) {
  const rawToken = params.tokenAddress || DEFAULT_SOL_MINT;
  const cleanMint = validateMintAddress(rawToken);

  let invoice = null;
  let targetAmountUsd = params.amountUsd ?? 10;

  if (params.invoiceId) {
    invoice = await getInvoiceById(params.invoiceId);
    if (!invoice) {
      return NextResponse.json(
        { error: "Invoice not found." },
        { status: 404 }
      );
    }
    targetAmountUsd = invoice.amountUsd;
  }

  if (!Number.isFinite(targetAmountUsd) || targetAmountUsd <= 0) {
    return NextResponse.json(
      { error: "Invoice USD amount must be greater than zero." },
      { status: 400 }
    );
  }

  const audit = await auditTokenForPayment(cleanMint, targetAmountUsd);

  return NextResponse.json({
    invoice,
    audit,
  });
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const tokenAddress = searchParams.get("token");
    const invoiceId = searchParams.get("invoiceId");
    const amountParam = searchParams.get("amount");
    const amountUsd = amountParam ? Number(amountParam) : null;

    return await handleAuditRequest({ tokenAddress, invoiceId, amountUsd });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to audit token with CoinGecko API." },
      { status: 400 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    return await handleAuditRequest({
      tokenAddress: body?.tokenAddress,
      invoiceId: body?.invoiceId,
      amountUsd:
        body?.invoiceAmountUsd !== undefined
          ? Number(body.invoiceAmountUsd)
          : null,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to audit token with CoinGecko API." },
      { status: 400 }
    );
  }
}
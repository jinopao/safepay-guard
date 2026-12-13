import {
  ActionGetResponse,
  ActionPostRequest,
  ActionPostResponse,
  ACTIONS_CORS_HEADERS,
  ActionError,
} from "@solana/actions";
import { PublicKey } from "@solana/web3.js";
import { auditTokenForPayment } from "@/lib/coingecko-guard";
import { getInvoiceById } from "@/lib/invoices";
import { buildGuardedUsdcSwapTx } from "@/lib/jupiter-swap";

const PRESET_MINTS: Record<string, string> = {
  SOL: "So11111111111111111111111111111111111111112",
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
};

export const GET = async (
  req: Request,
  { params }: { params: Promise<{ invoiceId: string }> }
) => {
  const { invoiceId } = await params;
  const invoice = await getInvoiceById(invoiceId);

  if (!invoice) {
    return Response.json(
      { message: "Invoice not found." } satisfies ActionError,
      { status: 404, headers: ACTIONS_CORS_HEADERS }
    );
  }

  const baseHref = `/api/actions/pay/${invoiceId}`;

  const payload: ActionGetResponse = {
    type: "action",
    icon: `${process.env.NEXT_PUBLIC_APP_URL}/safepay-banner.png`,
    title: `Pay $${invoice.amountUsd.toFixed(2)} to ${invoice.merchantLabel}`,
    description: `${invoice.memo} • Protected by SafePay Guard (Data powered by CoinGecko API). Choose a token or paste any Solana SPL mint address.`,
    label: "Pay with SafePay Guard",
    links: {
      actions: [
        {
          type: "transaction",
          label: `Pay $${invoice.amountUsd} in SOL`,
          href: `${baseHref}?token=${PRESET_MINTS.SOL}`,
        },
        {
          type: "transaction",
          label: `Pay $${invoice.amountUsd} in USDC`,
          href: `${baseHref}?token=${PRESET_MINTS.USDC}`,
        },
        {
          type: "transaction",
          label: "Audit & Pay with Custom SPL Token",
          href: `${baseHref}?token={mint}`,
          parameters: [
            {
              name: "mint",
              label: "Paste Solana Token Mint Address",
              required: true,
            },
          ],
        },
      ],
    },
  };

  return Response.json(payload, { headers: ACTIONS_CORS_HEADERS });
};

export const OPTIONS = async () =>
  new Response(null, { headers: ACTIONS_CORS_HEADERS });

export const POST = async (
  req: Request,
  { params }: { params: Promise<{ invoiceId: string }> }
) => {
  try {
    const { invoiceId } = await params;
    const url = new URL(req.url);
    const tokenMint = url.searchParams.get("token") || PRESET_MINTS.SOL;

    const body: ActionPostRequest = await req.json();
    const payerPubkey = new PublicKey(body.account);

    const invoice = await getInvoiceById(invoiceId);
    if (!invoice) {
      return Response.json(
        { message: "Invoice not found." } satisfies ActionError,
        { status: 404, headers: ACTIONS_CORS_HEADERS }
      );
    }

    // 1. Run CoinGecko Pre-Trade Guardrail Audit
    const audit = await auditTokenForPayment(tokenMint, invoice.amountUsd);

    if (audit.status === "BLOCK") {
      return Response.json(
        {
          message: `SafePay Guard Blocked ${audit.token.symbol}: ${audit.reasons[0]}`,
        } satisfies ActionError,
        { status: 400, headers: ACTIONS_CORS_HEADERS }
      );
    }

    const base64Tx = await buildGuardedUsdcSwapTx({
      payerWallet: payerPubkey.toBase58(),
      merchantWallet: invoice.merchantWallet,
      inputMint: audit.token.address,
      inputAmountAtomic: audit.estimatedInputAtomic,
      invoiceAmountUsd: invoice.amountUsd,
    });

    const response: ActionPostResponse = {
      type: "transaction",
      transaction: base64Tx,
      message: `CoinGecko Audit ${audit.status} (${audit.token.symbol} @ $${audit.token.priceUsd.toFixed(
        4
      )}). Swapping ~${audit.estimatedInputAmount} ${
        audit.token.symbol
      } to settle $${invoice.amountUsd.toFixed(2)} USDC.`,
    };

    return Response.json(response, { headers: ACTIONS_CORS_HEADERS });
  } catch (err: any) {
    return Response.json(
      {
        message: err?.message || "Failed to audit token or construct transaction.",
      } satisfies ActionError,
      { status: 400, headers: ACTIONS_CORS_HEADERS }
    );
  }
};
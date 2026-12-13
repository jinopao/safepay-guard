import {
  Connection,
  PublicKey,
  Transaction,
  VersionedTransaction,
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";

export const USDC_MINT_ADDRESS = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDC_DECIMALS = 6;

const JUPITER_API_URL =
  process.env.JUPITER_API_URL || "https://api.jup.ag/swap/v1";
const SOLANA_RPC_URL =
  process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";

export interface BuildGuardedSwapParams {
  payerWallet: string;
  merchantWallet: string;
  inputMint: string;
  inputAmountAtomic: string;
  invoiceAmountUsd: number;
  slippageBps?: number;
  maxPriceImpactPct?: number;
}

export interface SwapQuoteSummary {
  mode: "DIRECT_USDC" | "ExactOut" | "ExactIn";
  inAmountAtomic: string;
  outAmountUsdcAtomic: string;
  priceImpactPct: number;
  merchantUsdcAta: string;
}

export interface GuardedSwapResult {
  transactionBase64: string;
  quoteSummary: SwapQuoteSummary;
}

function getJupiterHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    accept: "application/json",
    "content-type": "application/json",
  };
  if (process.env.JUPITER_API_KEY) {
    headers["x-api-key"] = process.env.JUPITER_API_KEY;
  }
  return headers;
}

function usdToUsdcAtomic(amountUsd: number): bigint {
  return BigInt(Math.round(amountUsd * Math.pow(10, USDC_DECIMALS)));
}

async function buildDirectUsdcTransferTx(
  connection: Connection,
  payerPubkey: PublicKey,
  merchantPubkey: PublicKey,
  usdcAtomicAmount: bigint
): Promise<GuardedSwapResult> {
  const usdcMint = new PublicKey(USDC_MINT_ADDRESS);

  const payerUsdcAta = getAssociatedTokenAddressSync(
    usdcMint,
    payerPubkey,
    false,
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID
  );

  const payerTokenAccountInfo = await connection
    .getTokenAccountBalance(payerUsdcAta)
    .catch(() => null);

  if (!payerTokenAccountInfo) {
    throw new Error("Payer wallet does not have an active USDC token account.");
  }

  const payerBalanceAtomic = BigInt(payerTokenAccountInfo.value.amount);
  if (payerBalanceAtomic < usdcAtomicAmount) {
    throw new Error(
      `Insufficient USDC balance. Required: ${(
        Number(usdcAtomicAmount) / 1e6
      ).toFixed(2)} USDC, Available: ${
        payerTokenAccountInfo.value.uiAmountString || "0"
      } USDC.`
    );
  }

  const merchantUsdcAta = getAssociatedTokenAddressSync(
    usdcMint,
    merchantPubkey,
    true,
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID
  );

  const tx = new Transaction();

  tx.add(
    createAssociatedTokenAccountIdempotentInstruction(
      payerPubkey,
      merchantUsdcAta,
      merchantPubkey,
      usdcMint,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    )
  );

  tx.add(
    createTransferCheckedInstruction(
      payerUsdcAta,
      usdcMint,
      merchantUsdcAta,
      payerPubkey,
      usdcAtomicAmount,
      USDC_DECIMALS,
      [],
      TOKEN_PROGRAM_ID
    )
  );

  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  tx.lastValidBlockHeight = lastValidBlockHeight;
  tx.feePayer = payerPubkey;

  const serialized = tx.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });

  return {
    transactionBase64: Buffer.from(serialized).toString("base64"),
    quoteSummary: {
      mode: "DIRECT_USDC",
      inAmountAtomic: usdcAtomicAmount.toString(),
      outAmountUsdcAtomic: usdcAtomicAmount.toString(),
      priceImpactPct: 0,
      merchantUsdcAta: merchantUsdcAta.toBase58(),
    },
  };
}

async function fetchBestJupiterQuote(params: {
  inputMint: string;
  usdcAtomicAmount: bigint;
  inputAmountAtomic: string;
  slippageBps: number;
}): Promise<{ quoteResponse: any; mode: "ExactOut" | "ExactIn" }> {
  const headers = getJupiterHeaders();

  const exactOutUrl = new URL(`${JUPITER_API_URL}/quote`);
  exactOutUrl.searchParams.set("inputMint", params.inputMint);
  exactOutUrl.searchParams.set("outputMint", USDC_MINT_ADDRESS);
  exactOutUrl.searchParams.set("amount", params.usdcAtomicAmount.toString());
  exactOutUrl.searchParams.set("swapMode", "ExactOut");
  exactOutUrl.searchParams.set("slippageBps", params.slippageBps.toString());
  exactOutUrl.searchParams.set("restrictIntermediateTokens", "true");

  const exactOutRes = await fetch(exactOutUrl.toString(), { headers });
  if (exactOutRes.ok) {
    const quoteResponse = await exactOutRes.json();
    if (quoteResponse && !quoteResponse.error) {
      return { quoteResponse, mode: "ExactOut" };
    }
  }

  const exactInUrl = new URL(`${JUPITER_API_URL}/quote`);
  exactInUrl.searchParams.set("inputMint", params.inputMint);
  exactInUrl.searchParams.set("outputMint", USDC_MINT_ADDRESS);
  exactInUrl.searchParams.set("amount", params.inputAmountAtomic);
  exactInUrl.searchParams.set("swapMode", "ExactIn");
  exactInUrl.searchParams.set("slippageBps", params.slippageBps.toString());
  exactInUrl.searchParams.set("restrictIntermediateTokens", "true");

  const exactInRes = await fetch(exactInUrl.toString(), { headers });
  if (!exactInRes.ok) {
    const errText = await exactInRes.text();
    throw new Error(
      `No swap route found on Jupiter for this token (${exactInRes.status}): ${errText}`
    );
  }

  const quoteResponse = await exactInRes.json();
  if (!quoteResponse || quoteResponse.error) {
    throw new Error(
      quoteResponse?.error || "Jupiter returned an empty route for this token."
    );
  }

  return { quoteResponse, mode: "ExactIn" };
}

export async function buildGuardedUsdcSwapDetails(
  params: BuildGuardedSwapParams
): Promise<GuardedSwapResult> {
  const {
    payerWallet,
    merchantWallet,
    inputMint,
    inputAmountAtomic,
    invoiceAmountUsd,
    slippageBps = 75, 
    maxPriceImpactPct = 3.0,
  } = params;

  if (invoiceAmountUsd <= 0) {
    throw new Error("Invoice amount must be greater than $0.00.");
  }

  const connection = new Connection(SOLANA_RPC_URL, "confirmed");
  const payerPubkey = new PublicKey(payerWallet);
  const merchantPubkey = new PublicKey(merchantWallet);
  const cleanInputMint = inputMint.trim();
  const usdcAtomicAmount = usdToUsdcAtomic(invoiceAmountUsd);

  if (cleanInputMint === USDC_MINT_ADDRESS) {
    return buildDirectUsdcTransferTx(
      connection,
      payerPubkey,
      merchantPubkey,
      usdcAtomicAmount
    );
  }

  const usdcMint = new PublicKey(USDC_MINT_ADDRESS);
  const merchantUsdcAta = getAssociatedTokenAddressSync(
    usdcMint,
    merchantPubkey,
    true,
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID
  );

  const merchantAtaInfo = await connection.getAccountInfo(merchantUsdcAta);
  if (!merchantAtaInfo) {
    throw new Error(
      `Merchant wallet (${merchantWallet.slice(
        0,
        6
      )}...) does not have an initialized USDC token account yet. Initialize USDC on the merchant wallet or pay directly in USDC.`
    );
  }

  const { quoteResponse, mode } = await fetchBestJupiterQuote({
    inputMint: cleanInputMint,
    usdcAtomicAmount,
    inputAmountAtomic,
    slippageBps,
  });

  const priceImpactPct = Math.abs(Number(quoteResponse.priceImpactPct ?? 0));
  if (priceImpactPct > maxPriceImpactPct) {
    throw new Error(
      `SafePay Guard Execution Block: Live DEX price impact is ${priceImpactPct.toFixed(
        2
      )}%, exceeding the ${maxPriceImpactPct}% safety limit.`
    );
  }

  const swapRes = await fetch(`${JUPITER_API_URL}/swap`, {
    method: "POST",
    headers: getJupiterHeaders(),
    body: JSON.stringify({
      quoteResponse,
      userPublicKey: payerPubkey.toBase58(),
      destinationTokenAccount: merchantUsdcAta.toBase58(),
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: {
        priorityLevelWithMaxLamports: {
          maxLamports: 1_000_000, // Cap priority fee at 0.001 SOL
          priorityLevel: "high",
        },
      },
    }),
  });

  if (!swapRes.ok) {
    const errText = await swapRes.text();
    throw new Error(`Jupiter swap build failed (${swapRes.status}): ${errText}`);
  }

  const swapData = await swapRes.json();
  if (!swapData?.swapTransaction) {
    throw new Error("Jupiter swap response did not return a swapTransaction.");
  }

  VersionedTransaction.deserialize(
    Buffer.from(swapData.swapTransaction, "base64")
  );

  return {
    transactionBase64: swapData.swapTransaction,
    quoteSummary: {
      mode,
      inAmountAtomic: String(quoteResponse.inAmount),
      outAmountUsdcAtomic: String(quoteResponse.outAmount),
      priceImpactPct,
      merchantUsdcAta: merchantUsdcAta.toBase58(),
    },
  };
}

export async function buildGuardedUsdcSwapTx(
  params: BuildGuardedSwapParams
): Promise<string> {
  const result = await buildGuardedUsdcSwapDetails(params);
  return result.transactionBase64;
}
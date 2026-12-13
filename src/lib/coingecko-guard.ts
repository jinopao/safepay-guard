export type RiskStatus = "PASS" | "WARN" | "BLOCK";

export interface GuardAuditResult {
  status: RiskStatus;
  riskScore: number;
  token: {
    address: string;
    symbol: string;
    name: string;
    decimals: number;
    priceUsd: number;
    imageUrl?: string;
  };
  metrics: {
    liquidityUsd: number;
    volume24hUsd: number;
    top10HoldersPct: number | null;
    holderCount: number | null;
    gtScore: number | null;
    liquidityToPaymentRatio: number;
  };
  estimatedInputAmount: string;
  estimatedInputAtomic: string; 
  reasons: string[];
  attribution: string;
}

const CG_BASE_URL =
  process.env.COINGECKO_BASE_URL || "https://pro-api.coingecko.com/api/v3";

const TRUSTED_MINTS = new Set([
  "So11111111111111111111111111111111111111112", 
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", 
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", 
]);

async function fetchCoinGecko<T>(path: string): Promise<T> {
  const apiKey = process.env.COINGECKO_API_KEY;
  if (!apiKey) {
    throw new Error("Missing COINGECKO_API_KEY environment variable.");
  }

  const res = await fetch(`${CG_BASE_URL}${path}`, {
    headers: {
      accept: "application/json",
      "x-cg-pro-api-key": apiKey,
    },
    next: { revalidate: 15 }, 
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`CoinGecko API error (${res.status}): ${body}`);
  }

  return res.json() as Promise<T>;
}

export async function auditTokenForPayment(
  tokenAddress: string,
  invoiceAmountUsd: number
): Promise<GuardAuditResult> {
  const cleanAddress = tokenAddress.trim();

  // Fetch market data and token security/holder metadata concurrently
  const [tokenRes, infoRes] = await Promise.all([
    fetchCoinGecko<any>(`/onchain/networks/solana/tokens/${cleanAddress}`),
    fetchCoinGecko<any>(`/onchain/networks/solana/tokens/${cleanAddress}/info`).catch(
      () => null
    ),
  ]);

  const attrs = tokenRes?.data?.attributes;
  if (!attrs || !attrs.price_usd) {
    throw new Error("Token not indexed or has no active USD price on Solana.");
  }

  const infoAttrs = infoRes?.data?.attributes;
  const priceUsd = Number(attrs.price_usd);
  const decimals = Number(attrs.decimals ?? 6);
  const liquidityUsd = Number(attrs.total_reserve_in_usd ?? 0);
  const volume24hUsd = Number(attrs.volume_usd?.h24 ?? 0);
  const gtScore =
    infoAttrs?.gt_score !== undefined ? Number(infoAttrs.gt_score) : null;
  const top10HoldersPct =
    infoAttrs?.holders?.distribution_percentage?.top_10 !== undefined
      ? Number(infoAttrs.holders.distribution_percentage.top_10)
      : null;
  const holderCount =
    infoAttrs?.holders?.count !== undefined
      ? Number(infoAttrs.holders.count)
      : null;

  const isTrusted = TRUSTED_MINTS.has(cleanAddress);
  const liquidityToPaymentRatio =
    invoiceAmountUsd > 0 ? liquidityUsd / invoiceAmountUsd : 0;

  let riskScore = 0;
  const reasons: string[] = [];
  let hardBlock = false;

  if (!isTrusted && liquidityUsd < 10_000) {
    hardBlock = true;
    riskScore += 50;
    reasons.push(
      `Blocked: Pool liquidity is only $${liquidityUsd.toLocaleString(undefined, {
        maximumFractionDigits: 0,
      })} (minimum $10,000 required).`
    );
  }

  if (!isTrusted && liquidityToPaymentRatio < 20) {
    hardBlock = true;
    riskScore += 40;
    reasons.push(
      `Blocked: Pool liquidity ($${liquidityUsd.toLocaleString(undefined, {
        maximumFractionDigits: 0,
      })}) is less than 20x the $${invoiceAmountUsd} invoice size.`
    );
  }

  if (!isTrusted && volume24hUsd < Math.max(2_500, invoiceAmountUsd * 5)) {
    riskScore += 25;
    reasons.push(
      `Low 24h volume ($${volume24hUsd.toLocaleString(undefined, {
        maximumFractionDigits: 0,
      })}) indicates thin exit liquidity.`
    );
  }

  if (!isTrusted && top10HoldersPct !== null) {
    if (top10HoldersPct >= 75) {
      hardBlock = true;
      riskScore += 45;
      reasons.push(
        `Blocked: Extreme whale concentration — top 10 wallets hold ${top10HoldersPct.toFixed(
          1
        )}% of supply.`
      );
    } else if (top10HoldersPct >= 50) {
      riskScore += 20;
      reasons.push(
        `Elevated concentration: Top 10 wallets hold ${top10HoldersPct.toFixed(
          1
        )}% of supply.`
      );
    }
  }

  // Rule 5: GeckoTerminal Trust Score (gt_score)
  if (!isTrusted && gtScore !== null && gtScore < 45) {
    riskScore += 20;
    reasons.push(
      `Low GeckoTerminal trust score (${gtScore.toFixed(0)}/100) across pool and holder metrics.`
    );
  }

  riskScore = Math.min(100, riskScore);

  let status: RiskStatus = "PASS";
  if (hardBlock || riskScore >= 60) {
    status = "BLOCK";
  } else if (riskScore >= 25 || reasons.length > 0) {
    status = "WARN";
  } else {
    reasons.push(
      `Verified: $${liquidityUsd.toLocaleString(undefined, {
        maximumFractionDigits: 0,
      })} pool liquidity${
        top10HoldersPct !== null
          ? ` and ${top10HoldersPct.toFixed(1)}% top-10 holder share`
          : ""
      } meet SafePay thresholds.`
    );
  }

  const rawTokenAmount = (invoiceAmountUsd * 1.005) / priceUsd;
  const atomicAmount = BigInt(
    Math.ceil(rawTokenAmount * Math.pow(10, decimals))
  ).toString();

  return {
    status,
    riskScore,
    token: {
      address: cleanAddress,
      symbol: attrs.symbol || "UNKNOWN",
      name: attrs.name || "Unknown Token",
      decimals,
      priceUsd,
      imageUrl: infoAttrs?.image_url || attrs.image_url,
    },
    metrics: {
      liquidityUsd,
      volume24hUsd,
      top10HoldersPct,
      holderCount,
      gtScore,
      liquidityToPaymentRatio,
    },
    estimatedInputAmount: rawTokenAmount.toFixed(Math.min(6, decimals)),
    estimatedInputAtomic: atomicAmount,
    reasons,
    attribution: "Market & security data powered by CoinGecko API",
  };
}
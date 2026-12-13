import { ImageResponse } from "next/og";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const merchant = searchParams.get("merchant");
  const amount = searchParams.get("amount");

  const headline =
    merchant && amount
      ? `Pay $${Number(amount).toFixed(2)} USDC to ${merchant}`
      : "Accept Any Solana Token. Settle Safely in USDC.";

  const subheadline =
    merchant && amount
      ? "Protected by SafePay Guard — real-time liquidity, whale & security audit before swap execution."
      : "Pre-trade AI risk guardrails audit pool depth, top-10 holder concentration, and token security before swapping.";

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#020617",
          backgroundImage:
            "radial-gradient(circle at 85% 15%, rgba(16, 185, 129, 0.22), transparent 45%), radial-gradient(circle at 15% 85%, rgba(16, 185, 129, 0.12), transparent 40%)",
          padding: "56px 64px",
          color: "#f8fafc",
          fontFamily: "sans-serif",
          border: "2px solid #1e293b",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "16px",
            }}
          >
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "14px",
                backgroundColor: "rgba(16, 185, 129, 0.15)",
                border: "2px solid rgba(16, 185, 129, 0.45)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#34d399"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </div>

            <div style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{
                  fontSize: "30px",
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                  color: "#ffffff",
                }}
              >
                SafePay Guard
              </span>
              <span
                style={{
                  fontSize: "16px",
                  color: "#94a3b8",
                }}
              >
                Pre-Trade Risk Protected Solana Checkout
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "10px 20px",
              borderRadius: "9999px",
              backgroundColor: "rgba(16, 185, 129, 0.14)",
              border: "1px solid rgba(16, 185, 129, 0.35)",
              color: "#34d399",
              fontSize: "18px",
              fontWeight: 700,
            }}
          >
            <div
              style={{
                width: "10px",
                height: "10px",
                borderRadius: "9999px",
                backgroundColor: "#34d399",
                display: "flex",
              }}
            />
            <span>SOLANA BLINK READY</span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "18px",
            maxWidth: "1020px",
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: "52px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              color: "#ffffff",
            }}
          >
            {headline}
          </div>

          <div
            style={{
              display: "flex",
              fontSize: "24px",
              lineHeight: 1.4,
              color: "#cbd5e1",
            }}
          >
            {subheadline}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "22px",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              gap: "16px",
              width: "100%",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                backgroundColor: "#0f172a",
                border: "1px solid #1e293b",
                borderRadius: "16px",
                padding: "18px 22px",
              }}
            >
              <span
                style={{
                  fontSize: "14px",
                  color: "#34d399",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                }}
              >
                01. Depth Guard
              </span>
              <span
                style={{
                  fontSize: "20px",
                  fontWeight: 700,
                  color: "#f8fafc",
                  marginTop: "4px",
                }}
              >
                20x Pool Liquidity Floor
              </span>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                backgroundColor: "#0f172a",
                border: "1px solid #1e293b",
                borderRadius: "16px",
                padding: "18px 22px",
              }}
            >
              <span
                style={{
                  fontSize: "14px",
                  color: "#34d399",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                }}
              >
                02. Whale Guard
              </span>
              <span
                style={{
                  fontSize: "20px",
                  fontWeight: 700,
                  color: "#f8fafc",
                  marginTop: "4px",
                }}
              >
                Top-10 Holder Audit
              </span>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                backgroundColor: "#0f172a",
                border: "1px solid #1e293b",
                borderRadius: "16px",
                padding: "18px 22px",
              }}
            >
              <span
                style={{
                  fontSize: "14px",
                  color: "#34d399",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                }}
              >
                03. Atomic Settlement
              </span>
              <span
                style={{
                  fontSize: "20px",
                  fontWeight: 700,
                  color: "#f8fafc",
                  marginTop: "4px",
                }}
              >
                Direct Jupiter-to-USDC
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderTop: "1px solid #1e293b",
              paddingTop: "16px",
              fontSize: "17px",
              color: "#94a3b8",
            }}
          >
            <span>PASS / WARN / BLOCK Pre-Execution Verification</span>
            <span style={{ color: "#34d399", fontWeight: 600 }}>
              Market &amp; Security Data Powered by CoinGecko API
            </span>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=3600, s-maxage=3600",
      },
    }
  );
}
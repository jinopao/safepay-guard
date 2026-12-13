import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "@solana/wallet-adapter-react-ui/styles.css";
import "./globals.css";
import { WalletContextProvider } from "@/components/WalletContextProvider";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: {
    default: "SafePay Guard — Pre-Trade Risk Protected Solana Checkout",
    template: "%s | SafePay Guard",
  },
  description:
    "Accept any Solana SPL token safely and settle in USDC. Every payment is audited in real time for pool liquidity, whale concentration, and security via CoinGecko API before swap execution.",
  openGraph: {
    title: "SafePay Guard — Protected Solana Payments & Blinks",
    description:
      "Pre-trade liquidity and holder risk guardrails powered by CoinGecko API on Solana.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} font-sans bg-slate-950 text-slate-100 antialiased`}
      >
        <WalletContextProvider>{children}</WalletContextProvider>
      </body>
    </html>
  );
}
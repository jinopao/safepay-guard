import { NextResponse } from "next/server";
import { createInvoice, listInvoices } from "@/lib/invoices";

export async function GET() {
  const invoices = await listInvoices();
  return NextResponse.json({ invoices });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const invoice = await createInvoice({
      merchantLabel: body?.merchantLabel,
      merchantWallet: body?.merchantWallet,
      amountUsd: Number(body?.amountUsd),
      memo: body?.memo,
    });

    return NextResponse.json({ invoice }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to create invoice." },
      { status: 400 }
    );
  }
}
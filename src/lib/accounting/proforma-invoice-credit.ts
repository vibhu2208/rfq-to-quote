import type { Prisma } from "@prisma/client";
import { round2, toNumber } from "@/lib/accounting/money";

export type InvoicePaymentState = {
  balanceDue: number;
  status: "DRAFT" | "ISSUED" | "PARTIALLY_PAID" | "PAID";
};

/** Remaining balance and payment status after crediting proforma receipts toward a tax invoice. */
export function invoiceBalanceAfterProformaCredit(
  invoiceTotal: number,
  amountPaidOnProforma: number,
  currentStatus: "DRAFT" | "ISSUED" | "PARTIALLY_PAID" | "PAID" | "CANCELLED" | "VOID"
): InvoicePaymentState {
  const total = round2(invoiceTotal);
  const credited = round2(Math.min(Math.max(0, amountPaidOnProforma), total));
  const balanceDue = round2(Math.max(0, total - credited));
  if (currentStatus === "DRAFT") {
    return { balanceDue, status: "DRAFT" };
  }
  if (balanceDue <= 0.009) {
    return { balanceDue: 0, status: "PAID" };
  }
  if (credited > 0.009) {
    return { balanceDue, status: "PARTIALLY_PAID" };
  }
  return { balanceDue, status: "ISSUED" };
}

function proformaAdvanceMetadata(
  metadata: unknown
): { proformaInvoiceId: string; kind: string } | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const row = metadata as Record<string, unknown>;
  const proformaInvoiceId =
    typeof row.proformaInvoiceId === "string" ? row.proformaInvoiceId : "";
  const kind = typeof row.kind === "string" ? row.kind : "";
  if (!proformaInvoiceId || kind !== "PROFORMA_ADVANCE") return null;
  return { proformaInvoiceId, kind };
}

/** Link cleared proforma advance receipts to the tax invoice (no extra cash journal). */
export async function allocateProformaAdvancesToInvoice(
  tx: Prisma.TransactionClient,
  opts: { invoiceId: string; proformaInvoiceId: string; partyId: string }
) {
  const payments = await tx.payment.findMany({
    where: {
      partyId: opts.partyId,
      direction: "RECEIPT",
      status: "CLEARED",
    },
    orderBy: { paymentDate: "asc" },
  });

  for (const payment of payments) {
    const meta = proformaAdvanceMetadata(payment.metadata);
    if (!meta || meta.proformaInvoiceId !== opts.proformaInvoiceId) continue;

    const amount = round2(toNumber(payment.amount));
    if (amount <= 0) continue;

    await tx.paymentAllocation.upsert({
      where: {
        paymentId_invoiceId: {
          paymentId: payment.id,
          invoiceId: opts.invoiceId,
        },
      },
      create: {
        paymentId: payment.id,
        invoiceId: opts.invoiceId,
        amount,
      },
      update: { amount },
    });
  }
}
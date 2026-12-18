import type { RfqChannel } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCompanyConfig } from "@/lib/company";
import { sendGmailEmail } from "@/lib/gmail-smtp";
import { getMailboxUser } from "@/lib/mailbox";
import {
  sendWhatsAppDocument,
  whatsappQuoteCaption,
} from "@/lib/whatsapp";
import { buildQuotePdfBuffer } from "@/lib/pdf/render-quote-buffer";
import { formatMoney } from "@/lib/tax";
import { decimalToNumber, makeQuoteThreadRef } from "@/lib/quotes";
import { invalidateQuoteListCaches } from "@/lib/quotes-list-stats-cache";
import type { QuoteSendChannel } from "@/lib/quote-send-defaults";

export type { QuoteSendChannel } from "@/lib/quote-send-defaults";
export {
  resolveQuoteSendDefaults,
  type QuoteSendDefaults,
} from "@/lib/quote-send-defaults";

function isEmailLike(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function buildBuyerEmailBody(input: {
  buyerName: string;
  quoteNumber: string;
  grandTotal: number;
  companyName: string;
  threadRef: string;
}) {
  const greeting = input.buyerName.trim()
    ? `Hello ${input.buyerName.trim()},`
    : "Hello,";

  return `${greeting}

Please find attached our quotation ${input.quoteNumber}.

Grand total: ${formatMoney(input.grandTotal)}

If you have any questions or need changes, reply to this email.

Reference: [${input.threadRef}]

Thanks,
${input.companyName}`;
}

export type SendQuoteInput = {
  quoteId: string;
  channel: QuoteSendChannel;
  to: string;
  /** Optional note included in the outbound message body. */
  note?: string;
};

export type SendQuoteResult = {
  ok: true;
  channel: QuoteSendChannel;
  to: string;
  messageId?: string;
  status: string;
  sentAt: string | null;
  deliveryNote?: string;
};

export async function sendQuoteToBuyer(
  input: SendQuoteInput
): Promise<SendQuoteResult> {
  const to = input.to.trim();
  if (!to) {
    throw new Error("Destination is required.");
  }

  const quote = await prisma.quote.findUnique({
    where: { id: input.quoteId },
    include: {
      lineItems: {
        include: {
          product: {
            select: { code: true, hsnCode: true, name: true, description: true },
          },
        },
        orderBy: { sortOrder: "asc" },
      },
      rfq: {
        select: {
          id: true,
          channel: true,
          sourceRef: true,
          subject: true,
          customerEmail: true,
          customerPhone: true,
          productSelections: true,
        },
      },
    },
  });

  if (!quote) {
    throw new Error("Quote not found.");
  }

  if (input.channel === "EMAIL" && !isEmailLike(to)) {
    throw new Error("Enter a valid email address.");
  }

  const company = getCompanyConfig();
  const { buffer, filename } = await buildQuotePdfBuffer(quote);
  const grandTotal = decimalToNumber(quote.grandTotal);
  const threadRef = quote.threadRef?.trim() || makeQuoteThreadRef(quote.quoteNumber);
  const subject = `Quotation ${quote.quoteNumber} [${threadRef}]${
    quote.rfq?.subject ? ` — ${quote.rfq.subject}` : ""
  }`;

  let text = buildBuyerEmailBody({
    buyerName: quote.buyerName,
    quoteNumber: quote.quoteNumber,
    grandTotal,
    companyName: company.name,
    threadRef,
  });
  if (input.note?.trim()) {
    text += `\n\nNote: ${input.note.trim()}`;
  }

  const now = new Date();
  let sent: { messageId: string; to?: string };
  let outboundChannel: RfqChannel;
  let fromAddress: string;
  let toAddress = to;
  let inReplyTo: string | undefined;
  let deliveryNote: string | undefined;

  if (input.channel === "WHATSAPP") {
    sent = await sendWhatsAppDocument({
      to,
      filename,
      content: buffer,
      contentType: "application/pdf",
      caption: whatsappQuoteCaption({
        quoteNumber: quote.quoteNumber,
        grandTotalLabel: formatMoney(grandTotal),
        threadRef,
        extra: input.note,
      }),
    });
    outboundChannel = "WHATSAPP";
    fromAddress =
      process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ||
      process.env.COMPANY_MOBILE?.trim() ||
      "whatsapp";
    toAddress = sent.to || to.replace(/[^\d+]/g, "") || to;
    deliveryNote = `WhatsApp accepted the PDF for +${toAddress}. Delivery only happens if that number has messaged ${company.name} on WhatsApp in the last 24 hours. Ask them to send Hi to the business WhatsApp, then resend.`;
    inReplyTo =
      quote.rfq?.channel === "WHATSAPP"
        ? quote.rfq.sourceRef || undefined
        : undefined;
  } else {
    inReplyTo =
      quote.rfq?.channel === "EMAIL" ||
      quote.rfq?.channel === "MARKETPLACE" ||
      quote.rfq?.channel === "WEB_FORM"
        ? quote.rfq.sourceRef || undefined
        : undefined;

    sent = await sendGmailEmail({
      to,
      subject,
      text,
      inReplyTo,
      references: inReplyTo,
      attachments: [
        {
          filename,
          content: buffer,
          contentType: "application/pdf",
        },
      ],
    });
    outboundChannel = "EMAIL";
    fromAddress = getMailboxUser();
  }

  await prisma.$transaction(async (tx) => {
    await tx.quote.update({
      where: { id: quote.id },
      data: {
        status: "SENT",
        sentAt: quote.sentAt ?? now,
        outboundMsgId: sent.messageId,
        threadRef,
        needsAssistance: false,
        assistanceReason: "",
        // Keep destination in sync with the address/number we actually sent to.
        ...(isEmailLike(to) ? { buyerEmail: to } : {}),
        ...(outboundChannel === "WHATSAPP" ? { buyerPhone: toAddress } : {}),
      },
    });

    await tx.quoteMessage.create({
      data: {
        quoteId: quote.id,
        direction: "OUT",
        channel: outboundChannel,
        subject,
        body: text,
        messageId: sent.messageId,
        inReplyTo: inReplyTo || "",
        fromEmail: fromAddress,
        toEmail: toAddress,
        analysis: { kind: "quote_send", filename },
      },
    });

    if (quote.rfqId) {
      await tx.rfqMessage.create({
        data: {
          rfqId: quote.rfqId,
          direction: "OUT",
          channel: outboundChannel,
          body: text,
          meta: {
            kind: "quote_send",
            quoteId: quote.id,
            quoteNumber: quote.quoteNumber,
            to,
            messageId: sent.messageId,
            filename,
            threadRef,
          },
        },
      });
    }
  });

  if (quote.rfqId) {
    try {
      const { syncLeadStageFromQuoteStatus } = await import("@/lib/leads/stage");
      const { logLeadActivity } = await import("@/lib/leads/activity");
      await syncLeadStageFromQuoteStatus({
        rfqId: quote.rfqId,
        quoteStatus: "SENT",
      });
      await logLeadActivity({
        rfqId: quote.rfqId,
        type: "QUOTE_SENT",
        title: `Quote ${quote.quoteNumber} sent`,
        meta: { quoteId: quote.id, to: toAddress },
      });
    } catch {
      // CRM sync is best-effort
    }
  }

  invalidateQuoteListCaches();
  return {
    ok: true,
    channel: input.channel,
    to: toAddress,
    messageId: sent.messageId,
    status: "SENT",
    sentAt: (quote.sentAt ?? now).toISOString(),
    deliveryNote,
  };
}

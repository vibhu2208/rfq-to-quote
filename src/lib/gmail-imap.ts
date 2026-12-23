import { ImapFlow } from "imapflow";
import { simpleParser, type ParsedMail } from "mailparser";
import { prisma } from "@/lib/prisma";
import { createRfqWithMessage, resolveEmailChannel } from "@/lib/rfq";
import { handleVendorReplyEmail } from "@/lib/vendor-outreach";
import { handleQuoteReplyEmail } from "@/lib/quote-thread";
import {
  getMailboxUser,
  getMicrosoftGraphConfig,
  shouldMarkMailSeen,
} from "@/lib/mailbox";
import {
  getLatestInboxReceivedAt,
  listOutlookAttachmentNames,
  listOutlookInboxMessages,
  markOutlookMessageRead,
  outlookMessageToParsedMail,
  searchOutlookMessages,
} from "@/lib/outlook-graph";
import {
  emailLooksLikeRequirement,
  looksLikePromotionalEmail,
} from "@/lib/inbound-requirement";
import { emailBodyFromParts } from "@/lib/email-text";
import { resolveCustomerIdentityFromEmail } from "@/lib/ai/extract-signature-identity";

export type PolledEmail = {
  messageId: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  text: string;
  attachments: Array<{ name: string; contentType?: string }>;
};

const GMAIL_LAST_UID_KEY = "gmail:last-inbox-uid";
const OUTLOOK_LAST_RECEIVED_KEY = "outlook:last-inbox-received";

function requireGmailConfig() {
  const user = getMailboxUser();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (!user || !pass) {
    throw new Error(
      "MAILBOX_USER (or GMAIL_USER) and GMAIL_APP_PASSWORD are required. Create a Google App Password and set them in .env"
    );
  }
  return {
    user,
    pass,
    host: process.env.GMAIL_IMAP_HOST || "imap.gmail.com",
    port: Number(process.env.GMAIL_IMAP_PORT || 993),
    markSeen: shouldMarkMailSeen(),
  };
}

function parseAddress(raw?: string | null): { name: string; email: string } {
  if (!raw) return { name: "", email: "" };
  const match = raw.match(/^(.*?)\s*<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].replace(/"/g, "").trim(),
      email: match[2].trim().toLowerCase(),
    };
  }
  if (raw.includes("@")) return { name: "", email: raw.trim().toLowerCase() };
  return { name: raw.trim(), email: "" };
}

async function getLastSeenGmailUid(): Promise<number> {
  const state = await prisma.appState.findUnique({
    where: { key: GMAIL_LAST_UID_KEY },
    select: { value: true },
  });
  const parsed = Number(state?.value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function setLastSeenGmailUid(uid: number): Promise<void> {
  if (!Number.isFinite(uid) || uid <= 0) return;

  await prisma.appState.upsert({
    where: { key: GMAIL_LAST_UID_KEY },
    update: { value: String(uid) },
    create: { key: GMAIL_LAST_UID_KEY, value: String(uid) },
  });
}

type PollInboxResult = {
  fetched: number;
  created: number;
  skipped: number;
  vendorReplies: number;
  quoteReplies: number;
  initialized: boolean;
  lastSeenUid: number;
  rfqs: Array<{ id: string; status: string; subject: string; fromEmail: string }>;
};

async function ingestInboundEmail(
  parsed: ParsedMail,
  fallbackMessageId: string,
  attachmentNames?: Array<{ name: string; contentType?: string }>
): Promise<{
  kind: "vendor" | "quote" | "empty" | "duplicate" | "not_requirement" | "rfq";
  rfq?: { id: string; status: string; subject: string; fromEmail: string };
}> {
  const vendorReply = await handleVendorReplyEmail(parsed);
  if (vendorReply.handled) return { kind: "vendor" };

  const quoteReply = await handleQuoteReplyEmail(parsed);
  if (quoteReply.handled) return { kind: "quote" };

  const fromRaw = parsed.from?.text || parsed.from?.value?.[0]?.address || "";
  const { name: fromName, email: fromEmail } = parseAddress(
    typeof fromRaw === "string" ? fromRaw : String(fromRaw)
  );
  const subject = parsed.subject || "(no subject)";
  const text = emailBodyFromParts(
    parsed.text || undefined,
    parsed.html || undefined
  );
  const messageId = (parsed.messageId || fallbackMessageId)
    .replace(/[<>]/g, "")
    .slice(0, 240);

  if (!text) return { kind: "empty" };

  const existing = await prisma.rfq.findFirst({
    where: { sourceRef: messageId },
    select: { id: true },
  });
  if (existing) return { kind: "duplicate" };

  const attachments =
    attachmentNames ||
    (parsed.attachments || []).map((attachment) => ({
      name: attachment.filename || "attachment",
      contentType: attachment.contentType,
    }));

  const channel = resolveEmailChannel(fromEmail);
  const signals = {
    subject,
    text,
    fromEmail,
    headers: parsed.headers ?? null,
  };

  // Promo / newsletter → store as JUNK for review (not dropped silently).
  // Unclear mail → SKIPPED for review. Clear requirements → normal lead.
  const isPromo = looksLikePromotionalEmail(signals);
  const isRequirement = emailLooksLikeRequirement(signals);
  const {
    customerName,
    customerCompany,
    customerPhone,
    customerEmail,
  } = await resolveCustomerIdentityFromEmail(text, fromName, fromEmail);

  if (!isRequirement) {
    const rfq = await createRfqWithMessage({
      channel,
      sourceRef: messageId,
      subject,
      rawText: text.slice(0, 20000),
      rawAttachments: attachments,
      customerName,
      customerCompany,
      customerPhone,
      customerEmail: customerEmail || fromEmail,
      autoParse: false,
      intakeKind: isPromo ? "JUNK" : "SKIPPED",
      junkReason: isPromo
        ? "Promotional / newsletter / bulk mail"
        : "Does not look like a product requirement",
    });
    return {
      kind: "not_requirement",
      rfq: {
        id: rfq.id,
        status: rfq.status,
        subject,
        fromEmail,
      },
    };
  }

  const rfq = await createRfqWithMessage({
    channel,
    sourceRef: messageId,
    subject,
    rawText: text.slice(0, 20000),
    rawAttachments: attachments,
    customerName,
    customerCompany,
    customerPhone,
    customerEmail: customerEmail || fromEmail,
  });

  return {
    kind: "rfq",
    rfq: {
      id: rfq.id,
      status: rfq.status,
      subject,
      fromEmail,
    },
  };
}

/**
 * Fetch unread INBOX messages from the configured mailbox.
 * Outlook uses Microsoft Graph; Gmail still uses IMAP when Graph is not set.
 * Only requirement-like mail becomes an RFQ (promo/newsletters are skipped).
 * By default, the first poll starts from the newest current email so old unread
 * mail does not flood the RFQ inbox.
 */
export async function pollGmailInbox(options?: {
  limit?: number;
  includeExisting?: boolean;
}): Promise<PollInboxResult> {
  if (getMicrosoftGraphConfig()) {
    return pollOutlookInbox(options);
  }

  const config = requireGmailConfig();
  const limit = Math.min(options?.limit ?? 20, 50);
  const includeExisting = options?.includeExisting ?? false;

  const client = new ImapFlow({
    host: config.host,
    port: config.port,
    secure: true,
    auth: { user: config.user, pass: config.pass },
    logger: false,
  });

  const rfqs: Array<{ id: string; status: string; subject: string; fromEmail: string }> = [];
  let fetched = 0;
  let created = 0;
  let skipped = 0;
  let vendorReplies = 0;
  let quoteReplies = 0;
  let initialized = false;
  let lastSeenUid = await getLastSeenGmailUid();

  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    try {
      const uids = await client.search({ seen: false }, { uid: true });
      const unreadUids = (uids || []).sort((a, b) => a - b);
      const maxUnreadUid = unreadUids.at(-1) || 0;
      const currentMailboxUid = client.mailbox ? Math.max(0, client.mailbox.uidNext - 1) : 0;
      const currentMaxUid = Math.max(maxUnreadUid, currentMailboxUid);

      if (!includeExisting && lastSeenUid === 0) {
        if (currentMaxUid > 0) {
          await setLastSeenGmailUid(currentMaxUid);
          lastSeenUid = currentMaxUid;
        }

        initialized = true;
        return {
          fetched,
          created,
          skipped,
          vendorReplies,
          quoteReplies,
          initialized,
          lastSeenUid,
          rfqs,
        };
      }

      const selected = unreadUids.filter((uid) => uid > lastSeenUid).slice(-limit);

      for (const uid of selected) {
        const downloaded = await client.download(uid, undefined, { uid: true });
        if (!downloaded?.content) {
          lastSeenUid = Math.max(lastSeenUid, uid);
          continue;
        }

        const parsed = await simpleParser(downloaded.content);
        fetched += 1;

        const ingested = await ingestInboundEmail(parsed, `gmail-uid-${uid}`);
        if (ingested.kind === "vendor") vendorReplies += 1;
        if (ingested.kind === "quote") quoteReplies += 1;
        if (ingested.kind === "rfq" && ingested.rfq) {
          created += 1;
          rfqs.push(ingested.rfq);
        } else {
          skipped += 1;
        }

        if (config.markSeen) await client.messageFlagsAdd(uid, ["\\Seen"], { uid: true });
        lastSeenUid = Math.max(lastSeenUid, uid);
      }

      await setLastSeenGmailUid(lastSeenUid);
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }

  return { fetched, created, skipped, vendorReplies, quoteReplies, initialized, lastSeenUid, rfqs };
}

function normalizeMsgId(id?: string | null): string {
  return (id || "").replace(/[<>]/g, "").trim();
}

/**
 * Skip only true outbound copies of our own sends.
 * Do NOT skip self-replies (same Gmail account used for testing / same-address buyers)
 * — those still have Re:/In-Reply-To and must be captured.
 */
function isOwnOutboundCopy(input: {
  fromEmail: string;
  gmailUser: string;
  subject: string;
  messageId: string;
  inReplyTo: string;
  outboundMsgId: string;
  knownOutboundIds: Set<string>;
}): boolean {
  const msgId = normalizeMsgId(input.messageId);
  if (msgId && (msgId === input.outboundMsgId || input.knownOutboundIds.has(msgId))) {
    return true;
  }

  const from = input.fromEmail.trim().toLowerCase();
  const user = input.gmailUser.trim().toLowerCase();
  if (!from || !user || from !== user) return false;

  const isReply =
    Boolean(normalizeMsgId(input.inReplyTo)) || /^re\s*:/i.test(input.subject || "");
  // Self-replies keep going; original outbound without reply headers is skipped.
  return !isReply;
}

/** Quote a Gmail search phrase so hyphens in Q-2026-0001 are not treated as NOT. */
function gmailPhrase(value: string): string {
  return `"${value.replace(/"/g, "").trim()}"`;
}

async function lockThreadMailbox(client: ImapFlow) {
  // Prefer All Mail so archived / labeled replies are still found.
  for (const path of ["[Gmail]/All Mail", "[Google Mail]/All Mail", "INBOX"]) {
    try {
      const lock = await client.getMailboxLock(path);
      return { lock, path };
    } catch {
      // try next
    }
  }
  const lock = await client.getMailboxLock("INBOX");
  return { lock, path: "INBOX" };
}

/**
 * Search Gmail for messages related to one quote's buyer / QREF / quote number
 * and process only that thread (does not create RFQs or advance the global UID cursor).
 */
export async function checkQuoteEmailThread(quoteId: string): Promise<{
  scanned: number;
  matched: number;
  newReplies: number;
  alreadyCaptured: number;
  buyerEmail: string;
  quoteNumber: string;
  results: Array<{
    subject: string;
    fromEmail: string;
    intent?: string;
    needsAssistance?: boolean;
    autoReplied?: boolean;
    alreadyCaptured?: boolean;
  }>;
}> {
  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    include: {
      messages: {
        select: { direction: true, toEmail: true, messageId: true },
        orderBy: { createdAt: "desc" },
        take: 50,
      },
    },
  });
  if (!quote) throw new Error("Quote not found.");
  if (quote.status === "DRAFT" && !quote.sentAt) {
    throw new Error("Send the quote first before checking its email thread.");
  }

  const candidateEmails = new Set<string>();
  const buyerEmail = quote.buyerEmail.trim().toLowerCase();
  if (buyerEmail) candidateEmails.add(buyerEmail);
  const knownOutboundIds = new Set<string>();
  if (quote.outboundMsgId) knownOutboundIds.add(normalizeMsgId(quote.outboundMsgId));
  for (const m of quote.messages) {
    if (m.direction === "OUT") {
      const to = m.toEmail.trim().toLowerCase();
      if (to.includes("@")) candidateEmails.add(to);
      const mid = normalizeMsgId(m.messageId);
      if (mid) knownOutboundIds.add(mid);
    }
  }

  const threadRef = quote.threadRef || `QREF-${quote.quoteNumber}`;
  const since = quote.sentAt
    ? new Date(quote.sentAt.getTime() - 24 * 60 * 60 * 1000)
    : new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
  const after = formatGmailAfter(since);

  if (getMicrosoftGraphConfig()) {
    return checkQuoteEmailThreadOutlook({
      quoteId,
      quote,
      candidateEmails,
      knownOutboundIds,
      threadRef,
    });
  }

  const config = requireGmailConfig();
  const client = new ImapFlow({
    host: config.host,
    port: config.port,
    secure: true,
    auth: { user: config.user, pass: config.pass },
    logger: false,
  });

  const results: Array<{
    subject: string;
    fromEmail: string;
    intent?: string;
    needsAssistance?: boolean;
    autoReplied?: boolean;
    alreadyCaptured?: boolean;
  }> = [];
  let scanned = 0;
  let matched = 0;
  let newReplies = 0;
  let alreadyCaptured = 0;

  await client.connect();
  try {
    const { lock, path: mailbox } = await lockThreadMailbox(client);
    try {
      const uidSet = new Set<number>();

      const gmailQueries: string[] = [
        // Quote identity only — from:buyer pulls unrelated RFQs/spam into this thread.
        `(${gmailPhrase(quote.quoteNumber)} OR ${gmailPhrase(threadRef)} OR subject:${gmailPhrase(quote.quoteNumber)}) after:${after}`,
      ];

      for (const q of gmailQueries) {
        try {
          const found = await client.search({ gmailraw: q }, { uid: true });
          for (const uid of found || []) uidSet.add(uid);
        } catch {
          // gmailraw may be unavailable on non-Gmail hosts
        }
      }

      // Always also run IMAP subject criteria (merge) — do not rely on gmailraw alone.
      for (const subject of [quote.quoteNumber, threadRef]) {
        try {
          const subjectHits = await client.search({ subject, since }, { uid: true });
          for (const uid of subjectHits || []) uidSet.add(uid);
        } catch {
          // ignore
        }
      }

      const uids = [...uidSet].sort((a, b) => a - b).slice(-40);

      for (const uid of uids) {
        const downloaded = await client.download(uid, undefined, { uid: true });
        if (!downloaded?.content) continue;

        const parsed = await simpleParser(downloaded.content);
        scanned += 1;

        const fromRaw =
          parsed.from?.text || parsed.from?.value?.[0]?.address || "";
        const { email: fromEmail } = parseAddress(
          typeof fromRaw === "string" ? fromRaw : String(fromRaw)
        );

        const messageId = normalizeMsgId(parsed.messageId);
        const inReplyTo = normalizeMsgId(
          typeof parsed.inReplyTo === "string"
            ? parsed.inReplyTo
            : Array.isArray(parsed.inReplyTo)
              ? parsed.inReplyTo[0]
              : ""
        );

        // Skip our sent copies only — keep self-replies (same mailbox as GMAIL_USER).
        if (
          isOwnOutboundCopy({
            fromEmail,
            gmailUser: config.user || getMailboxUser(),
            subject: parsed.subject || "",
            messageId,
            inReplyTo,
            outboundMsgId: quote.outboundMsgId,
            knownOutboundIds,
          })
        ) {
          continue;
        }

        const reply = await handleQuoteReplyEmail(parsed, {
          expectedQuoteId: quoteId,
        });
        if (!reply.handled) continue;

        matched += 1;
        if (reply.alreadyCaptured) {
          alreadyCaptured += 1;
        } else {
          newReplies += 1;
          if (config.markSeen && mailbox === "INBOX") {
            await client.messageFlagsAdd(uid, ["\\Seen"], { uid: true });
          }
        }

        results.push({
          subject: parsed.subject || "(no subject)",
          fromEmail,
          intent: reply.intent,
          needsAssistance: reply.needsAssistance,
          autoReplied: reply.autoReplied,
          alreadyCaptured: reply.alreadyCaptured,
        });
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }

  return {
    scanned,
    matched,
    newReplies,
    alreadyCaptured,
    buyerEmail: buyerEmail || [...candidateEmails][0] || "",
    quoteNumber: quote.quoteNumber,
    results,
  };
}

function formatGmailAfter(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}/${m}/${d}`;
}

/**
 * Search Gmail for vendor Recore replies for one RFQ (All Mail + INBOX).
 * Does not create RFQs or advance the global inbox UID cursor.
 */
export async function checkVendorOutreachThread(rfqId: string): Promise<{
  scanned: number;
  matched: number;
  newReplies: number;
  alreadyCaptured: number;
  results: Array<{
    vendorId: string;
    vendorName: string;
    subject: string;
    fromEmail: string;
    quotedPrice: number | null;
    lineCount: number;
    alreadyCaptured?: boolean;
  }>;
}> {
  const outreaches = await prisma.vendorOutreach.findMany({
    where: {
      rfqId,
      status: { in: ["SENT", "REPLIED", "PENDING", "FAILED", "NEGOTIATING", "DECLINED"] },
    },
    include: {
      vendor: { select: { id: true, name: true, email: true } },
    },
    orderBy: { sentAt: "desc" },
  });

  if (outreaches.length === 0) {
    return {
      scanned: 0,
      matched: 0,
      newReplies: 0,
      alreadyCaptured: 0,
      results: [],
    };
  }

  const earliest = outreaches.reduce<Date | null>((min, row) => {
    const t = row.sentAt || row.createdAt;
    if (!min || t < min) return t;
    return min;
  }, null);
  const since = earliest
    ? new Date(earliest.getTime() - 24 * 60 * 60 * 1000)
    : new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const after = formatGmailAfter(since);

  if (getMicrosoftGraphConfig()) {
    return checkVendorOutreachThreadOutlook({ rfqId, outreaches, since });
  }

  const config = requireGmailConfig();
  const client = new ImapFlow({
    host: config.host,
    port: config.port,
    secure: true,
    auth: { user: config.user, pass: config.pass },
    logger: false,
  });

  const results: Array<{
    vendorId: string;
    vendorName: string;
    subject: string;
    fromEmail: string;
    quotedPrice: number | null;
    lineCount: number;
    alreadyCaptured?: boolean;
  }> = [];
  let scanned = 0;
  let matched = 0;
  let newReplies = 0;
  let alreadyCaptured = 0;

  await client.connect();
  try {
    const { lock, path: mailbox } = await lockThreadMailbox(client);
    try {
      const uidSet = new Set<number>();

      for (const outreach of outreaches) {
        const queries: string[] = [
          `${gmailPhrase(outreach.threadRef)} after:${after}`,
          `subject:${gmailPhrase(outreach.threadRef)} after:${after}`,
        ];
        const vendorEmail = outreach.vendor.email?.trim().toLowerCase();
        if (vendorEmail) {
          queries.push(`from:${vendorEmail} after:${after}`);
        }

        for (const q of queries) {
          try {
            const found = await client.search({ gmailraw: q }, { uid: true });
            for (const uid of found || []) uidSet.add(uid);
          } catch {
            // gmailraw may be unavailable
          }
        }

        if (vendorEmail) {
          try {
            const fromHits = await client.search(
              { from: vendorEmail, since },
              { uid: true }
            );
            for (const uid of fromHits || []) uidSet.add(uid);
          } catch {
            // ignore
          }
        }

        try {
          const subjectHits = await client.search(
            { subject: outreach.threadRef, since },
            { uid: true }
          );
          for (const uid of subjectHits || []) uidSet.add(uid);
        } catch {
          // ignore
        }
      }

      const uids = [...uidSet].sort((a, b) => a - b).slice(-60);

      for (const uid of uids) {
        const downloaded = await client.download(uid, undefined, { uid: true });
        if (!downloaded?.content) continue;

        const parsed = await simpleParser(downloaded.content);
        scanned += 1;

        const fromRaw =
          parsed.from?.text || parsed.from?.value?.[0]?.address || "";
        const { email: fromEmail } = parseAddress(
          typeof fromRaw === "string" ? fromRaw : String(fromRaw)
        );

        // Skip our own outbound Recore copies (not replies).
        const subject = parsed.subject || "";
        const isOutboundRecore =
          /^Quote request —/i.test(subject) &&
          !/^re\s*:/i.test(subject) &&
          fromEmail === config.user.trim().toLowerCase();
        if (isOutboundRecore) continue;

        const before = await prisma.vendorOutreach.findFirst({
          where: {
            rfqId,
            replyMsgId: normalizeMsgId(parsed.messageId).slice(0, 240) || "__none__",
          },
          select: { id: true },
        });

        const reply = await handleVendorReplyEmail(parsed);
        if (!reply.handled || reply.rfqId !== rfqId) continue;

        matched += 1;
        const wasAlready = Boolean(before);
        if (wasAlready) {
          alreadyCaptured += 1;
        } else {
          newReplies += 1;
          if (config.markSeen && mailbox === "INBOX") {
            await client.messageFlagsAdd(uid, ["\\Seen"], { uid: true });
          }
        }

        const vendor =
          outreaches.find((o) => o.vendorId === reply.vendorId)?.vendor ||
          null;

        results.push({
          vendorId: reply.vendorId,
          vendorName: vendor?.name || reply.vendorId,
          subject,
          fromEmail,
          quotedPrice: reply.quotedPrice,
          lineCount: reply.quotedLineItems.length,
          alreadyCaptured: wasAlready,
        });
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }

  return {
    scanned,
    matched,
    newReplies,
    alreadyCaptured,
    results,
  };
}

async function getLastOutlookReceivedAt(): Promise<Date | null> {
  const state = await prisma.appState.findUnique({
    where: { key: OUTLOOK_LAST_RECEIVED_KEY },
    select: { value: true },
  });
  if (!state?.value) return null;
  const parsed = new Date(state.value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function setLastOutlookReceivedAt(at: Date): Promise<void> {
  if (Number.isNaN(at.getTime())) return;
  await prisma.appState.upsert({
    where: { key: OUTLOOK_LAST_RECEIVED_KEY },
    update: { value: at.toISOString() },
    create: { key: OUTLOOK_LAST_RECEIVED_KEY, value: at.toISOString() },
  });
}

async function pollOutlookInbox(options?: {
  limit?: number;
  includeExisting?: boolean;
}): Promise<PollInboxResult> {
  const limit = Math.min(options?.limit ?? 20, 50);
  const includeExisting = options?.includeExisting ?? false;
  const markSeen = shouldMarkMailSeen();

  const rfqs: PollInboxResult["rfqs"] = [];
  let fetched = 0;
  let created = 0;
  let skipped = 0;
  let vendorReplies = 0;
  let quoteReplies = 0;
  let initialized = false;
  const lastSeenUid = 0;

  let lastSeen = await getLastOutlookReceivedAt();

  if (!includeExisting && !lastSeen) {
    const latest = await getLatestInboxReceivedAt();
    const checkpoint = latest || new Date();
    await setLastOutlookReceivedAt(checkpoint);
    initialized = true;
    return {
      fetched,
      created,
      skipped,
      vendorReplies,
      quoteReplies,
      initialized,
      lastSeenUid,
      rfqs,
    };
  }

  const messages = await listOutlookInboxMessages({
    unreadOnly: true,
    since: includeExisting ? null : lastSeen,
    top: limit,
  });

  for (const message of messages) {
    fetched += 1;
    const parsed = outlookMessageToParsedMail(message);
    const attachments = message.hasAttachments
      ? await listOutlookAttachmentNames(message.id)
      : [];
    const ingested = await ingestInboundEmail(
      parsed,
      `outlook-${message.id}`,
      attachments
    );

    if (ingested.kind === "vendor") vendorReplies += 1;
    if (ingested.kind === "quote") quoteReplies += 1;
    if (ingested.kind === "rfq" && ingested.rfq) {
      created += 1;
      rfqs.push(ingested.rfq);
    } else {
      skipped += 1;
    }

    if (markSeen) {
      await markOutlookMessageRead(message.id).catch(() => undefined);
    }

    const received = message.receivedDateTime
      ? new Date(message.receivedDateTime)
      : null;
    if (received && !Number.isNaN(received.getTime())) {
      if (!lastSeen || received > lastSeen) lastSeen = received;
    }
  }

  if (lastSeen) await setLastOutlookReceivedAt(lastSeen);

  return {
    fetched,
    created,
    skipped,
    vendorReplies,
    quoteReplies,
    initialized,
    lastSeenUid,
    rfqs,
  };
}

async function checkQuoteEmailThreadOutlook(input: {
  quoteId: string;
  quote: {
    quoteNumber: string;
    outboundMsgId: string;
    buyerEmail: string;
  };
  candidateEmails: Set<string>;
  knownOutboundIds: Set<string>;
  threadRef: string;
}) {
  const mailboxUser = getMailboxUser();
  // Search by quote identity only — buyer-email search attaches unrelated RFQs/spam.
  const queries = [input.quote.quoteNumber, input.threadRef].filter(Boolean);

  const messages = await searchOutlookMessages(queries);
  const results: Array<{
    subject: string;
    fromEmail: string;
    intent?: string;
    needsAssistance?: boolean;
    autoReplied?: boolean;
    alreadyCaptured?: boolean;
  }> = [];
  let scanned = 0;
  let matched = 0;
  let newReplies = 0;
  let alreadyCaptured = 0;

  for (const message of messages.slice(-40)) {
    const parsed = outlookMessageToParsedMail(message);
    scanned += 1;

    const fromRaw = parsed.from?.text || parsed.from?.value?.[0]?.address || "";
    const { email: fromEmail } = parseAddress(
      typeof fromRaw === "string" ? fromRaw : String(fromRaw)
    );
    const messageId = normalizeMsgId(parsed.messageId);
    const inReplyTo = normalizeMsgId(
      typeof parsed.inReplyTo === "string"
        ? parsed.inReplyTo
        : Array.isArray(parsed.inReplyTo)
          ? parsed.inReplyTo[0]
          : ""
    );

    if (
      isOwnOutboundCopy({
        fromEmail,
        gmailUser: mailboxUser,
        subject: parsed.subject || "",
        messageId,
        inReplyTo,
        outboundMsgId: input.quote.outboundMsgId,
        knownOutboundIds: input.knownOutboundIds,
      })
    ) {
      continue;
    }

    const reply = await handleQuoteReplyEmail(parsed, {
      expectedQuoteId: input.quoteId,
    });
    if (!reply.handled) continue;

    matched += 1;
    if (reply.alreadyCaptured) {
      alreadyCaptured += 1;
    } else {
      newReplies += 1;
      if (shouldMarkMailSeen()) {
        await markOutlookMessageRead(message.id).catch(() => undefined);
      }
    }

    results.push({
      subject: parsed.subject || "(no subject)",
      fromEmail,
      intent: reply.intent,
      needsAssistance: reply.needsAssistance,
      autoReplied: reply.autoReplied,
      alreadyCaptured: reply.alreadyCaptured,
    });
  }

  return {
    scanned,
    matched,
    newReplies,
    alreadyCaptured,
    buyerEmail:
      input.quote.buyerEmail.trim().toLowerCase() ||
      [...input.candidateEmails][0] ||
      "",
    quoteNumber: input.quote.quoteNumber,
    results,
  };
}

async function checkVendorOutreachThreadOutlook(input: {
  rfqId: string;
  outreaches: Array<{
    threadRef: string;
    vendorId: string;
    vendor: { id: string; name: string; email: string | null };
  }>;
  since: Date;
}) {
  const mailboxUser = getMailboxUser();
  const queries: string[] = [];
  for (const outreach of input.outreaches) {
    queries.push(outreach.threadRef);
    const vendorEmail = outreach.vendor.email?.trim().toLowerCase();
    if (vendorEmail) queries.push(vendorEmail);
  }

  const messages = (await searchOutlookMessages(queries)).filter((message) => {
    if (!message.receivedDateTime) return true;
    const received = new Date(message.receivedDateTime);
    return Number.isNaN(received.getTime()) || received >= input.since;
  });

  const results: Array<{
    vendorId: string;
    vendorName: string;
    subject: string;
    fromEmail: string;
    quotedPrice: number | null;
    lineCount: number;
    alreadyCaptured?: boolean;
  }> = [];
  let scanned = 0;
  let matched = 0;
  let newReplies = 0;
  let alreadyCaptured = 0;

  for (const message of messages.slice(-60)) {
    const parsed = outlookMessageToParsedMail(message);
    scanned += 1;

    const fromRaw = parsed.from?.text || parsed.from?.value?.[0]?.address || "";
    const { email: fromEmail } = parseAddress(
      typeof fromRaw === "string" ? fromRaw : String(fromRaw)
    );
    const subject = parsed.subject || "";
    const isOutboundRecore =
      /^Quote request —/i.test(subject) &&
      !/^re\s*:/i.test(subject) &&
      fromEmail === mailboxUser.trim().toLowerCase();
    if (isOutboundRecore) continue;

    const before = await prisma.vendorOutreach.findFirst({
      where: {
        rfqId: input.rfqId,
        replyMsgId: normalizeMsgId(parsed.messageId).slice(0, 240) || "__none__",
      },
      select: { id: true },
    });

    const reply = await handleVendorReplyEmail(parsed);
    if (!reply.handled || reply.rfqId !== input.rfqId) continue;

    matched += 1;
    const wasAlready = Boolean(before);
    if (wasAlready) {
      alreadyCaptured += 1;
    } else {
      newReplies += 1;
      if (shouldMarkMailSeen()) {
        await markOutlookMessageRead(message.id).catch(() => undefined);
      }
    }

    const vendor =
      input.outreaches.find((o) => o.vendorId === reply.vendorId)?.vendor || null;

    results.push({
      vendorId: reply.vendorId,
      vendorName: vendor?.name || reply.vendorId,
      subject,
      fromEmail,
      quotedPrice: reply.quotedPrice,
      lineCount: reply.quotedLineItems.length,
      alreadyCaptured: wasAlready,
    });
  }

  return {
    scanned,
    matched,
    newReplies,
    alreadyCaptured,
    results,
  };
}

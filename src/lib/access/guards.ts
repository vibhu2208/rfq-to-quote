import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { AccessScope } from "@/lib/access/scope";
import {
  campaignScopeWhere,
  invoiceScopeWhere,
  leadScopeWhere,
  partyScopeWhere,
  proformaScopeWhere,
  quoteScopeWhere,
  telemarketingScopeWhere,
} from "@/lib/access/where";

export function notFoundJson(message = "Not found") {
  return NextResponse.json({ error: message }, { status: 404 });
}

export function forbiddenJson(message = "Forbidden") {
  return NextResponse.json({ error: message }, { status: 403 });
}

export function vendorsManageForbiddenJson() {
  return forbiddenJson("Vendor mapping is restricted to managers and owners");
}

export async function findLeadForScope(id: string, scope: AccessScope) {
  return prisma.rfq.findFirst({
    where: { id, ...leadScopeWhere(scope) },
    select: { id: true, assignedToUserId: true, organisationId: true },
  });
}

export async function findQuoteForScope(id: string, scope: AccessScope) {
  return prisma.quote.findFirst({
    where: { id, ...quoteScopeWhere(scope) },
    select: { id: true, ownerUserId: true, rfqId: true, quoteNumber: true },
  });
}

export async function findProformaForScope(id: string, scope: AccessScope) {
  return prisma.proformaInvoice.findFirst({
    where: { id, ...proformaScopeWhere(scope) },
    select: { id: true, quoteId: true },
  });
}

export async function findInvoiceForScope(id: string, scope: AccessScope) {
  return prisma.invoice.findFirst({
    where: { id, ...invoiceScopeWhere(scope) },
    select: { id: true, proformaInvoiceId: true },
  });
}

export async function findPartyForScope(id: string, scope: AccessScope) {
  return prisma.party.findFirst({
    where: { id, ...partyScopeWhere(scope) },
    select: { id: true, createdByUserId: true },
  });
}

export async function findTelemarketingContactForScope(
  id: string,
  scope: AccessScope
) {
  return prisma.telemarketingContact.findFirst({
    where: { id, ...telemarketingScopeWhere(scope) },
    select: { id: true, assignedToUserId: true },
  });
}

export async function findCampaignForScope(id: string, scope: AccessScope) {
  return prisma.campaign.findFirst({
    where: { id, ...campaignScopeWhere(scope) },
    select: { id: true, createdById: true },
  });
}

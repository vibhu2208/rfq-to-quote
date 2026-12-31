import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/access/scope";

export function andWhere<T extends object>(
  base: T | undefined,
  scope: T | undefined
): T {
  const left = base && Object.keys(base).length > 0 ? base : undefined;
  const right = scope && Object.keys(scope).length > 0 ? scope : undefined;
  if (left && right) return { AND: [left, right] } as T;
  return (left || right || {}) as T;
}

export function leadScopeWhere(scope: AccessScope): Prisma.RfqWhereInput {
  if (scope.canViewAllLeads) return {};
  return { assignedToUserId: scope.userId };
}

export function quoteScopeWhere(scope: AccessScope): Prisma.QuoteWhereInput {
  if (scope.canViewAllQuotes) return {};
  return { ownerUserId: scope.userId };
}

export function proformaScopeWhere(
  scope: AccessScope
): Prisma.ProformaInvoiceWhereInput {
  if (scope.canViewAllProformas) return {};
  return { quote: { is: quoteScopeWhere(scope) } };
}

export function invoiceScopeWhere(scope: AccessScope): Prisma.InvoiceWhereInput {
  if (scope.canViewAllInvoices) return {};
  return { proformaInvoice: { is: { quote: { is: quoteScopeWhere(scope) } } } };
}

export function followUpScopeWhere(
  scope: AccessScope
): Prisma.LeadFollowUpWhereInput {
  if (scope.canViewAllLeads) return {};
  return { rfq: { is: leadScopeWhere(scope) } };
}

export function telemarketingScopeWhere(
  scope: AccessScope
): Prisma.TelemarketingContactWhereInput {
  if (scope.canViewAllTelemarketing) return {};
  return { assignedToUserId: scope.userId };
}

export function campaignScopeWhere(
  scope: AccessScope
): Prisma.CampaignWhereInput {
  if (scope.canViewAllCampaigns) return {};
  return { createdById: scope.userId };
}

export function partyScopeWhere(scope: AccessScope): Prisma.PartyWhereInput {
  if (scope.canViewAllParties) return {};
  return {
    OR: [
      { createdByUserId: scope.userId },
      { rfqs: { some: { assignedToUserId: scope.userId } } },
      {
        proformaInvoices: {
          some: { quote: { is: { ownerUserId: scope.userId } } },
        },
      },
      {
        invoices: {
          some: {
            proformaInvoice: { is: { quote: { is: { ownerUserId: scope.userId } } } },
          },
        },
      },
    ],
  };
}

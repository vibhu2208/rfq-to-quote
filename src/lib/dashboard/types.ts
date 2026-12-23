import type { Quote } from "@prisma/client";
import type { LeadKpis } from "@/lib/leads/kpis-types";

export type DashboardPageData = {
  now: Date;
  monthStart: Date;
  productCount: number;
  quoteCount: number;
  rfqCount: number;
  assistCount: number;
  draftCount: number;
  pipelineCount: number;
  wonThisMonth: number;
  quotesThisMonth: number;
  clientCount: number;
  vendorCount: number;
  invoiceOpenCount: number;
  recentQuotes: Array<{
    id: string;
    quoteNumber: string;
    buyerCompany: string | null;
    buyerName: string | null;
    status: Quote["status"];
    updatedAt: Date;
    grandTotal: unknown;
    needsAssistance: boolean;
  }>;
  assistQuotes: Array<{
    id: string;
    quoteNumber: string;
    buyerCompany: string | null;
    buyerName: string | null;
    status: Quote["status"];
    updatedAt: Date;
    grandTotal: unknown;
    needsAssistance: boolean;
    lastBuyerReplyAt: Date | null;
    lastReplyIntent: string | null;
    assistanceReason: string | null;
    lastAnalysisSummary: string | null;
  }>;
  pipelineQuotes: Array<{
    id: string;
    quoteNumber: string;
    buyerCompany: string | null;
    buyerName: string | null;
    status: Quote["status"];
    updatedAt: Date;
    grandTotal: unknown;
    needsAssistance: boolean;
  }>;
  statusCount: Record<string, number>;
  pipelineValue: number;
  wonValue: number;
  newThisWeek: number;
  leadKpis: LeadKpis;
};
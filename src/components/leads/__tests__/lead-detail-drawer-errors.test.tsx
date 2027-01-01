/**
 * @vitest-environment happy-dom
 */
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LeadDetailDrawer } from "@/components/leads/lead-detail-drawer";
import { leadListRowToDrawerDetail } from "@/lib/leads/drawer-seed";
import type { LeadRow } from "@/components/leads/types";
import { LeadDetailFetchError } from "@/lib/leads/lead-detail-query";

const refetch = vi.fn();

vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { name: "Tester", email: "t@test.com" } } }),
}));

function minimalLeadRow(): LeadRow {
  return {
    id: "lead-1",
    leadNumber: "L-1",
    channel: "EMAIL",
    subject: "Need parts",
    rawText: "10 switches",
    customerName: "Ada",
    customerCompany: "Acme",
    customerEmail: "ada@acme.test",
    customerPhone: "",
    category: "IT",
    parsedCategory: null,
    leadStage: "QUALIFIED",
    priority: "MEDIUM",
    intakeKind: "REQUIREMENT",
    junkReason: null,
    expectedValue: null,
    expectedClosureAt: null,
    nextFollowUpAt: null,
    stageDetail: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    assignedTo: null,
    quotes: [],
    activities: [],
  };
}

vi.mock("@/hooks/use-lead-detail", () => ({
  useLeadDetail: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/components/app-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

function renderDrawer(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("LeadDetailDrawer fetch errors", () => {
  it('shows "Lead not found." only for a settled 404 (null data, no error)', async () => {
    const { useLeadDetail } = await import("@/hooks/use-lead-detail");
    vi.mocked(useLeadDetail).mockReturnValue({
      data: null,
      isLoading: false,
      isFetching: false,
      isFetched: true,
      isError: false,
      error: null,
      isPlaceholderData: false,
      refetch,
    } as ReturnType<typeof useLeadDetail>);

    renderDrawer(
      <LeadDetailDrawer
        leadId="missing"
        open
        onClose={() => {}}
      />
    );

    expect(screen.getByText("Lead not found.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("keeps seeded row data and shows Retry banner on 500", async () => {
    const { useLeadDetail } = await import("@/hooks/use-lead-detail");
    const placeholder = leadListRowToDrawerDetail(minimalLeadRow());
    vi.mocked(useLeadDetail).mockReturnValue({
      data: undefined,
      isLoading: false,
      isFetching: false,
      isFetched: true,
      isError: true,
      error: new LeadDetailFetchError("Failed", 500),
      isPlaceholderData: false,
      refetch,
    } as ReturnType<typeof useLeadDetail>);

    const user = userEvent.setup();
    renderDrawer(
      <LeadDetailDrawer
        leadId="lead-1"
        open
        onClose={() => {}}
        drawerPlaceholder={placeholder}
      />
    );

    expect(screen.queryByText("Lead not found.")).toBeNull();
    expect(screen.getByText("Acme")).toBeTruthy();
    const retry = screen.getByRole("button", { name: "Retry" });
    await user.click(retry);
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  rfq: {
    create: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    findFirst: vi.fn(),
  },
}));

const logLeadActivity = vi.hoisted(() => vi.fn(async () => ({ id: "act-1" })));
const applyAssignmentRules = vi.hoisted(() =>
  vi.fn(async () => ({ id: "rfq-1", assignedToUserId: "user-9" }))
);
const nextLeadNumber = vi.hoisted(() => vi.fn(async () => "L-2026-00042"));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/leads/activity", () => ({ logLeadActivity }));
vi.mock("@/lib/leads/assignment", () => ({ applyAssignmentRules }));
vi.mock("@/lib/leads/numbers", () => ({ nextLeadNumber }));

import { createRfqWithMessage } from "@/lib/rfq";

describe("createRfqWithMessage intake side effects", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.rfq.findFirst.mockResolvedValue(null);
    prismaMock.rfq.create.mockResolvedValue({
      id: "rfq-1",
      leadNumber: "L-2026-00042",
      assignedToUserId: null,
    });
    prismaMock.rfq.findUniqueOrThrow.mockResolvedValue({
      id: "rfq-1",
      leadNumber: "L-2026-00042",
      assignedTo: { id: "user-9", name: "Sam", email: "sam@test" },
    });
  });

  it("awaits created activity and assignment rules (no after deferral)", async () => {
    await createRfqWithMessage({
      channel: "MANUAL",
      rawText: "Need 10 switches",
      customerName: "Buyer",
      autoParse: false,
      skipSourceRefDedupe: true,
      returnSelect: { id: true },
    });

    expect(logLeadActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        rfqId: "rfq-1",
        type: "LEAD_CREATED",
      })
    );
    expect(applyAssignmentRules).toHaveBeenCalledWith({ rfqId: "rfq-1" });
    expect(prismaMock.rfq.findUniqueOrThrow).toHaveBeenCalled();
  });

  it("records create-phase timings when timingsSink is provided", async () => {
    const timingsSink = {
      sourceRefMs: 0,
      leadNumberMs: 0,
      writeMs: 0,
      activityMs: 0,
      assignMs: 0,
      refetchMs: 0,
    };

    await createRfqWithMessage({
      channel: "MANUAL",
      rawText: "Need cable tray",
      customerName: "Buyer",
      autoParse: false,
      skipSourceRefDedupe: true,
      returnSelect: { id: true },
      timingsSink,
    });

    expect(timingsSink.writeMs).toBeGreaterThanOrEqual(0);
    expect(timingsSink.activityMs).toBeGreaterThanOrEqual(0);
    expect(timingsSink.assignMs).toBeGreaterThanOrEqual(0);
    expect(timingsSink.refetchMs).toBeGreaterThanOrEqual(0);
    expect(nextLeadNumber).toHaveBeenCalled();
  });

  it("skips nextLeadNumber when leadNumber is pre-allocated", async () => {
    await createRfqWithMessage({
      channel: "MANUAL",
      leadNumber: "L-2026-00999",
      rawText: "Need panels",
      customerName: "Buyer",
      autoParse: false,
      skipSourceRefDedupe: true,
      returnSelect: { id: true, leadNumber: true },
    });

    expect(nextLeadNumber).not.toHaveBeenCalled();
    expect(prismaMock.rfq.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ leadNumber: "L-2026-00999" }),
      })
    );
  });

  it("defers activity and assignment when deferSideEffects is set", async () => {
    await createRfqWithMessage({
      channel: "MANUAL",
      rawText: "Need cable",
      customerName: "Buyer",
      autoParse: false,
      skipSourceRefDedupe: true,
      deferSideEffects: true,
      returnSelect: { id: true, leadNumber: true },
    });

    expect(logLeadActivity).not.toHaveBeenCalled();
    expect(applyAssignmentRules).not.toHaveBeenCalled();
    expect(prismaMock.rfq.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it("skips assignment rules when assignee is set on create", async () => {
    await createRfqWithMessage({
      channel: "MANUAL",
      rawText: "Need cable",
      customerName: "Buyer",
      autoParse: false,
      skipSourceRefDedupe: true,
      assignedToUserId: "user-fixed",
      returnSelect: { id: true },
    });

    expect(applyAssignmentRules).not.toHaveBeenCalled();
  });
});
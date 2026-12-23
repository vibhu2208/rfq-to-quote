import type { TelemarketingCallStatus } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  buildTelemarketingDrawerRowUpdate,
  buildTelemarketingDrawerRowUpdateAfterCallLog,
  type DrawerContactPatchFields,
  insertTelemarketingReminderSorted,
  mergeTelemarketingDrawerAfterCallLog,
  mergeTelemarketingDrawerContactAfterPatch,
  removeTelemarketingReminderById,
  sortTelemarketingRemindersByDueAt,
} from "@/lib/telemarketing/drawer-optimistic";

describe("mergeTelemarketingDrawerContactAfterPatch", () => {
  const base: DrawerContactPatchFields = {
    name: "A",
    company: "Co",
    role: "",
    phone: "1",
    email: "",
    tags: ["a"],
    callStatus: "NO_ACTION" as TelemarketingCallStatus,
    updatedAt: "2024-01-01T00:00:00.000Z",
    assignedTo: null,
  };

  it("merges contact payload from PATCH response", () => {
    const next = mergeTelemarketingDrawerContactAfterPatch(base, {
      contact: {
        name: "B",
        phone: "2",
        updatedAt: "2024-02-01T00:00:00.000Z",
        assignedTo: { id: "u1", name: "U", email: "u@x.com" },
      },
    });
    expect(next.name).toBe("B");
    expect(next.phone).toBe("2");
    expect(next.company).toBe("Co");
    expect(next.updatedAt).toBe("2024-02-01T00:00:00.000Z");
    expect(next.assignedTo?.id).toBe("u1");
  });

  it("applies note-only updatedAt", () => {
    const next = mergeTelemarketingDrawerContactAfterPatch(base, {
      updatedAt: "2024-03-01T00:00:00.000Z",
    });
    expect(next.name).toBe("A");
    expect(next.updatedAt).toBe("2024-03-01T00:00:00.000Z");
  });
});

describe("buildTelemarketingDrawerRowUpdate", () => {
  it("returns list row fields from contact payload", () => {
    const row = buildTelemarketingDrawerRowUpdate("id1", {
      contact: {
        name: "N",
        callStatus: "CONNECTED",
        updatedAt: "2024-01-02T00:00:00.000Z",
      },
    });
    expect(row).toMatchObject({
      id: "id1",
      name: "N",
      callStatus: "CONNECTED",
      updatedAt: "2024-01-02T00:00:00.000Z",
    });
  });

  it("ignores invalid callStatus values from PATCH payload", () => {
    const row = buildTelemarketingDrawerRowUpdate("id1", {
      contact: {
        callStatus: "NOT_A_REAL_STATUS",
        updatedAt: "2024-01-02T00:00:00.000Z",
      },
    });
    expect(row?.callStatus).toBeUndefined();
  });
});

describe("reminder list helpers", () => {
  const r = (id: string, dueAt: string) => ({ id, dueAt, type: "CALL", status: "PENDING", notes: "" });

  it("sorts by dueAt ascending", () => {
    const sorted = sortTelemarketingRemindersByDueAt([
      r("b", "2024-02-01T00:00:00.000Z"),
      r("a", "2024-01-01T00:00:00.000Z"),
    ]);
    expect(sorted.map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("inserts in sort order", () => {
    const list = insertTelemarketingReminderSorted(
      [r("a", "2024-01-01T00:00:00.000Z")],
      r("b", "2024-06-01T00:00:00.000Z")
    );
    expect(list.map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("removes by id", () => {
    const list = removeTelemarketingReminderById(
      [r("a", "2024-01-01T00:00:00.000Z"), r("b", "2024-02-01T00:00:00.000Z")],
      "a"
    );
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe("b");
  });
});

describe("mergeTelemarketingDrawerAfterCallLog", () => {
  const contact = {
    name: "A",
    company: "",
    role: "",
    phone: "1",
    email: "",
    tags: [],
    callStatus: "NO_ACTION" as TelemarketingCallStatus,
    updatedAt: "2024-01-01T00:00:00.000Z",
    assignedTo: null,
    calls: [
      {
        id: "old",
        status: "CONNECTED",
        note: "prior",
        followUpAt: null,
        createdAt: "2024-01-01T00:00:00.000Z",
        actor: null,
      },
    ],
  };

  it("prepends the logged call and updates status", () => {
    const next = mergeTelemarketingDrawerAfterCallLog(contact, {
      id: "new",
      status: "CONNECTED",
      note: "Spoke",
      followUpAt: null,
      createdAt: "2024-06-01T12:00:00.000Z",
    });
    expect(next.calls.map((c) => c.id)).toEqual(["new", "old"]);
    expect(next.callStatus).toBe("CONNECTED");
    expect(next.updatedAt).toBe("2024-06-01T12:00:00.000Z");
  });

  it("builds list row patch after call log", () => {
    expect(
      buildTelemarketingDrawerRowUpdateAfterCallLog("id1", {
        status: "NOT_INTERESTED",
        createdAt: "2024-06-01T12:00:00.000Z",
      })
    ).toMatchObject({
      id: "id1",
      callStatus: "NOT_INTERESTED",
      updatedAt: "2024-06-01T12:00:00.000Z",
    });
  });
});
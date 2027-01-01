import { describe, expect, it } from "vitest";
import { resolveAssignmentActivityBody } from "@/lib/leads/enrich-lead-activities";

describe("resolveAssignmentActivityBody", () => {
  it("rebuilds legacy reason-only bodies from meta user ids", () => {
    const body = resolveAssignmentActivityBody({
      body: "Manual assignment",
      meta: { fromUserId: "u1", toUserId: "u2" },
      userById: {
        u1: { id: "u1", name: "Alice", email: null },
        u2: { id: "u2", name: "Bob", email: "b@example.com" },
      },
    });
    expect(body).toBe("from Alice to Bob — Manual assignment");
  });

  it("uses stored names when user rows are missing", () => {
    const body = resolveAssignmentActivityBody({
      body: "Bulk assignment",
      meta: {
        fromUserId: null,
        toUserId: "u9",
        fromUserName: "Unassigned",
        toUserName: "Carol",
      },
      userById: {},
    });
    expect(body).toBe("from Unassigned to Carol — Bulk assignment");
  });

  it("leaves an already enriched body unchanged", () => {
    const existing = "from Dana to Eve — Manual assignment";
    expect(
      resolveAssignmentActivityBody({
        body: existing,
        meta: { fromUserId: "x", toUserId: "y" },
        userById: {},
      })
    ).toBe(existing);
  });
});
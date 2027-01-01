import { describe, expect, it } from "vitest";
import {
  clientsListCountPillText,
  clientsListEffectiveTotal,
  clientsListTableIsBusy,
} from "@/lib/clients-list-loading";

describe("clients list loading UI", () => {
  it("shows ellipsis count only on cold load", () => {
    expect(clientsListCountPillText(true, 42, false)).toBe("…");
    expect(clientsListCountPillText(true, 42, true)).toBe("42 · Loading…");
    expect(clientsListCountPillText(false, 42, true)).toBe("42");
  });

  it("clears stale list total when search is cleared", () => {
    expect(clientsListEffectiveTotal(68, null)).toBe(68);
    expect(clientsListEffectiveTotal(68, { total: 3406 })).toBe(3406);
    expect(clientsListEffectiveTotal(3406, { total: 3406 })).toBe(3406);
  });

  it("marks table busy when reloading with stale rows", () => {
    expect(clientsListTableIsBusy(true, true)).toBe(true);
    expect(clientsListTableIsBusy(true, false)).toBe(false);
    expect(clientsListTableIsBusy(false, true)).toBe(false);
  });
});
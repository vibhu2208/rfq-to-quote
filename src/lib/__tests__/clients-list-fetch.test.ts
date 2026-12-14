import { describe, expect, it } from "vitest";
import { clientsListLoadSettles } from "@/lib/clients-list-fetch";

describe("clients list fetch guards", () => {
  it("does not settle loading when a newer request superseded this one", () => {
    expect(clientsListLoadSettles(1, 2)).toBe(false);
    expect(clientsListLoadSettles(2, 2)).toBe(true);
  });
});

type LoadAction =
  | { kind: "start" }
  | { kind: "end" }
  | { kind: "bumpWithoutLoad" };

/** Mirrors /clients page load() request-id + loading flag (see clients/page.tsx). */
function simulateClientsListLoads(actions: LoadAction[]): boolean {
  let currentId = 0;
  let loading = false;
  const pendingEnds: number[] = [];

  for (const action of actions) {
    if (action.kind === "start") {
      currentId += 1;
      loading = true;
      pendingEnds.push(currentId);
    } else if (action.kind === "bumpWithoutLoad") {
      currentId += 1;
    } else if (action.kind === "end") {
      const finishedId = pendingEnds.shift();
      if (finishedId != null && clientsListLoadSettles(finishedId, currentId)) {
        loading = false;
      }
    }
  }
  return loading;
}

describe("clients list rapid filter + search races", () => {
  it("stays loading=false after latest load completes (filter then search debounce)", () => {
    const loading = simulateClientsListLoads([
      { kind: "start" },
      { kind: "end" },
      { kind: "start" },
      { kind: "end" },
    ]);
    expect(loading).toBe(false);
  });

  it("documents stuck loading when requestId bumps without a matching load end", () => {
    const stuck = simulateClientsListLoads([
      { kind: "start" },
      { kind: "bumpWithoutLoad" },
      { kind: "end" },
    ]);
    expect(stuck).toBe(true);
    const recoveredAfterReplacementLoad = simulateClientsListLoads([
      { kind: "start" },
      { kind: "bumpWithoutLoad" },
      { kind: "start" },
      { kind: "end" },
      { kind: "end" },
    ]);
    expect(recoveredAfterReplacementLoad).toBe(false);
  });

  it("rapid sequential loads: only the last completion clears loading", () => {
    let requestId = 0;
    let loading = false;
    const completions: boolean[] = [];

    const start = () => {
      requestId += 1;
      loading = true;
      return requestId;
    };
    const end = (id: number) => {
      if (clientsListLoadSettles(id, requestId)) loading = false;
      completions.push(loading);
    };

    const a = start();
    const b = start();
    end(a);
    expect(loading).toBe(true);
    end(b);
    expect(loading).toBe(false);
    expect(completions).toEqual([true, false]);
  });
});
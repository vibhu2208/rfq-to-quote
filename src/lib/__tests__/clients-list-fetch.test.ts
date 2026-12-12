import { describe, expect, it } from "vitest";
import { clientsListLoadSettles } from "@/lib/clients-list-fetch";

describe("clients list fetch guards", () => {
  it("does not settle loading when a newer request superseded this one", () => {
    expect(clientsListLoadSettles(1, 2)).toBe(false);
    expect(clientsListLoadSettles(2, 2)).toBe(true);
  });
});
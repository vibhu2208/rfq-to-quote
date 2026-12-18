import { describe, expect, it } from "vitest";
import {
  prismaIlikeContains,
  prismaIlikeStartsWith,
  prismaLikeContains,
} from "@/lib/prisma-like";

describe("prisma LIKE filters (KAN-104)", () => {
  it("escapes metacharacters for insensitive contains", () => {
    expect(prismaIlikeContains("%")).toEqual({
      contains: "\\%",
      mode: "insensitive",
    });
    expect(prismaIlikeContains("a_b")).toEqual({
      contains: "a\\_b",
      mode: "insensitive",
    });
    expect(prismaIlikeContains("path\\x")).toEqual({
      contains: "path\\\\x",
      mode: "insensitive",
    });
  });

  it("escapes metacharacters for insensitive startsWith", () => {
    expect(prismaIlikeStartsWith("_vendor")).toEqual({
      startsWith: "\\_vendor",
      mode: "insensitive",
    });
  });

  it("leaves normal search text usable", () => {
    expect(prismaIlikeContains("Dell Latitude")).toEqual({
      contains: "Dell Latitude",
      mode: "insensitive",
    });
    expect(prismaLikeContains("9876543210")).toEqual({
      contains: "9876543210",
    });
  });
});
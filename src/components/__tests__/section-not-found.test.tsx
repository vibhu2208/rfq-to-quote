/**
 * @vitest-environment happy-dom
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SectionNotFound } from "@/components/section-not-found";

describe("SectionNotFound", () => {
  it("renders the title and back link", () => {
    render(
      <SectionNotFound
        title="Quote not found"
        backHref="/quotes"
        backLabel="Back to Quotes"
      />
    );
    expect(screen.getByText("Quote not found")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Back to Quotes" });
    expect(link.getAttribute("href")).toBe("/quotes");
  });
});
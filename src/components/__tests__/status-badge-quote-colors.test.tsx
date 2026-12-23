/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusBadge } from "@/components/ui";

describe("StatusBadge quote pipeline colors", () => {
  it("gives Draft, Sent, and Under negotiation distinct high-contrast colors", () => {
    const { rerender } = render(<StatusBadge status="DRAFT" />);
    const draftClass = screen.getByText("Draft").className;
    expect(draftClass).toMatch(/bg-slate-600/);
    expect(draftClass).toMatch(/text-white/);

    rerender(<StatusBadge status="SENT" />);
    const sentClass = screen.getByText("Sent").className;
    expect(sentClass).toMatch(/bg-emerald-600/);
    expect(sentClass).toMatch(/text-white/);

    rerender(<StatusBadge status="UNDER_NEGOTIATION" />);
    const negotiationClass = screen.getByText("Under negotiation").className;
    expect(negotiationClass).toMatch(/bg-amber-500/);
    expect(negotiationClass).toMatch(/text-white/);

    expect(draftClass).not.toBe(sentClass);
    expect(sentClass).not.toBe(negotiationClass);
  });
});

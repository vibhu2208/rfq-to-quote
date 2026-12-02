/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, act } from "@testing-library/react";
import { QuotesFilters } from "@/components/quotes-filters";
import { parseQuoteListFilters } from "@/lib/quote-list";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

function baseFilters() {
  return parseQuoteListFilters({});
}

describe("QuotesFilters search", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    push.mockClear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("keeps local search text after a late URL echo when clearing then typing", () => {
    const { rerender } = render(
      <QuotesFilters filters={baseFilters()} total={0} needsHelpCount={0} />
    );
    const search = screen.getByLabelText("Search quotes") as HTMLInputElement;

    fireEvent.change(search, { target: { value: "QA bugfinder" } });
    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(push).toHaveBeenCalledWith(
      expect.stringContaining("q=QA+bugfinder")
    );

    rerender(
      <QuotesFilters
        filters={parseQuoteListFilters({ q: "QA bugfinder" })}
        total={0}
        needsHelpCount={0}
      />
    );
    expect(search.value).toBe("QA bugfinder");

    fireEvent.change(search, { target: { value: "" } });
    fireEvent.change(search, { target: { value: "r87" } });

    rerender(
      <QuotesFilters
        filters={parseQuoteListFilters({ q: "QA bugfinder" })}
        total={0}
        needsHelpCount={0}
      />
    );
    expect(search.value).toBe("r87");

    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(push).toHaveBeenLastCalledWith(expect.stringContaining("q=r87"));

    rerender(
      <QuotesFilters
        filters={parseQuoteListFilters({ q: "r87" })}
        total={0}
        needsHelpCount={0}
      />
    );
    expect(search.value).toBe("r87");
  });

  it("drops q from the URL when the search box is cleared", () => {
    render(
      <QuotesFilters
        filters={parseQuoteListFilters({ q: "QA bugfinder" })}
        total={0}
        needsHelpCount={0}
      />
    );
    const search = screen.getByLabelText("Search quotes");
    fireEvent.change(search, { target: { value: "" } });
    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(push).toHaveBeenCalledWith("/quotes");
  });
});
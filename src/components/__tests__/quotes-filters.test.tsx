/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, act } from "@testing-library/react";
import { QuotesFilters } from "@/components/quotes-filters";
import { parseQuoteListFilters } from "@/lib/quote-list";

const replace = vi.fn();
const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push }),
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
    replace.mockClear();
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
    expect(replace).toHaveBeenCalledWith(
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
    expect(replace).toHaveBeenLastCalledWith(expect.stringContaining("q=r87"));

    rerender(
      <QuotesFilters
        filters={parseQuoteListFilters({ q: "r87" })}
        total={0}
        needsHelpCount={0}
      />
    );
    expect(search.value).toBe("r87");
  });

  it("survives a very late stale URL echo after clear then retype", () => {
    const { rerender } = render(
      <QuotesFilters filters={baseFilters()} total={0} needsHelpCount={0} />
    );
    const search = screen.getByLabelText("Search quotes") as HTMLInputElement;

    fireEvent.change(search, { target: { value: "QA bugfinder" } });
    act(() => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.change(search, { target: { value: "" } });
    act(() => {
      vi.advanceTimersByTime(3500);
    });
    fireEvent.change(search, { target: { value: "r87" } });
    act(() => {
      vi.advanceTimersByTime(350);
    });

    rerender(
      <QuotesFilters
        filters={parseQuoteListFilters({ q: "QA bugfinder" })}
        total={0}
        needsHelpCount={0}
      />
    );
    expect(search.value).toBe("r87");
    expect(replace).toHaveBeenLastCalledWith(expect.stringContaining("q=r87"));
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
    expect(replace).toHaveBeenCalledWith("/quotes");
  });

  it("preserves status=SENT when min commits after a status change on a paginated list", () => {
    render(
      <QuotesFilters
        filters={parseQuoteListFilters({ page: "9" })}
        total={200}
        needsHelpCount={0}
      />
    );
    fireEvent.change(screen.getByLabelText("Filter by status"), {
      target: { value: "SENT" },
    });
    expect(replace).toHaveBeenCalledWith(expect.stringContaining("status=SENT"));
    expect(replace).toHaveBeenCalledWith(
      expect.not.stringContaining("page=9")
    );

    fireEvent.change(screen.getByLabelText("Minimum total"), {
      target: { value: "5000" },
    });
    act(() => {
      vi.advanceTimersByTime(350);
    });
    const last = replace.mock.calls[replace.mock.calls.length - 1]?.[0] as string;
    expect(last).toContain("status=SENT");
    expect(last).toContain("min=5000");
    expect(last).not.toContain("page=9");
  });

  it("offers all three creation flows from the single New button", () => {
    render(
      <QuotesFilters filters={baseFilters()} total={0} needsHelpCount={0} />
    );
    expect(screen.queryByText("Generate")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "New" }));

    expect(screen.getAllByRole("menuitem")).toHaveLength(3);
    expect(
      screen.getByRole("menuitem", { name: /Blank quote/ }).getAttribute("href")
    ).toBe("/quotes/new");
    expect(
      screen.getByRole("menuitem", { name: /Generate/ }).getAttribute("href")
    ).toBe("/quotes/generate");

    fireEvent.click(screen.getByRole("menuitem", { name: /Import CSV \/ Excel/ }));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("does not use a fixed narrow width on the GST filter select", () => {
    render(
      <QuotesFilters filters={baseFilters()} total={0} needsHelpCount={0} />
    );
    const gst = screen.getByLabelText("GST");
    expect(gst.className).toContain("w-auto");
    expect(gst.className).toContain("min-w-[6.5rem]");
    expect(gst.className).toContain("shrink-0");
    expect(gst.className).toContain("pr-8");
    const classes = gst.className.split(/\s+/);
    expect(classes).not.toContain("w-[6.5rem]");
  });

  it("navigates when GST filter changes to without GST", () => {
    render(
      <QuotesFilters filters={baseFilters()} total={0} needsHelpCount={0} />
    );
    fireEvent.change(screen.getByLabelText("GST"), { target: { value: "no" } });
    expect(replace).toHaveBeenCalledWith(expect.stringContaining("gst=no"));
  });

  it("syncs the search box from the URL on browser back/forward (popstate)", () => {
    render(
      <QuotesFilters
        filters={parseQuoteListFilters({ q: "r87" })}
        total={0}
        needsHelpCount={0}
      />
    );
    const search = screen.getByLabelText("Search quotes") as HTMLInputElement;

    fireEvent.change(search, { target: { value: "r88" } });
    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(search.value).toBe("r88");

    window.history.replaceState({}, "", "/quotes?q=r87");
    act(() => {
      fireEvent.popState(window, new PopStateEvent("popstate"));
    });
    expect(search.value).toBe("r87");
  });
});
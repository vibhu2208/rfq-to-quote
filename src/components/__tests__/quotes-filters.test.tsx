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
      <QuotesFilters
        filters={baseFilters()}
        total={0}
        scopeTotal={0}
        needsHelpCount={0}
      />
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
        scopeTotal={0}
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
        scopeTotal={0}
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
        scopeTotal={0}
        needsHelpCount={0}
      />
    );
    expect(search.value).toBe("r87");
  });

  it("survives a very late stale URL echo after clear then retype", () => {
    const { rerender } = render(
      <QuotesFilters
        filters={baseFilters()}
        total={0}
        scopeTotal={0}
        needsHelpCount={0}
      />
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
        scopeTotal={0}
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
        scopeTotal={0}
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

  it("uses date presets and hides client, min, max, status, and updated filters", () => {
    render(
      <QuotesFilters
        filters={baseFilters()}
        total={0}
        scopeTotal={0}
        needsHelpCount={0}
      />
    );
    expect(screen.getByRole("button", { name: "All time" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Today" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "7 days" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "30 days" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "4 months" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Custom range" })).toBeTruthy();
    expect(screen.queryByLabelText("Filter by client")).toBeNull();
    expect(screen.queryByLabelText("Minimum total")).toBeNull();
    expect(screen.queryByLabelText("Maximum total")).toBeNull();
    expect(screen.queryByLabelText("Filter by status")).toBeNull();
    expect(screen.queryByLabelText("Updated date range")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    const href = replace.mock.calls[replace.mock.calls.length - 1]?.[0] as string;
    expect(href).toContain("from=");
    expect(href).toContain("to=");
  });

  it("shows filtered header count and only lists Assist in the status column filter", () => {
    const { rerender } = render(
      <QuotesFilters
        filters={baseFilters()}
        total={266}
        scopeTotal={266}
        needsHelpCount={0}
      />
    );
    expect(screen.getByText("266 quotes")).toBeTruthy();
    expect(screen.queryByRole("checkbox", { name: "Assist" })).toBeNull();

    rerender(
      <QuotesFilters
        filters={parseQuoteListFilters({ q: "acme" })}
        total={14}
        scopeTotal={266}
        needsHelpCount={0}
      />
    );
    expect(screen.getByText("14 of 266 quotes")).toBeTruthy();
  });

  it("offers all three creation flows from the single New button", () => {
    render(
      <QuotesFilters
        filters={baseFilters()}
        total={0}
        scopeTotal={0}
        needsHelpCount={0}
      />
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
      <QuotesFilters
        filters={baseFilters()}
        total={0}
        scopeTotal={0}
        needsHelpCount={0}
      />
    );
    const gst = screen.getByLabelText("GST");
    expect(gst.className).toContain("w-auto");
    expect(gst.className).toContain("min-w-[6.5rem]");
    expect(gst.className).toContain("shrink-0");
    expect(gst.className).toContain("pr-8");
    const classes = gst.className.split(/\s+/);
    expect(classes).not.toContain("w-[6.5rem]");
  });

  it("opens a date-range panel with quick selection, calendar, and apply", () => {
    render(
      <QuotesFilters
        filters={baseFilters()}
        total={0}
        scopeTotal={0}
        needsHelpCount={0}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Custom range" }));

    const dialog = screen.getByRole("dialog", { name: "Date range" });
    expect(dialog).toBeTruthy();
    expect(screen.getByRole("button", { name: "This week" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Last week" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Last 7 days" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Last 15 days" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Last 30 days" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "This month" })).toBeTruthy();
    expect(screen.getByLabelText("Range start")).toBeTruthy();
    expect(screen.getByLabelText("Range end")).toBeTruthy();
    expect(screen.getByLabelText("Set Time")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Apply range" })).toBeTruthy();
    expect(screen.queryByLabelText("From")).toBeNull();
    expect(screen.queryByLabelText("To")).toBeNull();
    expect(screen.getByText("Date Range")).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Set Time"));
    expect(screen.queryByLabelText("Range start time")).toBeNull();
    expect(screen.queryByLabelText("Range end time")).toBeNull();
    expect(screen.getByRole("listbox", { name: "Start hour" })).toBeTruthy();
    expect(screen.getByRole("listbox", { name: "Start minute" })).toBeTruthy();
    expect(screen.getByRole("listbox", { name: "Start period" })).toBeTruthy();
    expect(screen.getByRole("listbox", { name: "End hour" })).toBeTruthy();
    expect(screen.getByRole("listbox", { name: "End minute" })).toBeTruthy();
    expect(screen.getByRole("listbox", { name: "End period" })).toBeTruthy();
    expect(
      screen.getByRole("option", { name: "Start hour 12" }).getAttribute("aria-selected")
    ).toBe("true");
    expect(
      screen.getByRole("option", { name: "Start minute 00" }).getAttribute("aria-selected")
    ).toBe("true");
    expect(
      screen.getByRole("option", { name: "Start period AM" }).getAttribute("aria-selected")
    ).toBe("true");
    expect(
      screen.getByRole("option", { name: "End hour 11" }).getAttribute("aria-selected")
    ).toBe("true");
    expect(
      screen.getByRole("option", { name: "End minute 59" }).getAttribute("aria-selected")
    ).toBe("true");
    expect(
      screen.getByRole("option", { name: "End period PM" }).getAttribute("aria-selected")
    ).toBe("true");
  });

  it("updates the range times from the set-time wheels", () => {
    render(
      <QuotesFilters
        filters={baseFilters()}
        total={0}
        scopeTotal={0}
        needsHelpCount={0}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Custom range" }));
    fireEvent.click(screen.getByLabelText("Set Time"));
    fireEvent.click(screen.getByRole("option", { name: "Start hour 04" }));
    fireEvent.click(screen.getByRole("option", { name: "Start minute 30" }));
    fireEvent.click(screen.getByRole("option", { name: "End hour 05" }));
    fireEvent.click(screen.getByRole("option", { name: "End minute 15" }));
    fireEvent.click(screen.getByRole("option", { name: "End period AM" }));

    expect(screen.getByLabelText("Range start").textContent).toContain("04:30");
    expect(screen.getByLabelText("Range end").textContent).toContain("05:15");
  });

  it("lets the set-time wheels be edited by typing", () => {
    render(
      <QuotesFilters
        filters={baseFilters()}
        total={0}
        scopeTotal={0}
        needsHelpCount={0}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Custom range" }));
    fireEvent.click(screen.getByLabelText("Set Time"));

    const startHour = screen.getByLabelText("Start hour value") as HTMLInputElement;
    fireEvent.change(startHour, { target: { value: "4" } });
    fireEvent.blur(startHour);

    const startMinute = screen.getByLabelText("Start minute value") as HTMLInputElement;
    fireEvent.change(startMinute, { target: { value: "30" } });
    fireEvent.blur(startMinute);

    const endHour = screen.getByLabelText("End hour value") as HTMLInputElement;
    fireEvent.change(endHour, { target: { value: "5" } });
    fireEvent.blur(endHour);

    const endMinute = screen.getByLabelText("End minute value") as HTMLInputElement;
    fireEvent.change(endMinute, { target: { value: "15" } });
    fireEvent.blur(endMinute);

    const endPeriod = screen.getByLabelText("End period value") as HTMLInputElement;
    fireEvent.change(endPeriod, { target: { value: "am" } });
    fireEvent.blur(endPeriod);

    expect(screen.getByLabelText("Range start").textContent).toContain("04:30");
    expect(screen.getByLabelText("Range end").textContent).toContain("05:15");
    expect(
      screen.getByRole("option", { name: "Start hour 04" }).getAttribute("aria-selected")
    ).toBe("true");
  });

  it("commits a typed set-time hour when focus moves to the minute field", () => {
    render(
      <QuotesFilters
        filters={baseFilters()}
        total={0}
        scopeTotal={0}
        needsHelpCount={0}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Custom range" }));
    fireEvent.click(screen.getByLabelText("Set Time"));

    const startHour = screen.getByLabelText("Start hour value") as HTMLInputElement;
    startHour.focus();
    fireEvent.change(startHour, { target: { value: "4" } });
    fireEvent.focusIn(screen.getByLabelText("Start minute value"));

    expect(screen.getByLabelText("Range start").textContent).toContain("04:00");
    expect(
      screen.getByRole("option", { name: "Start hour 04" }).getAttribute("aria-selected")
    ).toBe("true");
  });

  it("applies last 7 days from the date-range panel", () => {
    vi.setSystemTime(new Date("2026-12-24T10:00:00+05:30"));
    render(
      <QuotesFilters
        filters={baseFilters()}
        total={0}
        scopeTotal={0}
        needsHelpCount={0}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Custom range" }));
    fireEvent.click(screen.getByRole("button", { name: "Last 7 days" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply range" }));

    expect(replace).toHaveBeenCalledWith(
      "/quotes?from=2026-12-18&to=2026-12-24"
    );
  });

  it("cancels the date-range panel without changing filters", () => {
    render(
      <QuotesFilters
        filters={baseFilters()}
        total={0}
        scopeTotal={0}
        needsHelpCount={0}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Custom range" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog", { name: "Date range" })).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it("applies a calendar start and end date from the date-range panel", () => {
    vi.setSystemTime(new Date("2026-12-24T10:00:00+05:30"));
    render(
      <QuotesFilters
        filters={baseFilters()}
        total={0}
        scopeTotal={0}
        needsHelpCount={0}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Custom range" }));
    fireEvent.click(screen.getByRole("button", { name: "December 14, 2026" }));
    fireEvent.click(screen.getByRole("button", { name: "December 20, 2026" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply range" }));

    expect(replace).toHaveBeenCalledWith(
      "/quotes?from=2026-12-14&to=2026-12-20"
    );
  });

  it("navigates when GST filter changes to without GST", () => {
    render(
      <QuotesFilters
        filters={baseFilters()}
        total={0}
        scopeTotal={0}
        needsHelpCount={0}
      />
    );
    fireEvent.change(screen.getByLabelText("GST"), { target: { value: "no" } });
    expect(replace).toHaveBeenCalledWith(expect.stringContaining("gst=no"));
  });

  it("syncs the search box from the URL on browser back/forward (popstate)", () => {
    render(
      <QuotesFilters
        filters={parseQuoteListFilters({ q: "r87" })}
        total={0}
        scopeTotal={0}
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
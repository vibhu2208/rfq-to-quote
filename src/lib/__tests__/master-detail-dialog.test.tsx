/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from "vitest";
import { useEffect, useRef, useState } from "react";
import { cleanup, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  MASTER_DETAIL_PANEL_MAX_REM,
  MasterDetailDialog,
  masterDetailEscapeBlockedByNestedLayer,
  masterDetailEscapeShouldClose,
  masterDetailPanelHorizontalBounds,
} from "@/components/master-detail-dialog";
import { MASTER_DETAIL_DIALOG_Z } from "@/components/ui/dialog";

afterEach(() => {
  cleanup();
});

function Harness({
  withContactInput = false,
}: {
  withContactInput?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!open) {
      setLoading(true);
      setLoaded(false);
      return;
    }
    const t = setTimeout(() => {
      setLoading(false);
      setLoaded(true);
    }, 0);
    return () => clearTimeout(t);
  }, [open]);

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open detail
      </button>
      {open ? (
        <MasterDetailDialog
          title="Client"
          kind="client"
          data={
            loaded
              ? {
                  a: 1,
                  b: 2,
                  c: 3,
                  d: 4,
                  e: 5,
                  f: 6,
                }
              : {}
          }
          loading={loading}
          onClose={() => setOpen(false)}
        >
          {withContactInput ? (
            <label>
              Contact name
              <input
                data-testid="contact-name"
                placeholder="Contact name"
                autoComplete="off"
              />
            </label>
          ) : null}
          {loaded ? (
            <div data-testid="grown-content" className="space-y-2">
              {Array.from({ length: 12 }, (_, i) => (
                <p key={i}>Master field block {i + 1}</p>
              ))}
            </div>
          ) : null}
        </MasterDetailDialog>
      ) : null}
    </div>
  );
}

function ClientDetailHarness() {
  const [open, setOpen] = useState(false);
  const [detailLoaded, setDetailLoaded] = useState(false);
  const [relatedLoaded, setRelatedLoaded] = useState(false);

  useEffect(() => {
    if (!open) {
      setDetailLoaded(false);
      setRelatedLoaded(false);
      return;
    }
    const detailTimer = setTimeout(() => setDetailLoaded(true), 0);
    const relatedTimer = setTimeout(() => setRelatedLoaded(true), 5);
    return () => {
      clearTimeout(detailTimer);
      clearTimeout(relatedTimer);
    };
  }, [open]);

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open client
      </button>
      {open ? (
        <MasterDetailDialog
          title="Client C-0003"
          kind="client"
          data={
            detailLoaded
              ? {
                  ClientID: "C-0003",
                  ClientName: "Acme",
                  ClientPhone1: "999",
                  ClientEmail: "a@example.com",
                }
              : {}
          }
          loading={!detailLoaded}
          onClose={() => setOpen(false)}
        >
          <section data-testid="client-related-work" className="mb-3 text-xs">
            {relatedLoaded ? "Quotes and leads loaded" : "Loading related work…"}
          </section>
          <label className="block text-sm">
            Contact name
            <input
              data-testid="contact-name"
              placeholder="Contact name"
              autoComplete="off"
              className="mt-1 w-full rounded border px-2 py-1"
            />
          </label>
        </MasterDetailDialog>
      ) : null}
    </div>
  );
}

function ProductDetailHarness() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!open) {
      setLoading(true);
      setLoaded(false);
      return;
    }
    const loadTimer = setTimeout(() => {
      setLoading(false);
      setLoaded(true);
    }, 0);
    return () => clearTimeout(loadTimer);
  }, [open]);

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open product
      </button>
      {open ? (
        <MasterDetailDialog
          kind="product"
          title="Widget"
          loading={loading}
          data={
            loaded
              ? {
                  ProductID: "P-1",
                  ProductName: "Widget",
                  HSN: "1234",
                  MRP: "100",
                  Unit: "nos",
                }
              : {}
          }
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}

function assertNoDismissLeaks() {
  expect(document.querySelectorAll('[data-testid="master-detail-overlay"]').length).toBe(0);
  expect(document.body.style.pointerEvents).not.toBe("none");
}

describe("MasterDetailDialog panel layout", () => {
  it("at 1280×800 the panel spans x 256–1024 (48rem cap, centered)", () => {
    expect(MASTER_DETAIL_PANEL_MAX_REM).toBe(48);
    const bounds = masterDetailPanelHorizontalBounds(1280);
    expect(bounds.width).toBe(768);
    expect(bounds.left).toBe(256);
    expect(bounds.right).toBe(1024);
  });
});

describe("MasterDetailDialog dismiss", () => {
  it("closes on Escape while loading via document capture when dialog layer misses keydown", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open detail" }));
    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeTruthy();
    });
    document.body.style.pointerEvents = "none";
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    assertNoDismissLeaks();
  });

  it("closes on Escape while related work copy is still showing", async () => {
    const user = userEvent.setup();
    function RelatedLoadingHarness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Open related loading
          </button>
          {open ? (
            <MasterDetailDialog
              title="Client C-0003"
              kind="client"
              data={{ ClientID: "C-0003", ClientName: "Acme" }}
              loading={false}
              onClose={() => setOpen(false)}
            >
              <p data-testid="client-related-work">Loading quotes and leads…</p>
            </MasterDetailDialog>
          ) : null}
        </div>
      );
    }
    render(<RelatedLoadingHarness />);
    await user.click(screen.getByRole("button", { name: "Open related loading" }));
    await user.click(screen.getByTestId("client-related-work"));
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    assertNoDismissLeaks();
  });

  it("ignores stale party fetch after Escape (no dialog reopen)", async () => {
    const user = userEvent.setup({ delay: null });
    function StalePartyFetchHarness() {
      const [dialogOpen, setDialogOpen] = useState(false);
      const epochRef = useRef(0);

      const closeDetail = () => {
        epochRef.current += 1;
        setDialogOpen(false);
      };

      const openDetail = () => {
        const epoch = ++epochRef.current;
        setDialogOpen(true);
        setTimeout(() => {
          if (epoch !== epochRef.current) return;
          setDialogOpen(true);
        }, 30);
      };

      return (
        <div>
          <button type="button" onClick={openDetail}>
            Open client stale
          </button>
          {dialogOpen ? (
            <MasterDetailDialog
              title="Client"
              kind="client"
              loading
              data={{}}
              onClose={closeDetail}
            >
              <p>Loading quotes and leads…</p>
            </MasterDetailDialog>
          ) : null}
        </div>
      );
    }
    render(<StalePartyFetchHarness />);
    await user.click(screen.getByRole("button", { name: "Open client stale" }));
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("dialog")).toBeNull();
    assertNoDismissLeaks();
  });

  it("closes on Escape while master data is still loading and contact input is focused", async () => {
    const user = userEvent.setup();
    function LoadingClientHarness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Open loading client
          </button>
          {open ? (
            <MasterDetailDialog
              title="Client C-0003"
              kind="client"
              loading
              data={{}}
              onClose={() => setOpen(false)}
            >
              <p data-testid="client-related-work">Loading quotes and leads…</p>
              <input data-testid="contact-name" aria-label="Contact name" />
            </MasterDetailDialog>
          ) : null}
        </div>
      );
    }
    render(<LoadingClientHarness />);
    await user.click(screen.getByRole("button", { name: "Open loading client" }));
    await user.click(screen.getByTestId("contact-name"));
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    assertNoDismissLeaks();
  });

  it("closes on Escape after data loads, including when contact input is focused", async () => {
    const user = userEvent.setup();
    render(<Harness withContactInput />);
    await user.click(screen.getByRole("button", { name: "Open detail" }));

    await waitFor(() => {
      expect(screen.getByTestId("grown-content")).toBeTruthy();
    });

    const input = screen.getByTestId("contact-name");
    await user.click(input);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    assertNoDismissLeaks();
  });

  it("Escape closes during loading without leaving body pointer-events stuck", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open detail" }));
    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeTruthy();
    });
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    assertNoDismissLeaks();
  });

  it("client detail content: overlay click and Escape work after eight reopen cycles", async () => {
    const user = userEvent.setup();
    render(<ClientDetailHarness />);

    for (let cycle = 0; cycle < 8; cycle++) {
      await user.click(screen.getByRole("button", { name: "Open client" }));
      await waitFor(() => {
        expect(screen.getByRole("dialog")).toBeTruthy();
      });
      await waitFor(() => {
        expect(screen.getByTestId("client-related-work").textContent).toContain("loaded");
      });

      const overlay = screen.getByTestId("master-detail-overlay");
      await user.click(overlay);
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).toBeNull();
      });
      assertNoDismissLeaks();

      await user.click(screen.getByRole("button", { name: "Open client" }));
      await waitFor(() => {
        expect(screen.getByRole("dialog")).toBeTruthy();
      });

      await user.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).toBeNull();
      });
      assertNoDismissLeaks();
    }
  });

  it("overlay click and Escape still dismiss after eight reopen cycles (no inner input)", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    for (let cycle = 0; cycle < 8; cycle++) {
      await user.click(screen.getByRole("button", { name: "Open detail" }));
      await waitFor(() => {
        expect(screen.getByRole("dialog")).toBeTruthy();
      });

      const overlay = screen.getByTestId("master-detail-overlay");
      await user.click(overlay);
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).toBeNull();
      });
      assertNoDismissLeaks();

      await user.click(screen.getByRole("button", { name: "Open detail" }));
      await waitFor(() => {
        expect(screen.getByRole("dialog")).toBeTruthy();
      });
      await user.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).toBeNull();
      });
      assertNoDismissLeaks();
    }
  });

  it("product detail: Escape dismisses after async master load across eight cycles", async () => {
    const user = userEvent.setup();
    render(<ProductDetailHarness />);

    for (let cycle = 0; cycle < 8; cycle++) {
      await user.click(screen.getByRole("button", { name: "Open product" }));
      await waitFor(() => {
        expect(screen.getByRole("dialog")).toBeTruthy();
      });
      await waitFor(() => {
        expect(screen.getByText("HSN")).toBeTruthy();
      });
      await user.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).toBeNull();
      });
      assertNoDismissLeaks();
    }
  });

  it("Esc from focused input closes after eight reopen cycles", async () => {
    const user = userEvent.setup();
    render(<Harness withContactInput />);

    for (let cycle = 0; cycle < 8; cycle++) {
      await user.click(screen.getByRole("button", { name: "Open detail" }));
      await waitFor(() => {
        expect(screen.getByRole("dialog")).toBeTruthy();
      });

      const input = screen.getByTestId("contact-name");
      await user.click(input);
      await user.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).toBeNull();
      });
      assertNoDismissLeaks();
    }
  });

  it("renders a full-viewport overlay above the app header z-index stack", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open detail" }));

    const overlay = screen.getByTestId("master-detail-overlay");
    expect(overlay.className).toContain("fixed");
    expect(overlay.className).toContain("inset-0");
    expect(overlay.className).toContain(MASTER_DETAIL_DIALOG_Z);
  });

  it("does not close when clicking inside the panel", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open detail" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByText("Show empty fields"));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("MasterDetailDialog Escape helper", () => {
  it("always closes on Escape unless defaultPrevented", () => {
    expect(masterDetailEscapeShouldClose("Escape")).toBe(true);
    expect(masterDetailEscapeShouldClose("Enter")).toBe(false);
    expect(masterDetailEscapeShouldClose("Escape", { defaultPrevented: true })).toBe(false);
  });

  it("detects open nested Radix layers inside the panel", () => {
    const root = document.createElement("div");
    expect(masterDetailEscapeBlockedByNestedLayer(root)).toBe(false);
    const layer = document.createElement("div");
    layer.setAttribute("data-radix-select-content", "");
    layer.setAttribute("data-state", "open");
    root.appendChild(layer);
    expect(masterDetailEscapeBlockedByNestedLayer(root)).toBe(true);
  });
});
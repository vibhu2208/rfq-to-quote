/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { ToastProvider, useToast } from "@/components/app-toast";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Probe() {
  const { toast } = useToast();
  return (
    <div>
      <button type="button" onClick={() => toast.saving("Saving…")}>
        Start
      </button>
      <button
        type="button"
        onClick={() => {
          const id = toast.saving("Saving…");
          toast.settle(id, "Phone updated", "success");
        }}
      >
        Finish
      </button>
    </div>
  );
}

describe("ToastProvider saving toasts", () => {
  it("keeps a saving toast until it is settled", () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Probe />
      </ToastProvider>
    );

    act(() => {
      screen.getByRole("button", { name: "Start" }).click();
    });
    expect(screen.getByRole("status").textContent).toContain("Saving…");

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(screen.getByRole("status").textContent).toContain("Saving…");
  });

  it("replaces the saving toast with the update message", () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Probe />
      </ToastProvider>
    );

    act(() => {
      screen.getByRole("button", { name: "Finish" }).click();
    });
    expect(screen.queryByText("Saving…")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Phone updated");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.queryByRole("status")).toBeNull();
  });
});

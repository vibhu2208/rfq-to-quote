/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LoginPage from "../page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next-auth/react", () => ({
  signIn: vi.fn(),
}));

afterEach(() => {
  cleanup();
});

describe("Login demo button", () => {
  it("fills the demo email and password when Demo is clicked", () => {
    render(<LoginPage />);

    fireEvent.click(screen.getByRole("button", { name: "Demo" }));

    expect(screen.getByLabelText("Email")).toHaveProperty(
      "value",
      "demo@rfq.local"
    );
    expect(screen.getByLabelText("Password")).toHaveProperty(
      "value",
      "rfqdemo5373"
    );
  });
});

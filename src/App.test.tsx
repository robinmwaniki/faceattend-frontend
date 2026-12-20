import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { KioskStatusScreen } from "./components/KioskStatusScreen";
import App from "./App";

describe("kiosk landing screen", () => {
  it("explains that the kiosk must be registered before attendance is available", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Good day." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Kiosk setup required" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Attendance is unavailable");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("status")).toHaveAttribute("aria-atomic", "true");
  });

  it.each([
    ["loading", "Checking kiosk connection"],
    ["offline", "Connection unavailable"],
    ["maintenance", "Kiosk temporarily unavailable"],
    ["error", "Unable to verify kiosk status"],
  ] as const)("renders the %s state accessibly", (state, heading) => {
    render(<KioskStatusScreen state={state} />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
  });
});

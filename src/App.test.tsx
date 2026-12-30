import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KioskStatusScreen } from "./components/KioskStatusScreen";
import App from "./App";
import type { KioskDesktopSnapshot } from "./lib/kioskDesktopBridge";

let publishDesktopStatus: ((snapshot: KioskDesktopSnapshot) => void) | undefined;

afterEach(() => {
  delete window.faceAttendKiosk;
  publishDesktopStatus = undefined;
  window.history.pushState({}, "", "/");
});

describe("kiosk landing screen", () => {
  it("keeps the HR review and employee attendance routes available", () => {
    window.history.pushState({}, "", "/admin/attendance");
    const { unmount } = render(<App />);
    expect(screen.getByRole("heading", { name: "Attendance review" })).toBeInTheDocument();

    unmount();
    window.history.pushState({}, "", "/my/attendance");
    render(<App />);
    expect(screen.getByRole("heading", { name: "Your attendance" })).toBeInTheDocument();
  });

  it("explains that a browser kiosk must be registered before attendance is available", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Good day." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Kiosk setup required" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Attendance is unavailable");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("status")).toHaveAttribute("aria-atomic", "true");
  });

  it("renders trusted Electron session state and follows later main-process updates", async () => {
    const initial: KioskDesktopSnapshot = {
      state: "authenticated",
      lastHeartbeatAt: "2026-12-30T10:00:00Z",
      softwareVersion: "1.2.3",
    };
    window.faceAttendKiosk = {
      getStatus: vi.fn().mockResolvedValue(initial),
      enroll: vi.fn(),
      onStatusChange: vi.fn((listener) => {
        publishDesktopStatus = listener;
        return vi.fn();
      }),
    };

    render(<App />);
    expect(await screen.findByRole("heading", { name: "Kiosk session verified" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("attendance workflow is not enabled");
    expect(screen.queryByRole("button", { name: /start camera/i })).not.toBeInTheDocument();

    publishDesktopStatus?.({ state: "offline", lastHeartbeatAt: null, softwareVersion: "1.2.3" });
    await waitFor(() => expect(screen.getByRole("heading", { name: "Connection unavailable" })).toBeInTheDocument());
    expect(screen.getByRole("status")).toHaveTextContent("approved manual attendance fallback");
  });

  it("ignores unexpected data from the desktop bridge instead of rendering it", async () => {
    window.faceAttendKiosk = {
      getStatus: vi.fn().mockResolvedValue({
        state: "authenticated",
        lastHeartbeatAt: null,
        softwareVersion: null,
        secret: "must-not-be-rendered",
      } as unknown as KioskDesktopSnapshot),
      enroll: vi.fn(),
      onStatusChange: vi.fn(() => vi.fn()),
    };

    render(<App />);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Checking kiosk connection" })).toBeInTheDocument());
    expect(screen.queryByText("must-not-be-rendered")).not.toBeInTheDocument();
  });

  it.each([
    ["loading", "Checking kiosk connection"],
    ["pending_activation", "Kiosk awaiting activation"],
    ["verified", "Kiosk session verified"],
    ["offline", "Connection unavailable"],
    ["suspended", "Kiosk access suspended"],
    ["maintenance", "Kiosk temporarily unavailable"],
    ["error", "Unable to verify kiosk status"],
  ] as const)("renders the %s state accessibly", (state, heading) => {
    render(<KioskStatusScreen state={state} />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
  });
});

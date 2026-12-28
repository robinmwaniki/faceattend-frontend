import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KioskConnectivityStatus } from "./KioskConnectivityStatus";

describe("KioskConnectivityStatus", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("explains that browser connectivity does not authenticate a kiosk", () => {
    vi.stubGlobal("navigator", { ...navigator, onLine: true });
    render(<KioskConnectivityStatus />);
    expect(screen.getByRole("region", { name: "Network connection" })).toHaveTextContent(
      "Kiosk registration and service status still need verification",
    );
  });

  it("announces offline state and the approved fallback", () => {
    vi.stubGlobal("navigator", { ...navigator, onLine: false });
    render(<KioskConnectivityStatus />);
    expect(screen.getByText(/device is offline/i)).toBeInTheDocument();
    expect(screen.getByText(/approved manual fallback/i)).toBeInTheDocument();
  });

  it("updates when the browser emits online and offline events", () => {
    vi.stubGlobal("navigator", { ...navigator, onLine: true });
    render(<KioskConnectivityStatus />);
    act(() => window.dispatchEvent(new Event("offline")));
    expect(screen.getByText(/device is offline/i)).toBeInTheDocument();
    act(() => window.dispatchEvent(new Event("online")));
    expect(screen.getByText(/Kiosk registration and service status still need verification/i)).toBeInTheDocument();
  });

  it("removes connectivity listeners when unmounted", () => {
    const remove = vi.spyOn(window, "removeEventListener");
    const view = render(<KioskConnectivityStatus />);
    view.unmount();
    expect(remove).toHaveBeenCalledWith("online", expect.any(Function));
    expect(remove).toHaveBeenCalledWith("offline", expect.any(Function));
  });
});

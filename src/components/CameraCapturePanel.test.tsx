import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CameraCapturePanel } from "./CameraCapturePanel";

function makeStream() {
  const track = {
    stop: vi.fn(),
    addEventListener: vi.fn(),
  };
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
  return { stream, track };
}

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined });
});

describe("CameraCapturePanel", () => {
  it("does not request camera access until the operator starts it", () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    render(<CameraCapturePanel />);
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Not started");
  });

  it("shows unavailable when the browser has no camera API", async () => {
    render(<CameraCapturePanel />);
    fireEvent.click(screen.getByRole("button", { name: "Start camera" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Unavailable");
    expect(screen.getByText(/does not support camera access/i)).toBeInTheDocument();
  });

  it("shows a permission-denied state", async () => {
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException("denied", "NotAllowedError"));
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    render(<CameraCapturePanel />);
    fireEvent.click(screen.getByRole("button", { name: "Start camera" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Permission denied");
    expect(screen.getByText(/permission was denied/i)).toBeInTheDocument();
  });

  it("stops every media track when the operator stops the preview", async () => {
    const { stream, track } = makeStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    render(<CameraCapturePanel />);
    fireEvent.click(screen.getByRole("button", { name: "Start camera" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Preview active"));
    fireEvent.click(screen.getByRole("button", { name: "Stop camera" }));
    expect(track.stop).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toHaveTextContent("Not started");
    expect(screen.getByText(/No image was captured or uploaded/i)).toBeInTheDocument();
  });

  it("does not activate a stream when the operator stops while permission is pending", async () => {
    let resolveStream: (stream: MediaStream) => void = () => undefined;
    const pending = new Promise<MediaStream>((resolve) => { resolveStream = resolve; });
    const getUserMedia = vi.fn().mockReturnValue(pending);
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    render(<CameraCapturePanel />);
    fireEvent.click(screen.getByRole("button", { name: "Start camera" }));
    fireEvent.click(screen.getByRole("button", { name: "Stop camera" }));
    const { stream, track } = makeStream();
    resolveStream(stream);
    await waitFor(() => expect(track.stop).toHaveBeenCalledOnce());
    expect(screen.getByRole("status")).toHaveTextContent("Not started");
    expect(screen.queryByLabelText("Live kiosk camera preview")).not.toBeInTheDocument();
  });

  it("stops an active stream when the kiosk session becomes disabled", async () => {
    const { stream, track } = makeStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    const view = render(<CameraCapturePanel />);
    fireEvent.click(screen.getByRole("button", { name: "Start camera" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Preview active"));
    view.rerender(<CameraCapturePanel disabled />);
    expect(track.stop).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toHaveTextContent("Not started");
    expect(screen.getByText(/disabled for this kiosk session/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start camera" })).toBeDisabled();
  });

  it("stops a stream that resolves after the component unmounts", async () => {
    let resolveStream: (stream: MediaStream) => void = () => undefined;
    const pending = new Promise<MediaStream>((resolve) => { resolveStream = resolve; });
    const getUserMedia = vi.fn().mockReturnValue(pending);
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    const view = render(<CameraCapturePanel />);
    fireEvent.click(screen.getByRole("button", { name: "Start camera" }));
    view.unmount();
    const { stream, track } = makeStream();
    resolveStream(stream);
    await waitFor(() => expect(track.stop).toHaveBeenCalledOnce());
  });

  it("stops the preview and reports disconnection when the video track ends", async () => {
    const { stream, track } = makeStream();
    let ended: (() => void) | undefined;
    track.addEventListener.mockImplementation((_event: string, listener: EventListener | EventListenerObject) => {
      ended = typeof listener === "function" ? listener as () => void : () => listener.handleEvent(new Event("ended"));
    });
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    render(<CameraCapturePanel />);
    fireEvent.click(screen.getByRole("button", { name: "Start camera" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Preview active"));
    ended?.();
    expect(await screen.findByRole("status")).toHaveTextContent("Unavailable");
    expect(track.stop).toHaveBeenCalledOnce();
    expect(screen.getByText(/camera disconnected/i)).toBeInTheDocument();
  });

  it("stops media tracks when the component unmounts", async () => {
    const { stream, track } = makeStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    const view = render(<CameraCapturePanel />);
    fireEvent.click(screen.getByRole("button", { name: "Start camera" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Preview active"));
    view.unmount();
    expect(track.stop).toHaveBeenCalledOnce();
  });
});

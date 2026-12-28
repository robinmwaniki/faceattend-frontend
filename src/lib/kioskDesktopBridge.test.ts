import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getFaceAttendKioskBridge,
  isKioskDesktopSnapshot,
  type FaceAttendKioskBridge,
  type KioskDesktopSnapshot,
} from "./kioskDesktopBridge";

const validSnapshot: KioskDesktopSnapshot = {
  state: "authenticated",
  lastHeartbeatAt: "2026-12-28T10:30:00.000Z",
  softwareVersion: "1.2.3",
};

describe("Windows kiosk renderer bridge contract", () => {
  afterEach(() => {
    delete window.faceAttendKiosk;
  });

  it("accepts a non-secret authenticated status snapshot", () => {
    expect(isKioskDesktopSnapshot(validSnapshot)).toBe(true);
  });

  it("accepts setup state before the device is provisioned", () => {
    expect(
      isKioskDesktopSnapshot({
        state: "setup",
        lastHeartbeatAt: null,
        softwareVersion: null,
      }),
    ).toBe(true);
  });

  it("rejects unexpected fields so credentials cannot cross the renderer boundary", () => {
    expect(
      isKioskDesktopSnapshot({
        ...validSnapshot,
        secret: "must-not-reach-renderer",
      }),
    ).toBe(false);
  });

  it("rejects invalid states, timestamps, and software versions", () => {
    expect(
      isKioskDesktopSnapshot({ ...validSnapshot, state: "recognized" }),
    ).toBe(false);
    expect(
      isKioskDesktopSnapshot({ ...validSnapshot, lastHeartbeatAt: "yesterday" }),
    ).toBe(false);
    expect(
      isKioskDesktopSnapshot({ ...validSnapshot, softwareVersion: "1.0.0\nsecret" }),
    ).toBe(false);
  });

  it("returns null when the application is running in a normal browser", () => {
    expect(getFaceAttendKioskBridge()).toBeNull();
  });

  it("returns the installed desktop bridge without exposing additional APIs", () => {
    const bridge: FaceAttendKioskBridge = {
      getStatus: vi.fn().mockResolvedValue(validSnapshot),
      enroll: vi.fn().mockResolvedValue({
        state: "pending_activation",
        kioskId: "8e5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10",
        deviceId: "LOBBY-01",
        credentialId: "3f5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10",
      }),
      onStatusChange: vi.fn().mockReturnValue(() => undefined),
    };
    window.faceAttendKiosk = bridge;

    expect(getFaceAttendKioskBridge()).toBe(bridge);
  });
});

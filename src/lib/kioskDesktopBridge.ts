export const KIOSK_DESKTOP_STATES = [
  "setup",
  "pending_activation",
  "starting",
  "authenticated",
  "offline",
  "suspended",
  "maintenance",
  "error",
] as const;

export type KioskDesktopState = (typeof KIOSK_DESKTOP_STATES)[number];

/**
 * Renderer-safe status only. Device credentials, authentication headers,
 * employee data, camera frames, and attendance payloads must never cross IPC.
 */
export interface KioskDesktopSnapshot {
  state: KioskDesktopState;
  lastHeartbeatAt: string | null;
  softwareVersion: string | null;
}

export interface KioskEnrollmentRequest {
  kioskId: string;
  deviceId: string;
  authorization: string;
}

export interface KioskEnrollmentResult {
  state: "pending_activation";
  kioskId: string;
  deviceId: string;
  credentialId: string;
}

export interface FaceAttendKioskBridge {
  getStatus(): Promise<KioskDesktopSnapshot>;
  enroll(request: KioskEnrollmentRequest): Promise<KioskEnrollmentResult>;
  onStatusChange(listener: (snapshot: KioskDesktopSnapshot) => void): () => void;
}

declare global {
  interface Window {
    faceAttendKiosk?: FaceAttendKioskBridge;
  }
}

/**
 * Validate data received across the preload boundary before the renderer uses it.
 * Exact keys are intentional: unexpected fields (including accidental secrets)
 * are rejected rather than silently propagated into React state.
 */
export function isKioskDesktopSnapshot(
  value: unknown,
): value is KioskDesktopSnapshot {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const snapshot = value as Record<string, unknown>;
  const keys = Object.keys(snapshot).sort();
  const expectedKeys = ["lastHeartbeatAt", "softwareVersion", "state"];

  if (
    keys.length !== expectedKeys.length ||
    keys.some((key, index) => key !== expectedKeys[index])
  ) {
    return false;
  }

  if (
    typeof snapshot.state !== "string" ||
    !KIOSK_DESKTOP_STATES.includes(snapshot.state as KioskDesktopState)
  ) {
    return false;
  }

  if (
    snapshot.lastHeartbeatAt !== null &&
    (typeof snapshot.lastHeartbeatAt !== "string" ||
      !Number.isFinite(Date.parse(snapshot.lastHeartbeatAt)))
  ) {
    return false;
  }

  if (
    snapshot.softwareVersion !== null &&
    (typeof snapshot.softwareVersion !== "string" ||
      snapshot.softwareVersion.length > 100 ||
      !/^[A-Za-z0-9.+_-]+$/.test(snapshot.softwareVersion))
  ) {
    return false;
  }

  return true;
}

export function getFaceAttendKioskBridge():
  | FaceAttendKioskBridge
  | null {
  if (typeof window === "undefined") {
    return null;
  }

  return window.faceAttendKiosk ?? null;
}

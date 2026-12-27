import { ApiError } from "./api";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\\/$/, "");
const REQUEST_TIMEOUT_MS = 8_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface KioskRuntimeCredentials {
  deviceId: string;
  credentialId: string;
  secret: string;
}

export interface KioskRuntimeSession {
  kioskId: string;
  deviceId: string;
}

export interface KioskHeartbeat {
  kioskId: string;
  lastSeenAt: string;
  softwareVersion: string | null;
}

function createKioskHeaders(credentials: KioskRuntimeCredentials): Headers {
  if (!credentials.deviceId.trim() || !credentials.credentialId.trim() || !credentials.secret) {
    throw new Error("Kiosk credentials are incomplete. Contact the system administrator.");
  }
  const credentialId = credentials.credentialId.trim();
  if (!UUID_PATTERN.test(credentialId)) {
    throw new Error("Kiosk credential ID must be a valid UUID.");
  }

  return new Headers({
    Accept: "application/json",
    "X-Kiosk-Device-ID": credentials.deviceId.trim(),
    "X-Kiosk-Credential-ID": credentialId,
    "X-Kiosk-Secret": credentials.secret,
    "X-Kiosk-Timestamp": new Date().toISOString(),
    "X-Kiosk-Nonce": crypto.randomUUID(),
  });
}

async function kioskRequest<T>(
  path: string,
  credentials: KioskRuntimeCredentials,
  options: RequestInit = {},
): Promise<T> {
  const headers = createKioskHeaders(credentials);
  if (options.body) headers.set("Content-Type", "application/json");

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      let message = "The kiosk could not be authenticated. Attendance remains unavailable.";
      try {
        const problem = (await response.json()) as { detail?: string; title?: string };
        message = problem.detail ?? problem.title ?? message;
      } catch {
        // Never expose raw server responses.
      }
      throw new ApiError(message, response.status);
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error("Kiosk verification timed out. Attendance remains unavailable.");
    }
    throw new Error("FaceAttend is unreachable. Attendance remains unavailable.");
  }
}

/**
 * Confirms that the supplied one-time-provisioned device credential belongs to
 * an active registered kiosk. Callers must keep credentials in memory only.
 */
export async function verifyKioskSession(
  credentials: KioskRuntimeCredentials,
): Promise<KioskRuntimeSession> {
  const session = await kioskRequest<KioskRuntimeSession>(
    "/api/v1/kiosk/session",
    credentials,
  );
  if (session.deviceId.trim().toUpperCase() !== credentials.deviceId.trim().toUpperCase()) {
    throw new Error("The backend confirmed a different kiosk device. Attendance remains unavailable.");
  }
  return session;
}

/** Records a heartbeat after a successful active-kiosk session verification. */
export function sendKioskHeartbeat(
  credentials: KioskRuntimeCredentials,
  softwareVersion?: string,
): Promise<KioskHeartbeat> {
  return kioskRequest<KioskHeartbeat>("/api/v1/kiosk/heartbeat", credentials, {
    method: "POST",
    body: JSON.stringify(softwareVersion ? { softwareVersion } : {}),
  });
}

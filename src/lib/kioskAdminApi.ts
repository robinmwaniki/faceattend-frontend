import { ApiError } from "./api";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export type KioskStatus = "PENDING" | "ACTIVE" | "SUSPENDED" | "REVOKED";

export interface Kiosk {
  id: string;
  deviceId: string;
  name: string;
  location: string;
  status: KioskStatus;
  stale: boolean;
  lastSeenAt: string | null;
  softwareVersion: string | null;
  registeredAt: string;
  activatedAt: string | null;
  suspendedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KioskPage {
  content: Kiosk[];
  totalElements: number;
  page: number;
  size: number;
  totalPages: number;
}

export interface KioskWrite {
  deviceId: string;
  name: string;
  location: string;
}

export interface KioskCredentialMetadata {
  credentialId: string;
  issuedAt: string;
  revokedAt: string | null;
  active: boolean;
}

export interface KioskEnrollmentAuthorization {
  authorizationId: string;
  kioskId: string;
  authorization: string;
  expiresAt: string;
}

export interface KioskAuthResponse {
  accessToken: string;
  tokenType: string;
  expiresAt: string;
  userId: string;
  username: string;
  roles: string[];
}

async function request<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  try {
    const headers = new Headers(options.headers);
    headers.set("Accept", "application/json");
    headers.set("Authorization", `Bearer ${token}`);
    if (options.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      let message = "The service could not complete the request.";
      try {
        const problem = (await response.json()) as { detail?: string; title?: string };
        message = problem.detail ?? problem.title ?? message;
      } catch {
        // Keep a safe generic message for non-JSON responses.
      }
      throw new ApiError(message, response.status);
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error("The request timed out. Please try again.");
    }
    throw new Error("FaceAttend is currently unreachable. Check the network and try again.");
  }
}

export async function loginKioskAdmin(username: string, password: string): Promise<KioskAuthResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      let message = "Sign-in failed. Check your credentials and try again.";
      try {
        const problem = (await response.json()) as { detail?: string; title?: string };
        message = problem.detail ?? problem.title ?? message;
      } catch {
        // Do not expose raw server responses.
      }
      throw new ApiError(message, response.status);
    }
    return (await response.json()) as KioskAuthResponse;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error("Sign-in timed out. Please try again.");
    }
    throw new Error("FaceAttend is currently unreachable. Check the network and try again.");
  }
}

export function listKiosks(token: string, page: number, status?: KioskStatus): Promise<KioskPage> {
  const params = new URLSearchParams({ page: String(page), size: "25" });
  if (status) params.set("status", status);
  return request<KioskPage>(`/api/v1/kiosks?${params.toString()}`, token);
}

export function saveKiosk(token: string, value: KioskWrite, id?: string): Promise<Kiosk> {
  return request<Kiosk>(id ? `/api/v1/kiosks/${id}` : "/api/v1/kiosks", token, {
    method: id ? "PUT" : "POST",
    body: JSON.stringify(value),
  });
}

export function transitionKiosk(
  token: string,
  id: string,
  action: "activate" | "suspend" | "reactivate" | "revoke",
): Promise<Kiosk> {
  return request<Kiosk>(`/api/v1/kiosks/${id}/${action}`, token, { method: "POST" });
}

export function logoutKioskAdmin(token: string): Promise<void> {
  return request<void>("/api/v1/auth/logout", token, { method: "DELETE" });
}

export { ApiError };

export function listKioskCredentials(
  token: string,
  kioskId: string,
): Promise<KioskCredentialMetadata[]> {
  return request<KioskCredentialMetadata[]>(
    `/api/v1/admin/kiosks/${kioskId}/credentials`,
    token,
  );
}

export function revokeKioskCredential(
  token: string,
  kioskId: string,
  credentialId: string,
): Promise<void> {
  return request<void>(
    `/api/v1/admin/kiosks/${kioskId}/credentials/${credentialId}/revoke`,
    token,
    { method: "POST" },
  );
}


const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ENROLLMENT_AUTHORIZATION_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Creates a short-lived, single-use enrollment authorization; never a kiosk credential. */
export async function createKioskEnrollmentAuthorization(
  token: string,
  kioskId: string,
): Promise<KioskEnrollmentAuthorization> {
  const result = await request<KioskEnrollmentAuthorization>(
    `/api/v1/admin/kiosks/${kioskId}/enrollment-authorizations`,
    token,
    { method: "POST", cache: "no-store", credentials: "omit", redirect: "error" },
  );
  if (
    !UUID_PATTERN.test(result.authorizationId) ||
    result.kioskId !== kioskId ||
    !ENROLLMENT_AUTHORIZATION_PATTERN.test(result.authorization) ||
    !Number.isFinite(Date.parse(result.expiresAt))
  ) {
    throw new Error("The backend returned an invalid enrollment authorization. Do not use it; request a new one.");
  }
  return result;
}

/** Revokes an unused one-time authorization before its expiry. */
export function revokeKioskEnrollmentAuthorization(
  token: string,
  kioskId: string,
  authorizationId: string,
): Promise<void> {
  return request<void>(
    `/api/v1/admin/kiosks/${kioskId}/enrollment-authorizations/${authorizationId}/revoke`,
    token,
    { method: "POST", cache: "no-store", credentials: "omit", redirect: "error" },
  );
}

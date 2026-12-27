import { afterEach, describe, expect, it, vi } from "vitest";
import type { ApiError } from "./api";
import {
  sendKioskHeartbeat,
  verifyKioskSession,
  type KioskRuntimeCredentials,
} from "./kioskRuntimeApi";

const credentials: KioskRuntimeCredentials = {
  deviceId: "LOBBY-01",
  credentialId: "8e5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10",
  secret: "synthetic-secret",
};

const response = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });

describe("authenticated kiosk runtime API", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("confirms the active registered kiosk using fresh timestamp and nonce headers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      response({ kioskId: "kiosk-123", deviceId: "LOBBY-01" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(verifyKioskSession(credentials)).resolves.toEqual({
      kioskId: "kiosk-123",
      deviceId: "LOBBY-01",
    });

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(options.headers);
    expect(url).toBe("/api/v1/kiosk/session");
    expect(options.method).toBeUndefined();
    expect(headers.get("X-Kiosk-Device-ID")).toBe("LOBBY-01");
    expect(headers.get("X-Kiosk-Credential-ID")).toBe(credentials.credentialId);
    expect(headers.get("X-Kiosk-Secret")).toBe("synthetic-secret");
    expect(headers.get("X-Kiosk-Timestamp")).toMatch(/^\\d{4}-\\d{2}-\\d{2}T/);
    expect(headers.get("X-Kiosk-Nonce")).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(headers.has("Authorization")).toBe(false);
  });

  it("rejects a malformed credential ID before making a request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      verifyKioskSession({ ...credentials, credentialId: "credential-123" }),
    ).rejects.toThrow("Kiosk credential ID must be a valid UUID.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails closed when the backend confirms a different device", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      response({ kioskId: "other-kiosk", deviceId: "BACK-OFFICE-02" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(verifyKioskSession(credentials)).rejects.toThrow(
      "The backend confirmed a different kiosk device. Attendance remains unavailable.",
    );
  });

  it("rejects incomplete credentials without making a request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      verifyKioskSession({ ...credentials, secret: "" }),
    ).rejects.toThrow("Kiosk credentials are incomplete.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("surfaces inactive or revoked kiosk authentication as an authorization error", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      response({ detail: "Invalid kiosk authentication" }, 401),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(verifyKioskSession(credentials)).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
    } satisfies Partial<ApiError>);
  });

  it("sends a separate authenticated heartbeat with the software version", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      response({
        kioskId: "kiosk-123",
        lastSeenAt: "2026-12-27T09:00:00Z",
        softwareVersion: "1.2.3",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(sendKioskHeartbeat(credentials, "1.2.3")).resolves.toMatchObject({
      kioskId: "kiosk-123",
      softwareVersion: "1.2.3",
    });

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/kiosk/heartbeat");
    expect(options.method).toBe("POST");
    expect(JSON.parse(String(options.body))).toEqual({ softwareVersion: "1.2.3" });
    expect(new Headers(options.headers).get("X-Kiosk-Nonce")).toBeTruthy();
  });
});

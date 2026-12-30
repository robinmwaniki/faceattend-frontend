import { afterEach, describe, expect, it, vi } from "vitest";
import { createKioskEnrollmentAuthorization, listKiosks, revokeKioskEnrollmentAuthorization, saveKiosk, transitionKiosk } from "./kioskAdminApi";

describe("kiosk administration API client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("requests paginated kiosks with a status filter and bearer token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ content: [], totalElements: 0, page: 0, size: 25, totalPages: 0 }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await listKiosks("test-token", 2, "ACTIVE");

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/kiosks?page=2&size=25&status=ACTIVE");
    expect(new Headers(options.headers).get("Authorization")).toBe("Bearer test-token");
  });

  it("uses POST for registration and PUT for edits", async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ id: "kiosk-id" }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const body = { deviceId: "KIOSK-01", name: "Lobby kiosk", location: "Main lobby" };

    await saveKiosk("test-token", body);
    await saveKiosk("test-token", body, "kiosk-id");

    const registrationCall = fetchMock.mock.calls.at(0);
    const editCall = fetchMock.mock.calls.at(1);
    expect(registrationCall?.[1]?.method).toBe("POST");
    expect(registrationCall?.[0]).toBe("/api/v1/kiosks");
    expect(editCall?.[1]?.method).toBe("PUT");
    expect(editCall?.[0]).toBe("/api/v1/kiosks/kiosk-id");
  });

  it("uses only the explicit backend lifecycle action endpoints", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "kiosk-id", status: "SUSPENDED" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await transitionKiosk("test-token", "kiosk-id", "suspend");
    const transitionCall = fetchMock.mock.calls.at(0);
    expect(transitionCall?.[0]).toBe("/api/v1/kiosks/kiosk-id/suspend");
    expect(transitionCall?.[1]?.method).toBe("POST");
  });

  it("creates a short-lived one-time authorization without requesting a kiosk credential", async () => {
    const authorization = {
      authorizationId: "8e5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10",
      kioskId: "3f5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10",
      authorization: "A".repeat(43),
      expiresAt: "2026-12-30T13:15:00Z",
    };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(authorization), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(createKioskEnrollmentAuthorization("admin-token", authorization.kioskId))
      .resolves.toEqual(authorization);
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/api/v1/admin/kiosks/${authorization.kioskId}/enrollment-authorizations`);
    expect(options.method).toBe("POST");
    expect(options.cache).toBe("no-store");
    expect(options.credentials).toBe("omit");
    expect(options.redirect).toBe("error");
    expect(new Headers(options.headers).get("Authorization")).toBe("Bearer admin-token");
    expect(options.body).toBeUndefined();
  });

  it("rejects malformed or mismatched one-time authorization responses", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      authorizationId: "not-a-uuid",
      kioskId: "different-kiosk",
      authorization: "short",
      expiresAt: "not-a-date",
    }), { status: 201, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(createKioskEnrollmentAuthorization(
      "admin-token",
      "3f5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10",
    )).rejects.toThrow("invalid enrollment authorization");
  });

  it("revokes an unused one-time authorization through the scoped endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await revokeKioskEnrollmentAuthorization(
      "admin-token",
      "3f5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10",
      "8e5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10",
    );
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/admin/kiosks/3f5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10/enrollment-authorizations/8e5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10/revoke");
    expect(options.method).toBe("POST");
    expect(options.cache).toBe("no-store");
  });
});

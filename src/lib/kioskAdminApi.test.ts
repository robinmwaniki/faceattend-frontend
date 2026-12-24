import { afterEach, describe, expect, it, vi } from "vitest";
import { listKiosks, saveKiosk, transitionKiosk } from "./kioskAdminApi";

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
});

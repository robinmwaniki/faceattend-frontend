import { afterEach, describe, expect, it, vi } from "vitest";
import { setEmployeeActive } from "./adminApi";

describe("employee lifecycle API client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uses the backend deactivate endpoint and bearer authorization", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await setEmployeeActive("synthetic-token", "employee-123", false);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/employees/employee-123/deactivate");
    expect(options.method).toBe("POST");
    expect(new Headers(options.headers).get("Authorization")).toBe("Bearer synthetic-token");
  });

  it("uses the backend reactivate endpoint without sending an employment-status update", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await setEmployeeActive("synthetic-token", "employee-123", true);

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/employees/employee-123/reactivate");
    expect(options.method).toBe("POST");
    expect(options.body).toBeUndefined();
  });
});

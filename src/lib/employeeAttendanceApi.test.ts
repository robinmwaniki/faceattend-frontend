import { afterEach, describe, expect, it, vi } from "vitest";
import { listOwnAttendance } from "./employeeAttendanceApi";

describe("employee attendance API client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("requests only the signed-in employee history endpoint with filters", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      content: [], page: 0, size: 25, totalElements: 0, totalPages: 0,
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    await listOwnAttendance("employee-token", {
      fromDate: "2026-12-01", toDate: "2026-12-20", status: "CLOSED", page: 2,
    });

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/v1/me/attendance-sessions?");
    expect(url).toContain("fromDate=2026-12-01");
    expect(url).toContain("toDate=2026-12-20");
    expect(url).toContain("status=CLOSED");
    expect(url).toContain("page=2");
    expect(new Headers(options.headers).get("Authorization")).toBe("Bearer employee-token");
  });

  it("surfaces a forbidden response rather than displaying an empty history", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ detail: "Forbidden" }),
      { status: 403, headers: { "Content-Type": "application/json" } },
    ));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listOwnAttendance("wrong-role-token", {})).rejects.toMatchObject({
      status: 403, message: "Forbidden",
    });
  });
});

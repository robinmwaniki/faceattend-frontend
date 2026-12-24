import { afterEach, describe, expect, it, vi } from "vitest";
import { listAttendanceCorrections, listAttendanceSessions, reviewAttendanceCorrection } from "./attendanceApi";

describe("attendance review API client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("requests attendance sessions with the selected filters and bearer token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      content: [], page: 1, size: 25, totalElements: 0, totalPages: 0,
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    await listAttendanceSessions("hr-token", {
      fromDate: "2026-12-01", toDate: "2026-12-20", status: "CLOSED", employeeReference: "employee-uuid", page: 1,
    });

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/v1/admin/attendance-sessions?");
    expect(url).toContain("fromDate=2026-12-01");
    expect(url).toContain("toDate=2026-12-20");
    expect(url).toContain("status=CLOSED");
    expect(url).toContain("employeeReference=employee-uuid");
    expect(url).toContain("page=1");
    expect(new Headers(options.headers).get("Authorization")).toBe("Bearer hr-token");
  });

  it("loads only pending correction requests by default", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      content: [], page: 0, size: 25, totalElements: 0, totalPages: 0,
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    await listAttendanceCorrections("hr-token");

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("status=PENDING");
  });

  it("posts the review note to the selected approval action", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      correctionId: "correction-1", status: "APPROVED",
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    await reviewAttendanceCorrection("hr-token", "correction-1", "approve", "Verified against supervisor register.");

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/admin/attendance-corrections/correction-1/approve");
    expect(options.method).toBe("POST");
    expect(JSON.parse(String(options.body))).toEqual({ note: "Verified against supervisor register." });
  });

  it("surfaces backend authorization failures instead of treating them as empty results", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ detail: "Forbidden" }),
      { status: 403, headers: { "Content-Type": "application/json" } },
    ));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listAttendanceCorrections("employee-token")).rejects.toMatchObject({
      status: 403,
      message: "Forbidden",
    });
  });
});

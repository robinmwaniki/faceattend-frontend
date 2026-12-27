import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  listEmployees,
  saveDepartment,
  setEmployeeActive,
} from "./adminApi";

describe("employee and department administration API client", () => {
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

  it("creates a department with JSON content and bearer authorization", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({ id: "department-1", code: "ENG", name: "Engineering", active: true }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await saveDepartment("synthetic-token", { code: "ENG", name: "Engineering" });

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/departments");
    expect(options.method).toBe("POST");
    expect(new Headers(options.headers).get("Authorization")).toBe("Bearer synthetic-token");
    expect(new Headers(options.headers).get("Content-Type")).toBe("application/json");
    expect(JSON.parse(String(options.body))).toEqual({ code: "ENG", name: "Engineering" });
  });

  it("preserves backend permission errors as typed API errors", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({ detail: "You do not have permission to list employees." }, { status: 403 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(listEmployees("synthetic-token", 0)).rejects.toMatchObject({
      name: "ApiError",
      message: "You do not have permission to list employees.",
      status: 403,
    });
    await expect(listEmployees("synthetic-token", 0)).rejects.toBeInstanceOf(ApiError);
  });
});

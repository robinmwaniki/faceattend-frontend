import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AttendanceDashboardPortal } from "./AttendanceDashboardPortal";

function response(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const hrAccount = {
  accessToken: "hr-token",
  tokenType: "Bearer",
  expiresAt: "2026-12-27T12:00:00Z",
  userId: "hr-1",
  username: "hr-manager",
  roles: ["HR_MANAGER"],
};

const kioskSummary = {
  totalKiosks: 8,
  pendingKiosks: 1,
  activeKiosks: 4,
  staleActiveKiosks: 2,
  suspendedKiosks: 2,
  revokedKiosks: 1,
  generatedAt: "2026-12-27T10:00:00Z",
};

const analytics = {
  period: "DAILY",
  fromDate: "2026-12-21",
  toDate: "2026-12-27",
  periods: [
    {
      periodStart: "2026-12-27",
      totalSessions: 6,
      closedSessions: 5,
      openSessions: 1,
      lateSessions: 2,
      earlyDepartureSessions: 1,
      workedSeconds: 144000,
      expectedEmployeeDays: 7,
      presentEmployeeDays: 6,
      absentEmployeeDays: 1,
    },
  ],
  departments: [
    {
      periodStart: "2026-12-27",
      departmentReference: "department-1",
      departmentCode: "ENG",
      departmentName: "Engineering",
      totalSessions: 6,
      closedSessions: 5,
      openSessions: 1,
      lateSessions: 2,
      earlyDepartureSessions: 1,
      workedSeconds: 144000,
      expectedEmployeeDays: 7,
      presentEmployeeDays: 6,
      absentEmployeeDays: 1,
    },
  ],
};

function signIn() {
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "hr-manager" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AttendanceDashboardPortal", () => {
  it("denies employee accounts before requesting analytics", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/api/v1/auth/login")) {
        return response({ ...hrAccount, roles: ["EMPLOYEE"] });
      }
      return response({ detail: "Unexpected request." }, 500);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AttendanceDashboardPortal />);
    signIn();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This account does not have permission to view attendance analytics.",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("loads schedule-aware metrics, department aggregates and backend health for HR", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/login")) return response(hrAccount);
      if (url.startsWith("/api/v1/admin/attendance-analytics?")) return response(analytics);
      if (url.endsWith("/api/v1/admin/attendance-dashboard/kiosk-fleet")) return response(kioskSummary);
      if (url.endsWith("/actuator/health")) return response({ status: "UP" });
      return response({ detail: "Unexpected request." }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AttendanceDashboardPortal />);
    signIn();

    expect(await screen.findByText("Engineering")).toBeInTheDocument();
    expect(screen.getByText("Present employee-days")).toBeInTheDocument();
    expect(screen.getByText("Absent employee-days")).toBeInTheDocument();
    expect(screen.getByText("BACKEND SERVICE")).toBeInTheDocument();
    expect(screen.getByText("UP")).toBeInTheDocument();
    expect(screen.getByText("4 active · 2 stale")).toBeInTheDocument();
    expect(screen.getByText(/Device-level details remain restricted to Super Admin/)).toBeInTheDocument();
    expect(screen.getAllByText("7").length).toBeGreaterThan(0);
    expect(screen.getAllByText("6").length).toBeGreaterThan(0);
    expect(screen.getAllByText("1").length).toBeGreaterThan(0);
    expect(screen.getByText(/Only active employees with an effective shift assignment/)).toBeInTheDocument();
  });

  it("reloads analytics when the grouping period changes", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/login")) return response(hrAccount);
      if (url.startsWith("/api/v1/admin/attendance-analytics?")) {
        return response({ ...analytics, period: url.includes("period=WEEKLY") ? "WEEKLY" : "DAILY" });
      }
      if (url.endsWith("/api/v1/admin/attendance-dashboard/kiosk-fleet")) return response(kioskSummary);
      if (url.endsWith("/actuator/health")) return response({ status: "UP" });
      return response({ detail: "Unexpected request." }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AttendanceDashboardPortal />);
    signIn();
    await screen.findByText("Engineering");

    fireEvent.change(screen.getByLabelText("Group by"), { target: { value: "WEEKLY" } });

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("period=WEEKLY"),
        expect.any(Object),
      );
    });
  });
});

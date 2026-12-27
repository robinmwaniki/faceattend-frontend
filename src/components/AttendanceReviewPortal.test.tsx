import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AttendanceReviewPortal } from "./AttendanceReviewPortal";

function response(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const hrAccount = {
  accessToken: "hr-token",
  tokenType: "Bearer",
  expiresIn: 900,
  username: "hr-manager",
  roles: ["HR_MANAGER"],
};

const sessionPage = {
  content: [{
    sessionId: "session-1",
    employeeReference: "employee-1",
    employeeNumber: "EMP-001",
    firstName: "Alice",
    lastName: "Employee",
    originalCheckInAt: "2026-12-27T05:00:00Z",
    originalCheckOutAt: null,
    effectiveStartedAt: "2026-12-27T05:00:00Z",
    effectiveEndedAt: null,
    workDate: "2026-12-27",
    scheduleStatus: "SCHEDULED",
    shiftScheduleCode: "DAY",
    lateMinutes: 0,
    earlyDepartureMinutes: 0,
    checkInCorrected: false,
    checkOutCorrected: false,
    status: "OPEN",
    workedSeconds: null,
  }],
  page: 0,
  size: 25,
  totalElements: 1,
  totalPages: 1,
};

const pendingCorrection = {
  correctionId: "correction-1",
  sessionId: "session-1",
  employeeReference: "employee-1",
  field: "CHECK_IN",
  beforeValue: "2026-12-27T05:00:00Z",
  requestedValue: "2026-12-27T04:45:00Z",
  reason: "Supervisor register discrepancy",
  status: "PENDING",
  requestedByUserReference: "requester-1",
  reviewedByUserReference: null,
  createdAt: "2026-12-27T09:00:00Z",
  reviewedAt: null,
  reviewNote: null,
  correlationId: "trace-001",
};

const approvedCorrection = {
  ...pendingCorrection,
  status: "APPROVED",
  reviewedByUserReference: "reviewer-1",
  reviewedAt: "2026-12-27T10:00:00Z",
  reviewNote: "Verified against the signed supervisor register.",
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

describe("AttendanceReviewPortal", () => {
  it("denies employee accounts before requesting HR attendance data", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/api/v1/auth/login")) {
        return response({ ...hrAccount, roles: ["EMPLOYEE"] });
      }
      return response({ detail: "Unexpected request." }, 500);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AttendanceReviewPortal />);
    signIn();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This account does not have permission to review attendance.",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("loads authorized attendance records and formats UTC instants in Africa/Nairobi", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/login")) return response(hrAccount);
      if (url.startsWith("/api/v1/admin/attendance-sessions?")) return response(sessionPage);
      return response({ content: [], page: 0, size: 25, totalElements: 0, totalPages: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AttendanceReviewPortal />);
    signIn();

    expect(await screen.findByText("Alice Employee")).toBeInTheDocument();
    expect(screen.getByText(/27 Dec 2026/)).toBeInTheDocument();
    expect(screen.getByText(/8:00/)).toBeInTheDocument();
    expect(screen.getByText("DAY")).toBeInTheDocument();
  });

  it("shows audit references and approves a pending correction with a confirmed review note", async () => {
    const postUrls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === "POST") postUrls.push(url);
      if (url.endsWith("/api/v1/auth/login")) return response(hrAccount);
      if (url.startsWith("/api/v1/admin/attendance-sessions?")) return response(sessionPage);
      if (url.includes("status=PENDING")) {
        return response({ content: [pendingCorrection], page: 0, size: 25, totalElements: 1, totalPages: 1 });
      }
      if (url.includes("status=APPROVED")) {
        return response({ content: [approvedCorrection], page: 0, size: 25, totalElements: 1, totalPages: 1 });
      }
      if (url.endsWith("/api/v1/admin/attendance-corrections/correction-1/approve")) {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({
          note: "Verified against the signed supervisor register.",
        });
        return response({ ...approvedCorrection });
      }
      return response({ content: [], page: 0, size: 25, totalElements: 0, totalPages: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const confirmMock = vi.fn().mockReturnValue(true);
    vi.stubGlobal("confirm", confirmMock);

    render(<AttendanceReviewPortal />);
    signIn();
    await screen.findByText("Alice Employee");

    fireEvent.click(screen.getByRole("button", { name: "Correction requests" }));
    expect(await screen.findByText("Supervisor register discrepancy")).toBeInTheDocument();
    expect(screen.getByText("trace-001")).toBeInTheDocument();
    expect(screen.getByText("requester-1")).toBeInTheDocument();
    expect(screen.getByText("Original value")).toBeInTheDocument();
    expect(screen.getByText("Requested value")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Review note (optional)"), {
      target: { value: "Verified against the signed supervisor register." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));

    expect(confirmMock).toHaveBeenCalledWith(
      "Confirm approve of this attendance correction? This decision will be audited.",
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Correction approved.");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/admin/attendance-corrections/correction-1/approve",
      expect.objectContaining({ method: "POST" }),
    );

    fireEvent.change(screen.getByLabelText("Request status"), { target: { value: "APPROVED" } });
    expect(await screen.findByText("reviewer-1")).toBeInTheDocument();
    expect(screen.getByText("Verified against the signed supervisor register.")).toBeInTheDocument();
  });

  it("filters correction requests on the current page and honors a cancelled rejection confirmation", async () => {
    const second = { ...pendingCorrection, correctionId: "correction-2", employeeReference: "employee-2", reason: "Other reason" };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === "POST") throw new Error("Cancelled decision must not send a request.");
      if (url.endsWith("/api/v1/auth/login")) return response(hrAccount);
      if (url.startsWith("/api/v1/admin/attendance-sessions?")) return response(sessionPage);
      if (url.includes("status=PENDING")) {
        return response({ content: [pendingCorrection, second], page: 0, size: 25, totalElements: 2, totalPages: 1 });
      }
      return response({ content: [], page: 0, size: 25, totalElements: 0, totalPages: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const confirmMock = vi.fn().mockReturnValue(false);
    vi.stubGlobal("confirm", confirmMock);

    render(<AttendanceReviewPortal />);
    signIn();
    await screen.findByText("Alice Employee");
    fireEvent.click(screen.getByRole("button", { name: "Correction requests" }));
    await screen.findByText("Supervisor register discrepancy");

    fireEvent.change(screen.getByLabelText("Search current page"), { target: { value: "employee-2" } });
    expect(screen.getByText("Other reason")).toBeInTheDocument();
    expect(screen.queryByText("Supervisor register discrepancy")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search current page"), { target: { value: "employee-1" } });
    expect(screen.getByText("Supervisor register discrepancy")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(confirmMock).toHaveBeenCalledTimes(1);
    expect(postUrls).toEqual([]);
  });

  it("allows retry after a transient attendance-list failure", async () => {
    let shouldFail = true;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/login")) return response(hrAccount);
      if (url.startsWith("/api/v1/admin/attendance-sessions?")) {
        if (shouldFail) {
          shouldFail = false;
          return response({ detail: "Attendance service temporarily unavailable." }, 503);
        }
        return response(sessionPage);
      }
      return response({ content: [], page: 0, size: 25, totalElements: 0, totalPages: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AttendanceReviewPortal />);
    signIn();

    expect(await screen.findByRole("alert")).toHaveTextContent("Attendance service temporarily unavailable.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Alice Employee")).toBeInTheDocument();
  });
});

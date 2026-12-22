import { ApiError } from "./api";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export interface AttendanceSession {
  sessionId: string;
  employeeReference: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  originalCheckInAt: string | null;
  originalCheckOutAt: string | null;
  effectiveStartedAt: string | null;
  effectiveEndedAt: string | null;
  workDate: string;
  scheduleStatus: string | null;
  shiftScheduleCode: string | null;
  lateMinutes: number | null;
  earlyDepartureMinutes: number | null;
  checkInCorrected: boolean;
  checkOutCorrected: boolean;
  status: "OPEN" | "CLOSED";
  workedSeconds: number | null;
}

export interface AttendanceSessionPage {
  content: AttendanceSession[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface AttendanceCorrection {
  correctionId: string;
  sessionId: string;
  employeeReference: string;
  field: "CHECK_IN" | "CHECK_OUT";
  beforeValue: string;
  requestedValue: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  requestedByUserReference: string;
  reviewedByUserReference: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  correlationId: string;
}

export interface AttendanceCorrectionPage {
  content: AttendanceCorrection[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

async function request<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });
    if (!response.ok) {
      let message = "The service could not complete the request.";
      try {
        const problem = (await response.json()) as { detail?: string; title?: string };
        message = problem.detail ?? problem.title ?? message;
      } catch {
        // Keep a generic message for non-JSON errors.
      }
      throw new ApiError(message, response.status);
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("The request timed out. Please try again.");
    }
    throw new Error("FaceAttend is currently unreachable. Check the network and try again.");
  } finally {
    window.clearTimeout(timeout);
  }
}

export function listAttendanceSessions(
  token: string,
  filters: { fromDate?: string; toDate?: string; status?: string; employeeReference?: string; page?: number },
): Promise<AttendanceSessionPage> {
  const params = new URLSearchParams({ page: String(filters.page ?? 0), size: "25" });
  if (filters.fromDate) params.set("fromDate", filters.fromDate);
  if (filters.toDate) params.set("toDate", filters.toDate);
  if (filters.status) params.set("status", filters.status);
  if (filters.employeeReference) params.set("employeeReference", filters.employeeReference);
  return request(`/api/v1/admin/attendance-sessions?${params.toString()}`, token);
}

export function listAttendanceCorrections(
  token: string,
  status = "PENDING",
  page = 0,
): Promise<AttendanceCorrectionPage> {
  const params = new URLSearchParams({ page: String(page), size: "25" });
  if (status) params.set("status", status);
  return request(`/api/v1/admin/attendance-corrections?${params.toString()}`, token);
}

export function reviewAttendanceCorrection(
  token: string,
  correctionId: string,
  decision: "approve" | "reject",
  note: string,
): Promise<AttendanceCorrection> {
  return request(
    `/api/v1/admin/attendance-corrections/${encodeURIComponent(correctionId)}/${decision}`,
    token,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: note.trim() || null }),
    },
  );
}

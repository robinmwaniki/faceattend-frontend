import { ApiError } from "./api";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export type AttendanceAnalyticsPeriod = "DAILY" | "WEEKLY" | "MONTHLY";

export interface AttendanceAnalyticsPeriodAggregate {
  periodStart: string;
  totalSessions: number;
  closedSessions: number;
  openSessions: number;
  lateSessions: number;
  earlyDepartureSessions: number;
  workedSeconds: number;
  expectedEmployeeDays: number;
  presentEmployeeDays: number;
  absentEmployeeDays: number;
}

export interface AttendanceAnalyticsDepartmentAggregate
  extends AttendanceAnalyticsPeriodAggregate {
  departmentReference: string | null;
  departmentCode: string | null;
  departmentName: string;
}

export interface AttendanceAnalyticsResponse {
  period: AttendanceAnalyticsPeriod;
  fromDate: string;
  toDate: string;
  periods: AttendanceAnalyticsPeriodAggregate[];
  departments: AttendanceAnalyticsDepartmentAggregate[];
}

export interface BackendHealthResponse {
  status: string;
}

async function request<T>(path: string, token?: string): Promise<T> {
  try {
    const headers = new Headers({ Accept: "application/json" });
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers,
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      let message = "The service could not complete the request.";
      try {
        const problem = (await response.json()) as { detail?: string; title?: string };
        message = problem.detail ?? problem.title ?? message;
      } catch {
        // Keep a safe generic message for non-JSON errors.
      }
      throw new ApiError(message, response.status);
    }
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error("The request timed out. Please try again.");
    }
    throw new Error("FaceAttend is currently unreachable. Check the network and try again.");
  }
}

export function getAttendanceAnalytics(
  token: string,
  fromDate: string,
  toDate: string,
  period: AttendanceAnalyticsPeriod,
): Promise<AttendanceAnalyticsResponse> {
  const params = new URLSearchParams({ fromDate, toDate, period });
  return request(`/api/v1/admin/attendance-analytics?${params.toString()}`, token);
}

export function getBackendHealth(): Promise<BackendHealthResponse> {
  return request<BackendHealthResponse>("/actuator/health");
}


export interface KioskFleetSummary {
  totalKiosks: number;
  pendingKiosks: number;
  activeKiosks: number;
  staleActiveKiosks: number;
  suspendedKiosks: number;
  revokedKiosks: number;
  generatedAt: string;
}

export function getKioskFleetSummary(token: string): Promise<KioskFleetSummary> {
  return request("/api/v1/admin/attendance-dashboard/kiosk-fleet", token);
}

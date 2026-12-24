import { ApiError } from "./api";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export interface OwnAttendanceSession {
  sessionId: string;
  workDate: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  scheduleStatus: string | null;
  shiftScheduleCode: string | null;
  lateMinutes: number | null;
  earlyDepartureMinutes: number | null;
  checkInCorrected: boolean;
  checkOutCorrected: boolean;
  status: "OPEN" | "CLOSED";
  workedSeconds: number | null;
}

export interface OwnAttendancePage {
  content: OwnAttendanceSession[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export async function listOwnAttendance(
  token: string,
  filters: { fromDate?: string; toDate?: string; status?: string; page?: number },
): Promise<OwnAttendancePage> {
  const params = new URLSearchParams({ page: String(filters.page ?? 0), size: "25" });
  if (filters.fromDate) params.set("fromDate", filters.fromDate);
  if (filters.toDate) params.set("toDate", filters.toDate);
  if (filters.status) params.set("status", filters.status);

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/me/attendance-sessions?${params}`, {
      signal: controller.signal,
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      let message = "Unable to load your attendance history.";
      try {
        const problem = (await response.json()) as { detail?: string; title?: string };
        message = problem.detail ?? problem.title ?? message;
      } catch { /* Use the safe default message. */ }
      throw new ApiError(message, response.status);
    }
    return (await response.json()) as OwnAttendancePage;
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

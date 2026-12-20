import { ApiError } from "./api";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  expiresAt: string;
  userId: string;
  username: string;
  roles: string[];
}

export interface Department {
  id: string;
  code: string;
  name: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Employee {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  workEmail: string | null;
  phone: string | null;
  departmentId: string;
  departmentName: string;
  userAccountId: string | null;
  hireDate: string;
  active: boolean;
  employmentStatus: "ACTIVE" | "ON_LEAVE" | "SUSPENDED" | "INACTIVE" | "TERMINATED";
  deactivatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Page<T> {
  content: T[];
  totalElements: number;
  page: number;
  size: number;
  totalPages: number;
}

export interface DepartmentWrite {
  code: string;
  name: string;
}

export interface EmployeeWrite {
  employeeNumber: string;
  firstName: string;
  lastName: string;
  workEmail: string | null;
  phone: string | null;
  departmentId: string;
  userAccountId: string | null;
  hireDate: string;
}

async function request<T>(
  path: string,
  token: string,
  options: RequestInit = {},
): Promise<T> {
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
        // Keep a safe generic message for non-JSON responses.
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

function jsonBody(value: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  };
}

export async function login(username: string, password: string): Promise<AuthResponse> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) {
    let message = "Sign-in failed. Check your credentials and try again.";
    try {
      const problem = (await response.json()) as { detail?: string; title?: string };
      message = problem.detail ?? problem.title ?? message;
    } catch {
      // Do not expose raw server responses.
    }
    throw new ApiError(message, response.status);
  }
  return (await response.json()) as AuthResponse;
}

export function logout(token: string): Promise<void> {
  return request<void>("/api/v1/auth/logout", token, { method: "DELETE" });
}

export function listDepartments(token: string, page: number): Promise<Page<Department>> {
  return request<Page<Department>>(`/api/v1/departments?page=${page}&size=25`, token);
}

export function saveDepartment(
  token: string,
  value: DepartmentWrite,
  id?: string,
): Promise<Department> {
  return request<Department>(id ? `/api/v1/departments/${id}` : "/api/v1/departments", token, {
    ...jsonBody(value),
    method: id ? "PUT" : "POST",
  });
}

export function setDepartmentActive(token: string, id: string, active: boolean): Promise<void> {
  return request(`/api/v1/departments/${id}/${active ? "reactivate" : "deactivate"}`, token, {
    method: "POST",
  });
}

export function listEmployees(
  token: string,
  page: number,
  departmentId?: string,
): Promise<Page<Employee>> {
  const params = new URLSearchParams({ page: String(page), size: "25" });
  if (departmentId) params.set("departmentId", departmentId);
  return request<Page<Employee>>(`/api/v1/employees?${params.toString()}`, token);
}

export function saveEmployee(
  token: string,
  value: EmployeeWrite,
  id?: string,
): Promise<Employee> {
  return request<Employee>(id ? `/api/v1/employees/${id}` : "/api/v1/employees", token, {
    ...jsonBody(value),
    method: id ? "PUT" : "POST",
  });
}

export function setEmployeeStatus(
  token: string,
  id: string,
  status: Employee["employmentStatus"],
): Promise<Employee> {
  return request<Employee>(`/api/v1/employees/${id}/status`, token, {
    ...jsonBody({ status, reason: "Updated by an authorized HR administrator" }),
    method: "PUT",
  });
}

export { ApiError };

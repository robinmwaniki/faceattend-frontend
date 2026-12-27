import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminPortal } from "./AdminPortal";

const department = {
  id: "department-1",
  code: "ENG",
  name: "Engineering",
  active: true,
  createdAt: "2026-12-01T08:00:00Z",
  updatedAt: "2026-12-01T08:00:00Z",
};

const employee = {
  id: "employee-1",
  employeeNumber: "EMP-001",
  firstName: "Robin",
  lastName: "Mwaniki",
  workEmail: "robin@example.test",
  phone: null,
  departmentId: department.id,
  departmentName: department.name,
  userAccountId: null,
  hireDate: "2026-12-01",
  active: true,
  employmentStatus: "ACTIVE" as const,
  deactivatedAt: null,
  createdAt: "2026-12-01T08:00:00Z",
  updatedAt: "2026-12-01T08:00:00Z",
};

function page<T>(content: T[]) {
  return { content, totalElements: content.length, page: 0, size: 25, totalPages: 1 };
}

function authorizedLogin() {
  return new Response(
    JSON.stringify({
      accessToken: "synthetic-test-token",
      tokenType: "Bearer",
      expiresAt: "2026-12-20T18:00:00Z",
      userId: "00000000-0000-0000-0000-000000000001",
      username: "hr-manager",
      roles: ["HR_MANAGER"],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

describe("HR administration access and employee workflows", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("requires an authenticated HR or Super Admin account", () => {
    render(<AdminPortal />);
    expect(screen.getByRole("heading", { name: "Sign in to FaceAttend" })).toBeInTheDocument();
    expect(screen.getByLabelText("Username")).toBeRequired();
    expect(screen.getByLabelText("Password")).toBeRequired();
  });

  it("rejects a valid login that does not include an HR administration role", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          accessToken: "synthetic-test-token",
          tokenType: "Bearer",
          expiresAt: "2026-12-20T18:00:00Z",
          userId: "00000000-0000-0000-0000-000000000001",
          username: "employee",
          roles: ["EMPLOYEE"],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminPortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "employee" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This account does not have permission to access HR administration.",
    );
    expect(screen.queryByRole("heading", { name: "HR administration" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("allows an HR manager to load records and create an employee through the API", async () => {
    let employees = [employee];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url = String(input);
        if (url.endsWith("/api/v1/auth/login")) return authorizedLogin();
        if (url.startsWith("/api/v1/departments?")) {
          return Response.json(page([department]));
        }
        if (url.startsWith("/api/v1/employees?")) {
          return Response.json(page(employees));
        }
        if (url === "/api/v1/employees" && init?.method === "POST") {
          const body = JSON.parse(String(init.body)) as {
            employeeNumber: string;
            firstName: string;
            lastName: string;
            departmentId: string;
            hireDate: string;
          };
          employees = [
            ...employees,
            {
              ...employee,
              id: "employee-2",
              employeeNumber: body.employeeNumber,
              firstName: body.firstName,
              lastName: body.lastName,
              departmentId: body.departmentId,
              hireDate: body.hireDate,
            },
          ];
          return Response.json(employees[1], { status: 201 });
        }
        return Response.json({ detail: "Unexpected test request." }, { status: 500 });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminPortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "hr-manager" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "HR administration" })).toBeInTheDocument();
    expect(await screen.findByText("Robin Mwaniki")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add employee" }));
    fireEvent.change(screen.getByLabelText("Employee number"), { target: { value: "EMP-002" } });
    fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Amina" } });
    fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Otieno" } });
    fireEvent.change(screen.getAllByLabelText("Department", { selector: "select" })[1]!, {
      target: { value: department.id },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save employee" }));

    expect(await screen.findByText("Amina Otieno")).toBeInTheDocument();
    expect(await screen.findByRole("status")).toHaveTextContent("Employee created.");
    await waitFor(() => {
      const createCall = fetchMock.mock.calls.find(
        ([url, options]) => String(url) === "/api/v1/employees" && options?.method === "POST",
      );
      expect(createCall).toBeDefined();
      expect(new Headers(createCall?.[1]?.headers).get("Authorization")).toBe(
        "Bearer synthetic-test-token",
      );
      expect(JSON.parse(String(createCall?.[1]?.body))).toMatchObject({
        employeeNumber: "EMP-002",
        firstName: "Amina",
        lastName: "Otieno",
        departmentId: department.id,
      });
    });
  });
});

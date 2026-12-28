import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminPortal } from "./AdminPortal";
import type { Employee } from "../lib/adminApi";

const department = {
  id: "department-1",
  code: "ENG",
  name: "Engineering",
  active: true,
  createdAt: "2026-12-01T08:00:00Z",
  updatedAt: "2026-12-01T08:00:00Z",
};

const employee: Employee = {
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
  employmentStatus: "ACTIVE",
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

  it("updates, deactivates and reactivates an employee through the HR API", async () => {
    let employees = [employee];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url = String(input);
        if (url.endsWith("/api/v1/auth/login")) return authorizedLogin();
        if (url.startsWith("/api/v1/departments?")) return Response.json(page([department]));
        if (url.startsWith("/api/v1/employees?")) return Response.json(page(employees));
        if (url === "/api/v1/employees/employee-1" && init?.method === "PUT") {
          const body = JSON.parse(String(init.body)) as { firstName: string };
          employees = [{ ...employees[0]!, firstName: body.firstName }];
          return Response.json(employees[0]);
        }
        if (url.endsWith("/api/v1/employees/employee-1/deactivate")) {
          employees = [{ ...employees[0]!, active: false, employmentStatus: "INACTIVE" }];
          return new Response(null, { status: 204 });
        }
        if (url.endsWith("/api/v1/employees/employee-1/reactivate")) {
          employees = [{ ...employees[0]!, active: true, employmentStatus: "ACTIVE" }];
          return new Response(null, { status: 204 });
        }
        return Response.json({ detail: "Unexpected test request." }, { status: 500 });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminPortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "hr-manager" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Robin Mwaniki")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Robert" } });
    fireEvent.click(screen.getByRole("button", { name: "Save employee" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Employee updated.");
    expect(await screen.findByText("Robert Mwaniki")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Employee deactivated.");
    fireEvent.click(await screen.findByRole("button", { name: "Reactivate" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Employee reactivated.");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/employees/employee-1",
      expect.objectContaining({ method: "PUT" }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/employees/employee-1/deactivate",
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/employees/employee-1/reactivate",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("creates, edits, deactivates and reactivates departments", async () => {
    let departments = [department];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url = String(input);
        if (url.endsWith("/api/v1/auth/login")) return authorizedLogin();
        if (url.startsWith("/api/v1/departments?")) return Response.json(page(departments));
        if (url.startsWith("/api/v1/employees?")) return Response.json(page([employee]));
        if (url === "/api/v1/departments" && init?.method === "POST") {
          const body = JSON.parse(String(init.body)) as { code: string; name: string };
          departments = [
            ...departments,
            { ...department, id: "department-2", code: body.code, name: body.name },
          ];
          return Response.json(departments[1]!, { status: 201 });
        }
        if (url === "/api/v1/departments/department-2" && init?.method === "PUT") {
          const body = JSON.parse(String(init.body)) as { code: string; name: string };
          departments = departments.map((item) =>
            item.id === "department-2" ? { ...item, ...body } : item,
          );
          return Response.json(departments[1]!);
        }
        if (url.endsWith("/api/v1/departments/department-2/deactivate")) {
          departments = departments.map((item) =>
            item.id === "department-2" ? { ...item, active: false } : item,
          );
          return new Response(null, { status: 204 });
        }
        if (url.endsWith("/api/v1/departments/department-2/reactivate")) {
          departments = departments.map((item) =>
            item.id === "department-2" ? { ...item, active: true } : item,
          );
          return new Response(null, { status: 204 });
        }
        return Response.json({ detail: "Unexpected test request." }, { status: 500 });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminPortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "hr-manager" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByRole("heading", { name: "HR administration" });

    fireEvent.click(screen.getByRole("button", { name: "Departments" }));
    fireEvent.click(screen.getByRole("button", { name: "Add department" }));
    fireEvent.change(screen.getByLabelText("Department code"), { target: { value: "FIN" } });
    fireEvent.change(screen.getByLabelText("Department name"), { target: { value: "Finance" } });
    fireEvent.click(screen.getByRole("button", { name: "Save department" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Department created.");
    expect(await screen.findByText("Finance")).toBeInTheDocument();

    const financeRow = screen.getByText("Finance").closest("tr");
    expect(financeRow).not.toBeNull();
    fireEvent.click(within(financeRow as HTMLElement).getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Department name"), {
      target: { value: "Finance and Operations" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save department" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Department updated.");
    expect(await screen.findByText("Finance and Operations")).toBeInTheDocument();

    const updatedFinanceRow = screen.getByText("Finance and Operations").closest("tr");
    expect(updatedFinanceRow).not.toBeNull();
    fireEvent.click(within(updatedFinanceRow as HTMLElement).getByRole("button", { name: "Deactivate" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Department deactivated.");
    const inactiveFinanceRow = screen.getByText("Finance and Operations").closest("tr");
    expect(inactiveFinanceRow).not.toBeNull();
    fireEvent.click(within(inactiveFinanceRow as HTMLElement).getByRole("button", { name: "Reactivate" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Department reactivated.");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/departments",
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/departments/department-2",
      expect.objectContaining({ method: "PUT" }),
    );
  });

  it("filters the current employee page and navigates server-side pagination", async () => {
    const secondEmployee: Employee = {
      ...employee,
      id: "employee-2",
      employeeNumber: "EMP-002",
      firstName: "Amina",
      lastName: "Otieno",
    };
    const thirdEmployee: Employee = {
      ...employee,
      id: "employee-3",
      employeeNumber: "EMP-003",
      firstName: "John",
      lastName: "Kamau",
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL): Promise<Response> => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/login")) return authorizedLogin();
      if (url.startsWith("/api/v1/departments?")) return Response.json(page([department]));
      if (url.startsWith("/api/v1/employees?")) {
        const requestedPage = new URL(url, "http://localhost").searchParams.get("page");
        return Response.json({
          content: requestedPage === "1" ? [thirdEmployee] : [employee, secondEmployee],
          totalElements: 3,
          page: Number(requestedPage ?? "0"),
          size: 25,
          totalPages: 2,
        });
      }
      return Response.json({ detail: "Unexpected test request." }, { status: 500 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminPortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "hr-manager" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Robin Mwaniki")).toBeInTheDocument();
    expect(screen.getByText("Amina Otieno")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search this page"), { target: { value: "Amina" } });
    expect(screen.getByText("Amina Otieno")).toBeInTheDocument();
    expect(screen.queryByText("Robin Mwaniki")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search this page"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("John Kamau")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2 · 3 records")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/employees?page=1&size=25",
      expect.objectContaining({ headers: expect.any(Headers) }),
    );
  });

  it("offers a retry when loading HR records fails temporarily", async () => {
    let shouldFail = true;
    const fetchMock = vi.fn(async (input: RequestInfo | URL): Promise<Response> => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/login")) return authorizedLogin();
      if (url.startsWith("/api/v1/departments?")) return Response.json(page([department]));
      if (url.startsWith("/api/v1/employees?")) {
        if (shouldFail) {
          shouldFail = false;
          return Response.json({ detail: "Database temporarily unavailable" }, { status: 503 });
        }
        return Response.json(page([employee]));
      }
      return Response.json({ detail: "Unexpected test request." }, { status: 500 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminPortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "hr-manager" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Database temporarily unavailable");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Robin Mwaniki")).toBeInTheDocument();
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

    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T22:30:00.000Z"));
    fireEvent.click(screen.getByRole("button", { name: "Add employee" }));
    expect(screen.getByLabelText("Hire date")).toHaveValue("2026-12-27");
    vi.useRealTimers();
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
  it("exposes employee and department table headers as column headers", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL): Promise<Response> => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/login")) return authorizedLogin();
      if (url.startsWith("/api/v1/departments?")) return Response.json(page([department]));
      if (url.startsWith("/api/v1/employees?")) return Response.json(page([employee]));
      return Response.json({ detail: "Unexpected test request." }, { status: 500 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminPortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "hr-manager" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await screen.findByText("Robin Mwaniki");
    const employeeHeaders = screen.getAllByRole("columnheader");
    expect(employeeHeaders.map((header) => header.getAttribute("scope"))).toEqual(
      ["col", "col", "col", "col", "col"],
    );

    fireEvent.click(screen.getByRole("button", { name: "Departments" }));
    await screen.findByRole("heading", { name: "Departments" });
    const departmentHeaders = screen.getAllByRole("columnheader");
    expect(departmentHeaders.map((header) => header.getAttribute("scope"))).toEqual(
      ["col", "col", "col", "col"],
    );
  });

});

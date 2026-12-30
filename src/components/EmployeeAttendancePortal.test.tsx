import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EmployeeAttendancePortal } from "./EmployeeAttendancePortal";

const { loginMock, logoutMock, listOwnAttendanceMock } = vi.hoisted(() => ({
  loginMock: vi.fn(),
  logoutMock: vi.fn(),
  listOwnAttendanceMock: vi.fn(),
}));

vi.mock("../lib/adminApi", () => ({
  login: loginMock,
  logout: logoutMock,
}));

vi.mock("../lib/employeeAttendanceApi", () => ({
  listOwnAttendance: listOwnAttendanceMock,
}));

describe("employee attendance portal", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listOwnAttendanceMock.mockResolvedValue({
      content: [],
      page: 0,
      size: 25,
      totalElements: 0,
      totalPages: 0,
    });
  });

  it("requires employee role and rejects an HR-only account", async () => {
    loginMock.mockResolvedValue({
      accessToken: "synthetic-token",
      username: "hr-user",
      roles: ["HR_MANAGER"],
    });

    render(<EmployeeAttendancePortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "hr-user" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "synthetic-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This portal is available to employee accounts only.",
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows an accessible empty state for an employee with no attendance sessions", async () => {
    loginMock.mockResolvedValue({
      accessToken: "synthetic-token",
      username: "employee-user",
      roles: ["EMPLOYEE"],
    });

    render(<EmployeeAttendancePortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "employee-user" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "synthetic-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Your attendance history" })).toBeInTheDocument();
    expect(await screen.findByRole("table", { name: "Your attendance sessions" })).toBeInTheDocument();
    const scrollRegion = screen.getByRole("region", { name: "Scrollable attendance sessions table" });
    expect(scrollRegion).toHaveAttribute("tabindex", "0");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "No attendance sessions found for this period.",
    );
    expect(listOwnAttendanceMock).toHaveBeenCalledWith("synthetic-token", {
      fromDate: undefined,
      toDate: undefined,
      status: undefined,
      page: 0,
    });
  });

  it("shows a retryable error when the attendance request fails", async () => {
    loginMock.mockResolvedValue({
      accessToken: "synthetic-token",
      username: "employee-user",
      roles: ["EMPLOYEE"],
    });
    listOwnAttendanceMock.mockRejectedValue(new Error("Network unavailable"));

    render(<EmployeeAttendancePortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "employee-user" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "synthetic-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Network unavailable");
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
  });
});

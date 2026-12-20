import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminPortal } from "./AdminPortal";

describe("HR administration access", () => {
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

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("This account does not have permission to access HR administration.");
    expect(screen.queryByRole("heading", { name: "HR administration" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });
});

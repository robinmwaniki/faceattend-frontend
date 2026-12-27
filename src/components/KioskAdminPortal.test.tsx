import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { KioskAdminPortal } from "./KioskAdminPortal";

const kiosk = {
  id: "kiosk-001", deviceId: "LOBBY-01", name: "Main lobby", location: "Reception",
  status: "ACTIVE", stale: false, lastSeenAt: "2026-12-22T07:00:00Z",
  softwareVersion: "1.2.0", registeredAt: "2026-12-20T07:00:00Z",
  activatedAt: "2026-12-20T08:00:00Z", suspendedAt: null, revokedAt: null,
  createdAt: "2026-12-20T07:00:00Z", updatedAt: "2026-12-22T07:00:00Z",
};
const response = (value: unknown) => new Response(JSON.stringify(value), {
  status: 200, headers: { "Content-Type": "application/json" },
});
const admin = {
  accessToken: "synthetic-token", tokenType: "Bearer", expiresAt: "2026-12-22T09:00:00Z",
  userId: "admin-001", username: "super-admin", roles: ["SUPER_ADMIN"],
};

describe("kiosk fleet administration", () => {
  beforeEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it("issues, lists, rotates and revokes credentials while showing each secret only once", async () => {
    let credentials: Array<{
      credentialId: string;
      issuedAt: string;
      revokedAt: string | null;
      active: boolean;
    }> = [];
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/login")) return response(admin);
      if (url.endsWith("/api/v1/kiosks?page=0&size=25")) {
        return response({ content: [kiosk], totalElements: 1, page: 0, size: 25, totalPages: 1 });
      }
      if (url === "/api/v1/admin/kiosks/kiosk-001/credentials" && !init?.method) {
        return response(credentials);
      }
      if (url === "/api/v1/admin/kiosks/kiosk-001/credentials" && init?.method === "POST") {
        credentials = [{
          credentialId: "credential-001",
          issuedAt: "2026-12-27T07:00:00Z",
          revokedAt: null,
          active: true,
        }];
        return response({
          credentialId: "credential-001",
          secret: "first-secret-once",
          issuedAt: "2026-12-27T07:00:00Z",
        });
      }
      if (url.endsWith("/credentials/credential-001/rotate")) {
        credentials = [
          { credentialId: "credential-002", issuedAt: "2026-12-27T08:00:00Z", revokedAt: null, active: true },
          { credentialId: "credential-001", issuedAt: "2026-12-27T07:00:00Z", revokedAt: "2026-12-27T08:00:00Z", active: false },
        ];
        return response({
          credentialId: "credential-002",
          secret: "rotated-secret-once",
          issuedAt: "2026-12-27T08:00:00Z",
        });
      }
      if (url.endsWith("/credentials/credential-002/revoke")) {
        credentials = credentials.map((item) =>
          item.credentialId === "credential-002"
            ? { ...item, active: false, revokedAt: "2026-12-27T09:00:00Z" }
            : item,
        );
        return new Response(null, { status: 204 });
      }
      return response({ detail: "Unexpected test request." });
    });
    vi.stubGlobal("fetch", fetchMock);
    const confirmMock = vi.fn().mockReturnValue(true);
    vi.stubGlobal("confirm", confirmMock);

    render(<KioskAdminPortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "super-admin" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Main lobby")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Manage credentials for Main lobby" }));
    expect(await screen.findByRole("heading", { name: "Credentials for Main lobby" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Issue credential" }));
    expect(await screen.findByText("first-secret-once")).toBeInTheDocument();
    expect(screen.getByText("Copy this secret now.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hide secret" }));
    expect(screen.queryByText("first-secret-once")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "Manage credentials for Main lobby" }));
    expect(await screen.findByRole("heading", { name: "Credentials for Main lobby" })).toBeInTheDocument();
    expect(screen.queryByText("first-secret-once")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Rotate" }));
    expect(await screen.findByText("rotated-secret-once")).toBeInTheDocument();
    expect(screen.queryByText("first-secret-once")).not.toBeInTheDocument();
    expect(screen.getByText("credential-001")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Revoke credential" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Credential revoked.");
    expect(screen.queryByText("rotated-secret-once")).not.toBeInTheDocument();

    expect(confirmMock).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/admin/kiosks/kiosk-001/credentials/credential-001/rotate",
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/admin/kiosks/kiosk-001/credentials/credential-002/revoke",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("rejects authenticated users without the Super Admin role", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ ...admin, roles: ["HR_MANAGER"] }));
    vi.stubGlobal("fetch", fetchMock);
    render(<KioskAdminPortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "hr-user" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This account does not have permission to manage kiosks.",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });

  it("loads the fleet and suspends a kiosk after explicit confirmation", async () => {
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/login")) return response(admin);
      if (url.endsWith("/api/v1/kiosks/kiosk-001/suspend")) {
        return response({ ...kiosk, status: "SUSPENDED" });
      }
      return response({ content: [kiosk], totalElements: 1, page: 0, size: 25, totalPages: 1 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const confirmMock = vi.fn().mockReturnValue(true);
    vi.stubGlobal("confirm", confirmMock);
    render(<KioskAdminPortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "super-admin" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Main lobby")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Suspend" }));
    await waitFor(() => expect(confirmMock).toHaveBeenCalledWith(
      "Suspend Main lobby? It will no longer be able to authenticate.",
    ));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/kiosks/kiosk-001/suspend",
      expect.objectContaining({ method: "POST" }),
    ));
    expect(await screen.findByRole("status")).toHaveTextContent("Kiosk suspended.");
  });

  it("does not call the backend when the administrator cancels a lifecycle action", async () => {
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/api/v1/auth/login")) return response(admin);
      return response({ content: [kiosk], totalElements: 1, page: 0, size: 25, totalPages: 1 });
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("confirm", vi.fn().mockReturnValue(false));
    render(<KioskAdminPortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "super-admin" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Main lobby")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Suspend" }));
    await waitFor(() => expect(window.confirm).toHaveBeenCalled());
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/suspend"))).toBe(false);
  });
});

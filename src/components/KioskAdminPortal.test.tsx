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

  it("lists and revokes credential metadata without issuing or displaying browser secrets", async () => {
    let credentials: Array<{ credentialId: string; issuedAt: string; revokedAt: string | null; active: boolean }> = [{
      credentialId: "credential-001",
      issuedAt: "2026-12-27T07:00:00Z",
      revokedAt: null,
      active: true,
    }];
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/login")) return response(admin);
      if (url.endsWith("/api/v1/kiosks?page=0&size=25")) {
        return response({ content: [kiosk], totalElements: 1, page: 0, size: 25, totalPages: 1 });
      }
      if (url === "/api/v1/admin/kiosks/kiosk-001/credentials" && !init?.method) {
        return response(credentials);
      }
      if (url.endsWith("/credentials/credential-001/revoke")) {
        credentials = [{ credentialId: "credential-001", issuedAt: "2026-12-27T07:00:00Z", active: false, revokedAt: "2026-12-27T09:00:00Z" }];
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
    expect(screen.getByText(/Browser-based credential issuance and rotation are disabled/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Issue credential" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rotate" })).not.toBeInTheDocument();
    expect(screen.getByText("credential-001")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Revoke credential" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Credential revoked.");
    expect(confirmMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/admin/kiosks/kiosk-001/credentials/credential-001/revoke",
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetchMock.mock.calls.some(([url, options]) =>
      String(url).endsWith("/credentials") && (options as RequestInit | undefined)?.method === "POST",
    )).toBe(false);
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/rotate"))).toBe(false);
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
  it("exposes kiosk fleet table headers as column headers", async () => {
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/api/v1/auth/login")) return response(admin);
      return response({ content: [kiosk], totalElements: 1, page: 0, size: 25, totalPages: 1 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<KioskAdminPortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "super-admin" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await screen.findByText("Main lobby");
    expect(screen.getAllByRole("columnheader").map((header) => header.getAttribute("scope"))).toEqual(
      ["col", "col", "col", "col", "col", "col"],
    );
  });


  it("issues and revokes a short-lived enrollment authorization for a pending kiosk", async () => {
    const authorization = {
      authorizationId: "8e5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10",
      kioskId: "3f5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10",
      authorization: "A".repeat(43),
      expiresAt: "2026-12-30T13:15:00Z",
    };
    const pendingKiosk = { ...kiosk, id: authorization.kioskId, status: "PENDING" };
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/login")) return response(admin);
      if (url.includes("/enrollment-authorizations/") && url.endsWith("/revoke")) {
        return new Response(null, { status: 204 });
      }
      if (url.endsWith("/enrollment-authorizations")) {
        return response(authorization);
      }
      return response({ content: [pendingKiosk], totalElements: 1, page: 0, size: 25, totalPages: 1 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const confirmMock = vi.fn().mockReturnValue(true);
    vi.stubGlobal("confirm", confirmMock);

    render(<KioskAdminPortal />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "super-admin" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Main lobby")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Create enrollment code" }));
    expect(await screen.findByRole("heading", { name: "One-time enrollment code" })).toBeInTheDocument();
    expect(screen.getByText(authorization.authorization)).toBeInTheDocument();
    expect(screen.getByText(/not the kiosk credential/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/v1/admin/kiosks/${authorization.kioskId}/enrollment-authorizations`,
      expect.objectContaining({ method: "POST", cache: "no-store" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Revoke code" }));
    await waitFor(() => expect(confirmMock).toHaveBeenCalledWith(
      "Revoke this unused enrollment authorization? The kiosk operator will need a new code.",
    ));
    await waitFor(() => expect(screen.queryByText(authorization.authorization)).not.toBeInTheDocument());
    expect(screen.getByRole("status")).toHaveTextContent("Enrollment authorization revoked.");
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/v1/admin/kiosks/${authorization.kioskId}/enrollment-authorizations/${authorization.authorizationId}/revoke`,
      expect.objectContaining({ method: "POST", cache: "no-store" }),
    );
  });

});
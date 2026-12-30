import { useEffect, useState, type FormEvent } from "react";
import {
  ApiError,
  type Kiosk,
  type KioskAuthResponse,
  type KioskStatus,
  type KioskWrite,
  type KioskCredentialMetadata,
  type KioskEnrollmentAuthorization,
  listKiosks,
  listKioskCredentials,
  createKioskEnrollmentAuthorization,
  revokeKioskEnrollmentAuthorization,
  revokeKioskCredential,
  loginKioskAdmin,
  logoutKioskAdmin,
  saveKiosk,
  transitionKiosk,
} from "../lib/kioskAdminApi";

const allowedRoles = ["SUPER_ADMIN"];
const emptyDraft: KioskWrite = { deviceId: "", name: "", location: "" };

function formatDate(value: string | null): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Nairobi",
  }).format(date);
}

export function KioskAdminPortal() {
  const [session, setSession] = useState<KioskAuthResponse | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [kiosks, setKiosks] = useState<Kiosk[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<KioskStatus | "">("");
  const [draft, setDraft] = useState<KioskWrite>(emptyDraft);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [credentialKioskId, setCredentialKioskId] = useState<string | null>(null);
  const [credentialRows, setCredentialRows] = useState<KioskCredentialMetadata[]>([]);
  const [enrollmentAuthorization, setEnrollmentAuthorization] = useState<(KioskEnrollmentAuthorization & { kioskName: string; deviceId: string }) | null>(null);

  const authorized = Boolean(session?.roles.some((role) => allowedRoles.includes(role)));

  async function refresh(token = session?.accessToken) {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      const result = await listKiosks(token, page, status || undefined);
      setKiosks(result.content);
      setTotalElements(result.totalElements);
      setTotalPages(result.totalPages);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setSession(null);
        setKiosks([]);
        closeCredentials();
        setEnrollmentAuthorization(null);
        setError("Your session has expired. Sign in again.");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to load kiosks.");
      }
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (session && authorized) void refresh(session.accessToken);
    // Refresh when the authenticated identity or server-side list filters change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.accessToken, authorized, page, status]);

  async function reloadCredentialRows(kioskId: string, token = session?.accessToken) {
    if (!token) return;
    const result = await listKioskCredentials(token, kioskId);
    setCredentialRows(result);
  }

  async function openCredentials(kiosk: Kiosk) {
    if (!session) return;
    setCredentialKioskId(kiosk.id);
    setCredentialRows([]);
    setBusy(true);
    setError("");
    try {
      await reloadCredentialRows(kiosk.id, session.accessToken);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setSession(null);
        closeCredentials();
        setError("Your session has expired. Sign in again.");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to load kiosk credentials.");
      }
    } finally {
      setBusy(false);
    }
  }

  function closeCredentials() {
    setCredentialKioskId(null);
    setCredentialRows([]);
  }

  async function revokeCredential(kiosk: Kiosk, credential: KioskCredentialMetadata) {
    if (!session || !window.confirm(
      `Revoke this credential for ${kiosk.name}? The kiosk will no longer authenticate with it.`,
    )) return;
    setBusy(true);
    setError("");
    try {
      await revokeKioskCredential(session.accessToken, kiosk.id, credential.credentialId);
      await reloadCredentialRows(kiosk.id, session.accessToken);
      setNotice("Credential revoked.");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setSession(null);
        closeCredentials();
        setError("Your session has expired. Sign in again.");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to revoke kiosk credential.");
      }
    } finally {
      setBusy(false);
    }
  }


  async function issueEnrollmentAuthorization(kiosk: Kiosk) {
    if (!session || kiosk.status !== "PENDING") return;
    if (enrollmentAuthorization) {
      setError("Revoke or complete the currently displayed enrollment authorization before creating another code.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const issued = await createKioskEnrollmentAuthorization(session.accessToken, kiosk.id);
      setEnrollmentAuthorization({ ...issued, kioskName: kiosk.name, deviceId: kiosk.deviceId });
      setNotice("A five-minute one-time enrollment authorization was created. It is shown only in this session.");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setSession(null);
        setEnrollmentAuthorization(null);
        setError("Your session has expired. Sign in again.");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to create enrollment authorization.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function revokeEnrollmentCode() {
    if (!session || !enrollmentAuthorization) return;
    if (!window.confirm(
      "Revoke this unused enrollment authorization? The kiosk operator will need a new code.",
    )) return;
    setBusy(true);
    setError("");
    try {
      await revokeKioskEnrollmentAuthorization(
        session.accessToken,
        enrollmentAuthorization.kioskId,
        enrollmentAuthorization.authorizationId,
      );
      setEnrollmentAuthorization(null);
      setNotice("Enrollment authorization revoked.");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setSession(null);
        setEnrollmentAuthorization(null);
        setError("Your session has expired. Sign in again.");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to revoke enrollment authorization.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const next = await loginKioskAdmin(username.trim(), password);
      if (!next.roles.some((role) => allowedRoles.includes(role))) {
        setPassword("");
        setError("This account does not have permission to manage kiosks.");
        return;
      }
      setSession(next);
      setPassword("");
      setPage(0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    if (session && enrollmentAuthorization) {
      try {
        await revokeKioskEnrollmentAuthorization(
          session.accessToken,
          enrollmentAuthorization.kioskId,
          enrollmentAuthorization.authorizationId,
        );
      } catch {
        // The authorization remains short-lived and expires server-side.
      }
    }
    if (session) {
      try {
        await logoutKioskAdmin(session.accessToken);
      } catch {
        // Clear local credentials even when the service cannot be reached.
      }
    }
    setSession(null);
    setKiosks([]);
    closeCredentials();
    setEnrollmentAuthorization(null);
    setNotice("");
    setError("");
  }

  function beginCreate() {
    setDraft(emptyDraft);
    setEditingId(undefined);
    setFormOpen(true);
    setError("");
  }

  function beginEdit(kiosk: Kiosk) {
    if (kiosk.status === "REVOKED") return;
    setDraft({ deviceId: kiosk.deviceId, name: kiosk.name, location: kiosk.location });
    setEditingId(kiosk.id);
    setFormOpen(true);
    setError("");
  }

  async function submitKiosk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      await saveKiosk(
        session.accessToken,
        {
          deviceId: draft.deviceId.trim().toUpperCase(),
          name: draft.name.trim(),
          location: draft.location.trim(),
        },
        editingId,
      );
      setFormOpen(false);
      setDraft(emptyDraft);
      setEditingId(undefined);
      setNotice(editingId ? "Kiosk details updated." : "Kiosk registered and awaiting activation.");
      await refresh(session.accessToken);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save kiosk.");
    } finally {
      setBusy(false);
    }
  }

  async function runTransition(kiosk: Kiosk, action: "activate" | "suspend" | "reactivate" | "revoke") {
    if (!session) return;
    const confirmation = action === "revoke"
      ? `Revoke ${kiosk.name}? Its active credentials will also be revoked. This cannot be undone.`
      : action === "suspend"
        ? `Suspend ${kiosk.name}? It will no longer be able to authenticate.`
        : action === "activate"
          ? `Activate ${kiosk.name}?`
          : `Reactivate ${kiosk.name}?`;
    if (!window.confirm(confirmation)) return;
    setBusy(true);
    setError("");
    try {
      await transitionKiosk(session.accessToken, kiosk.id, action);
      const resultLabel = { activate: "activated", suspend: "suspended", reactivate: "reactivated", revoke: "revoked" }[action];
      setNotice(`Kiosk ${resultLabel}.`);
      await refresh(session.accessToken);
      if (action === "revoke") closeCredentials();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update kiosk status.");
    } finally {
      setBusy(false);
    }
  }

  if (!session) {
    return (
      <main className="admin-shell admin-login-shell">
        <header className="admin-topbar">
          <a className="brand" href="/" aria-label="FaceAttend kiosk home">
            <span className="brand-mark" aria-hidden="true">F</span>
            <span>FaceAttend</span>
          </a>
          <span className="admin-topbar-label">KIOSK MANAGEMENT</span>
        </header>
        <section className="admin-login-card" aria-labelledby="kiosk-login-title">
          <p className="admin-eyebrow">SECURE ADMINISTRATOR ACCESS</p>
          <h1 id="kiosk-login-title">Manage kiosks</h1>
          <p>Sign in with an authorized Super Admin account.</p>
          {error && <div className="admin-alert" role="alert">{error}</div>}
          <form onSubmit={handleLogin} className="admin-form">
            <label>
              Username
              <input autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} />
            </label>
            <label>
              Password
              <input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            <button type="submit" disabled={busy || !username.trim() || !password}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
          <p className="admin-login-footnote">Access is enforced by the backend. The access token stays in memory only.</p>
        </section>
      </main>
    );
  }

  if (!authorized) {
    return (
      <main className="admin-shell">
        <div className="admin-card">
          <h1>Access denied</h1>
          <p>This account cannot manage kiosks.</p>
          <button type="button" onClick={() => void handleLogout()}>Sign out</button>
        </div>
      </main>
    );
  }

  return (
    <main className="admin-shell">
      <header className="admin-topbar">
        <a className="brand" href="/" aria-label="FaceAttend kiosk home">
          <span className="brand-mark" aria-hidden="true">F</span>
          <span>FaceAttend</span>
        </a>
        <div className="admin-user">
          <span><strong>{session.username}</strong><small>Kiosk administration</small></span>
          <button type="button" className="admin-button admin-button--secondary" onClick={() => void handleLogout()}>Sign out</button>
        </div>
      </header>

      <section className="admin-heading">
        <p className="admin-eyebrow">DEVICE SECURITY</p>
        <h1>Kiosk fleet</h1>
        <p>Register devices, manage their lifecycle and monitor their latest heartbeat.</p>
      </section>

      {error && <div className="admin-alert" role="alert">{error}</div>}
      {notice && <div className="admin-notice" role="status">{notice}</div>}

      <section className="admin-card" aria-labelledby="kiosk-list-title">
        <div className="admin-card-heading">
          <div>
            <h2 id="kiosk-list-title">Registered kiosks</h2>
            <p>{totalElements} device{totalElements === 1 ? "" : "s"} in the fleet</p>
          </div>
          <div className="admin-actions">
            <button type="button" className="admin-button admin-button--secondary" onClick={() => void refresh()} disabled={busy}>Refresh</button>
            <button type="button" className="admin-button" onClick={beginCreate} disabled={busy}>Register kiosk</button>
          </div>
        </div>

        <div className="admin-filters">
          <label>
            Filter by status
            <select value={status} onChange={(event) => { setStatus(event.target.value as KioskStatus | ""); setPage(0); closeCredentials(); }}>
              <option value="">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="REVOKED">Revoked</option>
            </select>
          </label>
        </div>

        {formOpen && (
          <form className="admin-record-form" onSubmit={(event) => void submitKiosk(event)}>
            <h3>{editingId ? "Edit kiosk" : "Register a kiosk"}</h3>
            <div className="admin-form-grid">
              <label>Device identifier<input required maxLength={100} value={draft.deviceId} onChange={(event) => setDraft({ ...draft, deviceId: event.target.value })} /></label>
              <label>Kiosk name<input required maxLength={150} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
              <label>Location<input required maxLength={150} value={draft.location} onChange={(event) => setDraft({ ...draft, location: event.target.value })} /></label>
            </div>
            <div className="admin-form-actions">
              <button type="submit" className="admin-button" disabled={busy || !draft.deviceId.trim() || !draft.name.trim() || !draft.location.trim()}>{busy ? "Saving…" : "Save kiosk"}</button>
              <button type="button" className="admin-button admin-button--secondary" onClick={() => setFormOpen(false)} disabled={busy}>Cancel</button>
            </div>
          </form>
        )}

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th scope="col">Device</th><th scope="col">Location</th><th scope="col">Status</th><th scope="col">Last seen</th><th scope="col">Software</th><th scope="col">Actions</th></tr></thead>
            <tbody>
              {kiosks.map((kiosk) => (
                <tr key={kiosk.id}>
                  <td><strong>{kiosk.name}</strong><small>{kiosk.deviceId}</small></td>
                  <td>{kiosk.location}</td>
                  <td><span className={`status-pill status-pill--${kiosk.status.toLowerCase()}`}>{kiosk.status}</span><small>{kiosk.stale ? "Heartbeat stale" : "Recently seen"}</small></td>
                  <td>{formatDate(kiosk.lastSeenAt)}</td>
                  <td>{kiosk.softwareVersion ?? "—"}</td>
                  <td className="admin-actions">
                    {kiosk.status !== "REVOKED" && <button type="button" className="admin-button admin-button--small admin-button--secondary" onClick={() => beginEdit(kiosk)} disabled={busy}>Edit</button>}
                    {kiosk.status === "PENDING" && <><button type="button" className="admin-button admin-button--small admin-button--secondary" onClick={() => void issueEnrollmentAuthorization(kiosk)} disabled={busy}>Create enrollment code</button><button type="button" className="admin-button admin-button--small" onClick={() => void runTransition(kiosk, "activate")} disabled={busy}>Activate</button></>}
                    {kiosk.status === "ACTIVE" && <button type="button" className="admin-button admin-button--small admin-button--secondary" onClick={() => void runTransition(kiosk, "suspend")} disabled={busy}>Suspend</button>}
                    {kiosk.status === "SUSPENDED" && <button type="button" className="admin-button admin-button--small" onClick={() => void runTransition(kiosk, "reactivate")} disabled={busy}>Reactivate</button>}
                    <button type="button" className="admin-button admin-button--small admin-button--secondary" onClick={() => void openCredentials(kiosk)} disabled={busy} aria-label={`Manage credentials for ${kiosk.name}`}>Credentials</button>
                    {kiosk.status !== "REVOKED" && <button type="button" className="admin-button admin-button--small admin-button--danger" onClick={() => void runTransition(kiosk, "revoke")} disabled={busy}>Revoke</button>}
                  </td>
                </tr>
              ))}
              {!busy && kiosks.length === 0 && <tr><td colSpan={6} className="admin-empty">No kiosks match this filter.</td></tr>}
              {busy && kiosks.length === 0 && <tr><td colSpan={6} className="admin-empty">Loading kiosk records…</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="admin-pagination">
          <span>Page {page + 1} of {Math.max(totalPages, 1)}</span>
          <div>
            <button type="button" className="admin-button admin-button--secondary" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={busy || page === 0}>Previous</button>
            <button type="button" className="admin-button admin-button--secondary" onClick={() => setPage((current) => current + 1)} disabled={busy || page + 1 >= totalPages}>Next</button>
          </div>
        </div>
      </section>

      {credentialKioskId && (
        <section className="admin-card" aria-labelledby="credential-manager-title">
          <div className="admin-card-heading">
            <div>
              <h2 id="credential-manager-title">
                Credentials for {kiosks.find((item) => item.id === credentialKioskId)?.name ?? "kiosk"}
              </h2>
              <p>Credential values are never issued or displayed in the browser administration portal.</p>
            </div>
            <button type="button" className="admin-button admin-button--secondary" onClick={closeCredentials} disabled={busy}>Close</button>
          </div>

          <div className="admin-alert" role="note">
            Browser-based credential issuance and rotation are disabled. Do not paste kiosk secrets into this portal.
            Provisioning must be completed by the signed Windows desktop flow, where the Electron main process owns the credential.
          </div>

          <div className="admin-table-wrap">
            <table className="admin-table" aria-label="Kiosk credential history">
              <thead><tr><th scope="col">Credential ID</th><th scope="col">Issued</th><th scope="col">Status</th><th scope="col">Revoked</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                {credentialRows.map((credential) => {
                  const selectedKiosk = kiosks.find((item) => item.id === credentialKioskId);
                  return (
                    <tr key={credential.credentialId}>
                      <td><code>{credential.credentialId}</code></td>
                      <td>{formatDate(credential.issuedAt)}</td>
                      <td>{credential.active ? "Active" : "Revoked"}</td>
                      <td>{formatDate(credential.revokedAt)}</td>
                      <td className="admin-actions">
                        {credential.active && selectedKiosk && (
                          <button type="button" className="admin-button admin-button--small admin-button--danger" onClick={() => void revokeCredential(selectedKiosk, credential)} disabled={busy}>Revoke credential</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!busy && credentialRows.length === 0 && <tr><td colSpan={5} className="admin-empty">No credentials have been issued for this kiosk.</td></tr>}
                {busy && credentialRows.length === 0 && <tr><td colSpan={5} className="admin-empty">Loading credential metadata…</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {enrollmentAuthorization && (
        <section className="admin-card" aria-labelledby="enrollment-code-title">
          <div className="admin-card-heading">
            <div>
              <h2 id="enrollment-code-title">One-time enrollment code</h2>
              <p>{enrollmentAuthorization.kioskName} · {enrollmentAuthorization.deviceId}</p>
              <p>Kiosk ID: <code>{enrollmentAuthorization.kioskId}</code></p>
            </div>
            <button type="button" className="admin-button admin-button--danger" onClick={() => void revokeEnrollmentCode()} disabled={busy}>Revoke code</button>
          </div>
          <div className="admin-alert" role="note">
            This is a short-lived, single-use enrollment authorization, not the kiosk credential. Transfer it only to the operator at this assigned device. It expires {formatDate(enrollmentAuthorization.expiresAt)}. Closing or refreshing this page loses the displayed value; create a new authorization if needed.
            <p><strong>One-time authorization</strong></p>
            <code>{enrollmentAuthorization.authorization}</code>
          </div>
          <p>On the Windows kiosk, enter the kiosk ID, device identifier and this authorization in the FaceAttend desktop setup screen. The desktop main process redeems it and stores the long-lived credential in protected Windows storage.</p>
        </section>
      )}
      <footer className="admin-footer">FaceAttend · Kiosk lifecycle and credential actions are recorded by the backend.</footer>
    </main>
  );
}

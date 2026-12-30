import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../lib/api";
import { login, logout, type AuthResponse } from "../lib/adminApi";
import { listOwnAttendance, type OwnAttendanceSession } from "../lib/employeeAttendanceApi";

function localTime(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-KE", {
    timeZone: "Africa/Nairobi", dateStyle: "medium", timeStyle: "short",
  }).format(new Date(value));
}

function duration(seconds: number | null): string {
  if (seconds === null) return "In progress";
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

export function EmployeeAttendancePortal() {
  const [session, setSession] = useState<AuthResponse | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [records, setRecords] = useState<OwnAttendanceSession[]>([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      const result = await listOwnAttendance(session.accessToken, {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        status: status || undefined,
        page,
      });
      setRecords(result.content);
      setTotal(result.totalElements);
      setPages(result.totalPages);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setSession(null);
        setError("Your session has expired. Sign in again.");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to load attendance history.");
      }
    } finally {
      setBusy(false);
    }
  }, [session, fromDate, toDate, status, page]);

  useEffect(() => {
    if (session) void refresh();
  }, [session, refresh]);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await login(username.trim(), password);
      if (!result.roles.includes("EMPLOYEE")) {
        setError("This portal is available to employee accounts only.");
        setPassword("");
        return;
      }
      setSession(result);
      setPassword("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed.");
      setPassword("");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (session) {
      try { await logout(session.accessToken); } catch { /* Clear local state even if logout fails. */ }
    }
    setSession(null);
    setRecords([]);
  }

  if (!session) {
    return (
      <main className="admin-shell admin-login-shell">
        <header className="admin-topbar"><a className="brand" href="/">FaceAttend</a><span className="admin-topbar-label">EMPLOYEE PORTAL</span></header>
        <section className="admin-login-card" aria-labelledby="employee-attendance-title">
          <p className="admin-eyebrow">PERSONAL ATTENDANCE</p>
          <h1 id="employee-attendance-title">Your attendance</h1>
          <p>Sign in with your employee account to view your own attendance history.</p>
          {error && <div className="admin-alert" role="alert">{error}</div>}
          <form className="admin-form" onSubmit={(event) => void signIn(event)}>
            <label>Username<input autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} /></label>
            <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            <button type="submit" disabled={busy || !username.trim() || !password}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="admin-shell">
      <header className="admin-topbar"><a className="brand" href="/">FaceAttend</a><div className="admin-user"><span>{session.username}</span><button className="button-secondary" onClick={() => void signOut()}>Sign out</button></div></header>
      <section className="admin-heading"><p className="admin-eyebrow">EMPLOYEE SELF-SERVICE</p><h1>Your attendance history</h1><p>These records come from the company attendance register. Times are shown in Africa/Nairobi.</p></section>
      {error && <div className="admin-alert" role="alert">{error}<button className="button-secondary" onClick={() => void refresh()} disabled={busy}>Retry</button></div>}
      <section className="admin-card" aria-busy={busy}>
        <div className="admin-card-heading"><div><p className="admin-eyebrow">PERSONAL RECORDS</p><h2>Attendance sessions</h2></div><button className="button-secondary" onClick={() => void refresh()} disabled={busy}>Refresh</button></div>
        <div className="admin-filters attendance-filters">
          <label>From date<input type="date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setPage(0); }} /></label>
          <label>To date<input type="date" min={fromDate || undefined} value={toDate} onChange={(event) => { setToDate(event.target.value); setPage(0); }} /></label>
          <label>Status<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(0); }}><option value="">All statuses</option><option value="OPEN">Open</option><option value="CLOSED">Closed</option></select></label>
        </div>
        <div className="admin-table-wrap" role="region" aria-label="Scrollable attendance sessions table" tabIndex={0}>
          <table className="admin-table attendance-table" aria-label="Your attendance sessions">
            <thead><tr><th scope="col">Work date</th><th scope="col">Check-in</th><th scope="col">Check-out</th><th scope="col">Duration</th><th scope="col">Schedule</th><th scope="col">Attendance notes</th></tr></thead>
            <tbody>
              {records.map((record) => <tr key={record.sessionId}>
                <td>{record.workDate}</td><td>{localTime(record.checkInAt)}</td><td>{localTime(record.checkOutAt)}</td><td>{duration(record.workedSeconds)}</td>
                <td>{record.shiftScheduleCode ?? record.scheduleStatus ?? "—"}</td>
                <td>{record.checkInCorrected || record.checkOutCorrected ? "A time correction was approved" : "—"}{record.lateMinutes ? ` · ${record.lateMinutes}m late` : ""}{record.earlyDepartureMinutes ? ` · ${record.earlyDepartureMinutes}m early` : ""}</td>
              </tr>)}
              {!records.length && <tr><td colSpan={6} className="admin-empty" role="status" aria-live="polite">{busy ? "Loading your attendance…" : "No attendance sessions found for this period."}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="admin-pagination"><span>{total} records · Page {pages ? page + 1 : 0} of {pages}</span><div><button className="button-secondary" disabled={busy || page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</button><button className="button-secondary" disabled={busy || page + 1 >= pages} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>
      </section>
      <footer className="admin-footer">FaceAttend · Your attendance information is visible only to your linked employee account.</footer>
    </main>
  );
}

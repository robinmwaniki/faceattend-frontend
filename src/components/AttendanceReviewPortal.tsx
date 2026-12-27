import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../lib/api";
import { login, logout, type AuthResponse } from "../lib/adminApi";
import {
  listAttendanceCorrections,
  listAttendanceSessions,
  reviewAttendanceCorrection,
  type AttendanceCorrection,
  type AttendanceSession,
} from "../lib/attendanceApi";

type View = "sessions" | "corrections";

function nairobiDateTime(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-KE", {
    timeZone: "Africa/Nairobi",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatDuration(seconds: number | null): string {
  if (seconds === null) return "In progress";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours}h ${minutes}m`;
}

export function AttendanceReviewPortal() {
  const [session, setSession] = useState<AuthResponse | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [view, setView] = useState<View>("sessions");
  const [records, setRecords] = useState<AttendanceSession[]>([]);
  const [corrections, setCorrections] = useState<AttendanceCorrection[]>([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [recordStatus, setRecordStatus] = useState("");
  const [employeeReference, setEmployeeReference] = useState("");
  const [correctionStatus, setCorrectionStatus] = useState("PENDING");
  const [correctionSearch, setCorrectionSearch] = useState("");
  const [page, setPage] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const authorized = Boolean(session?.roles.some((role) => role === "SUPER_ADMIN" || role === "HR_MANAGER"));
  const filteredCorrections = corrections.filter((item) =>
    [item.correctionId, item.sessionId, item.employeeReference, item.reason, item.requestedByUserReference]
      .some((value) => value.toLowerCase().includes(correctionSearch.trim().toLowerCase())),
  );

  const refresh = useCallback(async () => {
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      if (view === "sessions") {
        const result = await listAttendanceSessions(session.accessToken, {
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          status: recordStatus || undefined,
          employeeReference: employeeReference.trim() || undefined,
          page,
        });
        setRecords(result.content);
        setTotalElements(result.totalElements);
        setTotalPages(result.totalPages);
      } else {
        const result = await listAttendanceCorrections(session.accessToken, correctionStatus, page);
        setCorrections(result.content);
        setTotalElements(result.totalElements);
        setTotalPages(result.totalPages);
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setSession(null);
        setRecords([]);
        setCorrections([]);
        setReviewNotes({});
        setError("Your session has expired. Sign in again.");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to load attendance records.");
      }
    } finally {
      setBusy(false);
    }
  }, [session, view, fromDate, toDate, recordStatus, employeeReference, correctionStatus, page]);

  useEffect(() => {
    if (session && authorized) void refresh();
  }, [session, authorized, refresh]);

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const next = await login(username.trim(), password);
      if (!next.roles.some((role) => role === "SUPER_ADMIN" || role === "HR_MANAGER")) {
        setError("This account does not have permission to review attendance.");
        setPassword("");
        return;
      }
      setSession(next);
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
      try { await logout(session.accessToken); } catch { /* Clear the local session regardless. */ }
    }
    setSession(null);
    setRecords([]);
    setCorrections([]);
    setReviewNotes({});
    setCorrectionSearch("");
  }

  async function decide(item: AttendanceCorrection, decision: "approve" | "reject") {
    if (!session || item.status !== "PENDING") return;
    const action = decision === "approve" ? "approve" : "reject";
    if (!window.confirm(`Confirm ${action} of this attendance correction? This decision will be audited.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await reviewAttendanceCorrection(session.accessToken, item.correctionId, decision, reviewNotes[item.correctionId] ?? "");
      setNotice(`Correction ${decision === "approve" ? "approved" : "rejected"}.`);
      await refresh();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setSession(null);
        setRecords([]);
        setCorrections([]);
        setReviewNotes({});
        setError("Your session has expired. Sign in again.");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to review correction.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (!session) {
    return (
      <main className="admin-shell admin-login-shell">
        <header className="admin-topbar"><a className="brand" href="/">FaceAttend</a><span className="admin-topbar-label">ATTENDANCE REVIEW</span></header>
        <section className="admin-login-card" aria-labelledby="attendance-login-title">
          <p className="admin-eyebrow">AUTHORIZED HR ACCESS</p>
          <h1 id="attendance-login-title">Attendance review</h1>
          <p>Sign in with an HR Manager or Super Admin account.</p>
          {error && <div className="admin-alert" role="alert">{error}{session && <button type="button" className="button-secondary" onClick={() => void refresh()} disabled={busy}>Retry</button>}</div>}
          <form className="admin-form" onSubmit={(event) => void handleLogin(event)}>
            <label>Username<input autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} /></label>
            <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            <button type="submit" disabled={busy || !username.trim() || !password}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
        </section>
      </main>
    );
  }

  if (!authorized) return <main className="admin-shell"><div className="admin-alert" role="alert">This account is not authorized to review attendance.</div><button onClick={() => void signOut()}>Sign out</button></main>;

  return (
    <main className="admin-shell">
      <header className="admin-topbar">
        <a className="brand" href="/">FaceAttend</a>
        <div className="admin-user"><span>{session.username} · {session.roles.join(", ")}</span><button className="button-secondary" onClick={() => void signOut()}>Sign out</button></div>
      </header>
      <section className="admin-heading">
        <p className="admin-eyebrow">PEOPLE OPERATIONS</p>
        <h1>Attendance review</h1>
        <p>Review authoritative attendance sessions and resolve correction requests. All timestamps are displayed in Africa/Nairobi.</p>
      </section>
      <nav className="admin-tabs" aria-label="Attendance review sections">
        <button className={view === "sessions" ? "is-active" : ""} aria-current={view === "sessions" ? "page" : undefined} onClick={() => { setView("sessions"); setPage(0); setError(""); }}>Attendance records</button>
        <button className={view === "corrections" ? "is-active" : ""} aria-current={view === "corrections" ? "page" : undefined} onClick={() => { setView("corrections"); setPage(0); setError(""); }}>Correction requests</button>
      </nav>
      {error && <div className="admin-alert" role="alert">{error}{session && <button type="button" className="button-secondary" onClick={() => void refresh()} disabled={busy}>Retry</button>}</div>}
      {notice && <div className="admin-notice" role="status">{notice}</div>}
      <section className="admin-card" aria-busy={busy}>
        {view === "sessions" ? (
          <>
            <div className="admin-card-heading"><div><p className="admin-eyebrow">AUTHORITATIVE RECORDS</p><h2>Attendance sessions</h2></div><button className="button-secondary" onClick={() => void refresh()} disabled={busy}>Refresh</button></div>
            <div className="admin-filters attendance-filters">
              <label>From date<input type="date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setPage(0); }} /></label>
              <label>To date<input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => { setToDate(event.target.value); setPage(0); }} /></label>
              <label>Status<select value={recordStatus} onChange={(event) => { setRecordStatus(event.target.value); setPage(0); }}><option value="">All statuses</option><option value="OPEN">Open</option><option value="CLOSED">Closed</option></select></label>
              <label>Employee reference<input type="text" value={employeeReference} onChange={(event) => { setEmployeeReference(event.target.value); setPage(0); }} placeholder="Employee UUID" /></label>
            </div>
            <div className="admin-table-wrap"><table className="admin-table attendance-table">
              <thead><tr><th scope="col">Employee</th><th scope="col">Work date</th><th scope="col">Check-in</th><th scope="col">Check-out</th><th scope="col">Duration</th><th scope="col">Schedule</th><th scope="col">Exceptions</th></tr></thead>
              <tbody>
                {records.map((record) => <tr key={record.sessionId}>
                  <td><strong>{record.firstName} {record.lastName}</strong><small>{record.employeeNumber}</small></td>
                  <td>{record.workDate}</td><td>{nairobiDateTime(record.effectiveStartedAt)}{record.checkInCorrected && <small>Corrected</small>}</td>
                  <td>{nairobiDateTime(record.effectiveEndedAt)}{record.checkOutCorrected && <small>Corrected</small>}</td>
                  <td>{formatDuration(record.workedSeconds)}</td><td>{record.shiftScheduleCode ?? record.scheduleStatus ?? "—"}</td>
                  <td>{record.lateMinutes ? `${record.lateMinutes}m late` : ""}{record.earlyDepartureMinutes ? ` · ${record.earlyDepartureMinutes}m early` : ""}{!record.lateMinutes && !record.earlyDepartureMinutes ? "—" : ""}</td>
                </tr>)}
                {!records.length && <tr><td colSpan={7} className="admin-empty">{busy ? "Loading attendance…" : "No attendance sessions match these filters."}</td></tr>}
              </tbody>
            </table></div>
          </>
        ) : (
          <>
            <div className="admin-card-heading"><div><p className="admin-eyebrow">CONTROLLED WORKFLOW</p><h2>Correction requests</h2></div><button className="button-secondary" onClick={() => void refresh()} disabled={busy}>Refresh</button></div>
            <div className="admin-filters"><label>Request status<select value={correctionStatus} onChange={(event) => { setCorrectionStatus(event.target.value); setPage(0); }}><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="">All requests</option></select></label><label>Search current page<input type="search" value={correctionSearch} onChange={(event) => setCorrectionSearch(event.target.value)} placeholder="Correction, session or employee reference" /></label></div>
            <div className="attendance-correction-list">
              {filteredCorrections.map((item) => <article className="attendance-correction" key={item.correctionId}>
                <div className="admin-card-heading"><div><h3>{item.field === "CHECK_IN" ? "Check-in correction" : "Check-out correction"}</h3><p>Session {item.sessionId}</p></div><span className={`status-pill ${item.status === "APPROVED" ? "status-pill--active" : item.status === "REJECTED" ? "status-pill--revoked" : "status-pill--pending"}`}>{item.status}</span></div>
                <dl className="attendance-diff"><div><dt>Original value</dt><dd>{nairobiDateTime(item.beforeValue)}</dd></div><div><dt>Requested value</dt><dd>{nairobiDateTime(item.requestedValue)}</dd></div><div><dt>Submitted</dt><dd>{nairobiDateTime(item.createdAt)}</dd></div><div><dt>Request reference</dt><dd>{item.correlationId}</dd></div><div><dt>Requested by</dt><dd>{item.requestedByUserReference}</dd></div><div><dt>Reviewed by</dt><dd>{item.reviewedByUserReference ?? "—"}</dd></div><div><dt>Reviewed at</dt><dd>{nairobiDateTime(item.reviewedAt)}</dd></div></dl>
                <p><strong>Reason:</strong> {item.reason}</p>
                {item.reviewNote && <p><strong>Review note:</strong> {item.reviewNote}</p>}
                {item.status === "PENDING" && <div className="admin-form">
                  <label>Review note (optional)<textarea rows={2} maxLength={1000} value={reviewNotes[item.correctionId] ?? ""} onChange={(event) => setReviewNotes((current) => ({ ...current, [item.correctionId]: event.target.value }))} /></label>
                  <div className="admin-form-actions"><button disabled={busy} onClick={() => void decide(item, "approve")}>Approve</button><button className="button-secondary" disabled={busy} onClick={() => void decide(item, "reject")}>Reject</button></div>
                </div>}
              </article>)}
              {!filteredCorrections.length && <p className="admin-empty">{busy ? "Loading correction requests…" : "No correction requests match this status."}</p>}
            </div>
          </>
        )}
        <div className="admin-pagination"><span>{totalElements} records · Page {totalPages ? page + 1 : 0} of {totalPages}</span><div><button className="button-secondary" disabled={busy || page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</button><button className="button-secondary" disabled={busy || page + 1 >= totalPages} onClick={() => setPage((current) => current + 1)}>Next</button></div></div>
      </section>
      <footer className="admin-footer">FaceAttend · Attendance review actions are recorded in the audit trail.</footer>
    </main>
  );
}

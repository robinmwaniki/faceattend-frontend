import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError } from "../lib/api";
import { login, logout, type AuthResponse } from "../lib/adminApi";
import {
  getAttendanceAnalytics,
  getBackendHealth,
  getKioskFleetSummary,
  type AttendanceAnalyticsPeriod,
  type AttendanceAnalyticsResponse,
  type BackendHealthResponse,
  type KioskFleetSummary,
} from "../lib/attendanceAnalyticsApi";

function businessToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((value) => value.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function parseBusinessDate(value: string): [number, number, number] {
  const [yearText, monthText, dayText] = value.split("-");
  if (!yearText || !monthText || !dayText) {
    throw new Error("Invalid business date.");
  }
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    throw new Error("Invalid business date.");
  }
  return [year, month, day];
}

function addBusinessDays(value: string, amount: number): string {
  const [year, month, day] = parseBusinessDate(value);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function formatDate(value: string): string {
  const [year, month, day] = parseBusinessDate(value);
  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "medium",
    timeZone: "Africa/Nairobi",
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

function number(value: number): string {
  return new Intl.NumberFormat("en-KE").format(value);
}

function hours(seconds: number): string {
  return `${(seconds / 3600).toFixed(1)} h`;
}

function total(
  data: AttendanceAnalyticsResponse | null,
  field:
    | "totalSessions"
    | "expectedEmployeeDays"
    | "presentEmployeeDays"
    | "absentEmployeeDays"
    | "lateSessions"
    | "earlyDepartureSessions"
    | "workedSeconds",
): number {
  return data?.periods.reduce((sum, item) => sum + item[field], 0) ?? 0;
}

export function AttendanceDashboardPortal() {
  const today = useMemo(() => businessToday(), []);
  const [session, setSession] = useState<AuthResponse | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fromDate, setFromDate] = useState(() => addBusinessDays(today, -6));
  const [toDate, setToDate] = useState(today);
  const [period, setPeriod] = useState<AttendanceAnalyticsPeriod>("DAILY");
  const [data, setData] = useState<AttendanceAnalyticsResponse | null>(null);
  const [health, setHealth] = useState<BackendHealthResponse["status"]>("UNKNOWN");
  const [kioskSummary, setKioskSummary] = useState<KioskFleetSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const authorized = Boolean(
    session?.roles.some((role) => role === "SUPER_ADMIN" || role === "HR_MANAGER"),
  );
  const canViewKioskFleet = Boolean(session?.roles.includes("SUPER_ADMIN"));

  const refresh = useCallback(async () => {
    if (!session) return;
    if (!fromDate || !toDate || fromDate > toDate) {
      setData(null);
      setError("Choose a valid inclusive date range.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const analytics = await getAttendanceAnalytics(
        session.accessToken,
        fromDate,
        toDate,
        period,
      );
      setData(analytics);
      const [healthResult, kioskResult] = await Promise.allSettled([
        getBackendHealth(),
        getKioskFleetSummary(session.accessToken),
      ]);
      const statusNotices: string[] = [];
      if (healthResult.status === "fulfilled") {
        setHealth(healthResult.value.status);
      } else {
        setHealth("UNKNOWN");
        statusNotices.push("Backend health status could not be checked.");
      }
      if (kioskResult.status === "fulfilled") {
        setKioskSummary(kioskResult.value);
      } else {
        setKioskSummary(null);
        statusNotices.push("Kiosk fleet summary could not be loaded.");
      }
      if (statusNotices.length > 0) {
        setNotice(`Attendance data loaded. ${statusNotices.join(" ")}`);
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setSession(null);
        setData(null);
        setKioskSummary(null);
        setError("Your session has expired. Sign in again.");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to load attendance analytics.");
      }
    } finally {
      setBusy(false);
    }
  }, [session, fromDate, toDate, period]);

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
        setError("This account does not have permission to view attendance analytics.");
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
      try {
        await logout(session.accessToken);
      } catch {
        // Clear the local session even if the network is unavailable.
      }
    }
    setSession(null);
    setData(null);
    setKioskSummary(null);
    setNotice("");
    setError("");
  }

  if (!session) {
    return (
      <main className="admin-shell admin-login-shell">
        <header className="admin-topbar">
          <a className="brand" href="/">FaceAttend</a>
          <span className="admin-topbar-label">HR ATTENDANCE DASHBOARD</span>
        </header>
        <section className="admin-login-card" aria-labelledby="dashboard-login-title">
          <p className="admin-eyebrow">AUTHORIZED HR ACCESS</p>
          <h1 id="dashboard-login-title">Attendance dashboard</h1>
          <p>Sign in with an HR Manager or Super Admin account.</p>
          {error && <div className="admin-alert" role="alert">{error}</div>}
          <form className="admin-form" onSubmit={(event) => void handleLogin(event)}>
            <label>
              Username
              <input
                autoComplete="username"
                required
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <button type="submit" disabled={busy || !username.trim() || !password}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </section>
      </main>
    );
  }

  if (!authorized) {
    return (
      <main className="admin-shell">
        <div className="admin-alert" role="alert">
          This account is not authorized to view attendance analytics.
        </div>
        <button type="button" onClick={() => void signOut()}>Sign out</button>
      </main>
    );
  }

  return (
    <main className="admin-shell">
      <header className="admin-topbar">
        <a className="brand" href="/">FaceAttend</a>
        <nav className="dashboard-nav" aria-label="HR navigation">
          <a href="/admin">HR administration</a>
          <a href="/admin/attendance">Attendance review</a>
          {canViewKioskFleet && <a href="/admin/kiosks">Kiosk fleet</a>}
          <button className="button-secondary" type="button" onClick={() => void signOut()}>
            Sign out
          </button>
        </nav>
      </header>

      <section className="admin-heading">
        <p className="admin-eyebrow">PEOPLE OPERATIONS</p>
        <h1>Attendance dashboard</h1>
        <p>
          Scheduled employee-day and attendance-session summaries. Business dates and
          report periods use Africa/Nairobi.
        </p>
      </section>

      <section className="admin-card dashboard-filters" aria-label="Report filters">
        <label>
          From date
          <input
            type="date"
            required
            value={fromDate}
            max={toDate}
            onChange={(event) => setFromDate(event.target.value)}
          />
        </label>
        <label>
          To date
          <input
            type="date"
            required
            value={toDate}
            min={fromDate}
            onChange={(event) => setToDate(event.target.value)}
          />
        </label>
        <label>
          Group by
          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value as AttendanceAnalyticsPeriod)}
          >
            <option value="DAILY">Daily</option>
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
          </select>
        </label>
        <button type="button" onClick={() => void refresh()} disabled={busy || !fromDate || !toDate}>
          {busy ? "Refreshing…" : "Refresh report"}
        </button>
      </section>

      {error && (
        <div className="admin-alert" role="alert">
          {error}
          <button type="button" className="button-secondary" onClick={() => void refresh()} disabled={busy}>
            Retry
          </button>
        </div>
      )}
      {notice && <div className="admin-notice" role="status">{notice}</div>}

      <section className="dashboard-status-grid" aria-label="Service status">
        <article className="dashboard-status-card">
          <span className="admin-eyebrow">BACKEND SERVICE</span>
          <strong className={`dashboard-status dashboard-status--${health.toLowerCase()}`}>
            {health}
          </strong>
          <p>Live status from the backend health endpoint.</p>
        </article>
        <article className="dashboard-status-card">
          <span className="admin-eyebrow">KIOSK FLEET</span>
          {kioskSummary ? (
            <>
              <strong>{number(kioskSummary.activeKiosks)} active · {number(kioskSummary.staleActiveKiosks)} stale</strong>
              <p>
                {number(kioskSummary.totalKiosks)} total · {number(kioskSummary.pendingKiosks)} pending ·
                {" "}{number(kioskSummary.suspendedKiosks)} suspended · {number(kioskSummary.revokedKiosks)} revoked.
                {canViewKioskFleet && <> <a href="/admin/kiosks">Manage devices</a>.</>}
                {!canViewKioskFleet && " Device-level details remain restricted to Super Admin."}
              </p>
            </>
          ) : (
            <>
              <strong>Status unavailable</strong>
              <p>Kiosk fleet summary could not be loaded. Retry the dashboard report.</p>
            </>
          )}
        </article>
      </section>

      <section className="dashboard-metrics" aria-label="Attendance summary">
        <article className="dashboard-metric">
          <span>Expected employee-days</span>
          <strong>{number(total(data, "expectedEmployeeDays"))}</strong>
        </article>
        <article className="dashboard-metric">
          <span>Present employee-days</span>
          <strong>{number(total(data, "presentEmployeeDays"))}</strong>
        </article>
        <article className="dashboard-metric">
          <span>Absent employee-days</span>
          <strong>{number(total(data, "absentEmployeeDays"))}</strong>
        </article>
        <article className="dashboard-metric">
          <span>Late sessions</span>
          <strong>{number(total(data, "lateSessions"))}</strong>
        </article>
        <article className="dashboard-metric">
          <span>Early departures</span>
          <strong>{number(total(data, "earlyDepartureSessions"))}</strong>
        </article>
        <article className="dashboard-metric">
          <span>Worked time</span>
          <strong>{hours(total(data, "workedSeconds"))}</strong>
        </article>
      </section>

      <section className="admin-card dashboard-table-card">
        <div className="admin-card-heading">
          <div>
            <p className="admin-eyebrow">TREND</p>
            <h2>{period.charAt(0) + period.slice(1).toLowerCase()} summary</h2>
          </div>
          <span>{data ? `${formatDate(data.fromDate)} – ${formatDate(data.toDate)}` : "No report loaded"}</span>
        </div>
        {!data?.periods.length ? (
          <p className="admin-empty" role="status">
            {busy ? "Loading attendance data…" : "No scheduled workdays or attendance sessions in this date range."}
          </p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table dashboard-table">
              <thead>
                <tr>
                  <th scope="col">Period start</th>
                  <th scope="col">Expected days</th>
                  <th scope="col">Present</th>
                  <th scope="col">Absent</th>
                  <th scope="col">Late</th>
                  <th scope="col">Early departure</th>
                  <th scope="col">Sessions</th>
                  <th scope="col">Worked hours</th>
                </tr>
              </thead>
              <tbody>
                {data.periods.map((item) => (
                  <tr key={item.periodStart}>
                    <td>{formatDate(item.periodStart)}</td>
                    <td>{number(item.expectedEmployeeDays)}</td>
                    <td>{number(item.presentEmployeeDays)}</td>
                    <td>{number(item.absentEmployeeDays)}</td>
                    <td>{number(item.lateSessions)}</td>
                    <td>{number(item.earlyDepartureSessions)}</td>
                    <td>{number(item.totalSessions)}</td>
                    <td>{hours(item.workedSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="admin-card dashboard-table-card">
        <div className="admin-card-heading">
          <div>
            <p className="admin-eyebrow">DEPARTMENT BREAKDOWN</p>
            <h2>Department attendance</h2>
          </div>
        </div>
        {!data?.departments.length ? (
          <p className="admin-empty" role="status">No department aggregates for this date range.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table dashboard-table">
              <thead>
                <tr>
                  <th scope="col">Period start</th>
                  <th scope="col">Department</th>
                  <th scope="col">Expected days</th>
                  <th scope="col">Present</th>
                  <th scope="col">Absent</th>
                  <th scope="col">Late</th>
                  <th scope="col">Early departure</th>
                </tr>
              </thead>
              <tbody>
                {data.departments.map((item) => (
                  <tr key={`${item.periodStart}-${item.departmentReference ?? "unassigned"}`}>
                    <td>{formatDate(item.periodStart)}</td>
                    <td>{item.departmentName}</td>
                    <td>{number(item.expectedEmployeeDays)}</td>
                    <td>{number(item.presentEmployeeDays)}</td>
                    <td>{number(item.absentEmployeeDays)}</td>
                    <td>{number(item.lateSessions)}</td>
                    <td>{number(item.earlyDepartureSessions)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="admin-footer">
        Present and absent values are employee-day counts, not unique headcount. Only active
        employees with an effective shift assignment on a scheduled working day are included.
        Open check-in sessions count as present. Service health is separate from attendance status.
      </p>
    </main>
  );
}

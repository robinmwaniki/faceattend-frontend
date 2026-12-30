import { useEffect, useState, type FormEvent } from "react";
import { EmployeeAttendancePortal } from "./components/EmployeeAttendancePortal";
import { KioskStatusScreen } from "./components/KioskStatusScreen";
import { KioskConnectivityStatus } from "./components/KioskConnectivityStatus";
import { AdminPortal } from "./components/AdminPortal";
import { KioskAdminPortal } from "./components/KioskAdminPortal";
import { AttendanceReviewPortal } from "./components/AttendanceReviewPortal";
import { AttendanceDashboardPortal } from "./components/AttendanceDashboardPortal";
import { getFaceAttendKioskBridge, isKioskDesktopSnapshot, type FaceAttendKioskBridge, type KioskDesktopSnapshot } from "./lib/kioskDesktopBridge";
import type { KioskDisplayState } from "./types/kiosk";

function toDisplayState(snapshot: KioskDesktopSnapshot): KioskDisplayState {
  switch (snapshot.state) {
    case "pending_activation": return "pending_activation";
    case "starting": return "loading";
    case "authenticated": return "verified";
    case "offline": return "offline";
    case "suspended": return "suspended";
    case "maintenance": return "maintenance";
    case "setup": return "setup";
    case "error": return "error";
  }
}

function KioskLanding() {
  const [desktopStatus, setDesktopStatus] = useState<KioskDesktopSnapshot | null>(null);
  const [desktopBridgeAvailable, setDesktopBridgeAvailable] = useState(false);
  const [desktopBridge, setDesktopBridge] = useState<FaceAttendKioskBridge | null>(null);
  const [kioskId, setKioskId] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [authorization, setAuthorization] = useState("");
  const [enrollmentBusy, setEnrollmentBusy] = useState(false);
  const [enrollmentError, setEnrollmentError] = useState("");
  const [enrollmentNotice, setEnrollmentNotice] = useState("");

  useEffect(() => {
    const bridge = getFaceAttendKioskBridge();
    if (!bridge) return;

    let active = true;
    let revision = 0;
    setDesktopBridgeAvailable(true);
    setDesktopBridge(bridge);

    const applySnapshot = (value: unknown) => {
      if (!active || !isKioskDesktopSnapshot(value)) return;
      revision += 1;
      setDesktopStatus(value);
    };

    const unsubscribe = bridge.onStatusChange(applySnapshot);
    const initialRevision = revision;
    void bridge.getStatus().then((snapshot) => {
      if (active && revision === initialRevision) applySnapshot(snapshot);
    }).catch(() => {
      if (active && revision === initialRevision) {
        applySnapshot({ state: "error", lastHeartbeatAt: null, softwareVersion: null });
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  async function handleEnrollmentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!desktopBridge) return;
    const request = { kioskId: kioskId.trim(), deviceId: deviceId.trim(), authorization };
    // The one-time bearer value is cleared from renderer state before the IPC call.
    setAuthorization("");
    setEnrollmentError("");
    setEnrollmentNotice("");
    setEnrollmentBusy(true);
    try {
      const result = await desktopBridge.enroll(request);
      setDesktopStatus({ state: result.state, lastHeartbeatAt: null, softwareVersion: null });
      setKioskId("");
      setDeviceId("");
      setEnrollmentNotice("Secure enrollment completed. A Super Admin must activate this kiosk before it can be used.");
    } catch (cause) {
      setEnrollmentError(cause instanceof Error
        ? cause.message
        : "Enrollment could not be completed. Request a new authorization if the previous one may have been consumed.");
    } finally {
      setEnrollmentBusy(false);
    }
  }

  const displayState = desktopStatus
    ? toDisplayState(desktopStatus)
    : desktopBridgeAvailable ? "loading" : "setup";

  return (
    <main className="kiosk-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="FaceAttend home">
          <span className="brand-mark" aria-hidden="true">F</span>
          <span>FaceAttend</span>
        </a>
        <span className="topbar-label">EMPLOYEE ATTENDANCE</span>
      </header>

      <section className="welcome" aria-labelledby="welcome-title">
        <p className="eyebrow">SECURE WORKPLACE CHECK-IN</p>
        <h1 id="welcome-title">Good day.</h1>
        <p className="welcome-copy">
          This kiosk will guide registered employees through the attendance process.
        </p>
      </section>

      <KioskConnectivityStatus />
      <KioskStatusScreen state={displayState} />

      {desktopBridge && desktopStatus?.state === "setup" && (
        <section className="admin-card" aria-labelledby="desktop-enrollment-title">
          <h2 id="desktop-enrollment-title">Enroll this Windows kiosk</h2>
          <p>Enter the kiosk details and the five-minute one-time authorization issued by a Super Admin. The desktop main process redeems it and stores the long-lived credential in protected Windows storage.</p>
          {enrollmentError && <div className="admin-alert" role="alert">{enrollmentError}</div>}
          {enrollmentNotice && <div className="admin-notice" role="status">{enrollmentNotice}</div>}
          <form className="admin-form" onSubmit={(event) => void handleEnrollmentSubmit(event)}>
            <label>Kiosk ID<input required autoComplete="off" value={kioskId} onChange={(event) => setKioskId(event.target.value)} /></label>
            <label>Device identifier<input required autoComplete="off" maxLength={100} value={deviceId} onChange={(event) => setDeviceId(event.target.value)} /></label>
            <label>One-time authorization<input type="password" required autoComplete="off" autoCapitalize="none" spellCheck={false} value={authorization} onChange={(event) => setAuthorization(event.target.value)} /></label>
            <button type="submit" disabled={enrollmentBusy || !kioskId.trim() || !deviceId.trim() || !authorization.trim()}>
              {enrollmentBusy ? "Enrolling…" : "Enroll kiosk"}
            </button>
          </form>
          <p className="admin-login-footnote">The authorization is cleared from this form when submitted. If redemption or protected storage fails, keep the kiosk offline and ask a Super Admin to issue a new authorization.</p>
        </section>
      )}

      <footer className="footer">
        <span>FaceAttend · Company attendance system</span>
        <span>Need help? Contact your HR administrator.</span>
      </footer>
    </main>
  );
}

export default function App() {
  if (window.location.pathname === "/my/attendance" || window.location.pathname.startsWith("/my/attendance/")) {
    return <EmployeeAttendancePortal />;
  }

  if (window.location.pathname === "/admin/dashboard" || window.location.pathname.startsWith("/admin/dashboard/")) {
    return <AttendanceDashboardPortal />;
  }

  if (window.location.pathname === "/admin/kiosks" || window.location.pathname.startsWith("/admin/kiosks/")) {
    return <KioskAdminPortal />;
  }

  if (window.location.pathname === "/admin/attendance" || window.location.pathname.startsWith("/admin/attendance/")) {
    return <AttendanceReviewPortal />;
  }

  if (window.location.pathname === "/admin" || window.location.pathname.startsWith("/admin/")) {
    return <AdminPortal />;
  }

  return <KioskLanding />;
}

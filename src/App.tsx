import { useEffect, useState } from "react";
import { EmployeeAttendancePortal } from "./components/EmployeeAttendancePortal";
import { KioskStatusScreen } from "./components/KioskStatusScreen";
import { KioskConnectivityStatus } from "./components/KioskConnectivityStatus";
import { AdminPortal } from "./components/AdminPortal";
import { KioskAdminPortal } from "./components/KioskAdminPortal";
import { AttendanceReviewPortal } from "./components/AttendanceReviewPortal";
import { AttendanceDashboardPortal } from "./components/AttendanceDashboardPortal";
import { getFaceAttendKioskBridge, isKioskDesktopSnapshot, type KioskDesktopSnapshot } from "./lib/kioskDesktopBridge";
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

  useEffect(() => {
    const bridge = getFaceAttendKioskBridge();
    if (!bridge) return;

    let active = true;
    let revision = 0;
    setDesktopBridgeAvailable(true);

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

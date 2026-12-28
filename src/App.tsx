import { EmployeeAttendancePortal } from "./components/EmployeeAttendancePortal";
import { KioskStatusScreen } from "./components/KioskStatusScreen";
import { KioskConnectivityStatus } from "./components/KioskConnectivityStatus";
import { AdminPortal } from "./components/AdminPortal";
import { KioskAdminPortal } from "./components/KioskAdminPortal";
import { AttendanceReviewPortal } from "./components/AttendanceReviewPortal";
import { AttendanceDashboardPortal } from "./components/AttendanceDashboardPortal";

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
      <KioskStatusScreen state="setup" />

      <footer className="footer">
        <span>FaceAttend · Company attendance system</span>
        <span>Need help? Contact your HR administrator.</span>
      </footer>
    </main>
  );
}

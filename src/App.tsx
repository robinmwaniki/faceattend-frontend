import { StatusPanel } from "./components/StatusPanel";

export default function App() {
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

      <StatusPanel
        title="Kiosk setup required"
        description="This kiosk has not yet been registered with the FaceAttend backend. Attendance is unavailable until an administrator completes secure device registration."
        tone="warning"
      />

      <footer className="footer">
        <span>FaceAttend · Company attendance system</span>
        <span>Need help? Contact your HR administrator.</span>
      </footer>
    </main>
  );
}

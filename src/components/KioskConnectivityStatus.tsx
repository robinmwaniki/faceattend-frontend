import { useEffect, useState } from "react";

/**
 * Reports browser connectivity only. This is deliberately separate from kiosk
 * registration/authentication: navigator.onLine does not prove the API is reachable.
 */
export function KioskConnectivityStatus() {
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return (
    <section className={`kiosk-connectivity kiosk-connectivity--${online ? "online" : "offline"}`} aria-label="Network connection">
      <span className="kiosk-connectivity__indicator" aria-hidden="true" />
      <p aria-live="polite" aria-atomic="true">
        {online
          ? "Browser network connection available. Kiosk registration and service status still need verification."
          : "This device is offline. Attendance remains unavailable; reconnect and wait for kiosk verification or use the approved manual fallback."}
      </p>
    </section>
  );
}

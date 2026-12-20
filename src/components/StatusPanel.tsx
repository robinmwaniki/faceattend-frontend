interface StatusPanelProps {
  title: string;
  description: string;
  tone: "neutral" | "warning" | "danger";
}

export function StatusPanel({ title, description, tone }: StatusPanelProps) {
  return (
    <section className={`status-panel status-panel--${tone}`} role="status" aria-live="polite" aria-atomic="true">
      <span className="status-panel__eyebrow">KIOSK STATUS</span>
      <h2>{title}</h2>
      <p>{description}</p>
    </section>
  );
}

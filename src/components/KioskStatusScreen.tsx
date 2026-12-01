import type { KioskDisplayState } from "../types/kiosk";
import { StatusPanel } from "./StatusPanel";

interface KioskStatusScreenProps {
  state: KioskDisplayState;
  message?: string;
}

const statusContent: Record<
  KioskDisplayState,
  { title: string; description: string; tone: "neutral" | "warning" | "danger" }
> = {
  loading: {
    title: "Checking kiosk connection",
    description: "Please wait while this kiosk checks its service connection.",
    tone: "neutral",
  },
  setup: {
    title: "Kiosk setup required",
    description:
      "This kiosk has not yet been registered with the FaceAttend backend. Attendance is unavailable until an administrator completes secure device registration.",
    tone: "warning",
  },
  offline: {
    title: "Connection unavailable",
    description:
      "This kiosk cannot reach FaceAttend. Do not retry attendance on a personal device; contact HR and follow the approved manual attendance fallback.",
    tone: "danger",
  },
  maintenance: {
    title: "Kiosk temporarily unavailable",
    description:
      "This kiosk is in maintenance mode. Please use the company-approved attendance fallback and contact HR.",
    tone: "warning",
  },
  error: {
    title: "Unable to verify kiosk status",
    description:
      "The kiosk status could not be confirmed. Attendance is disabled until the connection is restored and verified.",
    tone: "danger",
  },
};

export function KioskStatusScreen({ state, message }: KioskStatusScreenProps) {
  const content = statusContent[state];
  return (
    <StatusPanel
      title={content.title}
      description={message ?? content.description}
      tone={content.tone}
    />
  );
}

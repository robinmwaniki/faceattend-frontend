export type KioskDisplayState = "setup" | "offline" | "maintenance";

export interface KioskStatus {
  state: KioskDisplayState;
  message: string;
}

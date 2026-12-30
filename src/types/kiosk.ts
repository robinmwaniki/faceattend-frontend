export type KioskDisplayState =
  | "loading"
  | "setup"
  | "pending_activation"
  | "verified"
  | "offline"
  | "suspended"
  | "maintenance"
  | "error";

export interface KioskStatus {
  state: KioskDisplayState;
  message: string;
}

export type KioskDisplayState = "loading" | "setup" | "offline" | "maintenance" | "error";

export interface KioskStatus {
  state: KioskDisplayState;
  message: string;
}

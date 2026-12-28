# Kiosk credential provisioning

Kiosk credentials are managed only by the Super Admin kiosk administration workflow. The approved kiosk delivery target is an installed, signed Windows Electron application; see [ADR-001](./ADR-001-WINDOWS-ELECTRON-KIOSK.md).

## Current state

The backend supports one-time credential issuance and stores only a SHA-256 digest. The current administrator web workflow displays the raw secret once. That existing flow is not yet a secure desktop enrollment channel. Do not copy the raw secret into the kiosk React renderer, browser storage, command-line arguments, environment variables, tickets, email, chat, screenshots, or logs.

**Production kiosk provisioning remains blocked** until a backend-supported, short-lived, single-use enrollment authorization flow has been designed, implemented, tested, and security-reviewed. The flow must authenticate the operator, bind authorization to a pending registered device, deliver the credential directly to the Electron main process over an authenticated encrypted channel, and create auditable enrollment events. No enrollment endpoint is assumed to exist today.

## Approved desktop credential boundary

- Electron main process owns the device credential and all kiosk-authenticated backend requests.
- On Windows, persist the credential only through Electron `safeStorage`, which uses Windows DPAPI. Check `safeStorage.isEncryptionAvailable()` and fail closed if protected storage is unavailable.
- Never fall back to plaintext files, localStorage, sessionStorage, cookies, Vite environment variables, renderer memory, or command-line arguments.
- The React renderer receives non-secret kiosk status only through a narrow, typed, context-isolated preload bridge. It must never receive the secret, authentication headers, or a generic IPC/network/filesystem capability.
- Keep credential rotation and revocation in the backend's audited lifecycle. If a device is suspected compromised, suspend/revoke it before replacement.

## Existing backend lifecycle

1. Super Admin registers the kiosk and verifies its physical device ID and assigned location.
2. Super Admin manages credential metadata and lifecycle through the existing administration workflow.
3. The future enrollment authorization flow securely binds a pending device to the installed desktop app.
4. The desktop main process stores the issued credential in protected OS storage and verifies the kiosk session.
5. The desktop main process sends authenticated heartbeats. The renderer receives only sanitized status.
6. Rotation/revocation must invalidate the old credential; a lost secret cannot be retrieved and must be rotated.

## Handling requirements

- Never include a kiosk secret in screenshots, support tickets, email, chat, logs, telemetry, or browser storage.
- The metadata endpoint returns credential IDs and issue/revocation state only; it must never return the secret or its hash.
- Credentials are device credentials, not employee identities and do not grant HR or Super Admin privileges.
- The backend remains authoritative for kiosk identity, active/suspended/revoked state, timestamps, employee eligibility, and attendance.
- The recognition service must not write attendance records.

## Release gates

Secure enrollment, protected storage implementation and tests, authenticated runtime integration, signed installer/update verification, revocation/recovery testing, physical Windows kiosk testing, and security review are required before production use. Until then, the kiosk route remains in setup/unavailable state. Camera capture, liveness, recognition inference, and attendance submission remain disabled.

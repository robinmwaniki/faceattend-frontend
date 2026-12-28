# Kiosk credential provisioning

Kiosk credentials are managed only by the Super Admin kiosk administration workflow. The approved kiosk delivery target is an installed, signed Windows Electron application; see [ADR-001](./ADR-001-WINDOWS-ELECTRON-KIOSK.md).

## Current state

The browser kiosk administration portal no longer exposes credential issue or rotation actions. It can list credential metadata and revoke an existing credential, but it never receives or displays a raw kiosk secret. The backend now has a draft implementation of a five-minute, single-use enrollment authorization flow in [backend PR #176](https://github.com/robinmwaniki/faceattend-backend/pull/176). It binds authorization to one pending kiosk and device ID, stores only the authorization digest, and returns the new kiosk credential only from the redemption response intended for the Electron main process.

The legacy backend administrator issue/rotate endpoints still exist and return raw secrets. They are not used by this portal and must be removed or replaced before the enrollment security boundary is production-approved. Do not call them from a browser or copy raw credentials into the kiosk React renderer, browser storage, command-line arguments, environment variables, tickets, email, chat, screenshots, or logs.

**Production kiosk provisioning remains blocked** until backend PR #176 passes required CI and security review, legacy secret-returning endpoints are removed/replaced, and the Electron main/preload redemption client securely persists the credential using Windows DPAPI-backed `safeStorage`.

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

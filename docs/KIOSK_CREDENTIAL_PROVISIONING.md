# Kiosk credential provisioning

Kiosk credentials are managed through the Super Admin kiosk administration workflow and the installed Windows Electron runtime; see [ADR-001](./ADR-001-WINDOWS-ELECTRON-KIOSK.md).

## Current implementation

The browser kiosk administration portal does not expose credential issue or rotation actions. It can list credential metadata and revoke an existing credential, but it never receives or displays a raw kiosk secret.

The backend single-use enrollment authorization implementation is merged into `develop` in [backend PR #176](https://github.com/robinmwaniki/faceattend-backend/pull/176). It creates a short-lived, high-entropy authorization bound to one pending kiosk and device, stores only the authorization digest, serializes redemption, and returns the kiosk credential only from the redemption response. The legacy administrator browser issue/rotate endpoints return HTTP 410 and the raw-secret issuance service methods have been removed.

The Electron main/preload redemption client is merged into `develop` in [frontend PR #61](https://github.com/robinmwaniki/faceattend-frontend/pull/61). It enforces HTTPS for packaged transport, rejects redirects, disables caching, checks protected-storage availability before consuming the authorization, stores the credential through the DPAPI-backed `safeStorage` store, and exposes only non-secret metadata to the renderer.

**Merged source code is not production acceptance.** The Electron dependency and signed installer pipeline are not yet enabled. Physical Windows DPAPI/safeStorage acceptance, signed installer/update verification, independent security review, and production ingress TLS/API-gateway rate-limit verification remain release gates.

## Approved desktop credential boundary

- Electron main process owns the device credential and future kiosk-authenticated backend requests.
- On Windows, persist the credential only through Electron `safeStorage`, which uses Windows DPAPI. Check protected-storage availability before redeeming a one-time authorization and fail closed if unavailable.
- Never fall back to plaintext files, localStorage, sessionStorage, cookies, Vite environment variables, renderer memory, or command-line arguments.
- The React renderer receives non-secret kiosk status only through a narrow, typed, context-isolated preload bridge. It must never receive the secret, authentication headers, or a generic IPC/network/filesystem capability.
- Keep credential rotation and revocation in the backend's audited lifecycle. If a device is suspected compromised, suspend/revoke it before replacement.
- If the one-time authorization may have been consumed but local protected persistence fails, keep the kiosk offline and securely reprovision it. Do not attempt to recover the credential from logs or a second redemption.

## Enrollment lifecycle

1. Super Admin registers a pending kiosk and verifies its physical device ID and assigned location.
2. An authenticated, authorized operator issues a short-lived enrollment authorization for that pending kiosk/device.
3. The trusted Electron main process redeems the authorization over the backend API. The React renderer must not receive the long-lived credential.
4. The Electron main process persists the credential using Windows DPAPI-backed `safeStorage`.
5. The kiosk remains pending activation until the backend Super Admin activation workflow is completed.
6. Authenticated session and heartbeat integration must be completed and verified before the kiosk is considered operational.
7. Rotation/revocation must invalidate the old credential; a lost secret cannot be retrieved and must be securely reprovisioned.

## Handling requirements

- Never include a kiosk secret or one-time authorization in screenshots, support tickets, email, chat, logs, telemetry, browser storage, or source control.
- The metadata endpoint returns credential IDs and issue/revocation state only; it must never return the secret or its hash.
- Credentials are device credentials, not employee identities and do not grant HR or Super Admin privileges.
- The backend remains authoritative for kiosk identity, active/suspended/revoked state, timestamps, employee eligibility, and attendance.
- The recognition service must not write attendance records.

## Release gates

Physical Windows DPAPI/safeStorage acceptance, signed installer/update verification, authenticated runtime session/heartbeat integration, revocation/recovery testing, independent security review, production TLS and API-gateway rate-limit verification, and operator acceptance are required before production use. Until these gates pass, the kiosk remains unavailable for attendance. Camera capture, liveness, recognition inference, and attendance submission remain disabled.

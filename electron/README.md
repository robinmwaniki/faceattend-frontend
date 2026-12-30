# Windows kiosk desktop shell

This directory contains the hardened Electron shell foundation and the first one-time kiosk enrollment client. The enrollment implementation is merged into `develop`; it is not yet a packaged or production-ready kiosk runtime.

## Security model

- The Electron main process owns OS-protected credential storage and the one-time enrollment HTTP request.
- `enrollment-service.cjs` redeems a short-lived, single-use backend authorization over HTTPS in packaged mode. HTTP is allowed only for loopback development. Redirects and response caching are disabled.
- The service checks protected-storage availability before consuming the authorization, validates the response, and stores the credential through `credential-store.cjs`.
- On Windows, Electron `safeStorage` uses DPAPI. The store refuses to persist on non-Windows platforms or when encryption is unavailable; plaintext fallback is prohibited.
- Preload exposes a narrow `enroll` method and sanitized status methods. The renderer never receives the long-lived credential, authentication headers, raw IPC, filesystem, shell, generic fetch, or arbitrary channels.
- The enrollment response leaves the kiosk in `pending_activation`. It does not establish an authenticated kiosk session or authorize attendance.
- Renderer navigation, context isolation, sandboxing, disabled Node integration, CSP, and permission denial remain enforced. Camera/microphone permissions are denied.

## Enrollment configuration

Set `FACEATTEND_API_BASE_URL` to the backend origin when launching the desktop app. Packaged builds require HTTPS. Do not pass one-time authorizations or long-lived credentials through environment variables, command-line arguments, browser storage, logs, or support channels. The one-time authorization must be supplied through the trusted application enrollment flow; the renderer receives only non-secret enrollment metadata.

If the authorization may have been consumed but protected persistence fails, keep the kiosk offline and request secure reprovisioning. The one-time credential response cannot be fetched again.

## Current limitations and release gates

The Electron package dependency and signed installer pipeline are not yet enabled. The current browser deployment and dependency lockfile remain unchanged. The next packaging step must add a pinned Electron version, update the npm lockfile through a real npm install, configure Windows-only packaging, and validate the resulting installer on a physical Windows device.

Backend enrollment and frontend redemption code are merged, but this does not establish:
- physical Windows DPAPI/safeStorage acceptance;
- signed installer and update integrity;
- independent security review and production ingress TLS/API-gateway rate-limit verification;
- authenticated session and heartbeat integration;
- Super Admin activation and full kiosk route integration;
- camera capture, recognition, liveness, or attendance submission.

Do not enable camera access or attendance until the relevant security, privacy, operational, and physical-device gates are approved.

## Development contract

The development renderer is allowed only at `http://127.0.0.1:5173`. A packaged application loads the local Vite production output at `dist/index.html`. Never point the privileged renderer at a remote website.

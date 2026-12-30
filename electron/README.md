# Windows kiosk desktop shell

This directory contains the hardened Electron main/preload foundation for the Windows kiosk. The React renderer never receives the long-lived kiosk credential or authenticated request headers.

## Main-process responsibilities

- `credential-store.cjs` persists the kiosk credential through Electron `safeStorage`; on Windows this uses DPAPI. It refuses non-Windows persistence or unavailable encryption and has no plaintext fallback.
- `enrollment-service.cjs` redeems the short-lived, single-use backend authorization over HTTPS, checks protected storage before consuming the authorization, and returns only non-secret metadata across IPC.
- `runtime-service.cjs` loads credentials only in the main process, verifies the active kiosk session, then sends an authenticated heartbeat every 60 seconds. Each request uses a fresh UTC timestamp and nonce, disables redirects/caching, and requires HTTPS for packaged builds.
- Runtime status sent to the renderer is limited to state, server heartbeat timestamp and software version. Secrets and authentication headers never cross IPC.
- Network loss produces an offline state; the next scheduled check retries verification. Rejected authentication, mismatched device identity and malformed backend responses fail closed as an error state.
- Preload exposes only `getStatus`, `enroll` and `onStatusChange`; it does not expose raw IPC, filesystem, shell, credentials, generic fetch or arbitrary channels.
- Renderer uses context isolation, sandboxing, disabled Node integration, restrictive navigation and CSP.

## Enrollment configuration

Set `FACEATTEND_API_BASE_URL` to the backend origin when launching the desktop app. Packaged builds require HTTPS. Do not pass one-time authorizations or long-lived credentials through environment variables, command-line arguments, browser storage, logs, or support channels. During setup, the trusted renderer collects the short-lived one-time authorization and passes it only through the narrow preload `enroll` method. The main process redeems it directly with the backend; only non-secret enrollment metadata returns across IPC. The long-lived kiosk credential never reaches the renderer.

If the authorization may have been consumed but protected persistence fails, keep the kiosk offline and request secure reprovisioning. The one-time credential response cannot be fetched again.

## Explicitly not enabled

Camera/microphone permissions remain denied. This work does not enable camera capture, image upload, liveness, embedding generation, recognition inference, attendance challenge/event submission or attendance writes. Kiosk activation and operational acceptance remain separate gates.

## Windows acceptance still required

The Electron package dependency and signed installer pipeline are not yet enabled. The Node-based tests validate service behavior with synthetic credentials and mocked HTTP responses; they do not prove Windows DPAPI persistence, signed installer/update behavior, production TLS ingress, gateway rate limiting or deployed backend interoperability. These must be verified on a supported physical Windows device and deployment environment before production use.

## Development contract

The development renderer is allowed only at `http://127.0.0.1:5173`. A packaged application loads the local Vite production output at `dist/index.html`. Never point the privileged renderer at a remote website.

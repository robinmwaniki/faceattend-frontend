# Kiosk camera lifecycle

The frontend camera component is a permission and preview boundary only. It is not an attendance or identity-verification implementation.

## Activation gate

- Mount the camera component only after the Windows desktop runtime has authenticated with its registered device credential and the backend has confirmed the kiosk is active.
- Do not request camera permission on page load. An operator must explicitly select **Start camera**.
- Never enable camera access on the employee self-service route or an unregistered/personal device.
- If kiosk authentication, registration, or status cannot be verified, keep the kiosk unavailable and use the approved manual attendance fallback.

## Authenticated runtime client

- `src/lib/kioskRuntimeApi.ts` implements the backend's existing `GET /api/v1/kiosk/session` and `POST /api/v1/kiosk/heartbeat` contracts.
- Each request sends the registered device ID, UUID credential ID, one-time provisioned secret, a fresh UTC timestamp, and a fresh UUID nonce in the kiosk authentication headers. The backend rejects inactive/revoked devices and replayed nonces.
- The session response's device ID is compared with the configured device ID; a mismatch fails closed.
- The frontend validates the credential ID as a UUID before making a request, matching the backend's UUID parser.
- This browser-oriented client currently accepts credentials as an in-memory argument and is not wired into the kiosk route. In the approved desktop architecture, credential ownership and authenticated requests move to the Electron main process; the renderer must not call this client with a secret.
- No credentials are read from or written to localStorage, sessionStorage, cookies, URL parameters, or source-controlled environment values.

## Windows desktop security boundary

The kiosk will be delivered as an installed, signed Electron application while HR, Super Admin, and employee portals remain websites. The main process will own protected credential storage and backend requests. The renderer receives only non-secret status through a narrow context-isolated preload bridge. Required hardening includes context isolation, disabled Node integration, renderer sandboxing, restrictive navigation/permissions/CSP, and no remote executable content. See [ADR-001](./ADR-001-WINDOWS-ELECTRON-KIOSK.md) and [credential provisioning](./KIOSK_CREDENTIAL_PROVISIONING.md).

Electron `safeStorage` must report that encryption is available before credentials are persisted. On Windows it uses DPAPI. If protected storage is unavailable, the application must fail closed; plaintext fallback is prohibited.

## Provisioning remains blocked

The existing backend credential issuance flow returns the raw secret once to the administrator-facing web UI. This is not yet a secure desktop enrollment channel. A backend-supported short-lived, single-use enrollment authorization flow must bind an authenticated operator to a pending registered device and deliver the credential directly to the desktop main process over an authenticated encrypted channel. Do not paste long-lived secrets into the kiosk renderer or browser UI. No new backend endpoint is assumed to exist.

## Lifecycle and failure behavior

- Request video only; never request microphone access.
- Stop all media tracks when the operator stops the preview or navigates away.
- Stop a stream that resolves after the component has unmounted.
- Treat denied permission, missing devices, busy devices, browser API absence, and unexpected errors as distinct unavailable states.
- A disconnected video track ends the preview and displays a safe fallback message.
- The component does not take still images, upload media, store frames, generate embeddings, or invoke a recognition model.

## Remaining integration gates

Protected credential storage and tests, secure enrollment, main-process session/heartbeat integration, signed installer and update verification, authenticated route wiring, and physical Windows kiosk testing are required before mounting the camera component in the production attendance path. Camera preview is not proof of employee identity, liveness, or attendance. Recognition remains disabled until model licensing, privacy/security review, and evaluation approval are complete.

## Browser network state

The public kiosk landing screen reports browser-level online/offline events through `KioskConnectivityStatus`. This is a usability signal only: `navigator.onLine` does not prove that the FaceAttend API is reachable, that a kiosk is registered, or that its device credential is valid. The kiosk remains in setup/unavailable state regardless of the browser network indicator. Offline status explicitly directs employees to reconnect and wait for verification or use the approved manual fallback. The component removes its event listeners on unmount and has regression tests for initial state, transitions, and cleanup.

# Kiosk camera lifecycle

The frontend camera component is a permission and preview boundary only. It is not an attendance or identity-verification implementation.

## Activation gate

- Mount the camera component only after the kiosk runtime has authenticated with its registered device credential and the backend has confirmed the kiosk is active.
- Do not request camera permission on page load. An operator must explicitly select **Start camera**.
- Never enable camera access on the employee self-service route or an unregistered/personal device.
- If kiosk authentication, registration, or status cannot be verified, keep the kiosk unavailable and use the approved manual attendance fallback.

## Authenticated runtime client

- `src/lib/kioskRuntimeApi.ts` implements the backend's existing `GET /api/v1/kiosk/session` and `POST /api/v1/kiosk/heartbeat` contracts.
- Each request sends the registered device ID, UUID credential ID, one-time provisioned secret, a fresh UTC timestamp, and a fresh UUID nonce in the kiosk authentication headers. The backend rejects inactive/revoked devices and replayed nonces.
- The session response's device ID is compared with the configured device ID; a mismatch fails closed.
- The frontend validates the credential ID as a UUID before making a request, matching the backend's UUID parser.
- The client accepts credentials as an in-memory argument. It does not read from or write to localStorage, sessionStorage, cookies, URL parameters, or source-controlled environment values.
- A secure device-provisioning mechanism and runtime credential injection are still required. Do not ask operators to paste long-lived secrets into a general-purpose browser form, and do not ship secrets in the frontend bundle.
- The runtime client is not yet wired into the default kiosk route. The route remains in setup/unavailable state; this change does not enable camera access.

## Lifecycle and failure behavior

- Request video only; never request microphone access.
- Stop all media tracks when the operator stops the preview or navigates away.
- Stop a stream that resolves after the component has unmounted.
- Treat denied permission, missing devices, busy devices, browser API absence, and unexpected errors as distinct unavailable states.
- A disconnected video track ends the preview and displays a safe fallback message.
- The component does not take still images, upload media, store frames, generate embeddings, or invoke a recognition model.

## Provisioning architecture decision still required

The backend issues a high-entropy secret once and stores only its SHA-256 hash. The administrator-facing issuance response is therefore a secret-bearing response and must be treated as sensitive; it must never be logged, copied into tickets, or retained in browser storage.

Before a production kiosk is connected, select and approve a managed-device delivery mechanism. A native kiosk shell or local agent backed by the operating system's protected credential store is a candidate, not an implemented or approved solution. Its enrollment flow should bind a short-lived, single-use enrollment authorization to a registered pending device, deliver the secret over an authenticated encrypted channel, store it outside the browser origin, and support revocation/re-enrollment. The design must also define device ownership, operator identity verification, recovery, rotation, audit events, transport termination, and compromise response.

Do not implement a browser form that accepts a long-lived kiosk secret as a substitute for managed provisioning. The final choice depends on the target kiosk operating system, device-management capability, deployment model, and security review.

## Remaining integration gates

The approved secure device-provisioning and credential-injection design, authenticated runtime wiring, and physical kiosk testing are still required before mounting the camera component in the production attendance path. Camera preview is not proof of employee identity, liveness, or attendance. Recognition remains disabled until model licensing, privacy/security review, and evaluation approval are complete. Physical kiosk camera, browser permission, reconnect, and operator usability checks must be recorded separately.


## Browser network state

The public kiosk landing screen reports browser-level online/offline events through `KioskConnectivityStatus`. This is a usability signal only: `navigator.onLine` does not prove that the FaceAttend API is reachable, that a kiosk is registered, or that its device credential is valid. The kiosk remains in setup/unavailable state regardless of the browser network indicator. Offline status explicitly directs employees to reconnect and wait for verification or use the approved manual fallback. The component removes its event listeners on unmount and has regression tests for initial state, transitions, and cleanup.

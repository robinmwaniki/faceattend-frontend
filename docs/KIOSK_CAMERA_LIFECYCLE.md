# Kiosk camera lifecycle

The frontend camera component is a permission and preview boundary only. It is not an attendance or identity-verification implementation.

## Activation gate

- Mount the camera component only after the kiosk runtime has authenticated with its registered device credential and the backend has confirmed the kiosk is active.
- Do not request camera permission on page load. An operator must explicitly select **Start camera**.
- Never enable camera access on the employee self-service route or an unregistered/personal device.
- If kiosk authentication, registration, or status cannot be verified, keep the kiosk unavailable and use the approved manual attendance fallback.

## Lifecycle and failure behavior

- Request video only; never request microphone access.
- Stop all media tracks when the operator stops the preview or navigates away.
- Stop a stream that resolves after the component has unmounted.
- Treat denied permission, missing devices, busy devices, browser API absence, and unexpected errors as distinct unavailable states.
- A disconnected video track ends the preview and displays a safe fallback message.
- The component does not take still images, upload media, store frames, generate embeddings, or invoke a recognition model.

## Remaining integration gates

The kiosk runtime still needs an authenticated active-device status flow before this component can be mounted in the production attendance path. Camera preview is not proof of employee identity, liveness, or attendance. Recognition remains disabled until model licensing, privacy/security review, and evaluation approval are complete. Physical kiosk camera, browser permission, reconnect, and operator usability checks must be recorded separately.

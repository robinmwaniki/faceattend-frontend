# Frontend Engineering Standards

## Application boundaries
- This repository owns kiosk presentation and future HR/admin interfaces only.
- The Java backend is the authority for identity, authorization, kiosk registration, attendance decisions and timestamps.
- The browser must never decide that a face match or attendance event is valid.
- Personal phones and unregistered devices are not attendance channels.

## TypeScript and UI
- Strict TypeScript is mandatory; avoid `any`.
- Components must expose accessible names, keyboard behavior and clear focus states.
- Loading, offline, error and maintenance states must be explicit and tested.
- Keep kiosk workflow routes separate from future HR/admin routes.

## API client
- Use the shared API client; set bounded timeouts and surface standardized API errors.
- Never log raw images, biometric templates, credentials or sensitive employee information.
- No device secret in Vite environment variables, browser bundles, local storage or source control.
- Device authentication belongs in a future approved kiosk runtime using OS-protected credentials.

## Camera and privacy
- Camera permission must be requested only when a reviewed capture flow is introduced.
- Explain camera unavailability and provide the approved operational fallback.
- Do not persist camera frames or biometric data in browser storage.
- No real capture or matching is implemented in this foundation.

## Quality gates
- `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` must pass.
- Test keyboard accessibility and kiosk-sized responsive layouts before feature completion.

## HR administration authentication
- HR routes must require an authenticated backend session and an allowed role (`SUPER_ADMIN` or `HR_MANAGER`).
- The backend remains authoritative for every permission check; hiding controls in the UI is not authorization.
- Keep bearer tokens in memory only; do not persist them to local/session storage, IndexedDB, or browser cookies.
- Clear the local session on logout and on an authentication-expired response. Do not log tokens, passwords, or personal employee details.
- Use only the documented backend employee and department APIs; do not invent client-side authorization or bypass server validation.

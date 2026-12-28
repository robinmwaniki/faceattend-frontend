# FaceAttend Frontend

React-based interfaces for FaceAttend, a kiosk-only employee attendance platform for one company operating multiple registered kiosks at one physical location.

## Stack
- React 19, TypeScript (strict), Vite
- Vitest and Testing Library
- ESLint and TypeScript ESLint

## Current foundation
- Accessible kiosk landing/status screen.
- Protected HR administration at `/admin` for employee and department records.
- Explicit unregistered-kiosk state; no attendance can be submitted from this UI yet.
- Shared API client with bounded request timeout and standardized error extraction.
- Kiosk UI standards and security boundaries documented.
- No camera capture, biometric processing, device credentials or phone-based attendance.

## Kiosk UI flow

```mermaid
flowchart TD
    START[Launch kiosk UI] --> STATUS[Read kiosk registration/status]
    STATUS -->|Not registered| BLOCK[Show unregistered state]
    STATUS -->|Registered| READY[Show registered kiosk state]
    BLOCK --> NOATTEND[Attendance submission remains blocked]
    READY --> PENDING[Attendance workflow integration pending]
    PENDING --> NOATTEND
```

The current frontend foundation intentionally does not capture camera images or perform biometric matching. The backend must authenticate the kiosk and decide whether an attendance action is permitted; the UI is not an authorization boundary.

## HR administration

Open `/admin` on the same deployment to sign in as an HR Manager or Super Admin. The portal uses the backend login endpoint and the backend remains authoritative for role checks, validation and audit events. Access tokens are kept in component memory only and are not written to local storage, session storage or browser cookies. A page reload requires signing in again. Employee search is scoped to the currently loaded page; pagination and department filtering are server-side.

The HR portal uses the existing `/api/v1/auth`, `/api/v1/employees` and `/api/v1/departments` contracts. It does not expose kiosk credentials or biometric data.

## Requirements
- Node.js 22.12 or newer
- npm

## Local development
```bash
npm install
cp .env.example .env
npm run dev
```

## Quality checks
```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Set `VITE_API_BASE_URL` only to a non-secret backend base URL. Never put kiosk credentials or secrets in Vite environment variables; Vite variables are exposed to browser code.

## Security model
The UI is not an authorization boundary. The backend must independently authenticate each registered kiosk and enforce all attendance rules. Kiosk device credentials will require an approved native/runtime integration with OS-protected storage. The browser must not retain face images or biometric templates.

## Development
`develop` is the integration branch; `main` is the release branch. Feature branches reference GitHub issues and target `develop`.

## Windows Electron enrollment

The Electron main process redeems the backend's five-minute, single-use kiosk
authorization over HTTPS and stores the returned kiosk credential through
Windows DPAPI-backed Electron `safeStorage`. The renderer can submit the
one-time authorization through a narrow preload method, but it receives only
non-secret enrollment metadata; the long-lived credential never crosses IPC.
The main process rejects untrusted renderer frames and redirects.

Set `FACEATTEND_API_BASE_URL` to the backend origin when launching the desktop
runtime. Packaged builds require an HTTPS origin with no path, query or fragment.
HTTP is permitted only for loopback development builds. Do not put credentials
or enrollment authorizations in environment variables, command-line arguments,
logs, source files or browser storage.

Enrollment leaves the kiosk in `pending_activation`. A Super Admin must
separately activate the registered kiosk. This implementation does not yet
authenticate kiosk sessions, send heartbeats, enable camera permissions or
submit attendance. If the backend issues a credential but protected local
persistence fails, keep the device offline and request secure reprovisioning;
the one-time response cannot be fetched again.

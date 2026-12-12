# FaceAttend Frontend

React-based interfaces for FaceAttend, a kiosk-only employee attendance platform for one company operating multiple registered kiosks at one physical location.

## Stack
- React 19, TypeScript (strict), Vite
- Vitest and Testing Library
- ESLint and TypeScript ESLint

## Current foundation
- Accessible kiosk landing/status screen.
- Explicit unregistered-kiosk state; no attendance can be submitted from this UI yet.
- Shared API client with bounded request timeout and standardized error extraction.
- Kiosk UI standards and security boundaries documented.
- No camera capture, biometric processing, device credentials or phone-based attendance.

## Kiosk UI flow

```mermaid
flowchart TD
    START[Launch kiosk UI] --> STATUS[Read kiosk registration/status]
    STATUS -->|Not registered| BLOCK[Show unregistered state]
    STATUS -->|Registered| READY[Show authorized kiosk state]
    READY --> API[Call backend attendance workflow]
    API --> RESULT[Render backend response]
    BLOCK --> NOATTEND[Attendance submission remains blocked]
```

The current frontend foundation intentionally does not capture camera images or perform biometric matching. The backend must authenticate the kiosk and decide whether an attendance action is permitted; the UI is not an authorization boundary.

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

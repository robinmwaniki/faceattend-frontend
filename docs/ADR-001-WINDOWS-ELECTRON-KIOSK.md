# ADR-001: Windows kiosk delivery as an installed Electron application

- **Status:** Accepted for implementation; production rollout remains gated.
- **Date:** 2026-12-28
- **Decision owners:** FaceAttend project maintainers

## Context

The current kiosk UI is a React/Vite browser application. The backend authenticates a registered kiosk using a long-lived device secret in request headers. A normal browser renderer cannot use Windows DPAPI or Windows Credential Manager directly. Persisting the secret in browser storage, cookies, a Vite environment variable, or a renderer-accessible file would expose it to the web origin and its JavaScript execution context.

The target kiosk operating system is Windows.

## Decision

Keep the existing React application as the shared UI, but deliver the kiosk as an installed, signed Windows desktop application using Electron. Continue to deliver HR, Super Admin, and employee portals as web applications.

The Electron main process will own kiosk credentials, backend authentication, session verification, and heartbeat requests. On Windows, credential material will be protected using Electron `safeStorage` (Windows DPAPI-backed). The React renderer will receive only a narrow, non-secret status interface through a context-isolated preload bridge.

## Required security boundaries

1. Set `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true` for the renderer.
2. Expose only explicit, typed IPC operations. Never expose generic IPC send/invoke, filesystem access, shell access, arbitrary HTTP requests, or credential readback to the renderer.
3. Keep the device secret and all kiosk-authentication headers in the main process. Do not return credentials, raw headers, or secret-bearing errors through IPC.
4. Require `safeStorage.isEncryptionAvailable()` before storing or using persisted credentials. Fail closed if protected storage is unavailable; never fall back to plaintext or browser storage.
5. Restrict navigation, new windows, permissions, and content security policy to the packaged application. Do not load remote executable content into the privileged renderer.
6. Request camera permission only after the backend confirms an active registered kiosk and an operator explicitly starts the preview. The desktop shell does not enable recognition or attendance submission.
7. Sign distributable installers and updates. Define update authenticity, rollback, recovery, device ownership, and revocation procedures before pilot rollout.
8. Keep logs and telemetry free of secrets, authentication headers, frames, biometric templates, and personal attendance data.

## Provisioning dependency

The current backend credential issuance flow returns a raw secret once to the administrator-facing web UI. That is not yet an acceptable desktop enrollment channel. Do not paste the long-lived secret into the kiosk renderer, browser storage, command-line arguments, environment variables, tickets, or logs.

A separate, short-lived, single-use enrollment authorization flow must be designed with the backend team. It must bind enrollment to a pending registered device, authenticate the operator, deliver the device credential over an authenticated encrypted channel directly to the desktop main process, and produce auditable enrollment/revocation events. No such endpoint is assumed to exist. The kiosk remains in setup/unavailable state until this cross-repository work is implemented and reviewed.

## Consequences

- The frontend repository will contain the Electron shell, preload bridge, Windows packaging configuration, and tests alongside the existing React UI.
- The existing web portals remain browser-deployed and do not gain access to kiosk credentials.
- The first implementation milestones are shell hardening, a non-secret renderer contract, protected storage, and automated tests. Secure enrollment and production kiosk activation are separate gated milestones.
- Physical Windows kiosk validation, installer signing, update testing, and security review remain mandatory before pilot use.

# Windows kiosk desktop shell

This directory contains the first hardened Electron shell foundation for the Windows kiosk. It is deliberately not wired to credential enrollment, backend session authentication, heartbeat, camera access, recognition, or attendance submission.

## Security model

- Main process owns OS-protected credential storage and will own all kiosk-authenticated backend requests.
- `credential-store.cjs` uses Electron `safeStorage`; on Windows, Electron uses Windows DPAPI. It refuses to persist on non-Windows platforms or when encryption is unavailable.
- The encrypted envelope is written under Electron's per-user `userData` directory. Plaintext fallback is prohibited.
- Preload exposes only `getStatus` and `onStatusChange`; it does not expose raw IPC, filesystem, shell, credentials, generic fetch, or arbitrary channels.
- Renderer uses context isolation, sandboxing, disabled Node integration, and restrictive navigation/CSP.
- Camera/microphone permissions are denied in this initial shell. A future implementation must add a narrow permission gate only after secure device enrollment and backend active-session confirmation.

## Current limitation

The Electron package dependency and signed installer pipeline are not yet enabled. This keeps the current browser deployment and dependency lockfile unchanged while the shell's security primitives and Node-based tests are reviewed. The next packaging step must add a pinned Electron version, update the npm lockfile through a real npm install, configure Windows-only packaging, and validate the resulting installer on a physical Windows device.

## Development contract

The development renderer is allowed only at `http://127.0.0.1:5173`. A packaged application loads the local Vite production output at `dist/index.html`. Never point the privileged renderer at a remote website.

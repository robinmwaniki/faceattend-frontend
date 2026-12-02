# Claude Code Instructions — FaceAttend Frontend

## Project role

This repository contains the React-based interfaces for FaceAttend, a kiosk-only employee attendance platform for one company at one physical location, with 500+ employees and multiple registered kiosks.

The frontend is an untrusted presentation client. It is not an authorization boundary and must never become the authority for employee identity, kiosk identity, attendance policy, recognition decisions, or attendance records.

Before substantial work, read:
- `README.md`
- Existing kiosk UI/security documentation under `docs/`
- Relevant API contracts and the backend architecture documentation when changing integration behavior

## Technology and commands

- Node.js 22.12.0 or newer
- React 19
- TypeScript (strict)
- Vite 7
- Vitest and Testing Library
- ESLint / TypeScript ESLint

Install and run locally:

```bash
npm install
cp .env.example .env
npm run dev
```

Run all quality checks:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

CI also runs `npm audit --audit-level=high` and the OSV dependency scan. Do not claim a test or build passed unless you ran it or verified CI.

## Frontend conventions

- Use TypeScript types for API payloads, component props, and shared state. Avoid `any`; use runtime validation for untrusted external data where appropriate.
- Keep components focused and reusable. Separate presentation from API communication and domain-specific state.
- Use the existing shared API client; preserve its timeout and standardized error-handling behavior.
- Represent loading, success, empty, offline, unauthorized, and error states explicitly. Do not silently convert failures into success states.
- Build accessible interfaces: semantic HTML, keyboard operation, visible focus, labels, useful error messages, and appropriate contrast.
- Keep layouts responsive for the kiosk display sizes that are actually supported; do not assume hardware dimensions that have not been selected.
- Add or update component and behavior tests for meaningful UI changes. Prefer Testing Library queries that reflect user-visible behavior.
- Avoid unnecessary dependencies. Check bundle impact, maintenance status, security advisories, and license before adding one.

## Security and privacy boundaries

- Never place kiosk credentials, private keys, API secrets, or other sensitive values in `VITE_*` variables. Vite exposes these values to browser code.
- Do not implement client-side authorization as a substitute for backend authorization.
- Do not trust a client-side `faceMatched`, employee ID, kiosk ID, timestamp, or liveness flag as proof of identity or permission.
- Do not enable phone/personal-device attendance. Attendance is restricted to registered kiosks.
- Do not retain raw camera frames, face images, embeddings, or biometric templates in browser storage, logs, analytics, error reports, or local caches.
- Do not add camera capture, enrollment, recognition, or attendance submission until the backend contract, approved kiosk runtime/security model, privacy review, and relevant issues explicitly authorize the work.
- The backend must authenticate the kiosk independently and make the final attendance decision.
- Use only non-secret configuration in browser environment variables, such as the backend base URL.

## API integration

- Treat all API responses as untrusted input and handle non-2xx responses consistently.
- Do not fabricate successful attendance events when the backend is unavailable.
- Do not retry non-idempotent operations blindly. Follow the API's idempotency contract.
- Propagate correlation/request identifiers when the API contract requires them, without exposing secrets.
- Keep frontend types synchronized with documented backend contracts; do not guess undocumented fields or status values.

## Engineering workflow

- `main` is the release branch; `develop` is the integration branch.
- Create issue-scoped branches such as `feature/issue-<number>-<description>` from `develop`.
- Open focused pull requests into `develop`; include tests and documentation for behavior changes.
- Do not commit directly to `main` or `develop`, force-push shared branches, or bypass required checks.
- Run lint, typecheck, tests, production build, and dependency/security checks relevant to the change.
- Review the diff for accidental secrets, unrelated edits, generated build output, and accessibility regressions.
- A missing CI check is not a passing check. Do not merge with failing or pending required checks.

## Scope discipline

Do not invent kiosk hardware capabilities, device credential storage, biometric flows, or product behavior. If the backend contract or product requirement is unclear, document the gap and ask for clarification rather than implementing a guessed flow.

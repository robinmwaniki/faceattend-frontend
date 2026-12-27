# HR attendance review and correction workflow

## Access and data source

The `/admin/attendance` route is for HR Manager and Super Admin accounts. The backend remains authoritative: list, approve and reject requests are protected by role checks, and the requester cannot approve their own correction. Client-side role checks are only a navigation safeguard.

Attendance sessions are read from the backend's paginated attendance API. Correction requests are read from the backend's audited correction workflow. The UI does not create attendance events or directly update session timestamps.

## Attendance review

- Filter sessions by Africa/Nairobi business date, open/closed status and employee reference.
- Session check-in/check-out instants are stored as UTC by the backend and formatted in `Africa/Nairobi` for display.
- Corrected values are marked; duration and late/early values are derived from authoritative backend records.
- Empty, loading, error, expired-session and retry states are visible.

## Correction approval

Each correction card shows:
- Original and requested timestamp values.
- Employee/session reference and required requester reason.
- Request creation time and correlation ID for audit tracing.
- Requester identity and, after review, reviewer identity, review timestamp and review note.

Approving or rejecting a pending request requires a confirmation prompt. Review notes are optional and bounded by the backend. A successful decision refreshes the current request list. The backend preserves immutable source attendance events and records request/approval/rejection in the append-only audit chain.

## Search and pagination

Attendance sessions support server-side date/status/employee-reference filters and pagination. Correction search is scoped to the currently loaded page; server-side status filtering and pagination remain authoritative. Use the request ID, session ID, employee reference or reason to narrow the current page.

## Security and privacy

- Never use a client-supplied employee identifier as proof of authorization.
- Do not expose kiosk secrets, authentication tokens, raw biometric material, images, embeddings or recognition scores.
- Error messages are shown as operational feedback and do not grant additional access.
- On access-token expiry, the review data is cleared and the operator must sign in again.

The backend correction API and validation rules are documented in `docs/api/ATTENDANCE_CORRECTION_API.md`.

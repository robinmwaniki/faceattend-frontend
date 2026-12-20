# Kiosk fleet administration

The protected kiosk management screen is available at `/admin/kiosks`. It uses the existing backend `/api/v1/kiosks` API and supports registration, editing, status filtering, pagination, activation, suspension, reactivation and revocation.

## Authorization and security

- The portal requires a backend login with the Super Admin role. This matches the backend kiosk-management policy. The backend independently enforces kiosk-management permissions on every endpoint; frontend role checks are only a navigation/accessibility aid.
- Access tokens are kept in React component memory only. Reloading the page requires a new login.
- Kiosk lifecycle actions use explicit backend endpoints. Revocation requires confirmation and the backend revokes active kiosk credentials as part of the same operation.
- The portal does not issue, display or store kiosk credentials. Credential provisioning remains a separate controlled workflow.
- The portal does not collect camera images, face templates, embeddings or recognition results.

## Device status

The list displays the backend's heartbeat-derived stale flag, last-seen instant and reported software version. Timestamps are formatted in `Africa/Nairobi`; the backend remains authoritative for the stored UTC instants.

## Failure behavior

Unauthorized requests clear the local session. API errors are surfaced without exposing raw response bodies. Network timeouts and unavailable service responses are shown as actionable errors. Empty results and pagination boundaries are explicit.

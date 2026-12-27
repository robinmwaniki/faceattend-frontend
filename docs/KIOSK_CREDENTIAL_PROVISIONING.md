# Kiosk credential provisioning

Kiosk credentials are managed only by the Super Admin kiosk administration workflow.

## Provisioning

1. Register the kiosk and verify its physical device ID and assigned location.
2. Open the kiosk's Credentials panel.
3. Issue a credential only when the kiosk has no active credential.
4. The backend returns the raw secret once. Copy it directly into the approved protected kiosk secret store and complete device enrollment.
5. Hide the secret or close the panel after provisioning. The UI keeps it in component memory only; it does not write it to localStorage, sessionStorage, logs or analytics.
6. Verify the kiosk can authenticate and send a heartbeat before operational handover.

The credential metadata endpoint returns credential IDs and issue/revocation state only. It never returns the secret or its hash.

## Rotation and revocation

- Rotation requires explicit confirmation. The backend revokes the old credential and issues a new secret in one transaction. Store the new secret before returning the kiosk to service.
- Revocation requires explicit confirmation. A revoked credential cannot authenticate again.
- Revoking a kiosk also revokes all active credentials. The fleet UI allows metadata review but does not offer new credentials for suspended or revoked kiosks.
- The backend records issue, rotation and revocation events in the append-only audit log.

## Handling requirements

- Never include a kiosk secret in screenshots, support tickets, email, chat, logs or browser storage.
- If the secret is lost, rotate it; it cannot be retrieved from the metadata endpoint.
- If a device is suspected compromised, suspend/revoke it first, then replace it with a newly registered device and credential.
- Credentials are not employee identities and do not grant HR or Super Admin privileges.

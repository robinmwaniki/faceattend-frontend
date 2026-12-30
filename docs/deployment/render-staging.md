# Render staging deployment

The frontend is deployed as a Render Static Site from the `develop` branch.

## Build settings

- Build command: `npm ci && npm run build`
- Publish directory: `dist`
- Required public environment variable: `VITE_API_BASE_URL`, set to the HTTPS URL of the matching staging backend.

The `public/_redirects` rule is copied into the build output by Vite. It sends direct requests for application routes such as `/admin`, `/admin/kiosks`, and `/my/attendance` to `index.html`, allowing the client-side route selection to run after a refresh or direct link.

Do not put credentials, private keys, database URLs, or kiosk secrets in frontend environment variables. Vite variables are bundled into public browser assets.

## Staging boundaries

Use only synthetic staging data. The browser kiosk landing page does not provide Windows Electron enrollment or protected device credential storage; those workflows require the packaged Windows desktop application. Face recognition and biometric attendance remain disabled until the required model, privacy, licensing, and security approvals are complete.

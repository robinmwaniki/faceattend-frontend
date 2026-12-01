# FaceAttend Frontend

React-based interfaces for FaceAttend, a kiosk-only employee attendance platform for one company operating multiple registered kiosks at one physical location.

## Planned stack

- React
- TypeScript
- Vite
- Accessible, responsive UI components

## Planned interfaces

- Employee attendance kiosk experience
- HR and system administration dashboard
- Employee and department management
- Kiosk administration and health monitoring
- Attendance review, corrections and reporting

## Security principles

- The kiosk interface must not be treated as a security boundary.
- The backend independently authenticates registered kiosk devices and enforces authorization.
- Device credentials must not be embedded in browser JavaScript or committed to this repository.
- Do not store biometric templates or raw face images in frontend storage.
- Personal devices must not be able to clock attendance.

A desktop kiosk wrapper may be evaluated so device credentials can use operating-system secure storage. The choice between Tauri and Electron is not final.

## Repository status

Foundation work has not started. UI flows, API contracts, accessibility requirements and kiosk deployment constraints must be agreed before feature implementation.

## Development

The `develop` branch is the integration branch. `main` is the production/release branch. Feature branches should reference a GitHub issue and target `develop`.

Do not commit secrets, real employee data, biometric samples or production credentials.

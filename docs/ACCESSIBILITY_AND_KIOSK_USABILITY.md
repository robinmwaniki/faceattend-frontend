# Accessibility and kiosk usability review

## Automated checks already in the frontend

- `src/styles.accessibility.test.ts` guards the shared stylesheet's visible focus indicator, 44-pixel native-control target baseline, reduced-motion override, forced-colors treatment, narrow-screen breakpoints and horizontally scrollable HR data tables. These are source-level regression checks; they do not measure rendered geometry or certify browser behavior.\n- `src/accessibility-contrast.test.ts` calculates WCAG relative luminance and contrast ratios for the documented secondary text and primary action colors against white, failing if either drops below 4.5:1. This covers only those explicit color pairs, not every rendered component/state.
- `src/App.test.tsx` checks the kiosk status region, accessible status announcements and the kiosk's setup/offline/maintenance/error states.
- `src/components/AdminPortal.test.tsx` checks labelled sign-in controls, role-denial feedback and HR employee workflows.
- `src/components/KioskAdminPortal.test.tsx` checks labelled sign-in controls, role denial, explicit confirmation for lifecycle changes and status announcements.
- `src/components/EmployeeAttendancePortal.test.tsx` checks role restrictions, the named attendance table, keyboard-focusable scroll region, empty state and retryable error state.
- The stylesheet provides visible keyboard focus, reduced-motion handling, forced-colors focus treatment, responsive layouts and a 44 CSS-pixel baseline for buttons and form controls.

## Contrast and target-size corrections

Secondary text colors `#627d98` and `#829ab1` were replaced with `#486581` where they appeared as text. Against white, `#486581` has a contrast ratio of approximately 6.08:1, exceeding WCAG 2.2 AA's 4.5:1 requirement for normal text. The kiosk fleet's small action-button variant now retains a 44-pixel minimum height instead of dropping to 36 pixels.

The primary teal `#176b87` has approximately 6.02:1 contrast against white. These calculations are for the stated foreground/background pairs; they do not certify every state, overlay or rendered combination.

## Keyboard access for horizontally scrollable records

The employee attendance table's horizontal scroll container is a named region with `tabIndex=0`, allowing keyboard users to move focus to the container and scroll its wide table using supported browser keyboard behavior. A component regression test asserts both the accessible region name and focusability. The shared focus-visible rule supplies its visible focus indicator.

Apply the same named, keyboard-focusable region pattern to any additional wide data table when those screens are updated. Do not assume that a scrollable container is keyboard reachable merely because it has `overflow-x: auto`.

## Manual verification checklist

Run this checklist on a physical kiosk touchscreen and with desktop keyboard/screen-reader tools before pilot approval:

1. View each route at 320, 375, 768, 1024 and 1440 CSS-pixel widths; verify there is no clipped primary action or unintended page-level horizontal scroll. Tables may scroll within their labelled table container.
2. Navigate every control using Tab, Shift+Tab, Enter, Space and arrow keys where native controls apply. Confirm focus remains visible and follows the visual reading order. For wide tables, focus the named scroll region and verify horizontal scrolling is possible without a pointer.
3. Test with NVDA + Firefox/Chrome and VoiceOver + Safari. Confirm page headings, form labels, table headers, status/error announcements and disabled states are announced.
4. Measure interactive targets, including small table actions, on the actual kiosk. Confirm at least 44 by 44 CSS pixels where practical and enough spacing to prevent adjacent activation.
5. Test 200% browser zoom, Windows forced-colors/high-contrast mode and reduced-motion preference.
6. Confirm all attendance timestamps are displayed in `Africa/Nairobi`; backend timestamps remain authoritative UTC instants.
7. Verify loading, empty, permission-denied, network-error, retry and expired-session states. Ensure no attendance action is offered when kiosk registration or connectivity is unverified.

## Evidence and limitations

The automated component tests run in CI and provide regression evidence for semantic roles and key user states. This repository change does not claim that a physical kiosk, assistive-technology session, production screen-reader audit or real-world touch-target measurement has been performed. Record device/browser/assistive-technology versions, operator, date, screenshots or test artifacts, and remediation before marking the manual review complete.

# FaceAttend frontend accessibility review

## Review scope

This first pass covers the kiosk landing and status screens. The HR portal, fleet management, attendance dashboard, employee self-service and correction screens must be reviewed in their respective feature PRs before the overall accessibility issue is closed.

## Implemented checks

- Visible keyboard focus: links and form controls use a high-visibility focus outline.
- Touch target baseline: buttons, inputs, selects and textareas have a minimum 44 CSS-pixel height.
- Status announcements: kiosk status changes use a polite live region with atomic announcements.
- Contrast: muted kiosk labels and footer text use a darker neutral foreground.
- Responsive header: the kiosk header can wrap instead of overflowing at narrow viewport widths.
- Reduced motion: the existing reduced-motion media query remains enabled.
- Forced colors: focus indicators and status panel borders remain visible in high-contrast modes.

## Manual verification checklist

Run these checks in Chrome and at least one screen reader (NVDA with Firefox or Chrome is a suitable Windows baseline):

1. Navigate the kiosk screen using Tab and Shift+Tab. Confirm focus is always visible and the brand link is reachable.
2. Confirm the page has one main landmark, a labelled welcome section, a status region, and a footer landmark.
3. Use the screen reader to verify the kiosk status title and description are announced as one polite update.
4. Test viewport widths of 320, 375, 768, 1024 and 1440 CSS pixels. Confirm no horizontal page overflow and that text remains readable.
5. Test browser zoom at 200% and 400%; content must remain available without clipping or loss of functionality.
6. Enable Windows High Contrast / forced-colors mode and confirm status boundaries and keyboard focus remain visible.
7. Verify reduced-motion preference does not introduce unnecessary animations.
8. Measure text and control contrast against WCAG 2.2 AA; normal text target is at least 4.5:1 and large text at least 3:1.
9. Test the kiosk on its actual touch display. Confirm interactive targets are at least 44 by 44 CSS pixels and spaced to avoid accidental activation.

## Automated coverage

The kiosk tests assert the semantic status role and explicit `aria-live="polite"` / `aria-atomic="true"` behavior. CI also runs the TypeScript checks, ESLint, unit tests and production build.

## Known limitations

- Automated DOM tests do not prove screen-reader announcement quality, real-device touch usability, visual contrast in all themes, or 200–400% zoom behavior.
- The kiosk currently has no attendance submission controls; those must be evaluated when the trusted kiosk workflow is implemented.
- This is not a complete system-wide accessibility sign-off. Review every new admin and employee-facing screen before closing issue #11.

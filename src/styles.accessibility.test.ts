import { describe, expect, it } from "vitest";
import styles from "./styles.css?raw";

describe("global accessibility stylesheet safeguards", () => {
  it("preserves a visible focus indicator for keyboard-operable controls", () => {
    expect(styles).toMatch(/:where\(a, button, input, select, textarea, \[tabindex\]\):focus-visible/);
    expect(styles).toMatch(/outline:\s*3px solid/);
  });

  it("keeps native interactive controls at the 44px touch-target baseline", () => {
    expect(styles).toMatch(/button, input, select, textarea\s*\{[^}]*min-height:\s*44px/s);
  });

  it("retains reduced-motion support", () => {
    expect(styles).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    expect(styles).toMatch(/animation-duration:\s*\.01ms\s*!important/);
    expect(styles).toMatch(/transition-duration:\s*\.01ms\s*!important/);
  });

  it("retains forced-colors focus and panel boundaries", () => {
    expect(styles).toMatch(/@media\s*\(forced-colors:\s*active\)/);
    expect(styles).toMatch(/outline:\s*3px solid Highlight/);
    expect(styles).toMatch(/border:\s*1px solid CanvasText/);
  });

  it("retains narrow-screen layouts and scrollable data tables", () => {
    expect(styles).toMatch(/@media\s*\(max-width:\s*600px\)/);
    expect(styles).toMatch(/@media\s*\(max-width:\s*700px\)/);
    expect(styles).toMatch(/\.admin-table-wrap\s*\{[^}]*overflow-x:\s*auto/s);
  });
});

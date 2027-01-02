import { describe, expect, it } from "vitest";
import styles from "./styles.css?raw";

function relativeLuminance(hex: string): number {
  const channels = hex.match(/[\da-f]{2}/gi);
  if (!channels || channels.length !== 3) {
    throw new Error(`Expected a six-digit hex color, received ${hex}`);
  }

  const [red, green, blue] = channels.map((channel) => {
    const value = Number.parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  if (red === undefined || green === undefined || blue === undefined) {
    throw new Error("Expected red, green and blue color channels");
  }

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(foreground: string, background: string): number {
  const luminances = [
    relativeLuminance(foreground),
    relativeLuminance(background),
  ].sort((left, right) => right - left);

  const [lighter, darker] = luminances;
  if (lighter === undefined || darker === undefined) {
    throw new Error("Expected two color luminance values");
  }

  return (lighter + 0.05) / (darker + 0.05);
}

describe("documented accessibility text contrast", () => {
  it("keeps the shared secondary text color at WCAG AA contrast on white", () => {
    expect(styles).toContain("#486581");
    expect(contrastRatio("#486581", "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the primary action color at WCAG AA contrast on white", () => {
    expect(styles).toContain("#176b87");
    expect(contrastRatio("#176b87", "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });
});

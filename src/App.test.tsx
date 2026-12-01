import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "./App";

describe("kiosk landing screen", () => {
  it("explains that the kiosk must be registered before attendance is available", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Good day." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Kiosk setup required" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Attendance is unavailable");
  });
});

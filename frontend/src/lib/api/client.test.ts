import { describe, expect, it } from "vitest";

import { reportFilename } from "./client";

describe("reportFilename", () => {
  it("reads the plain file name the backend sends", () => {
    expect(reportFilename('attachment; filename="sales-2025-summary.csv"')).toBe(
      "sales-2025-summary.csv",
    );
  });

  it("falls back when the header is missing or unexpected", () => {
    expect(reportFilename(null)).toBe("nexus-bi-summary.csv");
    expect(reportFilename("attachment")).toBe("nexus-bi-summary.csv");
    expect(reportFilename('attachment; filename="../x/evil.csv"')).toBe("nexus-bi-summary.csv");
  });
});

import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { StatPanel } from "../src/components/panels/StatPanel";

describe("StatPanel", () => {
  it("renders title, formatted value, and unit correctly", () => {
    render(
      <StatPanel
        title="Total Revenue"
        value={125000.5}
        metric="revenue"
        config={{ prefix: "$", unit: "USD" }}
      />
    );

    expect(screen.getByText("Total Revenue")).toBeInTheDocument();
    expect(screen.getByText("$125,000.5")).toBeInTheDocument();
    expect(screen.getByText("USD")).toBeInTheDocument();
    expect(screen.getByText("Metric: revenue")).toBeInTheDocument();
  });
});

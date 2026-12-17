import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it } from "vitest";

import { SignalStrip } from "./SignalStrip";

const SIGNALS = [
  { signal: "S001", value: 0.2 },
  { signal: "S002", value: null },
  { signal: "S003", value: -4 },
];

function Example() {
  const [selected, setSelected] = useState(0);
  return (
    <SignalStrip
      label="Part 7"
      signals={SIGNALS}
      steps={[1, 2, 3, 5]}
      describe={(value) => `${value} from usual`}
      selected={selected}
      onSelect={setSelected}
    />
  );
}

it("says each signal in words as the arrow keys move", async () => {
  render(<Example />);
  const strip = screen.getByRole("slider", { name: "Part 7" });
  expect(strip).toHaveAttribute("aria-valuetext", "S001, 0.2 from usual");
  await userEvent.tab();
  await userEvent.keyboard("{End}");
  expect(strip).toHaveAttribute("aria-valuetext", "S003, -4 from usual");
});

it("never hides a missing measurement", async () => {
  render(<Example />);
  expect(screen.getByText("Gap: not measured (1)")).toBeInTheDocument();
  await userEvent.tab();
  await userEvent.keyboard("{ArrowRight}");
  expect(screen.getByRole("slider")).toHaveAttribute("aria-valuetext", "S002, not measured");
});

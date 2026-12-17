import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { ChoiceField } from "./filters";
import { HoldoutResult } from "./HoldoutResult";
import { Failed, Loading } from "./states";

it("shows the holdout result with its interval and what chance looks like", () => {
  render(
    <HoldoutResult
      caution={{
        message: "Not shown to work.",
        holdout_roc_auc: { value: 0.539, low: 0.425, high: 0.65 },
      }}
    />,
  );
  const result = screen.getByRole("complementary", { name: "How far to trust these scores" });
  expect(result).toHaveTextContent("Not shown to work.");
  expect(result).toHaveTextContent("0.539 (0.425 to 0.650)");
  expect(result).toHaveTextContent("0.5, chance");
});

it("never leaves a choice empty", async () => {
  const change = vi.fn();
  render(
    <ChoiceField
      label="Show"
      value="a"
      onChange={change}
      options={[
        { value: "a", label: "First" },
        { value: "b", label: "Second" },
      ]}
    />,
  );
  await userEvent.click(screen.getByRole("radio", { name: "First" }));
  expect(change).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("radio", { name: "Second" }));
  expect(change).toHaveBeenCalledWith("b");
});

it("announces loading and failure, and offers a way on", async () => {
  const retry = vi.fn();
  render(
    <>
      <Loading label="Loading signals" height={80} />
      <Failed title="Could not load" action={{ label: "Try again", run: retry }}>
        Check the API.
      </Failed>
    </>,
  );
  expect(screen.getByRole("status")).toHaveTextContent("Loading signals");
  expect(screen.getByRole("alert")).toHaveTextContent("Could not load");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledOnce();
});

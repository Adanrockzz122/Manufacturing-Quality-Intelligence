import { describe, expect, it } from "vitest";

import { addressOf, insideAddress, nameOf } from "./about";

it.each([
  ["signal:S060", "S060", "/signals?signal=S060#signal"],
  ["part:12", "part 12", "/parts/12"],
  ["period:3", "period 4", "/overview?period=4"],
  ["event:2", "event 2", "/changes/2"],
])("reads %s", (about, name, address) => {
  expect(nameOf(about)).toBe(name);
  expect(addressOf(about)).toBe(address);
});

describe("addresses used as evidence", () => {
  const here = "http://localhost:8080";
  it.each([
    ["http://localhost:8080/signals?signal=S060", "/signals?signal=S060"],
    ["/drift", "/drift"],
    ["https://evil.example/x", undefined],
    ["//evil.example/x", undefined],
    ["javascript:alert(1)", undefined],
    ["http://localhost:8080/", undefined],
  ])("judges %s", (text, expected) => {
    expect(insideAddress(text, here)).toBe(expected);
  });
});

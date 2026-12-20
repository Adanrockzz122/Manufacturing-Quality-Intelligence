import { expect, it } from "vitest";

import { inside } from "../lib/address";
import { canonical, fileFor } from "./answers";

const index = {
  get: {
    "signals/#": { settings: [""], of: ["S060"] },
    "parts/#": { settings: ["usual=before", "usual=whole"], of: ["1398"] },
  },
  post: { 'ask {"question":"Why?"}': "post/3" },
  personal: ["records", "events/#/similar"],
};
const find = (method: string, path: string, query = "", body = "", saved = false) =>
  fileFor(index, method, path, query, body, saved);

it("finds the file of a usual request", () => {
  expect(find("GET", "signals/S060")).toBe("signals/S060");
  expect(find("GET", "parts/1398", "usual=whole")).toBe("parts/1398~usual-whole");
  expect(find("POST", "ask", "", '{ "question": "Why?" }')).toBe("post/3");
});

it("leaves anything else to Python", () => {
  expect(find("GET", "signals/S060", "limit=3")).toBeUndefined();
  expect(find("GET", "signals/S999")).toBeUndefined();
  expect(find("GET", "compare", "first=1")).toBeUndefined();
  expect(find("POST", "ask", "", '{"question":"What?"}')).toBeUndefined();
  expect(find("POST", "ask", "", "not JSON")).toBeUndefined();
  expect(find("DELETE", "records/1")).toBeUndefined();
});

it("asks Python for saved things only once something was saved", () => {
  expect(find("GET", "records", "kind=note")).toBe("records");
  expect(find("GET", "events/2/similar")).toBe("events/2/similar");
  expect(find("GET", "records", "kind=note", "", true)).toBeUndefined();
});

it("writes a request in one way, whatever the order of its parts", () => {
  expect(canonical({ b: [1, null], a: { d: "é", c: undefined } })).toBe(
    '{"a":{"d":"é"},"b":[1,null]}',
  );
});

it("puts an address in the folder of the site once", () => {
  expect(inside("/parts/3", "/site/")).toBe("/site/parts/3");
  expect(inside("/site/parts/3", "/site/")).toBe("/site/parts/3");
  expect(inside("/parts/3", "/")).toBe("/parts/3");
  expect(inside("https://example.org/", "/site/")).toBe("https://example.org/");
});

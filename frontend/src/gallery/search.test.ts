import { expect, it } from "vitest";

import { readGallerySearch } from "./search";

it("keeps a valid address", () => {
  const search = {
    view: "part",
    find: "S06",
    shiftedOnly: true,
    compact: true,
    sort: "missing",
    descending: false,
    signal: 12,
  };
  expect(readGallerySearch(search)).toEqual(search);
});

it.each([{}, { signal: 0 }, { signal: "x" }, { sort: "nonsense", view: 3, find: 9 }])(
  "replaces anything unusable: %o",
  (raw) => {
    expect(readGallerySearch(raw)).toMatchObject({
      view: "process",
      find: "",
      sort: "shift",
      signal: 60,
    });
  },
);

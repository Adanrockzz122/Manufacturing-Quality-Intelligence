export const VIEWS = ["part", "process"] as const;
export const SORTS = ["signal", "shift", "effect", "missing"] as const;

export interface GallerySearch {
  view: (typeof VIEWS)[number];
  find: string;
  shiftedOnly: boolean;
  compact: boolean;
  sort: (typeof SORTS)[number];
  descending: boolean;
  signal: number;
}

/** Reads an address, replacing anything unusable with its default. */
export function readGallerySearch(raw: Record<string, unknown>): GallerySearch {
  const signal = Number(raw.signal);
  return {
    view: VIEWS.find((view) => view === raw.view) ?? "process",
    find: typeof raw.find === "string" ? raw.find.slice(0, 10) : "",
    shiftedOnly: raw.shiftedOnly === true,
    compact: raw.compact === true,
    sort: SORTS.find((sort) => sort === raw.sort) ?? "shift",
    descending: raw.descending !== false,
    signal: Number.isInteger(signal) && signal >= 1 && signal <= 590 ? signal : 60,
  };
}

export const GALLERY_DEFAULTS = readGallerySearch({});

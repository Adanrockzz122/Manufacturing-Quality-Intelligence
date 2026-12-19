const percentFormat = new Intl.NumberFormat("en-GB", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const countFormat = new Intl.NumberFormat("en-GB");
const readingFormat = new Intl.NumberFormat("en-GB", { maximumSignificantDigits: 4 });
const dayFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const momentFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/** A real minus sign, as wide as a plus, and none before a value that rounds to zero. */
const minus = (text: string) => text.replace(/^-(?=[0.,]*%?$)/, "").replace("-", "−");

export const percent = (share: number) => minus(percentFormat.format(share));
export const count = (n: number) => minus(countFormat.format(n));
export const fixed = (n: number, digits: number) => minus(n.toFixed(digits));

/** SECOM times carry no zone. Reading them as UTC shows them exactly as recorded. */
export const asDate = (iso: string) =>
  new Date(/(Z|[+-]\d\d:\d\d)$/.test(iso) || iso.length === 10 ? iso : `${iso}Z`);

export const day = (iso: string) => dayFormat.format(asDate(iso));
export const moment = (iso: string) => momentFormat.format(asDate(iso));
const stampFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });
/** When someone did something in the product, in their own time zone. */
export const stamp = (iso: string) => stampFormat.format(new Date(iso));
export const span = (start: string, end: string) => `${day(start)} to ${day(end)}`;

/** Signals differ by many orders of magnitude, so each value keeps four significant digits. */
export const reading = (value: number) => minus(readingFormat.format(value));

/** Periods count from zero in the data and from one for people. */
export const periodName = (period: number) => `Period ${period + 1}`;

/** Two decimals with a sign, except that anything rounding to zero has none. */
export function signed(value: number) {
  const size = Math.abs(value).toFixed(2);
  return size === "0.00" ? size : `${value > 0 ? "+" : "−"}${size}`;
}

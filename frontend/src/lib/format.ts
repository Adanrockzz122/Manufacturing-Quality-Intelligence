const percentFormat = new Intl.NumberFormat("en-GB", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const countFormat = new Intl.NumberFormat("en-GB");
const dayFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export const percent = (share: number) => percentFormat.format(share);
export const count = (n: number) => countFormat.format(n);
export const fixed = (n: number, digits: number) => n.toFixed(digits);

/** SECOM times carry no zone. They are shown exactly as recorded. */
export const day = (iso: string) =>
  dayFormat.format(new Date(/(Z|[+-]\d\d:\d\d)$/.test(iso) || iso.length === 10 ? iso : `${iso}Z`));

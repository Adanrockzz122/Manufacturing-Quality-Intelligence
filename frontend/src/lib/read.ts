/** Helpers for address state: anything unusable falls back to the usual value. */
import { SIGNAL_NAMES } from "../features/search";

export const signalFrom = (raw: unknown) => SIGNAL_NAMES.find((name) => name === raw);

export const whole = (raw: unknown, low: number, high: number, usual: number) =>
  typeof raw === "number" && Number.isInteger(raw) && raw >= low && raw <= high ? raw : usual;

export const between = (raw: unknown, low: number, high: number, usual: number) =>
  typeof raw === "number" && raw >= low && raw <= high ? raw : usual;

export const one = <T extends string | number>(raw: unknown, from: readonly T[], usual: T) =>
  from.find((value) => value === raw) ?? usual;

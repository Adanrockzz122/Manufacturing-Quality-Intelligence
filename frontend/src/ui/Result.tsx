import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { Failed, Loading } from "./states";

/** What the API said went wrong, if it said anything. */
export function problemIn(error: unknown): string {
  if (typeof error === "object" && error !== null && "error" in error) {
    const { error: detail } = error;
    if (
      typeof detail === "object" &&
      detail !== null &&
      "message" in detail &&
      typeof detail.message === "string"
    )
      return detail.message;
  }
  return "The API did not answer. Check that it is running.";
}

interface Props<T> {
  query: UseQueryResult<T, unknown>;
  /** What is being loaded, such as "failure rates". */
  what: string;
  /** Roughly the height of the finished content. */
  height: number;
  children: (data: T) => ReactNode;
}

/** Shows a query as loading, failed or finished, the same way everywhere. */
export function Result<T>({ query, what, height, children }: Props<T>) {
  if (query.isSuccess) return children(query.data);
  if (query.isPending) return <Loading label={`Loading ${what}`} height={height} />;
  return (
    <Failed
      title={`Could not load ${what}`}
      action={{ label: "Try again", run: () => void query.refetch() }}
    >
      {problemIn(query.error)}
    </Failed>
  );
}

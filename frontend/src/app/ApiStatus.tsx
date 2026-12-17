import { useQuery } from "@tanstack/react-query";

import { readyOptions } from "../api/client/@tanstack/react-query.gen";

export function ApiStatus() {
  const { isPending, isFetching, isSuccess, refetch } = useQuery(readyOptions());
  if (isPending) return <p className="text-sm text-muted">Checking results…</p>;
  if (isSuccess) return <p className="text-sm text-muted">Results available</p>;
  return (
    <p className="text-sm">
      Results unavailable.{" "}
      <button
        type="button"
        disabled={isFetching}
        onClick={() => void refetch()}
        className="text-accent underline underline-offset-2 disabled:opacity-50"
      >
        Try again
      </button>
    </p>
  );
}

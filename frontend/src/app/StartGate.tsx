import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";

import { startProgressOptions } from "../api/client/@tanstack/react-query.gen";
import { PageHeader } from "../ui/page";

/** The first start takes minutes. Until it is over, this says how far it has come. */
export function StartGate({ children }: { children: ReactNode }) {
  const queries = useQueryClient();
  const { data } = useQuery({
    ...startProgressOptions(),
    retry: false,
    refetchInterval: ({ state }) => (state.data && !state.data.done ? 2000 : false),
  });
  const preparing = data !== undefined && !data.done;
  useEffect(() => {
    // Anything asked for while results were being prepared failed, so it is asked for again.
    if (preparing)
      return () => void queries.resetQueries({ predicate: (q) => q.state.status === "error" });
    return undefined;
  }, [preparing, queries]);

  if (!preparing) return children;
  return (
    <>
      <PageHeader title={data.failed ? "The first start did not finish" : "Getting ready"}>
        {data.failed
          ? "It stopped at the step below and will try again. The log of the setup container says why."
          : "The first start downloads the data, rebuilds the published model and loads the results. It takes a few minutes. This page opens the product by itself."}
      </PageHeader>
      <p role="status" className="mb-2 font-medium">
        Step {data.step} of {data.steps}: {data.title}
      </p>
      <progress
        aria-label="Preparation"
        max={data.steps}
        value={data.step - 1}
        className="h-2 w-full max-w-prose accent-accent"
      />
    </>
  );
}

import { useQuery } from "@tanstack/react-query";

import { adaptationOptions, uncertaintyOptions } from "../../api/client/@tanstack/react-query.gen";
import { count, fixed, percent } from "../../lib/format";
import { Experimental } from "../../ui/labels";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";
import { SimpleTable } from "../../ui/SimpleTable";

const POLICY = {
  never: "Never refit",
  "every block": "Refit before each block, on everything so far",
  "recent only": "Refit before each block, on recent parts only",
} as const;

/** Two studies of the model, planned and committed before they were run. */
export function Refitting() {
  const adaptation = useQuery(adaptationOptions());
  const uncertainty = useQuery(uncertaintyOptions());
  return (
    <>
      <PageHeader title="Refitting" badge={<Experimental />}>
        Two studies of the model, each planned and committed before it was run. Both fit models on
        development parts only, and neither reads a result of the holdout parts.
      </PageHeader>
      <Section title="Would refitting have coped better?">
        <Result query={adaptation} what="the study" height={[250, 410]}>
          {(study) => (
            <>
              <p className="mb-4 max-w-prose">
                The later {count(study.parts)} development parts, with {count(study.failures)}{" "}
                failures, were cut into {study.blocks} blocks. Each block was ranked by the model
                each way would have had by then.
              </p>
              <SimpleTable
                head={[
                  "Way",
                  "ROC-AUC within blocks",
                  "Failures in the riskiest 20%",
                  "Against never refitting",
                ]}
                rows={study.policies.map((p) => [
                  POLICY[p.policy],
                  `${fixed(p.auc.value, 2)} (${fixed(p.auc.low, 2)} to ${fixed(p.auc.high, 2)})`,
                  `${percent(p.found.value)} (${percent(p.found.low)} to ${percent(p.found.high)})`,
                  p.policy === "never"
                    ? ""
                    : `${fixed(p.against_never.value, 3)} (${fixed(p.against_never.low, 3)} to ${fixed(p.against_never.high, 3)})`,
                ])}
                save={{
                  title: "Refitting compared",
                  summary: "Development parts only.",
                }}
              />
              <p className="mt-3 max-w-prose font-medium">
                {study.policies.some((p) => p.policy !== "never" && p.against_never.low > 0)
                  ? "One way did better than never refitting, beyond what chance explains."
                  : "No way can be told apart from never refitting: every interval of the difference includes zero."}
              </p>
              <p className="mt-2 max-w-prose text-sm text-muted">
                &ldquo;Recent only&rdquo; learns from the latest {count(study.recent)} parts. With
                so few failures, only a large difference could have shown. The published model is
                unchanged, and no change could be confirmed on SECOM, whose holdout has been used.
              </p>
            </>
          )}
        </Result>
      </Section>
      <Section title="How sure is each rank?">
        <Result query={uncertainty} what="the second study" height={[115, 180]}>
          {(study) => {
            const widths = study.parts.map((p) => p.rank_high - p.rank_low).sort((a, b) => a - b);
            const middle = widths[Math.floor(widths.length / 2)] ?? 0;
            const top = study.parts.filter(
              (p) => p.rank_middle <= Math.round(study.parts.length / 5),
            );
            const steady = top.filter((p) => p.rank_high - p.rank_low < 40).length;
            return (
              <>
                <p className="max-w-prose">
                  The model was fitted {count(study.refits)} times on development parts drawn again,
                  and each fit ranked the {count(study.parts.length)} holdout parts. Half of the
                  parts moved across more than <strong>{count(middle)}</strong> places. Of the{" "}
                  {count(top.length)} parts usually in the riskiest fifth, {count(steady)} stayed
                  within 40 places.
                </p>
                <p className="mt-2 max-w-prose text-sm text-muted">
                  Each part&apos;s range is in the inspection queue. Whether the ranges are right
                  cannot be said without the holdout results, which were not read.
                </p>
              </>
            );
          }}
        </Result>
      </Section>
    </>
  );
}

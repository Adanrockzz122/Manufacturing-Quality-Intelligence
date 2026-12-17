import { useQuery } from "@tanstack/react-query";

import { aboutOptions } from "../api/client/@tanstack/react-query.gen";

const CREDIT =
  "McCann, M. & Johnston, A. (2008). SECOM [Dataset]. UCI Machine Learning Repository. " +
  "https://doi.org/10.24432/C54305. CC BY 4.0. Semiconductor data, not aerospace data.";

/** What every figure that leaves the product carries with it. */
export function useEvidence(): { credit: string; source: string } {
  const { data } = useQuery({ ...aboutOptions(), retry: false });
  return {
    credit: CREDIT,
    source: data
      ? `Manufacturing Quality Intelligence ${data.version}, data ${data.data_sha256.slice(0, 8)}, scored at commit ${data.commit.slice(0, 7)}.`
      : "Manufacturing Quality Intelligence.",
  };
}

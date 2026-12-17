import { Experimental } from "../ui/labels";
import { PageHeader } from "../ui/page";
import { Empty } from "../ui/states";
import { EXPERIMENTAL, MONITORING } from "./screens";

/** Stands in for a screen until its batch builds it. */
export function Planned({ path }: { path: string }) {
  const screen = [...MONITORING, ...EXPERIMENTAL].find((item) => item.path === path);
  if (!screen) return null;
  const experimental = EXPERIMENTAL.some((item) => item.path === path);
  return (
    <>
      <PageHeader title={screen.name} badge={experimental && <Experimental />}>
        {screen.question}
      </PageHeader>
      <Empty title="This screen is not built yet">
        It arrives in Batch {screen.batch}. Its parts can already be seen in the design gallery.
      </Empty>
    </>
  );
}

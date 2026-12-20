import type { ReactNode } from "react";

import { DEMO } from "../demo/demo";
import { tell } from "./notice";

/** A link to a file that the API gives. The online demo has no server to link to, so it makes the
 * file in the browser. */
export function ApiFile({
  address,
  name,
  className,
  children,
}: {
  address: string;
  name: string;
  className?: string;
  children: ReactNode;
}) {
  if (!DEMO)
    return (
      <a href={address} download className={className}>
        {children}
      </a>
    );
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        save(address, name).catch(() => {
          tell("The file could not be made. Try again.");
        });
      }}
    >
      {children}
    </button>
  );
}

async function save(address: string, name: string) {
  const { answer } = await import("../demo/answers");
  const made = await answer(new Request(address));
  if (!made.ok) throw new Error(String(made.status));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await made.blob());
  link.download = name;
  link.click();
  // The browser needs the address until it has begun to read it.
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
  }, 10_000);
}

import { useQuery } from "@tanstack/react-query";

import { DEMO } from "../../demo/demo";
import { inside } from "../../lib/address";
import { PageHeader, Section } from "../../ui/page";
import { Result } from "../../ui/Result";

interface Schema {
  type?: string;
  $ref?: string;
  anyOf?: Schema[];
  items?: Schema;
  enum?: unknown[];
  minimum?: number;
  maximum?: number;
  default?: unknown;
  description?: string;
}
interface Operation {
  tags?: string[];
  summary?: string;
  description?: string;
  parameters?: {
    name: string;
    in: string;
    required?: boolean;
    description?: string;
    schema: Schema;
  }[];
  requestBody?: { content: Record<string, { schema: Schema }> };
  responses: Record<string, { description: string }>;
}
interface Description {
  info: { title: string; version: string };
  paths: Record<string, Record<string, Operation>>;
}

const typeOf = (schema: Schema): string => {
  if (schema.$ref) return schema.$ref.split("/").at(-1) ?? "";
  if (schema.enum) return schema.enum.map(String).join(" | ");
  if (schema.anyOf) return schema.anyOf.map(typeOf).join(" | ");
  if (schema.type === "array" && schema.items) return `list of ${typeOf(schema.items)}`;
  return schema.type ?? "any";
};

/** The API's own description, shown without loading anything from elsewhere. */
export function Reference() {
  const query = useQuery({
    queryKey: ["openapi"],
    queryFn: async ({ signal }) => {
      const answer = await (DEMO
        ? fetch(inside("/answers/openapi.json"), { signal })
        : fetch("/api/openapi.json", { signal }));
      if (!answer.ok) throw new Error(String(answer.status));
      return (await answer.json()) as Description;
    },
  });
  return (
    <>
      <PageHeader title="API reference">
        Every address the interface itself uses.{" "}
        {DEMO
          ? "This demo has no server, so they answer only inside this page."
          : "They answer on this computer only."}
      </PageHeader>
      <Result query={query} what="the description" height={900}>
        {(api) => <Loaded api={api} />}
      </Result>
    </>
  );
}

function Loaded({ api }: { api: Description }) {
  const all = Object.entries(api.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, operation]) => ({ path, method, operation })),
  );
  const tags = [...new Set(all.map(({ operation }) => operation.tags?.[0] ?? "other"))];
  return (
    <>
      <p className="mb-6 text-sm text-muted">
        Version {api.info.version}. The same description as a file:{" "}
        <a
          className="text-accent underline"
          href={DEMO ? inside("/answers/openapi.json") : "/api/openapi.json"}
        >
          openapi.json
        </a>
        .
      </p>
      {tags.map((tag) => (
        <Section key={tag} title={tag.charAt(0).toUpperCase() + tag.slice(1)}>
          <ul className="space-y-2">
            {all
              .filter(({ operation }) => (operation.tags?.[0] ?? "other") === tag)
              .map(({ path, method, operation }) => (
                <li key={`${method} ${path}`}>
                  <details className="border-b border-line pb-2">
                    <summary className="cursor-pointer">
                      <span className="font-mono text-sm">
                        <strong className="font-medium">{method.toUpperCase()}</strong> {path}
                      </span>
                      <span className="block pl-4 text-sm text-muted">{operation.description}</span>
                    </summary>
                    <div className="space-y-3 py-3 pl-4 text-sm">
                      {operation.parameters && operation.parameters.length > 0 && (
                        <dl className="space-y-1">
                          {operation.parameters.map((p) => (
                            <div key={p.name} className="flex flex-wrap gap-x-3">
                              <dt className="font-mono">
                                {p.name}
                                {p.required ? "" : "?"}
                              </dt>
                              <dd className="text-muted">
                                {typeOf(p.schema)}, in the {p.in}. {p.description}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}
                      {operation.requestBody && (
                        <p>
                          Body:{" "}
                          <span className="font-mono">
                            {Object.values(operation.requestBody.content)
                              .map(({ schema }) => typeOf(schema))
                              .join(", ")}
                          </span>
                        </p>
                      )}
                      <p className="text-muted">
                        Answers:{" "}
                        {Object.entries(operation.responses)
                          .map(([status, { description }]) => `${status} ${description}`)
                          .join(" · ")}
                      </p>
                    </div>
                  </details>
                </li>
              ))}
          </ul>
        </Section>
      ))}
    </>
  );
}

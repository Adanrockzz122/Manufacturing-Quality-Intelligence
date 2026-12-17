import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type ReactNode } from "react";

import {
  meOptions,
  signInMutation,
  signOutMutation,
} from "../api/client/@tanstack/react-query.gen";
import { Button } from "../ui/Button";
import { PageHeader } from "../ui/page";
import { problemIn } from "../ui/Result";

/** Only does anything when the product was set up to ask people to sign in. */
export function SignInGate({ children }: { children: ReactNode }) {
  const { data } = useQuery({ ...meOptions(), retry: false });
  return data?.sign_in && data.name === null ? <SignInForm /> : children;
}

function SignInForm() {
  const id = useId();
  const queries = useQueryClient();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const enter = useMutation({
    ...signInMutation(),
    onSuccess: () => queries.resetQueries(),
  });
  const input = "h-8 w-72 max-w-full rounded-sm border border-control bg-surface px-2";
  return (
    <>
      <PageHeader title="Sign in">
        This product was set up to ask who you are. Accounts are made by whoever runs it.
      </PageHeader>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          enter.mutate({ body: { name, password } });
          setPassword("");
        }}
      >
        <div>
          <label htmlFor={`${id}-name`} className="mb-1 block text-sm">
            Name
          </label>
          <input
            id={`${id}-name`}
            autoComplete="username"
            value={name}
            className={input}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </div>
        <div>
          <label htmlFor={`${id}-password`} className="mb-1 block text-sm">
            Password
          </label>
          <input
            id={`${id}-password`}
            type="password"
            autoComplete="current-password"
            value={password}
            className={input}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
          />
        </div>
        <p role="alert" className="text-sm font-medium">
          {enter.isError && problemIn(enter.error)}
        </p>
        <Button type="submit" look="primary" disabled={!name || !password || enter.isPending}>
          Sign in
        </Button>
      </form>
    </>
  );
}

export function WhoAmI() {
  const queries = useQueryClient();
  const { data } = useQuery({ ...meOptions(), retry: false });
  const leave = useMutation({ ...signOutMutation(), onSuccess: () => queries.resetQueries() });
  if (!data?.sign_in || data.name === null) return null;
  return (
    <p className="text-sm text-muted">
      {data.name}, {data.role}.{" "}
      <button
        type="button"
        className="text-accent underline underline-offset-2"
        onClick={() => {
          leave.mutate({});
        }}
      >
        Sign out
      </button>
    </p>
  );
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import {
  meOptions,
  signInMutation,
  signOutMutation,
} from "../api/client/@tanstack/react-query.gen";
import { Button } from "../ui/Button";
import { PageHeader } from "../ui/page";
import { problemIn } from "../ui/Result";
import { Problem } from "../ui/Problem";
import { TextField } from "../ui/field";

/** Only does anything when the product was set up to ask people to sign in. */
export function SignInGate({ children }: { children: ReactNode }) {
  const { data } = useQuery({ ...meOptions(), retry: false });
  return data?.sign_in && data.name === null ? <SignInForm /> : children;
}

function SignInForm() {
  const queries = useQueryClient();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const enter = useMutation({
    ...signInMutation(),
    onSuccess: () => queries.resetQueries(),
  });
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
        <TextField
          label="Name"
          className="w-72"
          autoComplete="username"
          value={name}
          onChange={setName}
        />
        <TextField
          label="Password"
          className="w-72"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
        />
        <Problem className="">{enter.isError && problemIn(enter.error)}</Problem>
        <Button type="submit" look="primary" busy={enter.isPending} disabled={!name || !password}>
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

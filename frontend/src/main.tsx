import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { client } from "./api/client/client.gen";
import { createAppRouter } from "./app/router";
import { startTheme } from "./app/theme";
import { DEMO } from "./demo/demo";
import "./styles.css";

startTheme();

if (DEMO) client.setConfig({ fetch: (await import("./demo/answers")).answer as typeof fetch });

// Results change only when the pipeline is run again, so nothing needs refetching by itself.
const queries = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, refetchOnWindowFocus: false, retry: 1 } },
});
const router = createAppRouter();

const container = document.getElementById("root");
if (!container) throw new Error("index.html has no #root element");
createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);

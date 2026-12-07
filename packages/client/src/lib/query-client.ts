import { MutationCache, QueryClient } from "@tanstack/react-query";

/** A write can affect lists, pickers, detail views and dashboard aggregates.
 * Keep all of them current even when a page only refreshes its own detail key.
 * Await active refetches before the mutation's page-level success/navigation.
 */
export function createQueryClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: 5 * 60 * 1000, retry: 1 } },
    mutationCache: new MutationCache({
      onSuccess: async () => {
        await client.cancelQueries();
        await client.invalidateQueries();
      },
    }),
  });
  return client;
}

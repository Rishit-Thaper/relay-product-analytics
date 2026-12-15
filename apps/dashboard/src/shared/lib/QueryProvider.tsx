'use client';

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { STALE_TIME } from '@/shared/constants/query';
import { ConsoleError } from './api/client';
import { queryKeys } from './queryKeys';

function createClient() {
  function refreshSession(error: Error, meta?: Record<string, unknown>) {
    if (meta?.sessionRequired && error instanceof ConsoleError && error.status === 401) {
      void client.invalidateQueries({ queryKey: queryKeys.projects.list() });
    }
  }

  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: STALE_TIME.LIVE, gcTime: 5 * 60 * 60 * 1000, retry: false,
        refetchOnWindowFocus: false, refetchOnReconnect: false,
      },
    },
    queryCache: new QueryCache({ onError: (error, query) => refreshSession(error, query.meta) }),
    mutationCache: new MutationCache({ onError: (error, _variables, _result, mutation) => refreshSession(error, mutation.meta) }),
  });
  return client;
}

export default function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

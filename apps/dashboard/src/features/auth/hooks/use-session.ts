'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/api/client';
import { queryKeys } from '@/shared/lib/queryKeys';
import type { Credentials } from '../schemas/auth';

export type AuthMode = 'register' | 'sign-in';

export function useAuthenticate() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ mode, input }: { mode: AuthMode; input: Credentials }) => apiRequest(`auth/${mode}`, input),
    onSuccess: async () => {
      await client.cancelQueries({ queryKey: queryKeys.projects.all });
      client.removeQueries({ predicate: query => query.meta?.sessionRequired === true });
      await client.invalidateQueries({ queryKey: queryKeys.projects.all });
    },
  });
}

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest('sign-out', {}),
    onSuccess: async () => {
      await client.cancelQueries({ queryKey: queryKeys.projects.all });
      client.removeQueries({ predicate: query => query.meta?.sessionRequired === true });
      await client.invalidateQueries({ queryKey: queryKeys.projects.all });
    },
  });
}

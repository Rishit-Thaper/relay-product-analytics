'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EVENT_FEED_INTERVAL_MS, PENDING_FEED_INTERVAL_MS, sessionRequired, STALE_TIME } from '@/shared/constants/query';
import { apiRequest, ConsoleError } from '@/shared/lib/api/client';
import { queryKeys } from '@/shared/lib/queryKeys';
import type { CreateProject, EventFeed, Project } from '../schemas/projects';

export function useProjects() {
  return useQuery({
    queryKey: queryKeys.projects.list(),
    queryFn: async ({ signal }) => {
      try {
        const result = await apiRequest<{ projects: Project[] }>('projects', undefined, signal);
        return { signedIn: true, projects: result.projects };
      } catch (error) {
        if (error instanceof ConsoleError && error.status === 401) return { signedIn: false, projects: [] };
        throw error;
      }
    },
  });
}

export function useEventFeed(projectId?: string) {
  return useQuery({
    queryKey: queryKeys.feed(projectId),
    queryFn: ({ signal }) => apiRequest<EventFeed>(`projects/${projectId}/events`, undefined, signal),
    enabled: Boolean(projectId),
    staleTime: STALE_TIME.REALTIME,
    refetchInterval: ({ state }) => (state.data?.ingestion.pendingBatches ?? 0) > 0
      ? PENDING_FEED_INTERVAL_MS : EVENT_FEED_INTERVAL_MS,
    meta: sessionRequired,
  });
}

export function useCreateProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProject) => apiRequest<Project & { ingestKey: string }>('projects', input),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.projects.all }),
    meta: sessionRequired,
  });
}

export function useRotateProjectKey() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (projectId: string) => apiRequest<{ projectId: string; ingestKey: string }>(`projects/${projectId}/rotate-key`, {}),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.projects.all }),
    meta: sessionRequired,
  });
}

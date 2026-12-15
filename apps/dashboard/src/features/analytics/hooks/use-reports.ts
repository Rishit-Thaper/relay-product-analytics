'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { sessionRequired, STALE_TIME } from '@/shared/constants/query';
import { apiRequest, friendlyErrorMessage } from '@/shared/lib/api/client';
import { queryKeys } from '@/shared/lib/queryKeys';
import { checkoutSteps } from '../sample-events';

export function reportParams(values: Record<string, string | number>) {
  return new URLSearchParams(Object.entries(values)
    .filter(([, value]) => value !== '')
    .map(([name, value]) => [name, String(value)]));
}

export function useReport<T>(
  report: 'trends' | 'funnel' | 'journey', projectId: string | undefined,
  initial: URLSearchParams | null, sample: (params: URLSearchParams) => T,
) {
  const [params, setParams] = useState(initial);
  const query = useQuery({
    queryKey: queryKeys.report(projectId, report, params?.toString()),
    queryFn: ({ signal }) => apiRequest<T>(`projects/${projectId}/${report}?${params}`, undefined, signal),
    enabled: Boolean(projectId && params),
    staleTime: STALE_TIME.REALTIME,
    meta: sessionRequired,
  });

  function run(values: Record<string, string | number>) {
    const next = reportParams(values);
    if (projectId && next.toString() === params?.toString()) return query.refetch().then(() => {});
    setParams(next);
  }

  return {
    data: projectId ? query.data : params ? sample(params) : undefined,
    error: query.isError ? friendlyErrorMessage(query.error, 'Could not load this report.') : '',
    loading: Boolean(projectId && params && query.isFetching),
    run,
  };
}

export function useEventNames(projectId?: string) {
  const query = useQuery({
    queryKey: queryKeys.eventNames(projectId),
    queryFn: ({ signal }) => apiRequest<{ names: string[] }>(`projects/${projectId}/event-names`, undefined, signal),
    enabled: Boolean(projectId),
    meta: sessionRequired,
  });
  return [...new Set([...(query.data?.names ?? []), ...checkoutSteps])].sort();
}

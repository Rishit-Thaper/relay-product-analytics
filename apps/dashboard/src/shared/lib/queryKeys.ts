export const queryKeys = {
  projects: {
    all: ['projects'] as const,
    list: () => ['projects', 'list'] as const,
  },
  feed: (projectId?: string) => ['feed', projectId] as const,
  report: (projectId: string | undefined, name: string, params = '') => ['report', projectId, name, params] as const,
  eventNames: (projectId?: string) => ['event-names', projectId] as const,
};

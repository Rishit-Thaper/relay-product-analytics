import { z } from 'zod';
import { messages } from '@/shared/constants/messages';

export const createProjectSchema = z.object({ name: z.string().trim().min(1, messages.projectName).max(80, messages.projectName) });
export type CreateProject = z.infer<typeof createProjectSchema>;

const projectSchema = z.looseObject({ id: z.uuid(), name: z.string(), createdAt: z.string() });
const ingestKey = z.string().regex(/^ing_[A-Za-z0-9_-]{43}$/);
export const projectsResponseSchema = z.looseObject({ projects: z.array(projectSchema) });
export const createdProjectSchema = projectSchema.extend({ ingestKey });
export const rotatedKeySchema = z.looseObject({ projectId: z.uuid(), ingestKey });
export type Project = z.infer<typeof projectSchema>;

export const eventRecordSchema = z.looseObject({
  eventId: z.string(), name: z.string(), actorId: z.string(), occurredAt: z.string(),
  receivedAt: z.string(), properties: z.record(z.string(), z.unknown()),
});
export type EventRecord = z.infer<typeof eventRecordSchema>;

export const eventFeedSchema = z.looseObject({
  events: z.array(eventRecordSchema),
  ingestion: z.object({ pendingBatches: z.number(), failedBatches: z.number(), oldestPendingSeconds: z.number().nullable() }),
});
export type EventFeed = z.infer<typeof eventFeedSchema>;

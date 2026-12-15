import { z } from 'zod';
import { messages } from '@/shared/constants/messages';
import { eventRecordSchema } from '@/features/projects/schemas/projects';

const event = z.string().trim().min(1, messages.eventName).max(100, messages.eventName);
const dates = { from: z.iso.date({ error: messages.range }), to: z.iso.date({ error: messages.range }) };
const range = (values: { from: string; to: string }) => {
  const days = (Date.parse(values.to) - Date.parse(values.from)) / 86_400_000;
  return days >= 0 && days < 90;
};
const rangeError = { message: messages.range, path: ['to'] };

export const trendsFormSchema = z.object({ ...dates, event }).refine(range, rangeError);
export type TrendsForm = z.infer<typeof trendsFormSchema>;
export const funnelFormSchema = z.object({
  ...dates, first: event, second: event, third: z.string().trim().max(100, messages.eventName),
  windowHours: z.number({ error: messages.window }).int(messages.window).min(1, messages.window).max(168, messages.window),
}).refine(range, rangeError);
export type FunnelForm = z.infer<typeof funnelFormSchema>;
export const journeyFormSchema = z.object({ actor: z.string().trim().min(1, messages.actor).max(200, messages.actor) });
export type JourneyForm = z.infer<typeof journeyFormSchema>;

export const eventNamesSchema = z.looseObject({ names: z.array(z.string()) });
export const trendResponseSchema = z.looseObject({ event: z.string(), days: z.array(z.object({ date: z.string(), count: z.number() })) });
export const funnelResponseSchema = z.looseObject({
  windowHours: z.number(), steps: z.array(z.object({ event: z.string(), actors: z.number() })),
});
export const journeyResponseSchema = z.looseObject({ actorId: z.string(), events: z.array(eventRecordSchema), truncated: z.boolean() });
export type Trend = z.infer<typeof trendResponseSchema>;
export type Funnel = z.infer<typeof funnelResponseSchema>;
export type Journey = z.infer<typeof journeyResponseSchema>;

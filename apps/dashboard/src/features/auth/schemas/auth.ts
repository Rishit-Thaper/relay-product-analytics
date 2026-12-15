import { z } from 'zod';
import { messages } from '@/shared/constants/messages';

export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().max(254, messages.email).pipe(z.email({ error: messages.email })),
  password: z.string().min(12, messages.password).max(128, messages.password),
});
export type Credentials = z.infer<typeof credentialsSchema>;

export const sessionResponseSchema = z.looseObject({ accountId: z.uuid(), sessionToken: z.string().regex(/^ses_[A-Za-z0-9_-]{43}$/) });

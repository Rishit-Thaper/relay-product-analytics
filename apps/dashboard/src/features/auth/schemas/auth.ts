import { z } from 'zod';
import { messages } from '@/shared/constants/messages';

export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().max(254, messages.email).pipe(z.email({ error: messages.email })),
  password: z.string().min(12, messages.password).max(128, messages.password),
});
export type Credentials = z.infer<typeof credentialsSchema>;

export const sessionResponseSchema = z.looseObject({
  accountId: z.uuid(),
  accessToken: z.string().min(1),
  refreshToken: z.string().regex(/^ref_[A-Za-z0-9_-]{43}$/),
  expiresIn: z.int().positive(),
  refreshExpiresIn: z.int().positive(),
});
export type SessionResponse = z.infer<typeof sessionResponseSchema>;
export const signOutResponseSchema = z.object({ signedOut: z.literal(true) });

import { z } from 'zod';
import { messages } from '@/shared/constants/messages';

export const storefrontConnectionSchema = z.object({
  ingestKey: z.string().trim().regex(/^ing_[A-Za-z0-9_-]{43}$/, messages.ingestKey),
});
export type StorefrontConnection = z.infer<typeof storefrontConnectionSchema>;

import type { EventRecord } from '@/features/projects/schemas/projects';

export const checkoutSteps = ['product_viewed', 'checkout_started', 'purchase_completed'] as const;
export const sampleDates = { from: '2025-12-26', to: '2026-01-01' };

const fixtures = [
  { actor: 'shopper_8c21', step: 0, at: '2025-12-30T14:40:12Z' },
  { actor: 'shopper_8c21', step: 1, at: '2025-12-30T14:41:46Z' },
  { actor: 'shopper_8c21', step: 2, at: '2025-12-30T14:42:08Z' },
  { actor: 'shopper_2f95', step: 0, at: '2026-01-01T14:41:29Z' },
  { actor: 'shopper_4d17', step: 0, at: '2025-12-28T07:55:19Z' },
  { actor: 'shopper_4d17', step: 1, at: '2025-12-28T07:57:03Z' },
  { actor: 'shopper_6b30', step: 0, at: '2026-01-01T14:37:09Z' },
  { actor: 'shopper_6b30', step: 1, at: '2026-01-01T14:40:52Z', received: '2026-01-01T14:46:08Z' },
  { actor: 'shopper_6b30', step: 2, at: '2026-01-01T14:43:15Z' },
];

export const sampleEvents: EventRecord[] = fixtures.map(({ actor, step, at, received }, index) => ({
  eventId: `sample-${index + 1}`, name: checkoutSteps[step], actorId: actor,
  occurredAt: at, receivedAt: received ?? at,
  properties: step === 2 ? { productId: 'studio-01', price: 149, currency: 'USD' } : { productId: 'studio-01' },
})).sort((left, right) => right.receivedAt.localeCompare(left.receivedAt));

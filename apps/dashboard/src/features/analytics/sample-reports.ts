import type { EventRecord } from '@/features/projects/schemas/projects';
import type { Funnel, Journey, Trend } from './schemas/analytics';
import { sampleEvents } from './sample-events';

const DAY = 86_400_000;

export function sampleTrend(params: URLSearchParams): Trend {
  const event = params.get('event')!;
  const from = Date.parse(params.get('from')!);
  const to = Date.parse(params.get('to')!);
  const counts = new Map<string, number>();
  for (const row of sampleEvents) {
    if (row.name !== event) continue;
    const date = row.occurredAt.slice(0, 10);
    counts.set(date, (counts.get(date) ?? 0) + 1);
  }
  const days = [];
  for (let timestamp = from; timestamp <= to; timestamp += DAY) {
    const date = new Date(timestamp).toISOString().slice(0, 10);
    days.push({ date, count: counts.get(date) ?? 0 });
  }
  return { event, days };
}

function chronological(events: EventRecord[]) {
  return events.toSorted((left, right) =>
    left.occurredAt.localeCompare(right.occurredAt) || left.eventId.localeCompare(right.eventId));
}

export function sampleFunnel(params: URLSearchParams): Funnel {
  const names = [params.get('first')!, params.get('second')!];
  const third = params.get('third');
  if (third) names.push(third);
  const windowHours = Number(params.get('windowHours') ?? 24);
  const from = Date.parse(params.get('from')!);
  const until = Date.parse(params.get('to')!) + DAY;
  const steps = names.map(event => ({ event, actors: 0 }));
  const actors = new Set(sampleEvents.map(event => event.actorId));
  for (const actor of actors) {
    const events = chronological(sampleEvents.filter(event => event.actorId === actor));
    const entry = events.find(event => {
      const time = Date.parse(event.occurredAt);
      return event.name === names[0] && time >= from && time < until;
    });
    if (!entry) continue;
    const expiry = Date.parse(entry.occurredAt) + windowHours * 3_600_000;
    let previous = Date.parse(entry.occurredAt);
    steps[0].actors++;
    for (const step of steps.slice(1)) {
      const match = events.find(event => {
        const time = Date.parse(event.occurredAt);
        return event.name === step.event && time > previous && time <= expiry;
      });
      if (!match) break;
      step.actors++;
      previous = Date.parse(match.occurredAt);
    }
  }
  return { windowHours, steps };
}

export function sampleJourney(params: URLSearchParams): Journey {
  const actorId = params.get('actor')!;
  return { actorId, events: chronological(sampleEvents.filter(event => event.actorId === actorId)), truncated: false };
}

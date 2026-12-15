import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { EventRecord } from '@/features/projects/schemas/projects';
import ModalDialog from '@/shared/components/ModalDialog';
import EventIcon from './EventIcon';

export function timeLabel(value: string) { return new Date(value).toISOString().slice(11, 19); }
export function dateLabel(value: string) { return new Date(value).toISOString().slice(0, 10); }

export default function EventDetails({ event, onClose, onJourney }: {
  event: EventRecord; onClose: () => void; onJourney?: (actorId: string) => void;
}) {
  return <ModalDialog title="Event details" onClose={onClose}>
    <div className="detail-name"><EventIcon name={event.name} /><strong>{event.name}</strong></div>
    <dl className="details">
      <dt>Event ID</dt><dd>{event.eventId}</dd><dt>Actor ID</dt><dd>{event.actorId}</dd>
      <dt>Occurred (UTC)</dt><dd>{dateLabel(event.occurredAt)} {timeLabel(event.occurredAt)}</dd>
      <dt>Received (UTC)</dt><dd>{dateLabel(event.receivedAt)} {timeLabel(event.receivedAt)}</dd>
    </dl>
    <h3>Properties</h3><pre className="code-block">{JSON.stringify(event.properties, null, 2)}</pre>
    <div className="settings-actions">
      <button className="button button-secondary" onClick={onClose}><ArrowLeft size={16} /> Close details</button>
      {onJourney && <button className="button button-primary" onClick={() => onJourney(event.actorId)}>
        View actor journey <ArrowRight size={16} />
      </button>}
    </div>
  </ModalDialog>;
}

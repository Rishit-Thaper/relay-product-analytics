'use client';

import { Activity, ArrowDown, ArrowDownUp, ArrowRight, ChevronDown, ChevronRight, Code2, Filter, Layers3, ListFilter, Search, Users } from 'lucide-react';
import { useState } from 'react';
import type { EventFeed, EventRecord } from '@/features/projects/schemas/projects';
import { dateLabel, timeLabel } from './EventDetails';
import EventIcon from './EventIcon';

const COLUMNS = [
  { id: 'event', title: 'Event name' }, { id: 'actor', title: 'Actor ID' },
  { id: 'received', title: 'Received (UTC)' }, { id: 'details', title: 'Details' },
] as const;

export default function EventsView({ source, sample, ingestion, loading, error, onRetry, onInspect, onJourney, onSettings, onConnect }: {
  source: EventRecord[]; sample: boolean; ingestion?: EventFeed['ingestion']; loading: boolean; error: boolean;
  onRetry: () => void; onInspect: (event: EventRecord) => void; onJourney: (id: string) => void;
  onSettings: () => void; onConnect: () => void;
}) {
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('');
  const [oldestFirst, setOldestFirst] = useState(false);
  const names = [...new Set(source.map(event => event.name))].sort();
  const actors = new Set(source.map(event => event.actorId)).size;
  const query = search.trim().toLowerCase();
  const filtered = source.filter(event => (!kind || event.name === kind) &&
    [event.name, event.actorId, event.eventId].some(value => value.toLowerCase().includes(query)));
  if (oldestFirst) filtered.reverse();

  function renderFeed() {
    if (error) return <div className="empty" role="alert"><h3>Could not load recent events</h3>
      <button className="button button-secondary" onClick={onRetry}>Try again</button></div>;
    if (loading) return <div className="empty" role="status"><h3>Loading events…</h3></div>;
    if (!filtered.length) {
      return <div className="empty">
        <Filter size={22} /><h3>{source.length ? 'No matching events' : 'No events received yet'}</h3>
        <p>{source.length ? 'Try a different search or event type.' : 'Connect the sample storefront to send your first event.'}</p>
        {!source.length && <button className="button button-secondary" onClick={onSettings}>View project settings <ArrowRight size={16} /></button>}
      </div>;
    }
    return <div className="table-scroll">
      <table>
        <thead><tr>{COLUMNS.map(column => {
          if (column.id === 'received') return <th key={column.id} aria-sort={oldestFirst ? 'ascending' : 'descending'}>
            <button className="sort" onClick={() => setOldestFirst(previous => !previous)}>
              {column.title} {oldestFirst ? <ArrowDownUp size={13} /> : <ArrowDown size={13} />}
            </button></th>;
          if (column.id === 'details') return <th key={column.id} aria-label={column.title} />;
          return <th key={column.id}>{column.title}</th>;
        })}</tr></thead>
        <tbody>{filtered.map(event => (
          <tr key={event.eventId}>
            <td><button className="event-name" onClick={() => onInspect(event)}><EventIcon name={event.name} />{event.name}</button></td>
            <td><button className="actor actor-link" title={event.actorId} onClick={() => onJourney(event.actorId)}>{event.actorId}</button></td>
            <td className="mono">{timeLabel(event.receivedAt)}{!sample && <span className="event-date">{dateLabel(event.receivedAt)}</span>}</td>
            <td><button className="icon-btn" aria-label={`Inspect ${event.name}`} onClick={() => onInspect(event)}><ChevronRight size={16} /></button></td>
          </tr>
        ))}</tbody>
      </table>
    </div>;
  }

  return <>
    <div className="stats">
      {[
        { label: 'Events in feed', value: source.length, icon: Activity, color: 'blue' },
        { label: 'Unique actors', value: actors, icon: Users, color: 'purple' },
        { label: 'Event types', value: names.length, icon: Layers3, color: 'green' },
      ].map(({ label, value, icon: Icon, color }) => (
        <div className="stat" key={label}><span className={`stat-icon ${color}`}><Icon size={18} /></span>
          <div><span>{label}</span><strong>{value}</strong></div></div>
      ))}
    </div>
    <section className="panel events-panel" aria-labelledby="feed-heading">
      <div className="panel-header">
        <div><h2 id="feed-heading">Recent events</h2><p>{sample ? 'Example events from the sample storefront.' : 'The latest 25 events received by this project.'}</p></div>
        <span className="tag"><span className={sample ? 'status-dot sample' : 'status-dot'} />{sample ? 'Sample feed' : 'Auto-refresh'}</span>
      </div>
      {!sample && ingestion && (ingestion.pendingBatches > 0 || ingestion.failedBatches > 0) && (
        <div className="ingestion-note" role="status">
          {ingestion.pendingBatches > 0 && <span>{ingestion.pendingBatches} pending {ingestion.pendingBatches === 1 ? 'batch' : 'batches'} · oldest {ingestion.oldestPendingSeconds ?? 0}s</span>}
          {ingestion.failedBatches > 0 && <span>{ingestion.failedBatches} failed {ingestion.failedBatches === 1 ? 'batch needs' : 'batches need'} operator replay.</span>}
        </div>
      )}
      <div className="event-tools">
        <label className="search"><Search size={17} /><input aria-label="Search events" placeholder="Search events or actors…" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label className="filter"><ListFilter size={16} /><select aria-label="Event type" value={kind} onChange={event => setKind(event.target.value)}>
          <option value="">All event types</option>{names.map(name => <option key={name} value={name}>{name}</option>)}
        </select><ChevronDown size={14} /></label>
      </div>
      {renderFeed()}
      {!error && <div className="panel-footer">Showing {filtered.length} of {source.length} events</div>}
    </section>
    <section className="connect-card">
      <span className="connect-icon"><Code2 size={23} /></span>
      <div><h2>{sample ? 'Connect your own app' : 'Integrate the TypeScript SDK'}</h2>
        <p>{sample ? 'Create a project and send your first event with the TypeScript SDK.' : 'Use the sample storefront to test a complete checkout flow.'}</p></div>
      <button className="button button-secondary" onClick={sample ? onConnect : onSettings}>
        {sample ? 'Create a project' : 'View project settings'} <ArrowRight size={15} /></button>
    </section>
  </>;
}

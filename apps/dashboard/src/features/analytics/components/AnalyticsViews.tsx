'use client';

import { ArrowDown, ArrowRight, BarChart3, Clock3, Filter, GitBranch, Users } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import FormIssue from '@/shared/components/FormIssue';
import type { EventRecord } from '@/features/projects/schemas/projects';
import { checkoutSteps, sampleDates, sampleEvents } from '../sample-events';
import { sampleFunnel, sampleJourney, sampleTrend } from '../sample-reports';
import { useEventNames, useReport, reportParams } from '../hooks/use-reports';
import { funnelFormSchema, journeyFormSchema, trendsFormSchema } from '../schemas/analytics';
import type { FunnelForm, JourneyForm, TrendsForm } from '../schemas/analytics';


const DAY = 86_400_000;
const formatter = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function shortDate(date: string) { return formatter.format(new Date(date)); }
function integer(value: number) { return value.toLocaleString('en-US'); }
function percent(numerator: number, denominator: number) {
  return denominator ? `${Number((100 * numerator / denominator).toFixed(1))}%` : '—';
}

function reportDates(projectId?: string) {
  if (!projectId) return sampleDates;
  const now = Date.now();
  return {
    from: new Date(now - 6 * DAY).toISOString().slice(0, 10),
    to: new Date(now).toISOString().slice(0, 10),
  };
}

function EventOptions({ names }: { names: string[] }) {
  return <datalist id="report-event-names">{names.map(name => <option key={name} value={name} />)}</datalist>;
}

function ReportFeedback({ error, loading }: { error: string; loading: boolean }) {
  if (error) return <p className="notice error" role="alert">{error}</p>;
  if (loading) return <p className="report-feedback" role="status">Loading report…</p>;
  return null;
}

export function TrendsView({ projectId }: { projectId?: string }) {
  const names = useEventNames(projectId);
  const defaults = { ...reportDates(projectId), event: checkoutSteps[0] };
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<TrendsForm>({
    resolver: zodResolver(trendsFormSchema), mode: 'onBlur', defaultValues: defaults,
  });
  const { data, error, loading, run } = useReport('trends', projectId, reportParams(defaults), sampleTrend);
  const [selectedDay, setSelectedDay] = useState('');
  const total = data?.days.reduce((sum, day) => sum + day.count, 0) ?? 0;
  const maximum = Math.max(1, ...(data?.days.map(day => day.count) ?? []));
  const highlighted = data?.days.find(day => day.date === selectedDay);

  return (
    <div className="analytics-content">
      <section className="panel report-builder">
        <div className="report-heading"><span className="stat-icon blue"><BarChart3 size={18} /></span><div><h2>Build trend</h2><p>Count occurrences of one event by UTC day.</p></div></div>
        <form className="report-form" onSubmit={handleSubmit(run)} noValidate>
          <EventOptions names={names} />
          <label>Event name<input list="report-event-names" maxLength={100} {...register('event')} /><FormIssue message={errors.event?.message} /></label>
          <label>From (UTC)<input type="date" {...register('from')} /><FormIssue message={errors.from?.message} /></label>
          <label>To (UTC)<input type="date" {...register('to')} /><FormIssue message={errors.to?.message} /></label>
          <button className="button button-primary" disabled={loading || isSubmitting}>Run trend <ArrowRight size={15} /></button>
        </form>
      </section>
      <ReportFeedback error={error} loading={loading} />
      {data && <section className="panel report-results">
        <div className="report-heading"><div><h2>Daily event count</h2><p className="report-event">{data.event}</p></div><div className="report-total"><strong>{integer(total)}</strong><span>Total events</span></div></div>
        {total === 0 ? <p className="report-empty">No events match this report.</p> : (
          <div className="trend-chart">
            <div className="chart-value" aria-live="polite">{highlighted ? `${shortDate(highlighted.date)} · ${integer(highlighted.count)} events` : 'Select a bar to see its count'}</div>
            <div className="chart-bars" aria-label="Daily event counts">
              {data.days.map(day => <button key={day.date} aria-label={`${day.date}, ${day.count} events`} aria-pressed={highlighted?.date === day.date}
                title={`${day.date}: ${day.count}`} onClick={() => setSelectedDay(day.date)}>
                <span style={{ height: `max(3px, ${day.count / maximum * 100}%)` }} />
              </button>)}
            </div>
            <div className="chart-dates"><span>{shortDate(data.days[0].date)}</span><span>{shortDate(data.days.at(-1)!.date)}</span></div>
          </div>
        )}
      </section>}
    </div>
  );
}

export function FunnelView({ projectId }: { projectId?: string }) {
  const names = useEventNames(projectId);
  const defaults = { ...reportDates(projectId), first: checkoutSteps[0], second: checkoutSteps[1], third: checkoutSteps[2], windowHours: 24 };
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FunnelForm>({
    resolver: zodResolver(funnelFormSchema), mode: 'onBlur', defaultValues: defaults,
  });
  const { data, error, loading, run } = useReport('funnel', projectId, reportParams(defaults), sampleFunnel);
  const cohort = data?.steps[0].actors ?? 0;

  return (
    <div className="analytics-content">
      <section className="panel report-builder">
        <div className="report-heading"><span className="stat-icon purple"><Filter size={18} /></span><div><h2>Build funnel</h2><p>Choose two or three events in the order users should complete them.</p></div></div>
        <form onSubmit={handleSubmit(run)} noValidate>
          <EventOptions names={names} />
          <div className="report-form step-fields">
            <label>Step 1<input list="report-event-names" maxLength={100} {...register('first')} /><FormIssue message={errors.first?.message} /></label>
            <label>Step 2<input list="report-event-names" maxLength={100} {...register('second')} /><FormIssue message={errors.second?.message} /></label>
            <label><span>Step 3 <small>(optional)</small></span><input list="report-event-names" maxLength={100} {...register('third')} /><FormIssue message={errors.third?.message} /></label>
          </div>
          <div className="report-form funnel-dates">
            <label>From (UTC)<input type="date" {...register('from')} /><FormIssue message={errors.from?.message} /></label>
          <label>To (UTC)<input type="date" {...register('to')} /><FormIssue message={errors.to?.message} /></label>
            <label>Window (hours)<input type="number" min="1" max="168" {...register('windowHours', { valueAsNumber: true })} /><FormIssue message={errors.windowHours?.message} /></label>
            <button className="button button-primary" disabled={loading || isSubmitting}>Run funnel <ArrowRight size={15} /></button>
          </div>
        </form>
      </section>
      <ReportFeedback error={error} loading={loading} />
      {data && <section className="panel report-results">
        <div className="report-heading"><div><h2>Step conversion</h2><p>Unique actors and share of the previous step.</p></div><div className="report-total"><strong>{percent(data.steps.at(-1)!.actors, cohort)}</strong><span>Overall conversion</span></div></div>
        {cohort === 0 ? <p className="report-empty">No actors entered this funnel in the selected period.</p> : (
          <ol className="funnel-results">
            {data.steps.map((step, index) => {
              const previous = data.steps[index - 1]?.actors;
              return <li key={index}>
                <div className="funnel-result-row"><span className="step-badge">{index + 1}</span><code>{step.event}</code><strong>{integer(step.actors)} {step.actors === 1 ? 'actor' : 'actors'}</strong></div>
                <div className="funnel-track" aria-hidden="true"><span className={`funnel-bar shade-${index}`} style={{ width: `${step.actors / cohort * 100}%` }} /></div>
                <div className="funnel-meta">{previous === undefined ? 'Entered the funnel' : `${percent(step.actors, previous)} of previous step`}
                  {previous !== undefined && <span><ArrowDown size={12} /> {integer(previous - step.actors)} drop-off</span>}
                </div>
              </li>;
            })}
          </ol>
        )}
      </section>}
      <div className="report-notes"><Clock3 size={17} /><p>Each actor starts at their first step 1 event in the date range. Later steps need a later event time and must fit in the {data?.windowHours ?? 24}-hour window. Unrelated events can occur between steps.</p></div>
    </div>
  );
}

export function JourneyView({ projectId, actor, onInspect }: {
  projectId?: string; actor: string; onInspect: (event: EventRecord) => void;
}) {
  const initialActor = actor || (!projectId ? 'shopper_6b30' : '');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<JourneyForm>({
    resolver: zodResolver(journeyFormSchema), mode: 'onBlur', defaultValues: { actor: initialActor },
  });
  const { data, error, loading, run } = useReport('journey', projectId,
    initialActor ? reportParams({ actor: initialActor }) : null, sampleJourney);

  return (
    <div className="analytics-content">
      <section className="panel report-builder">
        <div className="report-heading"><span className="stat-icon green"><GitBranch size={18} /></span><div><h2>Look up an actor</h2><p>Use an actor ID from the Events feed to see that actor’s path through the app.</p></div></div>
        <form className="report-form journey-form" onSubmit={handleSubmit(run)} noValidate>
          {!projectId && <datalist id="journey-actors">{[...new Set(sampleEvents.map(event => event.actorId))].sort().map(id => <option key={id} value={id} />)}</datalist>}
          <label>Actor ID<input list={projectId ? undefined : 'journey-actors'} maxLength={200} placeholder="Paste an actor ID" {...register('actor')} /><FormIssue message={errors.actor?.message} /></label>
          <button className="button button-primary" disabled={loading || isSubmitting}>View journey <ArrowRight size={15} /></button>
        </form>
      </section>
      <ReportFeedback error={error} loading={loading} />
      {data && <section className="panel report-results">
        <div className="report-heading"><div><h2>Event timeline</h2><p className="report-event">{data.actorId}</p></div><div className="report-total"><strong>{data.events.length}</strong><span>Events shown</span></div></div>
        {data.events.length === 0 ? <p className="report-empty">No events were found for this actor.</p> : (
          <ol className="journey-timeline">
            {data.events.map((event, index) => <li key={event.eventId}><span className="timeline-dot" /><div><button className="event-name" onClick={() => onInspect(event)}>{event.name} <ArrowRight size={13} /></button>
              <time dateTime={event.occurredAt}>{event.occurredAt.slice(0, 10)} at {event.occurredAt.slice(11, 19)} UTC</time>
              {index > 0 && Date.parse(event.receivedAt) < Date.parse(data.events[index - 1].receivedAt) && <span className="timeline-note">Received before the previous event</span>}
            </div></li>)}
          </ol>
        )}
        {data.truncated && <p className="report-empty">Showing the most recent 100 events in occurrence order.</p>}
      </section>}
      <div className="report-notes"><Users size={17} /><p>The timeline groups events by actor ID within this project. A browser ID represents a browser, while an app-provided ID can represent a signed-in user.</p></div>
    </div>
  );
}

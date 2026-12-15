'use client';

import { createAnalytics } from '@relay/analytics-sdk';
import { zodResolver } from '@hookform/resolvers/zod';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, Headphones, KeyRound, ShoppingBag } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import FormIssue from '@/shared/components/FormIssue';
import { storefrontConnectionSchema } from '../schemas/connection';
import type { StorefrontConnection } from '../schemas/connection';

const steps = [
  { event: 'product_viewed', button: 'View product' },
  { event: 'checkout_started', button: 'Start checkout' },
  { event: 'purchase_completed', button: 'Complete demo purchase' },
];

export default function Storefront() {
  const search = useSearchParams();
  const projectId = search.get('project') ?? undefined;
  const storageKey = `relay_demo_ingest_key.${projectId ?? 'manual'}`;
  const sdk = useRef<ReturnType<typeof createAnalytics> | null>(null);
  const { handleSubmit, register, reset, formState: { errors, isSubmitting } } = useForm<StorefrontConnection>({
    resolver: zodResolver(storefrontConnectionSchema), mode: 'onBlur', defaultValues: { ingestKey: '' },
  });
  const [connected, setConnected] = useState(false);
  const [sent, setSent] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const connect = useCallback((value: string) => {
    try {
      const client = createAnalytics({ endpoint: '/v1/events/batch', ingestKey: value.trim(), projectId });
      sdk.current = client;
      setConnected(true);
      setSent(0);
      setError('');
      return true;
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not set up the SDK.');
      return false;
    }
  }, [projectId]);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(storageKey);
      if (stored) {
        reset({ ingestKey: stored });
        connect(stored);
      }
    } catch {
      // A key can still be pasted when browser storage is disabled.
    }
  }, [connect, reset, storageKey]);

  function setup({ ingestKey }: StorefrontConnection) {
    if (!connect(ingestKey)) return;
    try { sessionStorage.setItem(storageKey, ingestKey); } catch {}
  }

  async function send() {
    const client = sdk.current;
    if (!client || !steps[sent]) return;
    setSending(true);
    setError('');
    try {
      client.track(steps[sent].event, { productId: 'studio-01', price: 149, currency: 'USD' });
      await client.flush();
      setSent(sent + 1);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'The event could not be delivered.');
    } finally { setSending(false); }
  }

  return (
    <main className="store">
      <header className="store-header">
        <Link className="store-brand" href="/storefront"><Headphones size={22} /> Studio Supply</Link>
        <Link className="back-link" href="/"><ArrowLeft size={16} /> Back to Relay</Link>
      </header>
      <div className="store-content">
        <div className="product-photo">
          <Image src="/studio-headphones.webp" alt="Sage green wireless headphones on a mint green plinth" fill unoptimized loading="eager" />
        </div>
        <div className="product-copy">
          <p className="store-label">SAMPLE STOREFRONT</p>
          <h1>Studio 01</h1>
          <p className="store-price">$149.00</p>
          <p className="store-description">Wireless over-ear headphones in soft sage.</p>
          <div className="store-connect">
            <div><KeyRound size={17} /><strong>Relay integration</strong></div>
            <form onSubmit={handleSubmit(setup)} noValidate>
              <input type="password" aria-label="Project ingestion key" placeholder="Paste your project’s ingestion key" {...register('ingestKey', { onChange: () => {
                setConnected(false);
                sdk.current = null;
              } })} disabled={sending} />
              <button type="submit" disabled={sending || isSubmitting}>{connected ? 'Reconnect' : 'Connect'}</button>
            </form>
            <FormIssue message={errors.ingestKey?.message} />
            <p>{connected ? 'Key configured. Send a demo event to verify it.' : 'Create a project in Relay to get your key.'}</p>
          </div>
          {error && <p className="notice error" role="alert">{error}</p>}
          <div className="store-steps" aria-live="polite">
            {steps.map((step, index) => <div key={step.event}><span className={sent > index ? 'step-count sent' : 'step-count'}>{sent > index ? <Check size={13} /> : index + 1}</span><code>{step.event}</code></div>)}
          </div>
          {sent === steps.length ? <Link href="/" className="store-action">Review events in Relay <ArrowRight size={18} /></Link> : (
            <button className="store-action" onClick={() => void send()} disabled={!connected || sending}>
              <ShoppingBag size={18} /> {sending ? 'Sending event…' : steps[sent].button} <ArrowRight size={18} />
            </button>
          )}
          <p className="store-caption">Demo checkout. Accepted events appear in Relay after processing.</p>
        </div>
      </div>
    </main>
  );
}

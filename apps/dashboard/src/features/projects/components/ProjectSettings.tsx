'use client';

import Link from 'next/link';
import { ArrowUpRight, Check, Copy, KeyRound, Plus } from 'lucide-react';
import { useState } from 'react';
import type { Project } from '../schemas/projects';

export default function ProjectSettings({ project, ingestKey, storefrontUrl, onOpenStorefront, onRotate, onCreate }: {
  project?: Project; ingestKey: string; storefrontUrl: string; onOpenStorefront: () => void;
  onRotate: () => void; onCreate: () => void;
}) {
  const [copyStatus, setCopyStatus] = useState('');
  async function copyKey() {
    try {
      await navigator.clipboard.writeText(ingestKey);
      setCopyStatus('Copied');
      setTimeout(() => setCopyStatus(''), 1800);
    } catch { setCopyStatus('Clipboard unavailable. Select and copy the key from the field.'); }
  }

  if (!project) return <section className="panel settings-panel">
    <span className="stat-icon purple"><KeyRound size={19} /></span><h2>Connect your first project</h2>
    <p>Create a project to get an ingestion key and start collecting your own events.</p>
    <button className="button button-primary" onClick={onCreate}><Plus size={16} /> New project</button>
  </section>;

  return <section className="panel settings-panel">
    <span className="stat-icon purple"><KeyRound size={19} /></span><h2>{project.name}</h2>
    <p>Use an ingestion key to send events to this project.</p>
    {ingestKey ? (
      <div className="key-block">
        <label htmlFor="ingest-key">Ingestion key</label>
        <div className="copy-row"><input id="ingest-key" readOnly value={ingestKey} onFocus={event => event.currentTarget.select()} />
          <button className="button button-secondary" onClick={() => void copyKey()}>
            {copyStatus === 'Copied' ? <Check size={16} /> : <Copy size={16} />}{copyStatus === 'Copied' ? 'Copied' : 'Copy'}
          </button>
        </div>
        <p>Save your key before leaving this screen. You can always rotate it to get a new one.</p>
        {copyStatus && copyStatus !== 'Copied' && <p role="alert">{copyStatus}</p>}
      </div>
    ) : <p>Rotate the key to generate a new one. This immediately revokes the existing key.</p>}
    <div className="settings-actions">
      <Link className="button button-primary" href={storefrontUrl} onClick={onOpenStorefront}>Open sample storefront <ArrowUpRight size={16} /></Link>
      <button className="button button-secondary" onClick={onRotate}>Rotate key</button>
    </div>
  </section>;
}

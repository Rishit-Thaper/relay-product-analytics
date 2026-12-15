'use client';

import Link from 'next/link';
import { Activity, ArrowUpRight, BarChart3, Check, ChevronDown, ChevronRight, Filter, GitBranch, Layers3, LogIn, LogOut, Plus, Radio, RefreshCw, Settings2, ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FunnelView, JourneyView, TrendsView } from '@/features/analytics/components/AnalyticsViews';
import { sampleEvents } from '@/features/analytics/sample-events';
import CredentialsForm from '@/features/auth/components/CredentialsForm';
import { useAuthenticate, useSignOut } from '@/features/auth/hooks/use-session';
import type { AuthMode } from '@/features/auth/hooks/use-session';
import type { Credentials } from '@/features/auth/schemas/auth';
import CreateProjectForm from '@/features/projects/components/CreateProjectForm';
import ProjectSettings from '@/features/projects/components/ProjectSettings';
import { useCreateProject, useEventFeed, useProjects, useRotateProjectKey } from '@/features/projects/hooks/use-projects';
import type { CreateProject, EventRecord } from '@/features/projects/schemas/projects';
import ModalDialog from '@/shared/components/ModalDialog';
import { messages } from '@/shared/constants/messages';
import { ConsoleError, friendlyErrorMessage } from '@/shared/lib/api/client';
import EventDetails from './EventDetails';
import EventsView from './EventsView';

type Modal = 'auth' | 'create' | 'rotate' | null;
const views = [
  { id: 'events', title: 'Events', icon: Activity, description: 'See what your app sends and inspect each event as it arrives.' },
  { id: 'trends', title: 'Trends', icon: BarChart3, description: 'See how often an event occurs over time.' },
  { id: 'funnels', title: 'Funnels', icon: Filter, description: 'Measure how many users complete each step of a flow.' },
  { id: 'journey', title: 'User journey', icon: GitBranch, description: 'Follow the events of one actor in the order they happened.' },
  { id: 'settings', title: 'Project settings', icon: Settings2, description: 'Manage the ingestion key and connect your app.' },
] as const;
type View = typeof views[number]['id'];

function saveInTab(key: string, value: string) {
  try { sessionStorage.setItem(key, value); } catch {}
}

export default function Dashboard() {
  const projectsQuery = useProjects();
  const auth = useAuthenticate();
  const create = useCreateProject();
  const rotate = useRotateProjectKey();
  const logout = useSignOut();

  const [chosenProject, setChosenProject] = useState<string | null>(null);
  const [savedProject, setSavedProject] = useState<string | null>(null);
  const [selection, setSelection] = useState<View>('events');
  const [journeyActor, setJourneyActor] = useState('');
  const [privateKey, setPrivateKey] = useState<{ projectId: string; value: string } | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [authMode, setAuthMode] = useState<AuthMode>('register');
  const [heldEvent, setHeldEvent] = useState<EventRecord | null>(null);
  const [dialogError, setDialogError] = useState('');

  useEffect(() => {
    try { setSavedProject(sessionStorage.getItem('relay_selected_project')); } catch {}
  }, []);

  const projects = projectsQuery.data?.projects ?? [];
  const signedIn = projectsQuery.data?.signedIn === true;
  const preferred = chosenProject ?? savedProject;
  const currentProject = preferred === '' ? undefined :
    projects.find(project => project.id === preferred) ?? projects[0];
  const projectId = currentProject?.id;
  const ingestKey = privateKey?.projectId === projectId ? privateKey?.value ?? '' : '';
  const feed = useEventFeed(projectId);
  const view = views.find(item => item.id === selection)!;
  const storefrontUrl = projectId ? `/storefront?project=${projectId}` : '/storefront';
  const isSample = !currentProject;
  const busy = auth.isPending || create.isPending || rotate.isPending;

  function openAuth(mode: AuthMode) {
    setDialogError('');
    setAuthMode(mode);
    setModal('auth');
  }

  function connect() {
    if (signedIn) {
      setDialogError('');
      setModal('create');
    } else openAuth('register');
  }

  function chooseProject(id: string) {
    setChosenProject(id);
    saveInTab('relay_selected_project', id);
    setJourneyActor('');
    setPrivateKey(null);
    setHeldEvent(null);
  }

  function openJourney(actor: string) {
    setJourneyActor(actor);
    setHeldEvent(null);
    setSelection('journey');
  }

  async function authenticate(input: Credentials) {
    setDialogError('');
    try {
      await auth.mutateAsync({ mode: authMode, input });
      setModal(authMode === 'register' ? 'create' : null);
    } catch (problem) {
      if (problem instanceof ConsoleError && problem.status === 401) setDialogError(messages.loginFailed);
      else if (problem instanceof ConsoleError && problem.status === 409) setDialogError(messages.accountExists);
      else setDialogError(friendlyErrorMessage(problem));
    }
  }

  async function createProject(input: CreateProject) {
    setDialogError('');
    try {
      const project = await create.mutateAsync(input);
      chooseProject(project.id);
      setPrivateKey({ projectId: project.id, value: project.ingestKey });
      setSelection('settings');
      setModal(null);
    } catch (problem) { setDialogError(friendlyErrorMessage(problem, 'Could not create the project.')); }
  }

  async function rotateKey() {
    if (!projectId) return;
    setDialogError('');
    try {
      const result = await rotate.mutateAsync(projectId);
      setPrivateKey({ projectId, value: result.ingestKey });
      setModal(null);
    } catch (problem) { setDialogError(friendlyErrorMessage(problem, 'Could not rotate the key.')); }
  }

  function prepareStorefront() {
    if (ingestKey && projectId) saveInTab(`relay_demo_ingest_key.${projectId}`, ingestKey);
  }

  function signOut() {
    logout.mutate(undefined, { onSuccess: () => { chooseProject(''); setSelection('events'); } });
  }

  function renderView() {
    switch (selection) {
      case 'trends': return <TrendsView key={projectId} projectId={projectId} />;
      case 'funnels': return <FunnelView key={projectId} projectId={projectId} />;
      case 'journey': return <JourneyView key={`${projectId}:${journeyActor}`} projectId={projectId} actor={journeyActor} onInspect={setHeldEvent} />;
      case 'settings': return <ProjectSettings key={projectId} project={currentProject} ingestKey={ingestKey}
        storefrontUrl={storefrontUrl} onOpenStorefront={prepareStorefront}
        onRotate={() => { setDialogError(''); setModal('rotate'); }} onCreate={connect} />;
      case 'events': return <EventsView key={projectId} source={isSample ? sampleEvents : feed.data?.events ?? []} sample={isSample}
        ingestion={feed.data?.ingestion} loading={!isSample && feed.isPending} error={!isSample && feed.isError}
        onRetry={() => void feed.refetch()} onInspect={setHeldEvent} onJourney={openJourney}
        onSettings={() => setSelection('settings')} onConnect={connect} />;
    }
  }

  function renderDialog() {
    const close = () => { if (!busy) setModal(null); };
    if (modal === 'auth') return <ModalDialog title={authMode === 'register' ? 'Create an account' : 'Sign in'} onClose={close}>
      <CredentialsForm key={authMode} mode={authMode} onSubmit={authenticate} error={dialogError}
        onToggle={() => openAuth(authMode === 'register' ? 'sign-in' : 'register')} />
    </ModalDialog>;
    if (modal === 'create') return <ModalDialog title="Create a project" onClose={close}>
      <CreateProjectForm onSubmit={createProject} error={dialogError} />
    </ModalDialog>;
    if (modal === 'rotate') return <ModalDialog title="Rotate ingestion key?" onClose={close}>
      <div className="dialog-form">
        <p>Apps using the current key will stop sending events until you give them the new key.</p>
        {dialogError && <p className="notice error" role="alert">{dialogError}</p>}
        <button className="button button-primary" disabled={busy} onClick={() => void rotateKey()}>{busy ? 'Working…' : 'Rotate key'}</button>
      </div>
    </ModalDialog>;
    return null;
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link className="brand" href="/" aria-label="Relay dashboard"><span className="brand-icon"><Activity size={21} strokeWidth={2.6} /></span>Relay<span className="brand-dot">.</span></Link>
        <div className="workspace-label">PROJECT</div>
        <label className="project-select">
          <span className="project-mark"><Layers3 size={16} /></span>
          <span className="project-name">{currentProject?.name ?? 'Storefront demo'}<small>{isSample ? 'Sample project' : 'Your project'}</small></span>
          <ChevronDown size={15} className="project-chevron" />
          <select value={projectId ?? ''} onChange={event => chooseProject(event.target.value)} aria-label="Current project">
            <option value="">Storefront demo</option>
            {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </label>
        <nav className="nav" aria-label="Workspace">
          <div className="workspace-label">WORKSPACE</div>
          {views.map(({ id, title, icon: Icon }) => <button key={id} className={selection === id ? 'nav-item active' : 'nav-item'}
            aria-current={selection === id ? 'page' : undefined} onClick={() => setSelection(id)}><Icon size={17} /> {title}</button>)}
          <Link className="nav-item" href={storefrontUrl} onClick={prepareStorefront}><ShoppingBag size={16} /> Sample storefront <ArrowUpRight size={14} className="nav-trailing" /></Link>
        </nav>
        <div className="sidebar-foot">
          <span className="foot-icon">{signedIn ? <Check size={16} /> : <Radio size={16} />}</span>
          <div><strong>{signedIn ? 'Personal workspace' : 'Demo workspace'}</strong><span>{signedIn ? 'Signed in' : 'Explore sample events'}</span></div>
          <button className="icon-btn" onClick={signedIn ? signOut : () => openAuth('sign-in')} disabled={logout.isPending}
            aria-label={signedIn ? 'Sign out' : 'Sign in'}>{signedIn ? <LogOut size={16} /> : <LogIn size={16} />}</button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /> <strong>{view.title}</strong></div>
          <button className="button button-primary button-small" onClick={connect}><Plus size={16} /> New project</button>
        </header>
        <div className="content">
          <div className="page-heading">
            <div>
              <div className="heading-status"><span className={isSample ? 'status-dot sample' : 'status-dot'} />{isSample ? 'Sample data' : 'Connected project'}</div>
              <h1>{view.title}</h1><p>{view.description}</p>
            </div>
            {selection === 'events' && currentProject && (
              <button className="button button-secondary" onClick={() => void feed.refetch()} disabled={feed.isFetching}>
                <RefreshCw size={16} /> {feed.isFetching ? 'Refreshing…' : 'Refresh'}
              </button>
            )}
          </div>
          {projectsQuery.isError && <p className="notice error" role="alert">Could not check your session. You can still explore the sample events.</p>}
          {logout.isError && <p className="notice error" role="alert">Could not sign out. Please try again.</p>}
          {renderView()}
        </div>
      </main>
      {renderDialog()}
      {heldEvent && <EventDetails event={heldEvent} onClose={() => setHeldEvent(null)}
        onJourney={selection === 'journey' ? undefined : openJourney} />}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChatGPTConnectionCard } from '@cass/siwc-kit/react';
import type { Bridge, Command, Reply, State } from '../electron/bridge';
import '@cass/siwc-kit/styles.css';
import './style.css';

declare global { interface Window { siwc: Bridge } }

function App() {
  const [state, setState] = useState<State>();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<Extract<Reply, { ok: false }>['error']>();
  const [model, setModel] = useState('');
  const [input, setInput] = useState('Explain something interesting in three sentences.');
  const [output, setOutput] = useState('');

  function update(next: State) {
    setState(next);
    setModel((previous) => next.models.some((m) => m.slug === previous) ? previous : next.models[0]?.slug ?? '');
  }
  async function run(command: Command) {
    const passive = ['cancel', 'cancelSignIn', 'usage'].includes(command.action);
    if (!passive) { setBusy(command.action); setError(undefined); }
    if (command.action === 'ask' || ['select', 'signIn', 'addAccount', 'reconnect', 'disconnect'].includes(command.action)) setOutput('');
    try {
      const reply = await window.siwc.run(command);
      if (!reply.ok) setError(reply.error);
      else {
        if (reply.state) update(reply.state);
        if (reply.text !== undefined) setOutput(reply.text);
      }
      if (!passive) {
        const current = await window.siwc.run({ action: 'state' });
        if (current.ok && current.state) update(current.state);
      }
    } catch { setError({ code: 'bridge_unavailable', message: 'The desktop connection is unavailable. Restart the app.', retryable: false }); }
    finally { if (!passive) setBusy(undefined); }
  }
  useEffect(() => { void run({ action: 'state' }); }, []);
  const session = state?.session ?? { status: 'disconnected' as const, sharing: false };
  const signingIn = ['signIn', 'addAccount', 'reconnect', 'enableSharing'].includes(busy ?? '');
  return <main>
    <header><span className="eyebrow">YOUR LOCAL AI WORKSPACE</span><h1>{state?.appName ?? 'ChatGPT starter'}</h1><p>A small starting point. Your ideas go here.</p></header>
    <fieldset disabled={Boolean(busy)} className="account-controls">
      <legend className="sr-only">ChatGPT account</legend>
      <ChatGPTConnectionCard appName={state?.appName} status={signingIn ? 'connecting' : session.status}
        sharing={session.sharing} identity={session.identity}
        onConnect={() => void run({ action: session.status === 'connected' ? 'enableSharing' : 'signIn' })}
        onDisconnect={() => void run({ action: 'disconnect' })} onManageUsage={() => void run({ action: 'usage' })} />
      {!!state?.profiles.length && <div className="accounts"><label>Saved connection<select value={session.profileId ?? ''}
        onChange={(e) => void run({ action: 'select', profileId: e.target.value })}>
        <option value="" disabled>Choose an account</option>
        {state.profiles.map((p) => <option key={p.id} value={p.id} disabled={p.pending}>{p.label}{p.identity?.email ? ` · ${p.identity.email}` : ''} · {p.status}</option>)}
      </select></label>
        <button onClick={() => void run({ action: 'addAccount' })}>Add account</button>
      </div>}
      {state?.profiles.filter((p) => p.pending).map((p) => <button key={p.id} onClick={() => void run({ action: 'reconnect', profileId: p.id })}>Finish {p.label}</button>)}
    </fieldset>
    {signingIn && <div className="notice" role="status">Complete sign-in in your browser. <button onClick={() => void run({ action: 'cancelSignIn' })}>Cancel sign-in</button></div>}
    <section className="workspace">
      <div className="section-heading"><h2>Try a request</h2>{session.sharing && <span className="plan">Using ChatGPT plan</span>}</div>
      <div className="model-row"><label>Model<select disabled={Boolean(busy) || !state?.models.length} value={model} onChange={(e) => setModel(e.target.value)}>
        {!state?.models.length && <option value="">{session.sharing ? 'Load available models' : 'Connect your plan first'}</option>}
        {state?.models.map((m) => <option value={m.slug} key={m.slug}>{m.displayName}</option>)}
      </select></label><button disabled={Boolean(busy) || !session.sharing} onClick={() => void run({ action: 'models' })}>Refresh models</button></div>
      <label>Your prompt<textarea maxLength={32000} value={input} disabled={Boolean(busy)} onChange={(e) => setInput(e.target.value)} /></label>
      <div className="actions"><button className="primary" disabled={Boolean(busy) || !session.sharing || !model || !input.trim()}
        onClick={() => void run({ action: 'ask', model, input })}>{busy === 'ask' ? 'Working…' : 'Send request'}</button>
        {busy === 'ask' && <button onClick={() => void run({ action: 'cancel' })}>Cancel request</button>}
        <button onClick={() => void run({ action: 'usage' })}>Manage usage ↗</button></div>
      <p className="hint">The request streams in the local runtime. Completed text appears below.</p>
      <div className="result" aria-live="polite">{output || (busy === 'ask' ? 'Waiting for a completed response…' : 'Your response will appear here.')}</div>
    </section>
    {error && <div className="error" role="alert"><strong>{error.message}</strong><small>{error.code}{error.requestId ? ` · ${error.requestId}` : ''}</small>
      {error.code.includes('usage_limit') && <button onClick={() => void run({ action: 'usage' })}>Manage usage</button>}</div>}
    <footer>Credentials stay in the local runtime. Prompts are sent to OpenAI when you submit.</footer>
  </main>;
}
createRoot(document.getElementById('root')!).render(<App />);

import { useRef, useState, type FormEvent } from 'react';
import { check, LIMITS, type Message, type Problems } from './message';

const empty: Message = { name: '', email: '', project: '' };
const order = ['name', 'email', 'project'] as const;
const sorry: Record<string, string> = {
  not_connected: 'This form isn’t connected to my inbox yet, so nothing was sent.',
  busy: 'That’s a few messages in a row. Wait ten minutes and try again.',
  offline: 'I couldn’t reach the server, so nothing was sent. Check your connection and try again.',
  failed: 'Something went wrong on my side and nothing was sent. Try again in a moment.',
};

/** The project form, used in the rent shop and on the last page (`at` keeps their boxes apart). Whatever goes wrong, what the visitor typed stays in the boxes. */
export function ProjectForm({ at, email, onSent }: { at: string; email: string; onSent: (name: string) => void }) {
  const [m, setM] = useState(empty);
  const [problems, setProblems] = useState<Problems>({});
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [failure, setFailure] = useState('');
  const form = useRef<HTMLFormElement>(null);

  const change = (k: keyof Message, v: string) => {
    const next = { ...m, [k]: v };
    setM(next);
    if (tried) setProblems(check(next));
  };
  async function send(e: FormEvent) {
    e.preventDefault();
    if (state === 'sending') return;
    setTried(true);
    setFailure('');
    const found = check(m);
    setProblems(found);
    const first = order.find((k) => found[k]);
    if (first) return form.current!.querySelector<HTMLElement>(`[name=${first}]`)!.focus();
    setState('sending');
    let why = 'offline';
    try {
      const website = (form.current!.elements.namedItem('website') as HTMLInputElement).value;
      const r = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...m, website }) });
      const a = await r.json().catch(() => null);
      if (r.ok && a?.ok) {
        setState('sent');
        return onSent(m.name.trim().split(/\s+/)[0]);
      }
      if (a?.problems) setProblems(a.problems);
      why = a?.error ?? 'failed';
    } catch { /* No connection. */ }
    setFailure(sorry[why] ?? sorry.failed);
    setState('idle');
  }
  const again = () => { setM({ ...m, project: '' }); setTried(false); setState('idle'); };

  if (state === 'sent') return (
    <div role="status" className="thanks">
      <p><strong>Thank you, {m.name.trim().split(/\s+/)[0]}.</strong> Your message is in my inbox. I’ll reply to {m.email.trim()}.</p>
      <p><button type="button" className="again" onClick={again}>Send another</button></p>
    </div>
  );
  const about = (k: keyof Message) => ({
    id: `${at}-${k}`, name: k, value: m[k], maxLength: LIMITS[k] + 50, 'aria-invalid': !!problems[k], 'aria-describedby': problems[k] ? `${at}-${k}-why` : undefined,
    onChange: (e: { target: { value: string } }) => change(k, e.target.value),
  });
  const why = (k: keyof Message) => problems[k] && <span className="why" id={`${at}-${k}-why`}>{problems[k]}</span>;
  return (
    <form ref={form} onSubmit={send} noValidate>
      <div className="field"><label htmlFor={`${at}-name`}>Your name</label><input type="text" autoComplete="name" {...about('name')} />{why('name')}</div>
      <div className="field"><label htmlFor={`${at}-email`}>Your email</label><input type="email" autoComplete="email" inputMode="email" {...about('email')} />{why('email')}</div>
      <div className="field wide"><label htmlFor={`${at}-project`}>What do you want built?</label><textarea rows={3} {...about('project')} />{why('project')}</div>
      <div className="trap" aria-hidden="true"><label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <p className="failure" role="alert">{failure && <>{failure} You can also <a href={`mailto:${email}?body=${encodeURIComponent(m.project)}`}>email me</a>.</>}</p>
      <button type="submit" className="button" aria-disabled={state === 'sending'}>{state === 'sending' ? 'Sending' : 'Send it'}</button>
    </form>
  );
}

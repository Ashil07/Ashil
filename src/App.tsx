import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { me, papers, series, shops, stops, winId, wins, type Shop } from './street/content';
import { ambience, chime, play, setSound, soundIsOn } from './street/sound';
import { makeCord } from './street/cord';
import { fillButtons } from './street/hover';
import { ProjectForm } from './street/ProjectForm';
import { makeName, type Name } from './street/name';
import type { Street } from './street/street';

const EMAIL = 'muhammedashil7@gmail.com';
const pitch = (id: string) => 0.92 + (shops.findIndex((s) => s.id === id) % 4) * 0.055;

/* Asked for straight away, so the 3D street downloads while the page itself is still starting. */
const scene3d = import('./street/street');
scene3d.catch(() => {});

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const street = useRef<Street | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const screen = useRef<HTMLDivElement>(null);
  const letters = useRef<HTMLCanvasElement>(null);
  const name = useRef<Name | null>(null);
  const [sailing, setSailing] = useState(false);
  const here2 = useRef('intro');
  const [asking, setAsking] = useState(false);
  const askNow = useRef(false);
  const openNow = useRef<string | null>(null);
  const [day, setDay] = useState(false);
  const [sound, setSoundOn] = useState(soundIsOn);
  const [loaded, setLoaded] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'plain'>('loading');
  const [here, setHere] = useState('intro');
  const [skill, setSkill] = useState<string | null>(null);
  const skillNow = useRef<string | null>(null);

  const toggle = useCallback((id: string | null) => {
    const next = openNow.current === id ? null : id;
    if (next) void play('open', { rate: pitch(next) });
    else if (openNow.current) void play('close', { rate: pitch(openNow.current) });
    openNow.current = next;
    setOpen(next);
    street.current?.setOpen(next);
  }, []);

  /** Opens the project form inside the rent shop. */
  const ask = useCallback((on: boolean) => {
    if (on !== askNow.current) void play(on ? 'open' : 'close', { rate: 1.1, volume: 0.6 });
    askNow.current = on;
    setAsking(on);
    /* On a phone this would throw the keyboard over the shop, so only where there is a mouse. */
    if (on && here2.current === 'rent' && matchMedia('(hover: hover)').matches) setTimeout(() => document.querySelector<HTMLElement>('#rent input, #rent .again')?.focus({ preventScroll: true }), 60);
    /* Short screens: once it has unrolled, bring the Send button into view. */
    if (on && here2.current === 'rent') setTimeout(() => document.querySelector('#rent .card')?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 620);
  }, []);

  const pickSkill = useCallback((name: string) => {
    const next = skillNow.current === name ? null : name;
    skillNow.current = next;
    setSkill(next);
    street.current?.setBook(next);
    void play('click', { rate: next ? 1.25 : 0.9, volume: 0.4 });
  }, []);

  /** Drives: scrolls the page from the van to the first gate at the van's own pace. Any scroll, tap or key hands control back. */
  const stopRide = useRef<(() => void) | null>(null);
  const hopIn = useCallback(() => {
    if (stopRide.current) return;
    const middle = (id: string) => { const b = document.getElementById(id)!.getBoundingClientRect(); return scrollY + b.top + b.height / 2 - innerHeight / 2; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return void scrollTo({ top: middle('gates'), behavior: 'instant' });
    void play('click', { volume: 0.4 });
    const shut = setTimeout(() => void play('close', { rate: 1.9, volume: 0.45 }), 1100);
    const [from, to, begin, start] = [middle('van'), middle('gates'), scrollY, performance.now()];
    const [town, road] = [3000, 11500];
    let live = true;
    const stop = () => {
      live = false;
      clearTimeout(shut);
      stopRide.current = null;
      for (const e of ['wheel', 'touchmove', 'keydown', 'mousedown']) removeEventListener(e, stop);
    };
    stopRide.current = stop;
    for (const e of ['wheel', 'touchmove', 'keydown', 'mousedown']) addEventListener(e, stop, { passive: true });
    const roll = (now: number) => {
      if (!live) return;
      const t = now - start;
      const k = Math.min(1, Math.max(0, (t - town) / road));
      const p = t < town ? 0.17 * (t / town) : 0.17 + 0.83 * (0.5 * k + 0.5 * (0.5 - Math.cos(k * Math.PI) / 2));
      const near = Math.min(1, t / 500);
      scrollTo({ top: begin * (1 - near) + (from + (to - from) * p) * near, behavior: 'instant' });
      if (k < 1) requestAnimationFrame(roll);
      else stop();
    };
    requestAnimationFrame(roll);
  }, []);

  /** The way back: the motorboat fetches the cat, and the page starts over behind the wipe. Any scroll, tap or key skips ahead. */
  const sailHome = useCallback(() => {
    const s = street.current;
    if (!s || matchMedia('(prefers-reduced-motion: reduce)').matches) return void scrollTo({ top: 0, behavior: 'instant' });
    void play('click', { volume: 0.4 });
    setSailing(true);
    setTimeout(() => void play('meow', { rate: 1.05, volume: 0.5 }), 2700);
    const skip = () => s.skipSail();
    const events = ['wheel', 'touchmove', 'keydown'];
    const listen = setTimeout(() => events.forEach((e) => addEventListener(e, skip, { passive: true })), 400);
    s.sail(() => {
      clearTimeout(listen);
      events.forEach((e) => removeEventListener(e, skip));
      name.current?.reset();
      screen.current?.classList.remove('awake');
      document.documentElement.classList.remove('awake');
      history.replaceState(null, '', location.pathname);
      scrollTo({ top: 0, behavior: 'instant' });
      setSailing(false);
    });
  }, []);

  useEffect(() => {
    let gone = false;
    const sections = [...document.querySelectorAll<HTMLElement>('[data-stop]')];
    /* Which stop is in the middle of the screen, as a number with a fraction between stops. */
    const onScroll = () => {
      document.documentElement.classList.toggle('scrolled', scrollY > innerHeight * 0.03);
      const mid = innerHeight / 2;
      const at = sections.map((s) => { const r = s.getBoundingClientRect(); return r.top + r.height / 2 - mid; });
      let i = at.findIndex((v) => v > 0);
      if (i === -1) i = at.length;
      const v = i === 0 ? 0 : i === at.length ? at.length - 1 : i - 1 + -at[i - 1] / (at[i] - at[i - 1]);
      street.current?.setScroll(v);
      const id = stops[Math.round(v)];
      setHere(id);
      here2.current = id;
      if (openNow.current && openNow.current !== id) {
        void play('close', { rate: pitch(openNow.current), volume: 0.35 });
        openNow.current = null;
        setOpen(null);
        street.current?.setOpen(null);
      }
    };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);

    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const title = screen.current!.querySelector('h1')!;
      const role = screen.current!.querySelector('p')!;
      name.current = makeName(letters.current!, title, (clock) => {
        if (!street.current?.inside) return;
        if (clock > 4.4) street.current.nameDone();
        const size = parseFloat(getComputedStyle(role).lineHeight);
        street.current.showPage((g) => {
          if (clock <= 0) return;
          g.drawImage(letters.current!, 0, title.offsetTop - 130, 1600, 640);
          g.globalAlpha = Math.min(1, Math.max(0, (clock - 2.95) / 0.6));
          g.font = getComputedStyle(role).font;
          g.textBaseline = 'middle';
          g.fillStyle = '#c3c9ec';
          me.role.forEach((line, i) => g.fillText(line, role.offsetLeft, role.offsetTop + size * (i + 0.5)));
          g.globalAlpha = 1;
        });
      });
      screen.current!.classList.add('painted');
    }

    const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    scene3d
      .then((m) => m.createStreet(canvas.current!, {
        onShop: (id) => {
          if (id === 'rent') { if (here2.current !== 'rent') goTo('rent'); return ask(true); }
          const s = sections.find((k) => k.id === id)!.getBoundingClientRect();
          const near = Math.abs(s.top + s.height / 2 - innerHeight / 2) < s.height / 2;
          if (near) toggle(id);
          else goTo(id);
        },
        onBook: (name) => { if (here2.current === 'skills') pickSkill(name); else goTo('skills'); },
        onVan: () => { if (here2.current === 'van') hopIn(); else goTo('van'); },
        onWish: () => document.querySelector<HTMLElement>('#contact input, #contact .again')?.focus(),
        onSite: (id) => { window.open(shops.find((s) => s.id === id)!.link!.href, '_blank', 'noopener'); },
        onRide: ambience,
        onCat: () => void play('meow', { rate: 0.95 + Math.random() * 0.2, volume: 0.5 }),
        onScreen: (matrix, opacity, full) => {
          document.documentElement.classList.toggle('on-paper', full);
          const el = screen.current;
          if (!el) return;
          el.style.transform = matrix;
          el.style.opacity = String(opacity);
          el.style.visibility = opacity ? 'visible' : 'hidden';
          if (opacity && !el.classList.contains('awake')) {
            name.current?.start(street.current?.inside);
            el.classList.add('awake');
            document.documentElement.classList.add('awake');
          }
        },
        onHover: (id) => { document.body.style.cursor = id ? 'pointer' : ''; },
      }, (p) => !gone && setLoaded(p)))
      .then((s) => {
        if (gone) return s.dispose();
        street.current = s;
        screen.current?.classList.toggle('inside', s.inside);
        if (import.meta.env.DEV) (window as unknown as { street: Street }).street = s;
        onScroll();
        setState('ready');
        const late = scrollY > innerHeight * 0.3;
        setTimeout(() => s.begin(late), late ? 0 : 700);
      })
      .catch((e) => {
        console.error(e);
        screen.current?.classList.remove('painted');
        setState('plain');
      });
    return () => {
      gone = true;
      stopRide.current?.();
      name.current?.dispose();
      name.current = null;
      ambience(0, 0);
      removeEventListener('scroll', onScroll);
      removeEventListener('resize', onScroll);
      street.current?.dispose();
      street.current = null;
    };
  }, [toggle, pickSkill, hopIn, ask]);

  useEffect(fillButtons, []);

  /* Pull once for daylight, again for night. */
  const cord = useRef<HTMLButtonElement>(null);
  const dayNow = useRef(false);
  useEffect(() => makeCord(cord.current!, { from: 16, long: 74, short: 30, onPull: () => {
    dayNow.current = !dayNow.current;
    void play('click', { rate: dayNow.current ? 1.1 : 0.85 });
    street.current?.setDay(dayNow.current);
    setDay(dayNow.current);
  } }), []);

  /* The wind bell turns the sound on and off. It rings as it comes on, and softly when the mouse brushes it. */
  const bell = useRef<HTMLButtonElement>(null);
  useEffect(() => makeCord(bell.current!, { from: 0, long: 30, short: 11, onBrush: () => void chime(0.35), onPull: () => {
    setSound(!soundIsOn());
    setSoundOn(soundIsOn());
    void chime(1);
  } }), []);

  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (openNow.current) toggle(null);
      else if (askNow.current) ask(false);
      else if (skillNow.current) pickSkill(skillNow.current);
    };
    addEventListener('keydown', close);
    return () => removeEventListener('keydown', close);
  }, [toggle, pickSkill, ask]);

  const sent = (name: string) => { street.current?.hang(name); void play('meow', { volume: 0.5 }); };
  const nav = [['skills', 'Skills'], ['street', 'Projects'], ['gates', 'Achievements'], ['contact', 'Contact']];
  const group = shops.some((s) => s.id === here) || here === 'rent' ? 'street' : here.startsWith('gate') || here === 'papers' ? 'gates' : here;
  const all = series.flatMap((s) => s.skills);
  const picked = all.find((k) => k.name === skill);

  return (
    <div className={`page ${state} at-${here} ${day ? 'day' : ''} ${sailing ? 'sailing' : ''}`}>
      <canvas ref={canvas} className="street" aria-hidden="true" />
      <div className="cover" aria-hidden={state !== 'loading'}>
        <p role="status">{state === 'loading' ? 'Opening the laptop' : ''}</p>
        <span className="cover-bar"><i style={{ transform: `scaleX(${loaded})` }} /></span>
      </div>

      <header>
        <a className="brand" href="#intro">Ashil</a>
        <nav aria-label="Sections">
          {nav.map(([id, label]) => (
            <a key={id} href={`#${id}`} aria-current={group === id ? 'true' : undefined}>{label}</a>
          ))}
        </nav>
        <div className="switches">
          <button type="button" className="cord chime" ref={bell} aria-pressed={sound} aria-label="Sound" title={sound ? 'Pull to turn sound off' : 'Pull to turn sound on'}>
            <svg aria-hidden="true"><g>
              <path className="string grab" />
              <path className="string edge" />
              <path className="string" />
              <g className="bead">
                <rect className="grab" x="-20" y="-10" width="40" height="64" rx="12" />
                <g className="strip">
                  <path className="tail" d="M0 14v10" />
                  <rect x="-7" y="23" width="14" height="25" rx="1.5" />
                  <path className="mark" d="M-5 33.7v3.6h1.9l2.7 2.3v-8.2l-2.7 2.3z" />
                  <path className="wave" d={sound ? 'M1.8 33.3a3 3 0 0 1 0 4.4' : 'm2.2 34.2 2.5 2.5m0-2.5-2.5 2.5'} />
                </g>
                <path className="glass" d="M-6.5 19q-6-4-6-10.5a12.5 11 0 0 1 25 0q0 6.5-6 10.5z" />
                <path className="fish" d="M-5 11q4-5 8-.6l3-2.4-.7 3.2.7 3-3-1.8q-4 3.2-8-1.4z" />
                <path className="glint" d="M-8.6 7.5a8 7 0 0 1 4-4.6" />
              </g>
            </g></svg>
          </button>
          <button type="button" className="cord" ref={cord} aria-pressed={day} aria-label="Daylight" title={day ? 'Pull for night' : 'Pull for daylight'}>
            <svg aria-hidden="true"><g>
              <circle className="shine" cy="15" r="30" />
              <path className="string grab" />
              <path className="string edge" />
              <path className="string" />
              <g className="lamp" transform="translate(0 3)"><circle className="bulb" cy="13" r="7.5" /><path className="shade" d="M-9-2h18l7 14q-16 5-32 0z" /></g>
              <g className="bead"><circle className="grab" r="24" /><path d="M-3.2-5h6.4l2.6 9.5a6 6 0 1 1-11.6 0z" /><path className="cap" d="M-2.6-8.5h5.2v4h-5.2z" /></g>
            </g></svg>
          </button>
        </div>
      </header>

      <main>
        <Stop id="intro" className="intro">
          <div className="screen" ref={screen}>
            <h1 aria-label={me.name}>
              {me.name.toUpperCase().split(' ').map((word) => (
                <span className="word" key={word} aria-hidden="true">
                  {[...word].map((c, i) => <span key={i} className="l">{c}</span>)}
                </span>
              ))}
            </h1>
            <canvas className="letters" ref={letters} aria-hidden="true" />
            <p>{me.role[0]} <span>{me.role[1]}</span></p>
          </div>
          <a className="step-in" href="#home">Step into my room</a>
        </Stop>

        <div className="scrim" aria-hidden="true" />
        <Stop id="home" className="hero">
          <h2>This is where I work.</h2>
          <p className="lead">I build websites, apps and AI tools for businesses through AfterByte, my studio in Mangaluru.</p>
          <p className="go"><a className="button" href="#street">See my projects</a><a className="plain" href="/resume.pdf" target="_blank" rel="noreferrer">Read my resume</a></p>
        </Stop>

        <Stop id="skills" className="skills">
          <div className="card" data-ui>
            <h2>What I work with</h2>
            {series.map((s) => (
              <div className="row" key={s.name} role="group" aria-label={s.name} style={{ '--tone': s.color } as CSSProperties}>
                <h3>{s.name}</h3>
                <div>
                  {s.skills.map((k) => (
                    <button key={k.name} type="button" aria-pressed={skill === k.name} onClick={() => pickSkill(k.name)}>{k.name}</button>
                  ))}
                </div>
              </div>
            ))}
            <p className="used" role="status">
              {!picked ? 'Pick a volume to see where I’ve used it.' : picked.note ? picked.note : <>I’ve used {picked.name} in {picked.used.map((u, i) => (
                <span key={u.name}>{i ? (i === picked.used.length - 1 ? ' and ' : ', ') : ''}<a href={u.href} {...(u.href.startsWith('#') ? {} : { target: '_blank', rel: 'noreferrer' })}>{u.name}</a></span>
              ))}.</>}
            </p>
          </div>
        </Stop>

        <Stop id="street" className="street-intro">
          <div className="card" data-ui>
            <h2>Projects</h2>
            <p>Every shop on this street is something I built. Roll up a shutter to look inside.</p>
            <a className="button" href="#dulhan">Visit the first shop</a>
          </div>
        </Stop>
        {shops.map((s) => (
          <Stop key={s.id} id={s.id} className="shop">
            <ShopCard shop={s} open={open === s.id} plain={state === 'plain'} onToggle={() => toggle(s.id)} />
          </Stop>
        ))}

        <Stop id="rent" className="rent">
          <div className={`card ${asking || state === 'plain' ? 'open' : ''}`} data-ui>
            <h2>For rent</h2>
            <p>This shop is empty, and your project could be the one that opens here.</p>
            <div className="more" id="rent-more" {...(asking || state === 'plain' ? {} : { inert: '' })}>
              <div><ProjectForm at="rent" email={EMAIL} onSent={sent} /></div>
            </div>
            {state !== 'plain' && <button type="button" className={`button ${asking ? 'quiet' : ''}`} aria-expanded={asking} aria-controls="rent-more" onClick={() => ask(!asking)}>{asking ? 'Close' : 'Tell me about it'}</button>}
          </div>
        </Stop>
        <Stop id="van" className="van">
          <div className="card" data-ui>
            <h2>End of the street</h2>
            <p>There’s one more place to see, up the coast road. The cat is driving, and you’ll be there by sunrise.</p>
            <button type="button" className="button" onClick={hopIn}>Hop in</button>
          </div>
        </Stop>
        <Stop id="drive" className="drive">
          <a className="skip" href="#gates">Skip the drive</a>
        </Stop>

        <Stop id="gates" className="gates">
          <div className="card" data-ui>
            <h2>Achievements</h2>
            <p>Every gate on this path is one I earned. Walk through them.</p>
            <a className="button" href={`#${winId(0)}`}>Start walking</a>
          </div>
        </Stop>
        {wins.map((w, i) => (
          <Stop key={w.event} id={winId(i)} className="gate">
            <div className="card" data-ui>
              <h3>{w.place}</h3>
              <p><strong>{w.event}</strong></p>
              {w.note && <p>{w.note}</p>}
            </div>
          </Stop>
        ))}
        {papers.length > 0 && (
          <Stop id="papers" className="papers">
            <div className="card" data-ui>
              <h2>Papers</h2>
              <ul>
                {papers.map((p) => (<li key={p.title}><strong>{p.href ? <a href={p.href} target="_blank" rel="noreferrer">{p.title}</a> : p.title}</strong><span>{p.where}</span></li>))}
              </ul>
            </div>
          </Stop>
        )}

        <Stop id="contact" className="contact">
          <div className="card" data-ui>
            <h2>Got a project?</h2>
            <p>People hang their wishes here. Tell me yours, and it comes straight to my inbox.</p>
            <ProjectForm at="contact" email={EMAIL} onSent={sent} />
            <button type="button" className="button quiet home" onClick={sailHome}>Back to the beginning</button>
            <p className="links">
              <a href="https://linkedin.com/in/mohammed-ashil-" target="_blank" rel="noreferrer">LinkedIn</a>
              <a href="https://github.com/Ashil07" target="_blank" rel="noreferrer">GitHub</a>
              <a href="https://afterbyte-studio.vercel.app" target="_blank" rel="noreferrer">AfterByte</a>
            </p>
          </div>
        </Stop>
      </main>
    </div>
  );
}

function Stop({ id, className, children }: { id: string; className: string; children: ReactNode }) {
  return <section id={id} data-stop className={`stop ${className}`}>{children}</section>;
}

function ShopCard({ shop, open, plain, onToggle }: { shop: Shop; open: boolean; plain: boolean; onToggle: () => void }) {
  const show = open || plain;
  return (
    <div className={`card ${show ? 'open' : ''}`} data-ui>
      <h3>{shop.name}</h3>
      <p>{shop.line}</p>
      <div className="more" id={`${shop.id}-more`} {...(show ? {} : { inert: '' })}>
        <div>
          {plain && shop.image && <img src={shop.image} alt={`${shop.name} on screen`} loading="lazy" />}
          <p>{shop.details}</p>
          <p className="tools">{shop.stack.join(', ')}</p>
          <p className="links">
            {shop.link && <a href={shop.link.href} target="_blank" rel="noreferrer">{shop.link.label}</a>}
            {shop.code && <a href={shop.code} target="_blank" rel="noreferrer">Read the code</a>}
          </p>
        </div>
      </div>
      {!plain && (
        <button type="button" className="button" aria-expanded={open} aria-controls={`${shop.id}-more`} onClick={onToggle}>
          {open ? 'Pull it down' : 'Open the shutter'}
        </button>
      )}
    </div>
  );
}

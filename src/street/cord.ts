/** Things that hang in the corner: the lamp's cord and the wind bell. Pull one down far enough and it switches; let go and it springs back and swings. */
const LINKS = 9;
const PULL = 30;
const MOST = 74;

type Hang = {
  /** Where the cord starts, in pixels from the top of the screen. */
  from: number;
  /** How long it is on a wide screen, and on a phone. */
  long: number;
  short: number;
  onPull: () => void;
  onBrush?: () => void;
};

export function makeCord(button: HTMLButtonElement, { from, long, short, onPull, onBrush }: Hang) {
  const off = new AbortController();
  const on = { signal: off.signal } as const;
  const find = (s: string) => [...button.querySelectorAll<SVGElement>(s)];
  const strings = find('.string');
  const bead = find('.bead')[0];
  const root = find('svg > g')[0];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  /** Points along the cord, measured from where it hangs. The last one is the bead. */
  const p = Array.from({ length: LINKS + 1 }, () => ({ x: 0, y: 0, px: 0, py: 0 }));
  const end = p[LINKS];
  let rest = long;
  /** How far the cord is stretched past its own length, and how fast that is changing. */
  let stretch = 0;
  let speed = 0;
  let hold: { id: number; x: number; y: number; dx: number; dy: number; moved: boolean } | null = null;
  let hand: { x: number; y: number } | null = null;
  let auto = -1;
  let fired = false;
  let frame = 0;
  let last = 0;
  let quiet = 0;
  let handled = false;

  const draw = () => {
    let d = `M0 ${p[0].y}`;
    for (let i = 1; i < LINKS; i++) d += `Q${p[i].x.toFixed(2)} ${p[i].y.toFixed(2)} ${((p[i].x + p[i + 1].x) / 2).toFixed(2)} ${((p[i].y + p[i + 1].y) / 2).toFixed(2)}`;
    d += `L${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
    strings.forEach((s) => s.setAttribute('d', d));
    const lean = (Math.atan2(p[LINKS - 2].x - end.x, end.y - p[LINKS - 2].y) * 180) / Math.PI;
    bead.setAttribute('transform', `translate(${end.x.toFixed(2)} ${end.y.toFixed(2)}) rotate(${lean.toFixed(1)})`);
  };
  /** Hangs it straight, as long as this screen has room for. */
  const settle = () => {
    const box = button.getBoundingClientRect();
    const top = -box.top;
    rest = innerWidth < 700 ? short : long;
    root.setAttribute('transform', `translate(${box.width / 2} ${top})`);
    p.forEach((q, i) => { q.x = q.px = 0; q.y = q.py = from + (rest * i) / LINKS; });
    stretch = speed = 0;
    draw();
  };
  const pull = () => { if (!fired) { fired = true; onPull(); } };

  function tick(now: number) {
    /* The first frame's clock can be a little behind the click that started it, so time must never run backwards. */
    const dt = Math.min(0.032, Math.max(0.004, (now - last) / 1000));
    last = now;
    if (auto >= 0) {
      /* A click, a tap or the keyboard: an unseen hand does the pulling. */
      auto += dt;
      const k = Math.min(1, auto / 0.16);
      hand = { x: 2 * k, y: from + rest + (PULL + 10) * k * k };
      if (k === 1) { pull(); auto = -1; hand = null; }
    }
    if (hand) {
      const far = Math.hypot(hand.x, hand.y - from);
      const over = far - rest;
      /* It gives way easily at first and then hardly at all. */
      const give = over > 0 ? MOST * (1 - Math.exp(-over / MOST)) : 0;
      const reach = over > 0 ? (rest + give) / far : 1;
      speed = 0;
      stretch = give;
      end.px = end.x; end.py = end.y;
      end.x = hand.x * reach; end.y = from + (hand.y - from) * reach;
      if (give > PULL) pull();
      if (give < PULL * 0.4) fired = false;
    } else {
      speed += (-stretch * 240 - speed * 15) * dt;
      stretch += speed * dt;
      if (Math.abs(stretch) < PULL * 0.4) fired = false;
    }
    for (let i = 1; i <= (hand ? LINKS - 1 : LINKS); i++) {
      const q = p[i];
      const vx = (q.x - q.px) * 0.972;
      /* It may hop when let go, but not fly up past the lamp. */
      const vy = Math.max(-2.6, (q.y - q.py) * 0.97);
      q.px = q.x; q.py = q.y;
      q.x += vx; q.y += vy + 1500 * dt * dt;
    }
    const link = Math.max(0.5, (rest + stretch) / LINKS);
    for (let n = 0; n < 14; n++) for (let i = 0; i < LINKS; i++) {
      const a = p[i];
      const b = p[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const fix = (d - link) / d;
      const wa = i === 0 ? 0 : i + 1 === LINKS ? 0.85 : 0.5;
      const wb = i + 1 === LINKS && hand ? 0 : 1 - wa;
      a.x += dx * fix * wa; a.y += dy * fix * wa;
      b.x -= dx * fix * wb; b.y -= dy * fix * wb;
    }
    draw();
    const still = !hand && auto < 0 && Math.abs(stretch) < 0.05 && p.every((q) => Math.abs(q.x - q.px) < 0.012) && Math.abs(end.x) < 0.4;
    quiet = still ? quiet + 1 : 0;
    frame = quiet > 20 ? 0 : requestAnimationFrame(tick);
  }
  const wake = () => { quiet = 0; if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  const tug = () => { if (calm.matches) return onPull(); if (auto < 0) { auto = 0; fired = false; wake(); } };

  button.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const box = button.getBoundingClientRect();
    const x = e.clientX - box.left - box.width / 2;
    hold = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: end.x - x, dy: end.y - e.clientY, moved: false };
    button.setPointerCapture(e.pointerId);
  }, on);
  button.addEventListener('pointermove', (e) => {
    if (!hold || e.pointerId !== hold.id || calm.matches) return;
    if (!hold.moved && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) < 5) return;
    hold.moved = true;
    const box = button.getBoundingClientRect();
    hand = { x: e.clientX - box.left - box.width / 2 + hold.dx, y: Math.max(from + short / 2, e.clientY + hold.dy) };
    button.classList.add('held');
    wake();
  }, on);
  const drop = (e: PointerEvent) => {
    if (!hold || e.pointerId !== hold.id) return;
    handled = hold.moved;
    hold = null;
    hand = null;
    button.classList.remove('held');
    wake();
    setTimeout(() => (handled = false));
  };
  button.addEventListener('pointerup', drop, on);
  button.addEventListener('pointercancel', drop, on);
  button.addEventListener('click', () => { if (!handled) tug(); }, on);
  /* A light brush as the mouse goes by. */
  button.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse' || calm.matches || hand) return;
    for (let i = 3; i <= LINKS; i++) p[i].px -= Math.max(-1.6, Math.min(1.6, e.movementX * 0.25 || 0.6)) * (i / LINKS);
    wake();
    onBrush?.();
  }, on);
  addEventListener('resize', settle, on);
  settle();
  return () => { off.abort(); cancelAnimationFrame(frame); };
}

/** The name on the laptop, painted letter by letter. Whatever a letter shows next rises inside it like water. */

const INK = '#f4f1ea';
const RIM = '#ffd24a';
const TILES = 12;
const TILE = { w: 240, h: 300 };
/** Room around the letters, so they can lift and lean without being cut off. */
const PAD = { x: 60, y: 130, w: 1600, h: 640 };
const FONT = '800 198px Archivo, system-ui, sans-serif';

/** What a letter can show: plain ink, its part of the street picture, or one of the small scenes. */
type Fill = 'ink' | 'street' | number;
type Layer = { fill: Fill; t: number; time: number };
type Letter = {
  x: number; y: number; w: number; h: number; base: number; glyph: HTMLCanvasElement;
  layers: Layer[]; wave: number; lift: number; vl: number; lean: number; vr: number; hover: boolean; calm: number;
};

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => { const t = clamp(v); return t * t * t * (t * (t * 6 - 15) + 10); };
const settle = (v: number) => { const t = clamp(v); return 1 - Math.pow(1 - t, 3) * (1 - 1.1 * t); };

/** `onDraw` is told after every picture, with how many seconds the opening has run. */
export function makeName(canvas: HTMLCanvasElement, title: HTMLElement, onDraw?: (clock: number) => void) {
  const g = canvas.getContext('2d')!;
  /* Unpacked ahead of time, so the first letter that shows a picture does not have to wait for it. */
  const load = (src: string) => {
    const held = { pic: null as CanvasImageSource | null, w: 1, h: 1 };
    const i = new Image();
    i.src = src;
    void i.decode().then(async () => {
      held.w = i.naturalWidth;
      held.h = i.naturalHeight;
      held.pic = await createImageBitmap(i).catch(() => i);
    }).catch(() => {});
    return held;
  };
  const street = load('/tex/street.webp');
  const scenes = load('/tex/name.webp');
  const spans = [...title.querySelectorAll<HTMLElement>('.l')];
  const scratch = document.createElement('canvas');
  const s = scratch.getContext('2d')!;
  let letters: Letter[] = [];
  let scale = 1;
  let least = 1;
  let clock = -1;
  let last = 0;
  let live = false;
  let next = 0;
  let touched = false;
  let idle = 0;
  let seen = 0;

  function measure() {
    scale = Math.min(2, Math.max(least, (innerWidth * Math.min(2, devicePixelRatio)) / 1600));
    canvas.width = PAD.w * scale;
    canvas.height = PAD.h * scale;
    canvas.style.top = `${title.offsetTop - PAD.y}px`;
    letters = spans.map((span, i) => {
      const [w, h] = [span.offsetWidth, span.offsetHeight];
      const glyph = document.createElement('canvas');
      glyph.width = Math.ceil((w + PAD.x * 2) * scale);
      glyph.height = Math.ceil((h + PAD.x * 2) * scale);
      const c = glyph.getContext('2d')!;
      c.scale(scale, scale);
      c.font = FONT;
      const m = c.measureText(span.textContent!);
      const base = (h - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
      c.fillText(span.textContent!, PAD.x, PAD.x + base);
      return { x: title.offsetLeft + span.offsetLeft, y: PAD.y + span.offsetTop, w, h, base, glyph, layers: [], wave: i * 1.7, lift: 0, vl: 0, lean: 0, vr: 0, hover: false, calm: 0 };
    });
    scratch.width = Math.max(...letters.map((l) => l.glyph.width));
    scratch.height = letters[0].glyph.height;
  }

  /** The next thing this letter shows. */
  function pour(l: Letter, fill: Fill, time: number) {
    if (l.layers[l.layers.length - 1]?.fill === fill) return;
    l.layers.push({ fill, t: 0, time });
    if (l.layers.length > 4) l.layers.shift();
  }

  function paint(l: Letter, fill: Fill) {
    if (fill === 'ink') { s.fillStyle = INK; s.fillRect(0, 0, l.w + PAD.x * 2, l.h + PAD.x * 2); return; }
    if (fill === 'street') { if (street.pic) s.drawImage(street.pic, PAD.x - 190 + 92 - l.x, PAD.x - 90 + PAD.y - l.y, 1800, (1800 * street.h) / street.w); return; }
    const k = Math.max((l.w + 12) / TILE.w, l.h / TILE.h);
    if (scenes.pic) s.drawImage(scenes.pic, fill * TILE.w, 0, TILE.w, TILE.h, PAD.x + l.w / 2 - (TILE.w * k) / 2, PAD.x + l.h / 2 - (TILE.h * k) / 2 + 2, TILE.w * k, TILE.h * k);
  }

  /** One letter: its layers of water, cut to its shape. */
  function draw(l: Letter, x: number, y: number, clipTo: number) {
    const [w, h] = [l.w + PAD.x * 2, l.h + PAD.x * 2];
    s.setTransform(scale, 0, 0, scale, 0, 0);
    s.globalCompositeOperation = 'source-over';
    s.clearRect(0, 0, scratch.width / scale, scratch.height / scale);
    for (const a of l.layers) {
      if (a.t >= 1) { paint(l, a.fill); continue; }
      const e = smooth(a.t);
      const swell = 11 * Math.sin(Math.PI * clamp(a.t * 0.94 + 0.06));
      const top = PAD.x + l.base + 22 - e * (l.h + 34);
      const edge = new Path2D();
      for (let k = 0; k <= 24; k++) {
        const u = (k / 24) * w;
        const yy = top + Math.sin(u * 0.034 + l.wave + a.t * 7) * swell + Math.sin(u * 0.071 - l.wave - a.t * 9) * swell * 0.4;
        if (k) edge.lineTo(u, yy); else edge.moveTo(u, yy);
      }
      const body = new Path2D(edge);
      body.lineTo(w, h);
      body.lineTo(0, h);
      body.closePath();
      s.save();
      s.clip(body);
      paint(l, a.fill);
      s.restore();
      s.strokeStyle = RIM;
      s.lineWidth = 5;
      s.stroke(edge);
    }
    s.globalCompositeOperation = 'destination-in';
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.drawImage(l.glyph, 0, 0);
    s.clearRect(l.glyph.width, 0, scratch.width, scratch.height);
    g.save();
    if (clipTo < PAD.h) { g.beginPath(); g.rect(0, 0, PAD.w, clipTo); g.clip(); }
    g.translate(x + l.w / 2, y + l.base + l.lift);
    g.rotate(l.lean);
    const grow = 1 - l.lift * 0.0035;
    g.scale(grow, grow);
    g.drawImage(scratch, 0, 0, l.glyph.width, l.glyph.height, -l.w / 2 - PAD.x, -l.base - PAD.x, l.glyph.width / scale, l.glyph.height / scale);
    g.restore();
  }

  function frame(now: number) {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    clock += dt;
    let busy = clock < 5;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, PAD.w, PAD.h);
    /* The opening: the first letter comes up alone, fills with the street, slides home, and the rest climb out after it. */
    const home = smooth((clock - 1.55) / 0.95);
    letters.forEach((l, i) => {
      const begin = i ? 1.95 + i * 0.055 : 0.1;
      if (i === 0 && !l.layers.length) l.layers.push({ fill: 'ink', t: 1, time: 1 });
      if (i === 0 && clock > 0.55 && clock < 1) pour(l, 'street', 1.05);
      if (i && !l.layers.length) l.layers.push({ fill: 'street', t: 1, time: 1 });
      if (clock > 3.05 + i * 0.05 && clock < 4.2 && !l.hover && l.layers[l.layers.length - 1].fill === 'street') pour(l, 'ink', 1.15);
      for (const a of l.layers) if (a.t < 1) { a.t = Math.min(1, a.t + dt / a.time); busy = true; }
      const full = l.layers.map((a) => a.t >= 1).lastIndexOf(true);
      if (full > 0) l.layers.splice(0, full);
      if (l.calm > 0 && !l.hover) { busy = true; l.calm -= dt; if (l.calm <= 0) pour(l, 'ink', 1); }
      /* Springs: the letter under the pointer lifts and its neighbours follow a little. */
      const near = l.hover ? 1 : letters[i - 1]?.hover || letters[i + 1]?.hover ? 0.3 : 0;
      l.vl += ((-20 * near - l.lift) * 150 - l.vl * 15) * dt;
      l.lift += l.vl * dt;
      l.vr += (-l.lean * 130 - l.vr * 11) * dt;
      l.lean += l.vr * dt;
      if (Math.abs(l.vl) + Math.abs(l.lift + 20 * near) > 0.05 || Math.abs(l.vr) + Math.abs(l.lean) > 0.0008) busy = true;
      if (clock < begin) return;
      const climb = (1 - settle((clock - begin) / 0.8)) * l.h * 1.1;
      const [mx, my] = i ? [0, 0] : [(800 - l.x - l.w / 2) * (1 - home), (500 - title.offsetTop + PAD.y - l.y - l.h / 2) * (1 - home)];
      draw(l, l.x + mx, l.y + my + climb, climb > 0.3 ? l.y + my + l.base + 6 : PAD.h);
    });
    onDraw?.(clock);
    if (busy) requestAnimationFrame(frame);
    else live = false;
  }
  function wake() {
    if (live || clock < 0) return;
    live = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  /** Under the pointer: show the next scene and give it a nudge in the direction of travel. */
  function enter(i: number, push = 0) {
    const l = letters[i];
    if (!l || clock < 2.6) return;
    l.hover = true;
    l.vr += Math.max(-1, Math.min(1, push / 18)) * 1.5;
    pour(l, next, 0.75);
    next = (next + 1) % TILES;
    wake();
  }
  function leave(i: number) {
    const l = letters[i];
    if (!l?.hover) return;
    l.hover = false;
    l.calm = 0.8;
    wake();
  }
  const off = new AbortController();
  const on = { signal: off.signal, passive: true } as const;
  spans.forEach((span, i) => {
    span.addEventListener('pointerenter', (e) => { touched = true; enter(i, e.movementX); }, on);
    span.addEventListener('pointerleave', () => leave(i), on);
    span.addEventListener('pointercancel', () => leave(i), on);
  });
  /* Until someone finds out for themselves, one letter now and then shows that they change. */
  const hint = setInterval(() => {
    if (touched || clock < 4.8 || document.hidden || canvas.parentElement!.style.visibility !== 'visible') return;
    const i = [2, 9, 5, 12, 0, 7][idle++ % 6];
    enter(i);
    setTimeout(() => leave(i), 900);
  }, 2600);
  /* A phone's address bar also counts as a resize; only a change of width matters here. */
  addEventListener('resize', () => { if (clock < 0 || innerWidth === seen) return; seen = innerWidth; const kept = letters.map((l) => l.layers); measure(); letters.forEach((l, i) => (l.layers = kept[i])); wake(); }, on);

  return {
    /** Plays the opening from the start. */
    start(light = false) { least = light ? 0.64 : 1; seen = innerWidth; measure(); clock = 0; wake(); },
    reset() { clock = -1; live = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); onDraw?.(0); },
    dispose() { off.abort(); clearInterval(hint); clock = -1; },
  };
}
export type Name = ReturnType<typeof makeName>;

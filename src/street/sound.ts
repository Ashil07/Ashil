/** Shutter, switch and cat sounds. Nothing plays until someone clicks something. */
const files = ['open', 'close', 'click', 'meow'] as const;
export type SoundName = (typeof files)[number];

let ctx: AudioContext | null = null;
const buffers = new Map<SoundName, Promise<AudioBuffer>>();
let on = localStorage.getItem('sound') !== 'off';
let current: AudioBufferSourceNode | null = null;

export const soundIsOn = () => on;

export function setSound(value: boolean) {
  on = value;
  localStorage.setItem('sound', value ? 'on' : 'off');
  if (!value) { current?.stop(); ambience(0, 0); }
}

function load(name: SoundName) {
  let b = buffers.get(name);
  if (!b) {
    b = fetch(`/sound/${name}.mp3`).then((r) => r.arrayBuffer()).then((d) => ctx!.decodeAudioData(d));
    buffers.set(name, b);
  }
  return b;
}

export async function play(name: SoundName, { rate = 1, volume = 0.7 } = {}) {
  if (!on) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') await ctx.resume();
    files.forEach((f) => void load(f));
    const buffer = await load(name);
    if (!on) return;
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: rate });
    source.connect(new GainNode(ctx, { gain: volume })).connect(ctx.destination);
    if (name === 'open' || name === 'close') {
      current?.stop();
      current = source;
    }
    source.start();
  } catch {
    /* A page without sound still works. */
  }
}

/** The glass wind bell, made of a few high notes that fade at their own speed. A brush of the mouse can't start sound on a page nobody has clicked yet. */
export async function chime(strength: number) {
  if (!on || (strength < 1 && ctx?.state !== 'running')) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') await ctx.resume();
    const c = ctx;
    const strikes = strength < 1 ? [0] : [0, 0.17, 0.46];
    strikes.forEach((wait, n) => [[2093, 0.5, 1.9], [4310, 0.22, 1.1], [6890, 0.1, 0.5]].forEach(([pitch, loud, fade]) => {
      const t = c.currentTime + wait;
      const level = 0.16 * strength * loud * (1 - n * 0.28);
      const gain = new GainNode(c, { gain: 0 });
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(level, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + fade);
      const o = new OscillatorNode(c, { frequency: pitch * [1, 1.122, 0.944][n] });
      o.connect(gain).connect(c.destination);
      o.start(t);
      o.stop(t + fade);
    }));
  } catch {
    /* A page without sound still works. */
  }
}

/** The van's engine and the sea have no recordings: a low rumble and slow washes of noise, built here. */
let hum: { engine: GainNode; pitch: AudioParam[]; sea: GainNode } | null = null;
function build(c: AudioContext) {
  const noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
  const d = noise.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
  const wind = () => { const n = new AudioBufferSourceNode(c, { buffer: noise, loop: true }); n.start(); return n; };
  const engine = new GainNode(c, { gain: 0 });
  engine.connect(c.destination);
  const low = new BiquadFilterNode(c, { type: 'lowpass', frequency: 190, Q: 0.8 });
  const pitch = [['sawtooth', 41, 0.5], ['square', 20.5, 0.28]].map(([type, frequency, gain]) => {
    const o = new OscillatorNode(c, { type: type as OscillatorType, frequency: frequency as number });
    o.connect(new GainNode(c, { gain: gain as number })).connect(low);
    o.start();
    return o.frequency;
  });
  wind().connect(new GainNode(c, { gain: 0.9 })).connect(low);
  low.connect(engine);
  const sea = new GainNode(c, { gain: 0 });
  const swell = new GainNode(c, { gain: 0.6 });
  const slow = new OscillatorNode(c, { frequency: 0.13 });
  slow.connect(new GainNode(c, { gain: 0.35 })).connect(swell.gain);
  slow.start();
  wind().connect(new BiquadFilterNode(c, { type: 'bandpass', frequency: 520, Q: 0.4 })).connect(swell).connect(sea).connect(c.destination);
  return { engine, pitch, sea };
}
/** Both from 0 to 1. Silent until the visitor has clicked something. */
export function ambience(engine: number, sea: number) {
  if (!ctx || ctx.state !== 'running') return;
  if (!on) engine = sea = 0;
  if (!hum && !engine && !sea) return;
  hum ??= build(ctx);
  const t = ctx.currentTime;
  hum.engine.gain.setTargetAtTime(engine * 0.16, t, 0.25);
  hum.sea.gain.setTargetAtTime(sea * 0.5, t, 0.6);
  hum.pitch.forEach((p, i) => p.setTargetAtTime((i ? 20.5 : 41) * (0.75 + engine * 0.75), t, 0.4));
}

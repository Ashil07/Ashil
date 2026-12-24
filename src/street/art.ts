/** Hand-painted shutters, signboards and paper, drawn once onto canvases. */
import * as THREE from 'three';
import type { Shop } from './content';
import { me } from './content';

type Ctx = CanvasRenderingContext2D;
const SIGN = '"Dela Gothic One"';
const BRUSH = '"Yusei Magic"';

/** The same "random" numbers every visit, so the street always looks the same. */
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** `read` keeps the picture off the graphics card, for pictures whose pixels are read back. */
export function canvas(w: number, h: number, read = false): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: read })!];
}

export function texture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Pictures that are out of sight when the page opens. They are painted one at a time right after it. */
const waiting: (() => THREE.Texture)[] = [];
export const nextPainting = () => waiting.shift();

function later(w: number, h: number, paint: (g: Ctx) => void, now = false) {
  const [c, g] = canvas(w, h);
  const t = texture(c);
  const run = () => { paint(g); t.needsUpdate = true; return t; };
  if (now) run(); else waiting.push(run);
  return t;
}

/** The largest size, up to `size`, at which the words fit the space. */
function fit(g: Ctx, text: string, size: number, room: number, font = SIGN) {
  g.font = `${size}px ${font}`;
  const best = Math.min(size, Math.floor((size * room) / g.measureText(text).width));
  g.font = `${best}px ${font}`;
}

function rays(g: Ctx, x: number, y: number, n: number, color: string) {
  g.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, 1200, a, a + Math.PI / n);
    g.fill();
  }
}

function border(g: Ctx, w: number, h: number, a: string, b: string) {
  g.lineWidth = 16;
  g.strokeStyle = a;
  g.strokeRect(26, 26, w - 52, h - 52);
  g.lineWidth = 5;
  g.strokeStyle = b;
  g.strokeRect(46, 46, w - 92, h - 92);
  for (const [x, y] of [[46, 46], [w - 46, 46], [46, h - 46], [w - 46, h - 46]]) flower(g, x, y, 30, a, b);
}

function flower(g: Ctx, x: number, y: number, r: number, petal: string, mid: string) {
  g.fillStyle = petal;
  for (let i = 0; i < 5; i++) {
    g.save();
    g.translate(x, y);
    g.rotate((i / 5) * Math.PI * 2 - Math.PI / 2);
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(r * 0.35, -r * 0.6, r * 0.95, -r * 0.45, r, -r * 0.1);
    g.lineTo(r * 0.86, 0);
    g.lineTo(r, r * 0.1);
    g.bezierCurveTo(r * 0.95, r * 0.45, r * 0.35, r * 0.6, 0, 0);
    g.fill();
    g.restore();
  }
  dot(g, x, y, r * 0.18, mid);
}

function dot(g: Ctx, x: number, y: number, r: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
}

/** A ball of paint with a shaded side and a wet highlight, the way sign painters do fruit. */
function round(g: Ctx, x: number, y: number, r: number, light: string, dark: string) {
  const p = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  p.addColorStop(0, light);
  p.addColorStop(1, dark);
  g.fillStyle = p;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,.65)';
  g.beginPath();
  g.ellipse(x - r * 0.38, y - r * 0.45, r * 0.2, r * 0.11, -0.7, 0, 7);
  g.fill();
}

function letter(g: Ctx, text: string, x: number, y: number, size: number, face: string, shade: string, font = SIGN) {
  g.font = `${size}px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = shade;
  for (let i = Math.ceil(size / 11); i > 0; i--) g.fillText(text, x + i, y + i);
  g.fillStyle = face;
  g.fillText(text, x, y);
}

/** Seigaiha: the fish-scale waves on old Japanese prints. */
function waves(g: Ctx, x0: number, y0: number, w: number, h: number, back: string, line: string, r: number) {
  for (let y = y0, row = 0; y < y0 + h + r; y += r * 0.5, row++)
    for (let x = x0 - r; x < x0 + w + r * 2; x += r * 2) {
      const cx = x + (row % 2) * r;
      for (let k = 4; k > 0; k--) dot(g, cx, y + r, (r * k) / 4, k % 2 ? line : back);
    }
}

/** Dark ink where two colours meet, like the line work in a cel. */
function ink(art: HTMLCanvasElement) {
  const [c, g] = canvas(art.width, art.height, true);
  g.drawImage(art, 0, 0);
  g.globalCompositeOperation = 'difference';
  g.drawImage(art, 3, 2);
  const d = g.getImageData(0, 0, c.width, c.height);
  const p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const e = Math.max(p[i], p[i + 1], p[i + 2]);
    p[i] = 48; p[i + 1] = 18; p[i + 2] = 58;
    p[i + 3] = e > 46 ? Math.min(225, (e - 46) * 5) : 0;
  }
  g.putImageData(d, 0, 0);
  return c;
}

const W = 1024;
const H = 752;
const paintings: Record<string, (g: Ctx) => void> = {
  dulhan(g) {
    const p = g.createLinearGradient(0, 0, 0, H);
    p.addColorStop(0, '#ff9db5');
    p.addColorStop(1, '#ffd9cf');
    g.fillStyle = p;
    g.fillRect(0, 0, W, H);
    dot(g, 512, 400, 310, '#fff6d8');
    dot(g, 512, 400, 272, '#ffcf4a');
    /* A bridal kimono spread out the way they hang in a rental shop window. */
    const robe = () => {
      g.beginPath();
      g.moveTo(452, 150);
      g.lineTo(196, 176);
      g.lineTo(176, 470);
      g.lineTo(356, 474);
      g.lineTo(366, 330);
      g.lineTo(296, 690);
      g.lineTo(728, 690);
      g.lineTo(658, 330);
      g.lineTo(668, 474);
      g.lineTo(848, 470);
      g.lineTo(828, 176);
      g.lineTo(572, 150);
      g.closePath();
    };
    g.save();
    robe();
    const c = g.createLinearGradient(0, 150, 0, 690);
    c.addColorStop(0, '#e6203f');
    c.addColorStop(0.6, '#d41f52');
    c.addColorStop(1, '#7c2fa8');
    g.fillStyle = c;
    g.fill();
    g.clip();
    const r = seeded(15);
    for (let i = 0; i < 46; i++) {
      const y = 200 + Math.pow(r(), 0.55) * 500;
      flower(g, 180 + r() * 670, y, 15 + r() * 26, ['#ffffff', '#ffc2d2', '#ffd24a'][i % 3], '#e6304c');
    }
    waves(g, 300, 600, 420, 110, '#2b62c9', '#e8f3ff', 30);
    g.fillStyle = '#f5b632';
    g.fillRect(340, 372, 344, 74);
    g.fillStyle = '#c21f3c';
    g.fillRect(340, 400, 344, 16);
    g.restore();
    robe();
    g.lineWidth = 6;
    g.strokeStyle = '#4a1230';
    g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(452, 150);
    g.lineTo(530, 372);
    g.lineTo(572, 150);
    g.lineTo(540, 150);
    g.lineTo(512, 250);
    g.lineTo(484, 150);
    g.fill();
    for (const [x, y, k] of [[110, 130, 44], [915, 180, 52], [90, 620, 56], [930, 610, 40], [150, 320, 24], [890, 420, 26]]) flower(g, x, y, k, '#ffffff', '#ff7f9c');
    border(g, W, H, '#e6304c', '#ffffff');
  },
  clothing(g) {
    waves(g, 0, 0, W, H, '#0f9a94', '#7fe0d3', 64);
    g.fillStyle = 'rgba(15,154,148,.55)';
    g.fillRect(0, 0, W, H);
    dot(g, 512, 330, 250, '#fff1c9');
    g.strokeStyle = '#3d2413';
    g.lineWidth = 14;
    g.beginPath();
    g.moveTo(80, 150);
    g.lineTo(W - 80, 150);
    g.stroke();
    const garment = (x: number, color: string, dark: string, long: number, trim: string) => {
      g.strokeStyle = '#e9e1cf';
      g.lineWidth = 6;
      g.beginPath();
      g.arc(x, 152, 14, Math.PI, 0.6);
      g.moveTo(x, 166);
      g.lineTo(x - 76, 204);
      g.moveTo(x, 166);
      g.lineTo(x + 76, 204);
      g.stroke();
      const p = g.createLinearGradient(x - 110, 0, x + 110, 0);
      p.addColorStop(0, dark);
      p.addColorStop(0.35, color);
      p.addColorStop(0.7, color);
      p.addColorStop(1, dark);
      g.fillStyle = p;
      g.beginPath();
      g.moveTo(x - 30, 188);
      g.lineTo(x - 88, 208);
      g.lineTo(x - 134, 360);
      g.lineTo(x - 92, 378);
      g.lineTo(x - 74, 320);
      g.lineTo(x - 88, long);
      g.quadraticCurveTo(x, long + 26, x + 88, long);
      g.lineTo(x + 74, 320);
      g.lineTo(x + 92, 378);
      g.lineTo(x + 134, 360);
      g.lineTo(x + 88, 208);
      g.lineTo(x + 30, 188);
      g.quadraticCurveTo(x, 222, x - 30, 188);
      g.fill();
      g.strokeStyle = trim;
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(x - 30, 190);
      g.quadraticCurveTo(x, 226, x + 30, 190);
      g.moveTo(x, 214);
      g.lineTo(x, 330);
      g.moveTo(x - 86, long - 16);
      g.quadraticCurveTo(x, long + 10, x + 86, long - 16);
      g.stroke();
      for (let i = 0; i < 4; i++) dot(g, x, 236 + i * 26, 5, '#fff');
    };
    garment(205, '#f6e9cf', '#c5a97a', 560, '#b5382a');
    garment(512, '#e2552d', '#96300f', 620, '#ffd98a');
    garment(819, '#f3bd3a', '#b97a10', 560, '#0d4f4a');
    border(g, W, H, '#fff0d0', '#f3bd3a');
  },
  grocery(g) {
    g.fillStyle = '#ffbe2b';
    g.fillRect(0, 0, W, H);
    rays(g, W / 2, 430, 16, '#fff0b8');
    const leaf = (x: number, y: number, r: number, l: number, c = '#2f7a2c') => {
      g.save();
      g.translate(x, y);
      g.rotate(r);
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(l * 0.3, -l * 0.6, 0, -l);
      g.quadraticCurveTo(-l * 0.3, -l * 0.6, 0, 0);
      g.fill();
      g.restore();
    };
    for (let i = -4; i <= 4; i++) leaf(330 + i * 6, 330, i * 0.22, 190, i % 2 ? '#2f7a2c' : '#4b9a35');
    g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      g.strokeStyle = i % 2 ? '#ffd83b' : '#ffe56b';
      g.lineWidth = 40;
      g.beginPath();
      g.arc(+ i * 26, 330, 150, Math.PI * 1.02, Math.PI * 1.62);
      g.stroke();
      dot(g, + i * 26 + Math.cos(Math.PI * 1.62) * 150, 330 + Math.sin(Math.PI * 1.62) * 150, 13, '#5b3a12');
    }
    round(g, 420, 330, 76, '#ff7b57', '#b3200f');
    round(g, 300, 385, 72, '#ff7b57', '#b3200f');
    round(g, 545, 345, 82, '#b07bd0', '#3f1a5e');
    round(g, 670, 385, 70, '#ff7b57', '#b3200f');
    round(g, 775, 405, 56, '#a6d656', '#3d7a1c');
    for (const [x, y] of [[420, 262], [300, 320], [670, 322]]) for (let i = 0; i < 5; i++) leaf(x, y + 8, i * 1.25, 34);
    for (let i = 0; i < 5; i++) leaf(545, 276, i * 1.25, 42, '#4b8a2f');
    g.fillStyle = '#8a4b1b';
    g.beginPath();
    g.moveTo(190, 420);
    g.lineTo(840, 420);
    g.lineTo(770, 650);
    g.lineTo(260, 650);
    g.fill();
    g.strokeStyle = '#d99a4e';
    g.lineWidth = 13;
    for (let r = 0; r < 5; r++)
      for (let i = 0; i < 13; i++) {
        const y = 446 + r * 44;
        const l = 214 + r * 13;
        const step = (816 - r * 26 - 214) / 13;
        g.beginPath();
        g.moveTo(l + i * step + 6, y + (i + r) % 2 * 12);
        g.lineTo(l + (i + 1) * step - 6, y + (i + r + 1) % 2 * 12);
        g.stroke();
      }
    g.fillStyle = '#b06a2c';
    g.fillRect(176, 404, 678, 30);
    border(g, W, H, '#a3231a', '#2f7a2c');
  },
  resumeforge(g) {
    g.fillStyle = '#2450d6';
    g.fillRect(0, 0, W, H);
    rays(g, 512, 440, 18, '#4f7dff');
    const r = seeded(9);
    for (let i = 0; i < 60; i++) {
      const a = -Math.PI * r();
      const d = 150 + r() * 260;
      g.strokeStyle = ['#ffd23f', '#ff8a2a', '#fff3c4'][i % 3];
      g.lineWidth = 3 + r() * 5;
      g.beginPath();
      g.moveTo(512 + Math.cos(a) * d, 470 + Math.sin(a) * d * 0.8);
      g.lineTo(512 + Math.cos(a) * (d + 40), 470 + Math.sin(a) * (d + 40) * 0.8);
      g.stroke();
    }
    g.save();
    g.translate(512, 330);
    g.rotate(-0.06);
    g.fillStyle = '#0f2660';
    g.fillRect(-128, -188, 290, 372);
    g.fillStyle = '#fdf6e3';
    g.fillRect(-145, -205, 290, 372);
    dot(g, -92, -148, 34, '#e2662f');
    g.fillStyle = '#21479f';
    g.fillRect(-40, -170, 150, 18);
    g.fillRect(-40, -138, 100, 11);
    for (let i = 0; i < 9; i++) {
      g.fillStyle = i % 3 === 0 ? '#21479f' : '#9fb0d6';
      g.fillRect(-115, -84 + i * 25, i % 3 === 0 ? 120 : 228 - (i % 2) * 46, i % 3 === 0 ? 12 : 8);
    }
    g.restore();
    const p = g.createLinearGradient(0, 490, 0, 680);
    p.addColorStop(0, '#aeb8c8');
    p.addColorStop(1, '#39424f');
    g.fillStyle = p;
    g.beginPath();
    g.moveTo(300, 500);
    g.lineTo(720, 500);
    g.lineTo(860, 520);
    g.quadraticCurveTo(770, 560, 640, 566);
    g.lineTo(616, 620);
    g.lineTo(690, 684);
    g.lineTo(350, 684);
    g.lineTo(424, 620);
    g.lineTo(400, 566);
    g.quadraticCurveTo(320, 556, 300, 500);
    g.fill();
    g.save();
    g.translate(735, 350);
    g.rotate(0.62);
    g.fillStyle = '#a8672c';
    g.fillRect(-14, -30, 28, 270);
    g.fillStyle = '#c5cede';
    g.fillRect(-88, -92, 176, 76);
    g.fillStyle = '#6d7889';
    g.fillRect(-88, -40, 176, 24);
    g.restore();
    border(g, W, H, '#ffffff', '#ffd23f');
  },
  /* The weather of a mood: sun, cloud and rain sharing one calm sky. */
  moodmate(g) {
    const p = g.createLinearGradient(0, 0, W, 0);
    p.addColorStop(0, '#ffb45e');
    p.addColorStop(0.42, '#ff8fb0');
    p.addColorStop(1, '#5a48c8');
    g.fillStyle = p;
    g.fillRect(0, 0, W, H);
    waves(g, 0, 590, W, 170, '#3a2f9c', '#b9b0ff', 54);
    const face = (x: number, y: number, r: number, mood: number) => {
      for (const s of [-1, 1]) {
        dot(g, x + s * r * 0.36, y - r * 0.05, r * 0.075, '#3a1a4a');
        dot(g, x + s * r * 0.58, y + r * 0.2, r * 0.13, 'rgba(255,90,120,.45)');
      }
      g.lineCap = 'round';
      g.lineWidth = r * 0.07;
      g.strokeStyle = '#3a1a4a';
      g.beginPath();
      g.moveTo(x - r * 0.2, y + r * 0.24);
      g.quadraticCurveTo(x, y + r * (0.24 + mood * 0.24), x + r * 0.2, y + r * 0.24);
      g.stroke();
    };
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      g.fillStyle = '#ffd24a';
      g.beginPath();
      g.moveTo(236 + Math.cos(a - 0.13) * 150, 316 + Math.sin(a - 0.13) * 150);
      g.lineTo(236 + Math.cos(a) * 205, 316 + Math.sin(a) * 205);
      g.lineTo(236 + Math.cos(a + 0.13) * 150, 316 + Math.sin(a + 0.13) * 150);
      g.fill();
    }
    dot(g, 236, 316, 136, '#fff0a8');
    dot(g, 236, 316, 124, '#ffcf3a');
    face(236, 316, 124, 1);
    const cloud = (x: number, y: number, k: number, color: string) => {
      for (const [a, b, r] of [[-105, 18, 62], [-45, -34, 82], [45, -26, 76], [108, 20, 58], [0, 26, 78]]) dot(g, x + a * k, y + b * k, r * k, color);
      g.fillStyle = color;
      g.fillRect(x - 105 * k, y + 20 * k, 213 * k, 60 * k);
    };
    cloud(560, 250, 1.02, '#ffffff');
    face(560, 250, 112, 0);
    cloud(818, 340, 0.86, '#a9b8ff');
    face(818, 340, 96, -0.8);
    g.fillStyle = '#dff2ff';
    for (let i = 0; i < 11; i++) {
      const x = 722 + i * 19;
      const y = 450 + ((i * 37) % 90);
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 13, y + 28, x, y + 34);
      g.quadraticCurveTo(x - 13, y + 28, x, y);
      g.fill();
    }
    border(g, W, H, '#5a48c8', '#ffffff');
  },
  do4u(g) {
    g.fillStyle = '#ef4a70';
    g.fillRect(0, 0, W, H);
    rays(g, W / 2, H / 2, 14, '#ff8fa8');
    dot(g, W / 2, H / 2, 262, '#fff2d8');
    dot(g, W / 2, H / 2, 240, '#f6bd3b');
    for (const s of [-1, 1]) {
      g.save();
      g.translate(W / 2, H / 2);
      g.rotate(s * 0.78);
      if (s < 0) {
        g.fillStyle = '#5f6b7c';
        g.fillRect(-26, -150, 52, 320);
        g.fillStyle = '#dfe5ee';
        g.fillRect(-20, -150, 20, 320);
        for (const y of [-190, 200]) {
          dot(g, 0, y, 68, '#8794a8');
          g.fillStyle = '#f6bd3b';
          g.fillRect(-26, y < 0 ? y - 74 : y + 4, 52, 72);
        }
      } else {
        g.fillStyle = '#7a4318';
        g.fillRect(-22, -20, 44, 250);
        g.fillStyle = '#c9d2df';
        g.fillRect(-62, -74, 124, 62);
        g.fillStyle = '#1b8f86';
        g.beginPath();
        g.moveTo(-62, -74);
        for (let i = 0; i <= 8; i++) g.lineTo(-62 + i * 15.5, i % 2 ? -236 : -214);
        g.lineTo(62, -74);
        g.fill();
      }
      g.restore();
    }
    border(g, W, H, '#fff2d8', '#f6bd3b');
  },
  timber(g) {
    g.fillStyle = '#e8c58b';
    g.fillRect(0, 0, W, H);
    rays(g, W / 2, 120, 30, '#efd09b');
    const log = (x: number, y: number, r: number) => {
      dot(g, x + 8, y + 10, r, 'rgba(50,24,6,.5)');
      dot(g, x, y, r, '#5a3112');
      dot(g, x, y, r * 0.86, '#d79a55');
      g.strokeStyle = '#9b5f28';
      for (let i = 1; i < 6; i++) {
        g.lineWidth = 4;
        g.beginPath();
        g.ellipse(x + i, y - i, r * 0.14 * i, r * 0.13 * i, i, 0, 7);
        g.stroke();
      }
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + r * 0.7, y - r * 0.35);
      g.stroke();
    };
    for (let row = 0; row < 3; row++) for (let i = 0; i < 5 - row; i++) log(212 + row * 75 + i * 150, 598 - row * 130, 74);
    g.save();
    g.translate(500, 170);
    g.rotate(-0.08);
    g.fillStyle = '#aab4c2';
    g.beginPath();
    g.moveTo(-250, -50);
    g.lineTo(260, -8);
    g.lineTo(260, 40);
    for (let i = 0; i <= 30; i++) g.lineTo(260 - i * 17, 40 + (i % 2 ? 24 : 0) + i * 0.8);
    g.fill();
    g.fillStyle = '#a3321f';
    g.beginPath();
    g.roundRect(-385, -72, 150, 150, 34);
    g.fill();
    g.fillStyle = '#efd09b';
    g.beginPath();
    g.roundRect(-350, -32, 70, 66, 24);
    g.fill();
    g.restore();
    border(g, W, H, '#5a3112', '#a3321f');
  },
};

/** Paint, worn off along the ridges of the slats, over the scanned steel. */
export function shutterArt(shop: Shop, steel: CanvasImageSource, seed: number, repeat: [number, number], now = false) {
  return later(W, H, (g) => {
    const [art, a] = canvas(W, H, true);
    const r = seeded(seed);
    paintings[shop.id](a);
    a.drawImage(ink(art), 0, 0);
    a.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 260; i++) {
      const low = Math.pow(r(), 0.6);
      a.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.6})`;
      a.fillRect(r() * W, low * H, 4 + r() * r() * 80, 1 + r() * 2.5);
    }
    for (let i = 0; i < 16; i++) {
      a.fillStyle = `rgba(0,0,0,${r() * 0.12})`;
      a.beginPath();
      a.ellipse(r() * W, H - r() * r() * H, 20 + r() * 90, 6 + r() * 22, 0, 0, 7);
      a.fill();
    }
    const tw = W / repeat[0];
    const th = H / repeat[1];
    const tile = () => {
      for (let y = H - th; y > -th; y -= th) for (let x = 0; x < W; x += tw) g.drawImage(steel, x, y, tw, th);
    };
    tile();
    g.globalAlpha = 0.94;
    g.drawImage(art, 0, 0);
    g.globalAlpha = 0.5;
    g.globalCompositeOperation = 'overlay';
    tile();
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'multiply';
    const grime = g.createLinearGradient(0, 0, 0, H);
    grime.addColorStop(0, '#c9bfe0');
    grime.addColorStop(0.2, '#ffffff');
    grime.addColorStop(0.75, '#fbf5ff');
    grime.addColorStop(1, '#a994c4');
    g.fillStyle = grime;
    g.fillRect(0, 0, W, H);
  }, now);
}

export function signArt(shop: Pick<Shop, 'name' | 'jp' | 'sign'>, now = false) {
  return later(1024, 256, (g) => {
    const { back, ink, sub } = shop.sign;
    g.fillStyle = back;
    g.fillRect(0, 0, 1024, 256);
    /* Tube lights behind the sheet make it brighter in two bands. */
    const glow = g.createLinearGradient(0, 0, 0, 256);
    glow.addColorStop(0, 'rgba(0,0,0,.35)');
    glow.addColorStop(0.3, 'rgba(255,255,255,.16)');
    glow.addColorStop(0.5, 'rgba(255,255,255,.02)');
    glow.addColorStop(0.72, 'rgba(255,255,255,.14)');
    glow.addColorStop(1, 'rgba(0,0,0,.4)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 1024, 256);
    g.strokeStyle = ink;
    g.lineWidth = 5;
    g.strokeRect(14, 14, 996, 228);
    g.textBaseline = 'middle';
    g.fillStyle = ink;
    g.textAlign = 'left';
    fit(g, shop.name, 138, 600);
    g.fillText(shop.name, 48, 104);
    fit(g, sub, 50, 900, BRUSH);
    g.fillText(sub, 52, 203);
    g.textAlign = 'right';
    fit(g, shop.jp, 73, 300);
    g.fillText(shop.jp, 976, 112);
  }, now);
}

/** The big poster on the side wall, next to the About section. */
export function muralArt() {
  return later(1024, 640, (g) => {
    g.fillStyle = '#2450d6';
    g.fillRect(0, 0, 1024, 640);
    rays(g, 512, 700, 22, '#4470f0');
    waves(g, 0, 470, 1024, 200, '#ff6a8a', '#fff1f4', 56);
    letter(g, 'AfterByte', 512, 200, 150, '#ffffff', '#101f6b');
    letter(g, 'アフターバイト', 512, 340, 84, '#ffd24a', '#101f6b');
    g.font = `44px ${BRUSH}`;
    g.fillStyle = '#ffffff';
    g.fillText('Websites, apps and AI tools', 512, 428);
    g.lineWidth = 14;
    g.strokeStyle = '#ffffff';
    g.strokeRect(18, 18, 988, 604);
  });
}

/** The little button on a shop's screen that says it opens the real thing. */
export function openArt(label: string) {
  return later(768, 128, (g) => {
    g.font = '58px "Dela Gothic One"';
    const w = Math.min(744, g.measureText(label).width + 96);
    g.beginPath();
    g.roundRect(384 - w / 2, 10, w, 108, 54);
    g.fillStyle = '#ffd24a';
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = '#2a1650';
    g.stroke();
    g.fillStyle = '#2a1650';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, 384, 66);
  });
}

export function boardArt(lines: string[], back: string, ink: string, w = 768, h = 384, size = 104) {
  const [c, g] = canvas(w, h);
  g.fillStyle = back;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = ink;
  g.lineWidth = 8;
  g.strokeRect(20, 20, w - 40, h - 40);
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => {
    g.font = `${i ? size * 0.42 : size}px ${i ? '"Yusei Magic"' : SIGN}`;
    g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 0.95);
  });
  return texture(c);
}

export function paperArt(title: string, where: string) {
  const [c, g] = canvas(512, 660);
  g.fillStyle = '#f4ecd8';
  g.fillRect(0, 0, 512, 660);
  g.fillStyle = '#2a2118';
  g.textAlign = 'center';
  g.font = `40px ${SIGN}`;
  const words = title.split(' ');
  let line = '';
  let y = 100;
  for (const w of words) {
    if (g.measureText(`${line} ${w}`).width > 400) {
      g.fillText(line, 256, y);
      line = w;
      y += 48;
    } else line = `${line} ${w}`.trim();
  }
  g.fillText(line, 256, y);
  g.font = '24px "Yusei Magic"';
  g.fillText(where, 256, y + 46);
  g.fillStyle = '#b9ab8e';
  for (let i = 0; y + 90 + i * 22 < 610; i++)
    for (const x of [56, 266]) g.fillRect(x, y + 90 + i * 22, i % 6 === 5 ? 110 : 190, 7);
  return texture(c);
}

/** A window seen from outside at night: a curtain with the room's light behind it. */
export function windowArt(color: string, seed: number) {
  const [c, g] = canvas(256, 256);
  const r = seeded(seed);
  const p = g.createRadialGradient(150, 60, 10, 128, 128, 220);
  p.addColorStop(0, '#fff3cf');
  p.addColorStop(1, color);
  g.fillStyle = p;
  g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 7) {
    g.fillStyle = `rgba(40,15,0,${r() * 0.34})`;
    g.fillRect(x, 0, 4 + r() * 5, 256);
  }
  return texture(c);
}

export function glowArt() {
  const [c, g] = canvas(128, 128);
  const p = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  p.addColorStop(0, 'rgba(255,255,255,1)');
  p.addColorStop(0.35, 'rgba(255,255,255,.34)');
  p.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = p;
  g.fillRect(0, 0, 128, 128);
  return texture(c);
}

/** Tall sign that sticks out from the wall, read from top to bottom. */
export function bladeArt(text: string, back: string, ink_: string) {
  const [c, g] = canvas(192, 768);
  g.fillStyle = back;
  g.fillRect(0, 0, 192, 768);
  g.strokeStyle = ink_;
  g.lineWidth = 8;
  g.strokeRect(12, 12, 168, 744);
  g.fillStyle = ink_;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const chars = [...text];
  const step = Math.min(150, 700 / chars.length);
  g.font = `${Math.min(124, step * 0.92)}px ${SIGN}`;
  chars.forEach((k, i) => g.fillText(k, 96, 384 + (i - (chars.length - 1) / 2) * step));
  return texture(c);
}

export function lanternArt(text: string, back: string, ink_: string) {
  const [c, g] = canvas(512, 256);
  g.fillStyle = back;
  g.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 16) { g.fillStyle = 'rgba(70,0,20,.22)'; g.fillRect(0, y, 512, 4); }
  g.fillStyle = ink_;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `130px ${SIGN}`;
  for (const x of [0, 256, 512]) g.fillText(text, x, 128);
  return texture(c);
}

/** Cloth over the doorway, cut into strips. */
export function norenArt(mark: string, back: string) {
  return later(1024, 192, (g) => {
    const p = g.createLinearGradient(0, 0, 0, 192);
    p.addColorStop(0, back);
    p.addColorStop(1, back);
    g.fillStyle = p;
    g.fillRect(0, 0, 1024, 192);
    g.fillStyle = 'rgba(20,0,50,.16)';
    for (let x = 0; x < 1024; x += 64) g.fillRect(x + 40, 0, 16, 192);
    for (let i = 1; i < 5; i++) g.clearRect(i * 204.8 - 3, 46, 6, 146);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `118px ${SIGN}`;
    for (let i = 0; i < 5; i++) if (i % 2 === 0) g.fillText(mark, 102 + i * 204.8, 108);
  });
}

export function vendingArt(seed: number, body: string) {
  const [c, g] = canvas(512, 948);
  const r = seeded(seed);
  g.fillStyle = body;
  g.fillRect(0, 0, 512, 948);
  g.fillStyle = '#f4fbff';
  g.fillRect(34, 34, 444, 560);
  const cans = ['#e8304a', '#2c6df0', '#17a673', '#ffb52e', '#7a3ce0', '#ffffff', '#ff7fb0', '#3a2a22'];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 7; i++) {
      const x = 48 + i * 61;
      const y = 48 + row * 136;
      const color = cans[Math.floor(r() * cans.length)];
      g.fillStyle = '#c9d6e4';
      g.fillRect(x + 12, y, 24, 20);
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(x, y + 14, 48, 84, 10);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.75)';
      g.fillRect(x + 7, y + 44, 34, 24);
      g.fillStyle = 'rgba(255,255,255,.5)';
      g.fillRect(x + 6, y + 20, 6, 70);
      g.fillStyle = row < 3 ? '#2c6df0' : '#e8304a';
      g.fillRect(x, y + 108, 48, 13);
    }
  }
  g.fillStyle = '#e8304a';
  g.fillRect(34, 612, 444, 96);
  g.fillStyle = '#ffffff';
  g.font = `58px ${SIGN}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('自販機', 180, 660);
  g.fillStyle = '#1b2340';
  g.fillRect(350, 628, 96, 62);
  g.fillStyle = '#7dffb0';
  g.fillRect(362, 644, 72, 12);
  g.fillStyle = '#1b2340';
  g.beginPath();
  g.roundRect(80, 760, 352, 120, 16);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,.14)';
  g.fillRect(96, 774, 320, 30);
  return texture(c);
}

/** 止まれ (stop), painted on the road. */
export function stopArt() {
  return later(1024, 384, (g) => {
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `320px ${SIGN}`;
    g.fillText('止まれ', 512, 200);
    const r = seeded(8);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.6})`; g.fillRect(r() * 1024, r() * 384, 2 + r() * 22, 1 + r() * 6); }
  });
}

/** A tuft of cherry blossom. */
export function blossomArt() {
  const [c, g] = canvas(256, 256);
  const r = seeded(12);
  const shades = ['#ff9cc0', '#ffb7d0', '#ffd3e2', '#fff0f5'];
  for (let i = 0; i < 260; i++) {
    const a = r() * 7;
    const d = Math.sqrt(r()) * 104;
    const k = Math.min(3, Math.floor((i / 260) * 3 + r()));
    flower(g, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 9 + r() * 8, shades[k], '#ff6f9f');
  }
  return texture(c);
}

/** The face of a daruma, the doll people buy when they set a goal. One eye is still blank: the next goal. */
export function darumaArt() {
  const [c, g] = canvas(512, 256);
  g.fillStyle = '#e2304a';
  g.fillRect(0, 0, 512, 256);
  const face = (x: number) => {
    g.fillStyle = '#fff0dc';
    g.beginPath();
    g.ellipse(x, 104, 74, 50, 0, 0, 7);
    g.fill();
    for (const s of [-1, 1]) dot(g, x + s * 30, 104, 17, '#ffffff');
    dot(g, x - 30, 104, 10, '#241f3a');
    g.lineCap = 'round';
    g.strokeStyle = '#241f3a';
    g.lineWidth = 3;
    for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * 30, 104, 17, 0, 7); g.stroke(); }
    g.lineWidth = 11;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + s * 10, 78); g.quadraticCurveTo(x + s * 36, 56, x + s * 58, 80); g.stroke(); }
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x - 14, 134);
    g.lineTo(x + 14, 134);
    g.stroke();
    g.strokeStyle = '#ffd24a';
    g.lineWidth = 8;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + s * 22, 236); g.quadraticCurveTo(x + s * 78, 210, x + s * 96, 150); g.stroke(); }
  };
  face(0);
  face(512);
  return texture(c);
}

export function petalArt() {
  const [c, g] = canvas(64, 64);
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(32, 60);
  g.bezierCurveTo(2, 40, 10, 6, 26, 6);
  g.lineTo(32, 16);
  g.lineTo(38, 6);
  g.bezierCurveTo(54, 6, 62, 40, 32, 60);
  g.fill();
  return texture(c);
}

/** Summer clouds. Brightness is how much light a puff catches, so one painting serves day and night. */
export function cloudArt() {
  const [c, g] = canvas(2048, 768);
  const r = seeded(33);
  const cloud = (x: number, y: number, size: number) => {
    const puffs = Array.from({ length: 70 }, () => {
      const u = r() * 2 - 1;
      const top = Math.pow(1 - Math.abs(u), 0.7);
      return { x: x + u * size, y: y - r() * top * size * 0.62, r: size * (0.07 + r() * 0.13) * (0.6 + top * 0.6) };
    }).sort((a, b) => a.y - b.y);
    for (const p of puffs) {
      const q = g.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.45, p.r * 0.1, p.x, p.y, p.r);
      const lift = Math.max(0, Math.min(1, (y - p.y) / (size * 0.62)));
      const hi = Math.round(150 + lift * 105);
      const lo = Math.round(40 + lift * 110);
      q.addColorStop(0, `rgb(${hi},${hi},${hi})`);
      q.addColorStop(0.62, `rgb(${hi},${hi},${hi})`);
      q.addColorStop(0.7, `rgb(${lo},${lo},${lo})`);
      q.addColorStop(1, `rgb(${lo},${lo},${lo})`);
      g.fillStyle = q;
      g.beginPath();
      g.arc(p.x, p.y, p.r, 0, 7);
      g.fill();
    }
  };
  for (let i = 0; i < 9; i++) cloud(r() * 2048, 250 + r() * 150, 90 + r() * 90);
  for (const x of [180, 560, 900, 1180, 1560, 1900]) cloud(x, 700 + r() * 60, 230 + r() * 160);
  const t = texture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/* ---------- the room ---------- */

export function monitorArt() {
  const [c, g] = canvas(1024, 592);
  g.fillStyle = '#1a1840';
  g.fillRect(0, 0, 1024, 592);
  g.fillStyle = '#2a2660';
  g.fillRect(0, 0, 1024, 48);
  g.fillRect(0, 48, 190, 544);
  ['#ff6f8f', '#ffd24a', '#5fe0b0'].forEach((k, i) => dot(g, 28 + i * 30, 24, 9, k));
  g.fillStyle = 'rgba(190,190,255,.4)';
  for (let i = 0; i < 9; i++) g.fillRect(24 + (i % 3) * 14, 78 + i * 40, 90 + ((i * 37) % 50), 10);
  g.font = '600 31px Consolas, monospace';
  g.textBaseline = 'middle';
  const lines: [string, string][][] = [
    [['const ', '#ff8fb0'], ['ashil', '#ffd24a'], [' = {', '#ffffff']],
    [['  role: ', '#8fd0ff'], ["'full-stack and AI developer'", '#8ff0c0'], [',', '#fff']],
    [['  founder: ', '#8fd0ff'], ["'AfterByte'", '#8ff0c0'], [',', '#fff']],
    [['  builds: ', '#8fd0ff'], ["['websites', 'apps', 'AI']", '#8ff0c0'], [',', '#fff']],
    [['};', '#ffffff']],
    [],
    [['await ', '#ff8fb0'], ['ashil', '#ffd24a'], ['.build(yourIdea);', '#ffffff']],
  ];
  lines.forEach((l, i) => {
    let x = 262;
    const y = 104 + i * 58;
    g.fillStyle = 'rgba(190,190,255,.35)';
    g.fillText(String(i + 1), 214, y);
    for (const [t, k] of l) { g.fillStyle = k; g.fillText(t, x, y); x += g.measureText(t).width; }
  });
  return texture(c);
}

/** Straw mats with dark cloth edges. */
export function tatamiArt() {
  const [c, g] = canvas(1024, 1024);
  const r = seeded(3);
  g.fillStyle = '#c9c07e';
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 1024; i += 4) { g.fillStyle = `rgba(110,110,40,${0.05 + r() * 0.13})`; g.fillRect(0, i, 1024, 2); }
  g.fillStyle = '#3c5a4a';
  for (const x of [0, 341, 682, 1004]) g.fillRect(x, 0, 20, 1024);
  g.fillStyle = 'rgba(60,60,20,.5)';
  for (const [x, y] of [[0, 512], [341, 256], [341, 768], [682, 512]]) g.fillRect(x, y, 341, 4);
  return texture(c);
}

export function spineArt(name: string, kanji: string, color: string, vol: number) {
  return later(160, 560, (g) => {
    g.fillStyle = color;
    g.fillRect(0, 0, 160, 560);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 452, 160, 108);
    g.fillRect(0, 0, 160, 12);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `74px ${SIGN}`;
    g.fillStyle = color;
    g.fillText(String(vol), 80, 508);
    g.fillStyle = '#ffffff';
    g.font = `64px ${SIGN}`;
    g.fillText(kanji, 80, 62);
    g.save();
    g.translate(80, 276);
    g.rotate(Math.PI / 2);
    fit(g, name, 88, 316);
    g.lineWidth = 10;
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(30,10,60,.55)';
    g.strokeText(name, 0, 4);
    g.fillText(name, 0, 4);
    g.restore();
  });
}

/** Front cover: speed lines, dots, the big character for the series, and the skill as the title. */
export function coverArt(name: string, kanji: string, color: string, vol: number) {
  return later(640, 896, (g) => {
    const r = seeded(vol * 17 + kanji.charCodeAt(0));
    g.fillStyle = color;
    g.fillRect(0, 0, 640, 896);
    g.fillStyle = 'rgba(255,255,255,.9)';
    for (let i = 0; i < 74; i++) {
      const a = (i / 74) * Math.PI * 2 + r() * 0.05;
      const from = 270 + r() * 150;
      const w = 0.006 + r() * 0.02;
      g.beginPath();
      g.moveTo(320 + Math.cos(a) * from, 470 + Math.sin(a) * from);
      g.lineTo(320 + Math.cos(a - w) * 900, 470 + Math.sin(a - w) * 900);
      g.lineTo(320 + Math.cos(a + w) * 900, 470 + Math.sin(a + w) * 900);
      g.fill();
    }
    dot(g, 320, 480, 262, '#ffffff');
    dot(g, 320, 480, 240, '#ffd24a');
    g.fillStyle = 'rgba(255,255,255,.55)';
    for (let y = 0; y < 26; y++) for (let x = 0; x < 26; x++) {
      const px = 90 + x * 19 + (y % 2) * 9;
      const py = 250 + y * 19;
      if (Math.hypot(px - 320, py - 480) < 232) { g.beginPath(); g.arc(px, py, Math.max(0, (py - 330) / 46), 0, 7); g.fill(); }
    }
    letter(g, kanji, 320, 500, 330, color, '#2a1248');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 640, 190);
    g.fillStyle = '#2a1248';
    g.fillRect(0, 186, 640, 8);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fit(g, name, 126, 570);
    g.fillStyle = color;
    g.fillText(name, 320, 98);
    g.fillStyle = '#2a1248';
    g.fillRect(0, 790, 640, 106);
    g.fillStyle = '#ffffff';
    g.font = `46px ${SIGN}`;
    g.fillText(`第${vol}巻`, 118, 846);
    g.font = `42px ${BRUSH}`;
    g.fillText('by Ashil', 520, 846);
    g.lineWidth = 12;
    g.strokeStyle = '#2a1248';
    g.strokeRect(6, 6, 628, 884);
  }, true);
}

/** A travel poster: sea, sunrise and a gate on the hill. */
export function posterArt() {
  const [c, g] = canvas(560, 790);
  const p = g.createLinearGradient(0, 0, 0, 560);
  p.addColorStop(0, '#4a5fd8');
  p.addColorStop(0.55, '#ff8f9f');
  p.addColorStop(1, '#ffe0a0');
  g.fillStyle = p;
  g.fillRect(0, 0, 560, 790);
  dot(g, 280, 420, 120, '#ff5a4a');
  waves(g, 0, 460, 560, 220, '#2b62c9', '#e8f3ff', 40);
  g.fillStyle = '#3c2f86';
  g.beginPath();
  g.moveTo(0, 620);
  g.quadraticCurveTo(210, 430, 560, 640);
  g.lineTo(560, 790);
  g.lineTo(0, 790);
  g.fill();
  g.fillStyle = '#e2304a';
  g.fillRect(180, 400, 18, 130);
  g.fillRect(292, 400, 18, 130);
  g.fillRect(166, 424, 158, 14);
  g.beginPath();
  g.moveTo(140, 374);
  g.quadraticCurveTo(245, 396, 350, 374);
  g.lineTo(344, 400);
  g.quadraticCurveTo(245, 414, 146, 400);
  g.fill();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.font = `92px ${SIGN}`;
  g.fillText('海へ', 280, 100);
  g.font = `40px ${BRUSH}`;
  g.fillText('The road goes on', 280, 722);
  g.lineWidth = 16;
  g.strokeStyle = '#fff6e6';
  g.strokeRect(8, 8, 544, 774);
  return texture(c);
}

/** Background of the laptop page. */
export const PAPER = '#121735';

/** The laptop page as a picture, for when the laptop is only a thing on the desk. The readable one is real text in the page. */
export function laptopArt() {
  const [c, g] = canvas(1600, 1000);
  const p = g.createLinearGradient(0, 0, 0, 1000);
  p.addColorStop(0, '#121735');
  p.addColorStop(1, '#232a5e');
  g.fillStyle = p;
  g.fillRect(0, 0, 1600, 1000);
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#f4f1ea';
  g.font = '800 198px Archivo';
  g.letterSpacing = '-5px';
  me.name.toUpperCase().split(' ').forEach((w, i) => g.fillText(w, 92, 480 + i * 178));
  g.font = '500 42px Archivo';
  g.letterSpacing = '0px';
  g.fillStyle = '#c3c9ec';
  me.role.forEach((l, i) => g.fillText(l, 826, 604 + i * 54));
  return texture(c);
}

/** Buttons fill with colour from the spot where the pointer comes in, and empty towards where it leaves. */
const BUTTONS = '.button, .skip, .step-in, .row button, .switches button:not(.cord)';

export function fillButtons() {
  const off = new AbortController();
  const on = { signal: off.signal, passive: true } as const;
  const find = (e: Event) => (e.target as Element | null)?.closest?.<HTMLElement>(BUTTONS) ?? null;
  /** Puts the middle of the disc at a point on the button, and returns how wide it must be to cover it all. */
  const aim = (b: HTMLElement, cx?: number, cy?: number) => {
    const r = b.getBoundingClientRect();
    const x = cx === undefined ? r.width / 2 : Math.min(r.width, Math.max(0, cx - r.left));
    const y = cy === undefined ? r.height / 2 : Math.min(r.height, Math.max(0, cy - r.top));
    b.style.setProperty('--x', `${x}px`);
    b.style.setProperty('--y', `${y}px`);
    return 2 * Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y)) + 6;
  };
  const fill = (b: HTMLElement, cx?: number, cy?: number) => {
    /* Empty: start at the pointer. Still emptying: carry on from where it is. */
    const empty = new DOMMatrix(getComputedStyle(b, '::before').transform).a < 0.01;
    b.classList.toggle('placing', empty);
    b.style.setProperty('--d', `${aim(b, cx, cy)}px`);
    void getComputedStyle(b, '::before').transform;
    b.classList.remove('placing');
    b.classList.add('filled');
  };
  const drain = (b: HTMLElement, cx?: number, cy?: number) => {
    aim(b, cx, cy);
    b.classList.remove('filled');
  };
  document.addEventListener('pointerover', (e) => {
    const b = e.pointerType === 'mouse' ? find(e) : null;
    if (b && !b.contains(e.relatedTarget as Node | null)) fill(b, e.clientX, e.clientY);
  }, on);
  document.addEventListener('pointerout', (e) => {
    const b = e.pointerType === 'mouse' ? find(e) : null;
    if (b && !b.contains(e.relatedTarget as Node | null)) drain(b, e.clientX, e.clientY);
  }, on);
  document.addEventListener('focusin', (e) => { const b = find(e); if (b?.matches(':focus-visible')) fill(b); }, on);
  document.addEventListener('focusout', (e) => { const b = find(e); if (b && !b.matches(':hover')) drain(b); }, on);
  return () => off.abort();
}

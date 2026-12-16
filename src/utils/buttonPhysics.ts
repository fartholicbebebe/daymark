// Global 120fps delegated Liquid Glass button interaction engine.
// Automatically enhances EVERY <button> and interactive pill link in Daymark with:
//  1) Real-time cursor-tracked specular & iridescent border spotlight (--bx, --by)
//  2) Tactile optical glass tap ripple radiating from exact click coordinates
// Zero React re-renders, passive listeners, respects prefers-reduced-motion.

const INTERACTIVE_SELECTOR =
  'button, a.pill-btn, a.apple-cta-pill, a.bento-action, .check-circle, .habit-dot-btn';

let initialized = false;

export function initButtonPhysics(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let activeTarget: HTMLElement | null = null;
  let lastX = 0;
  let lastY = 0;
  let rafPending = false;

  const flushPointer = () => {
    rafPending = false;
    if (!activeTarget) return;
    const rect = activeTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((lastX - rect.left) / rect.width) * 100;
    const y = ((lastY - rect.top) / rect.height) * 100;
    activeTarget.style.setProperty('--bx', `${x.toFixed(1)}%`);
    activeTarget.style.setProperty('--by', `${y.toFixed(1)}%`);
  };

  document.addEventListener(
    'pointermove',
    (e: PointerEvent) => {
      if (reduceMotion()) return;
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>(INTERACTIVE_SELECTOR) || null;
      if (!el || (el as HTMLButtonElement).disabled) {
        activeTarget = null;
        return;
      }
      activeTarget = el;
      lastX = e.clientX;
      lastY = e.clientY;
      if (!rafPending) {
        rafPending = true;
        window.requestAnimationFrame(flushPointer);
      }
    },
    { passive: true }
  );

  document.addEventListener(
    'pointerdown',
    (e: PointerEvent) => {
      if (reduceMotion() || e.button !== 0) return;
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>(INTERACTIVE_SELECTOR);
      if (!el || (el as HTMLButtonElement).disabled) return;
      // Skip ripple on huge card tiles or raw unstyled links
      if (el.classList.contains('bento-visual-tile') || el.classList.contains('source-thumb-btn')) return;

      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const size = Math.max(rect.width, rect.height) * 1.45;
      const ripple = document.createElement('span');
      ripple.className = 'dm-btn-ripple';
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${e.clientY - rect.top - size / 2}px`;

      el.appendChild(ripple);
      window.setTimeout(() => ripple.remove(), 620);
    },
    { passive: true }
  );
}

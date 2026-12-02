import { SplashScreen } from '@capacitor/splash-screen';
import { NATIVE } from '../core/util';

const SESSION_KEY = 'h2ai.launched';

/**
 * The web half of the launch screen. The Android splash shows the same picture first; once this overlay has painted
 * the native one is released. The overlay holds, beating, until the app has real content (`ready`), then a green
 * bloom grows over it and it dissolves. Warm starts and reduced motion skip to a short fade.
 * CSS owns the artwork and timing; this only sequences it.
 */
export function createLaunchSplash(element: HTMLDialogElement) {
  const styles = getComputedStyle(element);
  const ms = (name: string) => {
    const v = styles.getPropertyValue(name).trim();
    if (!/^(?:\d+|\d*\.\d+)m?s$/.test(v)) throw new Error(`Invalid splash timing ${name}: ${v}`);
    return parseFloat(v) * (v.endsWith('ms') ? 1 : 1000);
  };
  const intro = ms('--launch-intro');
  const expand = ms('--launch-expand');
  const dissolve = ms('--launch-dissolve');
  const brief = ms('--launch-short');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let short = motion.matches;
  try { short ||= sessionStorage.getItem(SESSION_KEY) === '1'; } catch { /* storage can be blocked */ }

  const startedAt = element.dataset.startedAt === undefined ? performance.now() : Number(element.dataset.startedAt);
  let revealed = performance.now() - startedAt >= intro;
  let ready = false;
  let done = false;
  let timer: number | undefined;
  const bloom = element.querySelector<HTMLElement>('.launch-bloom')!;

  const resize = () => {
    // The bloom must outgrow the screen's diagonal, in landscape too.
    element.style.setProperty('--launch-cover', String(Math.hypot(element.clientWidth, element.clientHeight) / bloom.offsetWidth + 0.1));
  };
  const schedule = (fn: () => void, delay: number) => { window.clearTimeout(timer); timer = window.setTimeout(fn, Math.max(0, delay)); };

  function dismiss() {
    if (done) return;
    done = true;
    window.clearTimeout(timer);
    window.clearTimeout(stall);
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', visibility);
    motion.removeEventListener('change', motionChanged);
    element.removeEventListener('cancel', cancel);
    element.close();
    element.remove();
  }
  function finish() {
    try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* ignore */ }
    dismiss();
  }
  function fade(briefly = false) {
    short ||= briefly;
    if (short) element.dataset.mode = 'short';
    element.dataset.phase = 'fade';
    schedule(finish, short ? brief : dissolve);
  }
  function advance() {
    if (!ready || done) return;
    if (document.hidden) finish();
    else if (short) fade();
    else if (revealed) {
      element.dataset.phase = 'expand';
      schedule(() => fade(), expand);
    }
  }
  function visibility() {
    if (!document.hidden) return;
    short = true;
    element.dataset.mode = 'short';
    if (ready) finish();
  }
  function motionChanged() {
    if (!motion.matches) return;
    short = true;
    element.dataset.mode = 'short';
    if (ready) fade();
  }
  function cancel(event: Event) {
    event.preventDefault(); // Escape must not close it early
    if (ready) fade(true);
  }

  element.dataset.phase = 'reveal';
  element.dataset.mode = short ? 'short' : 'full';
  element.close();
  element.showModal();
  resize();
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', visibility);
  motion.addEventListener('change', motionChanged);
  element.addEventListener('cancel', cancel);
  if (!revealed) schedule(() => { revealed = true; advance(); }, intro - (performance.now() - startedAt));
  const stall = window.setTimeout(dismiss, 12_000); // never trap the app behind the overlay

  // Two frames later the overlay is on screen, so the system splash can go without a flash of the bare window.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (NATIVE) SplashScreen.hide({ fadeOutDuration: 0 }).catch(() => { /* already hidden */ });
  }));

  return {
    ready() {
      if (done || ready) return;
      ready = true;
      window.clearTimeout(stall);
      advance();
    },
    dismiss,
    /** True while the overlay is up. */
    get active() { return !done; },
  };
}

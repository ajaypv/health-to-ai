/**
 * Guided breathing: a circle that grows while you breathe in and shrinks while you breathe out, about six breaths a minute.
 * Nothing is recorded and nothing leaves the phone.
 */
import { haptics } from '../core/haptics';
import { el, prefersReducedMotion } from '../core/util';
import { choice, makeSheet } from './sheet';

const IN = 4;
const OUT = 6;

export function openBreathing() {
  const s = makeSheet('Guided breathing');
  s.body.classList.add('breath-sheet');
  let minutes = 2;
  let timer = 0;
  let running = false;

  const orb = el('div', 'breath-orb');
  const cue = el('div', 'breath-cue', 'Ready');
  const clock = el('div', 'breath-time', '2:00');
  const stage = el('div', 'breath', undefined, orb, el('div', 'breath-text', undefined, cue, clock));
  stage.setAttribute('aria-live', 'polite');

  const length = choice<'1' | '2' | '5'>([['1', '1 min'], ['2', '2 min'], ['5', '5 min']], '2', (v) => { minutes = Number(v); if (!running) clock.textContent = `${minutes}:00`; });
  const go = el('button', 'primary', 'Start');
  go.type = 'button';

  const stop = (done: boolean) => {
    clearInterval(timer);
    running = false;
    orb.className = 'breath-orb';
    orb.style.removeProperty('--dur');
    go.textContent = 'Start';
    length.hidden = false;
    cue.textContent = done ? 'Well done' : 'Ready';
    clock.textContent = done ? 'Notice how you feel' : `${minutes}:00`;
    if (done) haptics.success();
  };

  go.addEventListener('click', () => {
    if (running) { stop(false); return; }
    running = true;
    go.textContent = 'Stop';
    length.hidden = true;
    const end = Date.now() + minutes * 60_000;
    const started = Date.now();
    let last = '';
    const tick = () => {
      const left = end - Date.now();
      if (left <= 0) { stop(true); return; }
      const m = Math.floor(left / 60_000);
      const sec = Math.ceil((left % 60_000) / 1000);
      clock.textContent = sec === 60 ? `${m + 1}:00` : `${m}:${String(sec).padStart(2, '0')}`;
      const t = ((Date.now() - started) / 1000) % (IN + OUT);
      const phase = t < IN ? 'in' : 'out';
      if (phase !== last) {
        last = phase;
        cue.textContent = phase === 'in' ? 'Breathe in' : 'Breathe out';
        orb.style.setProperty('--dur', `${prefersReducedMotion() ? 0 : phase === 'in' ? IN : OUT}s`);
        orb.className = `breath-orb ${phase}`;
        haptics.select();
      }
    };
    tick();
    timer = window.setInterval(tick, 250);
  });

  s.dlg.addEventListener('close', () => clearInterval(timer));
  s.body.append(
    el('p', 'sub', 'Breathe in through your nose for 4 seconds and out slowly for 6. Slow breathing can help you feel calmer.'),
    stage, length, go,
    el('p', 'note', 'Stop if you feel dizzy. This is relaxation, not medical advice.'),
  );
  s.open();
}

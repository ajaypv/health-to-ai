/** The daily check-in on Home: three yes/no questions, saved the moment you answer. */
import { haptics } from '../core/haptics';
import { dayKey, el } from '../core/util';
import { HABITS, answersOn, setAnswer } from '../data/checkin';
import { homeUi } from '../screens/homePager';
import { cardHead } from './components';
import { icon } from './icons';
import { choice } from './sheet';

const ASK = 'Ten seconds. It helps show what affects your sleep.';
const DONE = 'Thanks. Patterns show up on the Sleep page.';

export function checkinCard(): HTMLElement | null {
  const today = new Date();
  if (dayKey(homeUi.day) !== dayKey(today)) return null;
  const answered = () => HABITS.filter((h) => answersOn(today)[h.key] !== undefined).length;
  const have = answersOn(today);
  const card = el('section', 'card wide ci');
  card.dataset.g = 'today';
  const sub = el('span', 'sub', answered() === HABITS.length ? DONE : ASK);
  const rows = HABITS.map((h) => {
    const cur = have[h.key];
    const seg = choice<'yes' | 'no' | ''>([['yes', 'Yes'], ['no', 'No']], cur === undefined ? '' : cur ? 'yes' : 'no', (v) => {
      if (v === '') return;
      setAnswer(today, h.key, v === 'yes');
      haptics.select();
      sub.textContent = answered() === HABITS.length ? DONE : ASK;
    });
    seg.setAttribute('aria-label', h.ask);
    return el('div', 'ci-row', undefined, el('span', 'ci-q', h.ask), seg);
  });
  card.append(cardHead(icon('check'), 'Daily check-in'), sub, ...rows);
  return card;
}

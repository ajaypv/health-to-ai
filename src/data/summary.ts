/**
 * The AI summary of the day. It sends the same text that "Copy for AI" builds (today's numbers from the watch, food, sleep,
 * stress, blood oxygen), plus the week of walking, today's medicines and the body's part scores, and asks Gemini for a short
 * read: how the day is going, what is working, what to watch and what to do next, with a few body parts called out.
 *
 * It coaches, it does not diagnose, and it never touches medicines. One summary is kept for the day so a new one only costs
 * tokens when the user asks for it.
 */
import { app } from '../core/store';
import { DEMO, dayKey } from '../core/util';
import { assess } from './gaps';
import { buildExport } from './export';
import { ctxOn, scopeExport } from './aiContext';
import { askJson, GeminiError } from './gemini';
import type { AppData } from './health';
import { computeScores } from './layers';
import { REGIONS } from './nutrients';
import type { RegionId } from './nutrients';
import { activeMedications, activeNotes, dosesOn, intakeFor } from './records';
import { currentWalking, stepGoal } from './walking';

export interface AreaTag { region: RegionId; level: 'good' | 'watch'; note: string; tip: string; /** 2 to 4 words, shown beside the part on the body. */ short: string }
/** One food or one kind of movement from today: what the body uses it for and how it is affecting you now. */
export interface Insight { name: string; uses: string; effect: string }
export interface Summary {
  food: Insight[];
  exercise: Insight[];
  /** 0 to 100: how the day is going overall. */
  score: number | null;
  headline: string;
  today: string;
  wins: string[];
  watch: string[];
  todo: string[];
  areas: AreaTag[];
}
export interface Stored { day: string; at: number; summary: Summary }

const KEY = 'h2ai.summary';
const REGION_IDS = REGIONS.map((r) => r.id);

/** The body parts the latest summary pointed at. The body paints these on the overview and the full view lists the note. */
export const aiTags = new Map<RegionId, AreaTag>();

function paintTags(s: Summary | null) {
  aiTags.clear();
  for (const a of s?.areas ?? []) aiTags.set(a.region, a);
}

export function cachedSummary(): Stored | null {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Stored | null;
    if (o && o.day === dayKey(new Date()) && o.summary?.headline) { paintTags(o.summary); return o; }
  } catch { /* nothing kept */ }
  paintTags(null);
  return null;
}

export function clearSummary() {
  try { localStorage.removeItem(KEY); } catch { /* blocked */ }
  paintTags(null);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Everything the model is shown, as plain text. No name, no coordinates, no place names. */
export function summaryContext(d: AppData): string {
  const out: string[] = [];
  if (app.exportData) out.push(buildExport(scopeExport(app.exportData), 'text', { ask: false, places: false }));

  const w = ctxOn('activity') ? currentWalking() : null;
  if (w) {
    const days = w.days.slice(-7);
    out.push('', '## Walking, last 7 days', `- Step goal ${stepGoal().toLocaleString()} a day. ${days.map((x) => `${x.date.toLocaleDateString([], { weekday: 'short' })} ${x.steps === null ? 'no data' : x.steps.toLocaleString()}`).join(', ')}`);
    const hours = w.hourly.map((v, h) => (v ? `${pad(h)}h ${v}` : '')).filter(Boolean);
    if (hours.length) out.push(`- Steps by hour today: ${hours.join(', ')}`);
  }

  const now = Date.now();
  const records = ctxOn('records');
  const doses = records ? dosesOn(new Date()) : [];
  if (doses.length) {
    const taken = doses.filter((x) => intakeFor(x.med.id, x.at)?.status === 'taken').length;
    const missed = doses.filter((x) => !intakeFor(x.med.id, x.at) && x.at < now - 3_600_000).length;
    out.push('', '## Medicines and supplements (names only)', `- Tracked: ${activeMedications().map((m) => m.name).join(', ')}. Doses due today ${doses.length}, taken ${taken}, past due and not marked ${missed}.`);
  }
  const notes = records ? activeNotes() : [];
  if (notes.length) out.push('', '## Health notes the user added', ...notes.map((n) => `- ${n.kind}: ${n.title}${n.region ? ` (body part: ${n.region})` : ''}${n.date ? `, since ${new Date(n.date).toISOString().slice(0, 10)}` : ''}${n.notes ? `, ${n.notes}` : ''}`));

  const sc = computeScores(d, assess(d));
  const allOn = ctxOn('food') && ctxOn('sleep') && ctxOn('activity');
  const parts = !allOn ? [] : REGIONS.flatMap((r) => (sc.overview[r.id] === undefined ? [] : [`${r.id} ${Math.round((sc.overview[r.id] as number) * 100)}%`]));
  if (parts.length) out.push('', '## Body part support scores (how well logged food, steps/workouts and sleep cover each part; low means thin data or low coverage, not illness)', `- ${parts.join(', ')}`);
  return out.join('\n');
}

const RULES = `You are the daily coach inside a personal health tracker. Read the user's data for today and write a short, useful summary in plain words, addressed to "you".
Rules:
- Use only the data given. If something is missing, say so in one short phrase instead of guessing. Never invent numbers.
- Compare today with the user's own recent days where the data allows (steps against the goal and the week, sleep against 7h 30m, resting heart rate and stress against the baseline).
- You are not a doctor. No diagnosis, no medical advice, no medicine or dose advice (never tell the user to start, stop, skip or change a medicine). If blood oxygen, heart rate or anything else looks worrying, say it is worth asking a doctor, calmly.
- Be specific and practical: name the number and what to do about it. No filler, no scare words, no emojis.
- Keep it short: "headline" one sentence (under 90 characters), "today" two or three sentences, each list item under 110 characters.
- "areas" are 1 to 4 body parts the data points to (food gaps, a lot or little activity, short sleep, high stress, a health note the user added). region must be one of [${REGION_IDS.join(', ')}]. level is "watch" or "good". short is 2 to 4 words saying why, to label the part on a body picture (for example "short sleep", "low protein", "steady and calm"). note says why in one sentence from the data; tip is one small thing to try (for example a food, a walk, an earlier bedtime).
- "food" has one entry for each meal or food logged TODAY (at most 5; merge small ones): name is the food, uses is what the body uses it for (for example "protein repairs muscle", "fibre feeds gut bacteria"), effect is how it is likely affecting the user today given the rest of their day (energy, fullness, recovery, sleep later). Empty array if nothing was logged today.
- "exercise" has one entry for each workout or main movement TODAY (walking counts, at most 4): name is the activity with its size (for example "Walk, 3,511 steps"), uses is what it works or trains (muscles, heart, joints), effect is how it is affecting the user now (heart rate, calorie burn, mood, recovery). Empty array if nothing happened yet.
- Keep each uses and effect under 90 characters, general and educational, never a diagnosis.
- "score" is a whole number 0 to 100 for how the day is going overall: steps against goal, sleep against 7h 30m, food logged against the calorie goal, and calm heart and stress. 80+ is a good day, 50 to 79 is mixed, under 50 needs care. Base it only on data that exists.
Reply with ONLY JSON, no markdown: {"score":number,"food":[{"name":string,"uses":string,"effect":string}],"exercise":[{"name":string,"uses":string,"effect":string}],"headline":string,"today":string,"wins":string[] (0 to 3),"watch":string[] (0 to 3),"todo":string[] (exactly 3 concrete things for the rest of today or tomorrow),"areas":[{"region":string,"level":"watch"|"good","note":string,"tip":string}]}`;

const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const list = (v: unknown, n: number, max = 130) => (Array.isArray(v) ? v : []).map((x) => str(x, max)).filter(Boolean).slice(0, n);

export function parseSummary(text: string): Summary {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  let o: any;
  try { o = JSON.parse(text.slice(a, b + 1)); } catch { throw new GeminiError('Could not read the summary. Try again.', 0); }
  const seen = new Set<string>();
  const areas: AreaTag[] = [];
  for (const x of Array.isArray(o.areas) ? o.areas : []) {
    if (!REGION_IDS.includes(x?.region) || seen.has(x.region)) continue;
    seen.add(x.region);
    areas.push({ region: x.region, level: x.level === 'good' ? 'good' : 'watch', note: str(x.note, 160), tip: str(x.tip, 140), short: str(x.short, 28) || str(x.note, 160).split(/[.,;]/)[0].slice(0, 26) });
  }
  const ins = (v: unknown, n: number): Insight[] => (Array.isArray(v) ? v : []).map((x: any) => ({ name: str(x?.name, 60), uses: str(x?.uses, 110), effect: str(x?.effect, 120) })).filter((x) => x.name && (x.uses || x.effect)).slice(0, n);
  const sc = Number(o.score);
  const s: Summary = { food: ins(o.food, 5), exercise: ins(o.exercise, 4), score: Number.isFinite(sc) ? Math.min(100, Math.max(0, Math.round(sc))) : null, headline: str(o.headline, 120), today: str(o.today, 420), wins: list(o.wins, 3), watch: list(o.watch, 3), todo: list(o.todo, 3), areas: areas.slice(0, 4) };
  if (!s.headline || !s.today) throw new GeminiError('Could not read the summary. Try again.', 0);
  return s;
}

export async function makeSummary(key: string, d: AppData): Promise<Stored> {
  const summary = DEMO && !key ? await demoSummary() : parseSummary(await askJson(key, [{ text: `${RULES}\n\nToday is ${new Date().toDateString()}, ${pad(new Date().getHours())}:${pad(new Date().getMinutes())} now.\n\n${summaryContext(d)}` }]));
  const stored: Stored = { day: dayKey(new Date()), at: Date.now(), summary };
  try { localStorage.setItem(KEY, JSON.stringify(stored)); } catch { /* not kept */ }
  paintTags(summary);
  return stored;
}

async function demoSummary(): Promise<Summary> {
  await new Promise((r) => setTimeout(r, 900));
  return {
    score: 68,
    food: [
      { name: 'Eggs and toast', uses: 'Protein repairs muscle, carbs refill energy.', effect: 'Steady energy this morning and a good start on protein.' },
      { name: 'Rice and dal', uses: 'Carbs fuel the walk, lentils add protein and fibre.', effect: 'Filling, though protein is still under target for the day.' },
    ],
    exercise: [
      { name: 'Walk, about 3,500 steps', uses: 'Works legs and heart, loosens joints.', effect: 'Lifts mood and burns a little; short sleep makes it feel harder.' },
    ],
    headline: 'Active day, but sleep is the weak spot.',
    today: 'You are at 74% of your step goal with an afternoon peak, and your resting heart rate is in line with last week. Last night was short at 5 h 40 m, which usually shows up as higher stress by evening.',
    wins: ['Steps are ahead of your 7-day average.', 'Blood oxygen stayed at 96 to 98%.'],
    watch: ['Sleep was 1 h 50 m under your 7 h 30 m target.', 'Protein is low at about 38 g so far.'],
    todo: ['Walk 20 minutes after dinner to reach your goal.', 'Add a protein food at your next meal, like eggs, curd or dal.', 'Aim to be in bed 45 minutes earlier tonight.'],
    areas: [
      { region: 'brain', level: 'watch', note: 'Short sleep two nights in a row.', tip: 'A wind-down hour without screens can help.', short: 'short sleep' },
      { region: 'muscles', level: 'watch', note: 'Protein is low for the walking you did.', tip: 'Eggs, curd or lentils at the next meal.', short: 'low protein' },
      { region: 'heart', level: 'good', note: 'Resting heart rate is steady and oxygen is normal.', tip: 'Keep up the daily walk.', short: 'steady, oxygen fine' },
    ],
  };
}


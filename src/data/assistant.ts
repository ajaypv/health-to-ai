/**
 * The chat and document reader. Gemini turns what the user writes (or what a document says) into typed actions: a meal, a
 * medicine, a dose taken, an injury or condition. Nothing is saved from here: the screen shows each action for the user to
 * check and edit first.
 *
 * It does not give medical advice, and it never tells anyone to start, stop or change a medicine.
 */
import { DEMO } from '../core/util';
import { askJson, GeminiError } from './gemini';
import type { Part } from './gemini';
import { REGIONS } from './nutrients';
import type { RegionId } from './nutrients';
import { ctxOn } from './aiContext';
import { activeMedications } from './records';

export type Action =
  | { type: 'log_meal'; name: string; calories: number; protein: number; carbs: number; fat: number; when: string }
  | { type: 'add_medication'; name: string; kind: 'medicine' | 'supplement'; dose: string; times: string[]; notes: string }
  | { type: 'mark_dose_taken'; name: string }
  | { type: 'add_note'; kind: 'injury' | 'condition'; title: string; region: RegionId | null; since: string; notes: string };

export interface Reply {
  reply: string;
  actions: Action[];
}

const REGION_IDS = REGIONS.map((r) => r.id);

const RULES = `You are the logging assistant inside a personal health tracker. You help the user record things; you are not a doctor.
Rules:
- Never give medical advice, diagnoses, dosing guidance, or interaction warnings. Never tell the user to start, stop, skip or change a medicine. If asked, say you cannot advise on that and suggest a doctor or pharmacist.
- Only record what the user wrote or what the document clearly says. Never invent a dose, a time or a date. Leave a field empty ("") if unknown.
- Keep "reply" to one or two short, plain sentences.
Reply with ONLY a JSON object, no markdown: {"reply": string, "actions": Action[]}.
Action is one of:
{"type":"log_meal","name":string,"calories":number,"protein_g":number,"carbs_g":number,"fat_g":number,"when":"HH:MM or empty"}  (estimate for the portion described)
{"type":"add_medication","name":string,"kind":"medicine"|"supplement","dose":string,"times":["HH:MM"],"notes":string}  (times only if the user gave them)
{"type":"mark_dose_taken","name":string}  (the user says they took a medicine or supplement they already have)
{"type":"add_note","kind":"injury"|"condition","title":string,"region":one of [${REGION_IDS.join(', ')}] or "","since":"YYYY-MM-DD or empty","notes":string}  (region: the closest body part group, for example an ankle sprain is "bones")
Use an empty actions array for questions, and answer them briefly in "reply" only from general knowledge, without advice.`;

const DOC_RULES = `The attached file is a medical document (a prescription, a lab or doctor's report, or a medicine label). Read it and record only what it clearly states.
Return the same JSON shape: "reply" is a one or two sentence plain summary of what the document is, and "actions" lists every medicine or supplement (add_medication, with dose and times as written) and every condition or injury (add_note) it mentions. Do not interpret results or add advice.`;

const num = (v: unknown) => { const x = typeof v === 'string' ? parseFloat(v) : (v as number); return Number.isFinite(x) ? Math.max(0, Math.round(x * 10) / 10) : 0; };
const str = (v: unknown, max = 120) => String(v ?? '').trim().slice(0, max);
const hhmm = (v: unknown) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? '').trim()); return m && +m[1] < 24 && +m[2] < 60 ? `${m[1].padStart(2, '0')}:${m[2]}` : ''; };

export function parseReply(text: string): Reply {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new GeminiError('Could not read the answer. Try again.', 0);
  let o: any;
  try { o = JSON.parse(text.slice(a, b + 1)); } catch { throw new GeminiError('Could not read the answer. Try again.', 0); }
  const actions: Action[] = [];
  for (const x of Array.isArray(o.actions) ? o.actions : []) {
    switch (x?.type) {
      case 'log_meal':
        if (str(x.name)) actions.push({ type: 'log_meal', name: str(x.name, 80), calories: num(x.calories), protein: num(x.protein_g ?? x.protein), carbs: num(x.carbs_g ?? x.carbs), fat: num(x.fat_g ?? x.fat), when: hhmm(x.when) });
        break;
      case 'add_medication':
        if (str(x.name)) actions.push({ type: 'add_medication', name: str(x.name, 80), kind: x.kind === 'supplement' ? 'supplement' : 'medicine', dose: str(x.dose, 60), times: (Array.isArray(x.times) ? x.times : []).map(hhmm).filter(Boolean), notes: str(x.notes, 160) });
        break;
      case 'mark_dose_taken':
        if (str(x.name)) actions.push({ type: 'mark_dose_taken', name: str(x.name, 80) });
        break;
      case 'add_note':
        if (str(x.title)) actions.push({ type: 'add_note', kind: x.kind === 'condition' ? 'condition' : 'injury', title: str(x.title, 80), region: REGION_IDS.includes(x.region) ? x.region : null, since: /^\d{4}-\d{2}-\d{2}$/.test(String(x.since)) ? String(x.since) : '', notes: str(x.notes, 200) });
        break;
    }
  }
  return { reply: str(o.reply, 400) || (actions.length ? 'Here is what I found. Check it, then save.' : 'Done.'), actions };
}

export interface Turn { who: 'you' | 'assistant'; text: string }

export async function chat(key: string, history: Turn[], text: string): Promise<Reply> {
  if (DEMO && !key) return demoChat(text);
  const meds = ctxOn('records') ? activeMedications().map((m) => m.name) : [];
  const past = history.slice(-6).map((t) => `${t.who === 'you' ? 'User' : 'Assistant'}: ${t.text}`).join('\n');
  const parts: Part[] = [{ text: `${RULES}\n\nToday is ${new Date().toISOString().slice(0, 10)}. Medicines the user already tracks: ${meds.length ? meds.join(', ') : 'none'}.\n${past ? `Earlier in this chat:\n${past}\n\n` : ''}User: ${text}` }];
  return parseReply(await askJson(key, parts));
}

export async function readDocument(key: string, base64: string, mime: string): Promise<Reply> {
  if (DEMO && !key) return demoDocument();
  const parts: Part[] = [{ text: `${RULES}\n\n${DOC_RULES}\nToday is ${new Date().toISOString().slice(0, 10)}.` }, { inlineData: { mimeType: mime, data: base64 } }];
  return parseReply(await askJson(key, parts));
}

// ---------- canned answers so the screens can be previewed on a computer with ?demo ----------
async function demoChat(text: string): Promise<Reply> {
  await new Promise((r) => setTimeout(r, 700));
  const t = text.toLowerCase();
  if (/sprain|injur|hurt|pain|knee|ankle|shoulder|back/.test(t)) {
    return { reply: 'I can note that on your body.', actions: [{ type: 'add_note', kind: 'injury', title: text.slice(0, 60), region: 'bones', since: new Date().toISOString().slice(0, 10), notes: '' }] };
  }
  if (/took|taken|had my/.test(t) && activeMedications().length) return { reply: 'Marked as taken.', actions: [{ type: 'mark_dose_taken', name: activeMedications()[0].name }] };
  if (/mg|vitamin|tablet|take|supplement|medicine/.test(t)) {
    return { reply: 'I can add that to your medicines.', actions: [{ type: 'add_medication', name: /vitamin d/.test(t) ? 'Vitamin D' : 'Magnesium', kind: 'supplement', dose: /(\d+\s?(mg|iu|mcg))/.exec(t)?.[1] ?? '', times: ['08:00'], notes: '' }] };
  }
  if (/ate|had|breakfast|lunch|dinner|snack|meal|eat/.test(t)) {
    return { reply: 'A rough estimate for that meal.', actions: [{ type: 'log_meal', name: text.slice(0, 50), calories: 480, protein: 22, carbs: 55, fat: 18, when: '' }] };
  }
  return { reply: 'I can log meals, medicines and supplements, doses you took, and injuries or conditions. What would you like to add?', actions: [] };
}

async function demoDocument(): Promise<Reply> {
  await new Promise((r) => setTimeout(r, 1000));
  return {
    reply: 'A prescription with two medicines and one condition.',
    actions: [
      { type: 'add_medication', name: 'Metformin', kind: 'medicine', dose: '500 mg', times: ['08:00', '20:00'], notes: 'After meals' },
      { type: 'add_medication', name: 'Vitamin D3', kind: 'supplement', dose: '1000 IU', times: ['09:00'], notes: '' },
      { type: 'add_note', kind: 'condition', title: 'Type 2 diabetes', region: 'glands', since: '', notes: '' },
    ],
  };
}

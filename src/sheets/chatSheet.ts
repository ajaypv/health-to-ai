/**
 * "Ask or log": a chat that turns plain words, a photo or a document into things to save (a meal, a medicine, a dose, an injury).
 * Every action is shown as a card the user can edit, and nothing is saved until Save is tapped. A document is sent only after
 * the user agrees on a notice that says where it goes.
 */
import { haptics } from '../core/haptics';
import { syncReminders } from '../core/reminders';
import { requestRefresh, toast } from '../core/ui';
import { DEMO, el, errText } from '../core/util';
import { chat, readDocument } from '../data/assistant';
import type { Action, Turn } from '../data/assistant';
import * as Food from '../data/food';
import { GeminiError, apiKey, demoEstimate, estimateFromPhoto, photoToJpeg } from '../data/gemini';
import type { Packed } from '../data/gemini';
import { REGIONS } from '../data/nutrients';
import type { RegionId } from '../data/nutrients';
import * as R from '../data/records';
import { svg } from '../ui/icons';
import { mealEditor } from '../ui/mealEditor';
import { pop } from '../ui/motion';
import { makeSheet } from '../ui/sheet';

const MAX_FILE = 10 * 1024 * 1024;

const FREE_TIER_NOTICE =
  'What you type and any file you add is sent to Google Gemini using your own API key. On the free tier, Google may use it to improve its products. Add only what you are comfortable sharing.';

interface DocState { file: File; summary: string; saved?: Promise<string> }

type Field = { key: string; label: string; kind: 'text' | 'number' | 'select' | 'date'; options?: [string, string][] };

function fieldsFor(a: Action): Field[] {
  switch (a.type) {
    case 'log_meal':
      return [
        { key: 'name', label: 'Meal', kind: 'text' }, { key: 'calories', label: 'Calories', kind: 'number' }, { key: 'protein', label: 'Protein g', kind: 'number' },
        { key: 'carbs', label: 'Carbs g', kind: 'number' }, { key: 'fat', label: 'Fat g', kind: 'number' },
      ];
    case 'add_medication':
      return [
        { key: 'name', label: 'Name', kind: 'text' }, { key: 'kind', label: 'Type', kind: 'select', options: [['medicine', 'Medicine'], ['supplement', 'Supplement']] },
        { key: 'dose', label: 'Dose', kind: 'text' }, { key: 'timesText', label: 'Times (24 h, comma separated)', kind: 'text' }, { key: 'notes', label: 'Note', kind: 'text' },
      ];
    case 'mark_dose_taken':
      return [{ key: 'name', label: 'Medicine', kind: 'text' }];
    case 'add_note':
      return [
        { key: 'title', label: 'Title', kind: 'text' }, { key: 'kind', label: 'Type', kind: 'select', options: [['injury', 'Injury'], ['condition', 'Condition']] },
        { key: 'region', label: 'Body part', kind: 'select', options: [['', 'Not a specific part'], ...REGIONS.map((r): [string, string] => [r.id, r.label])] },
        { key: 'since', label: 'Since', kind: 'date' }, { key: 'notes', label: 'Details', kind: 'text' },
      ];
  }
}

const HEADING: Record<Action['type'], string> = { log_meal: 'Log a meal', add_medication: 'Add to medicines', mark_dose_taken: 'Mark dose as taken', add_note: 'Add a health note' };

export type ChatStart = 'type' | 'meal' | 'doc';

export function openChat(start: ChatStart = 'type', question = '') {
  const s = makeSheet('Ask or log');
  const history: Turn[] = [];
  let doc: DocState | null = null;
  let busy = false;

  const log = el('div', 'chat-log');
  log.setAttribute('aria-live', 'polite');
  const bubble = (who: Turn['who'], text: string) => {
    const b = el('div', `bubble ${who}`, text);
    log.append(b);
    pop(b);
    log.scrollTop = log.scrollHeight;
    return b;
  };

  /** Three dots that bounce while the answer is on its way. */
  function typing(label = 'Thinking') {
    const b = bubble('assistant', '');
    b.classList.add('typing');
    b.setAttribute('aria-label', `${label}…`);
    b.append(el('i'), el('i'), el('i'));
    return b;
  }

  // ---------- one editable card per action ----------
  function card(a: Action, fromDoc: boolean, via?: 'photo'): HTMLElement {
    const values: Record<string, string> = {};
    const box = el('div', 'act-card');
    box.append(el('h5', undefined, HEADING[a.type]));
    const src = a as unknown as Record<string, unknown>;
    for (const f of fieldsFor(a)) {
      const init = f.key === 'timesText' ? (a as Extract<Action, { type: 'add_medication' }>).times.join(', ') : String(src[f.key] ?? '');
      values[f.key] = init;
      let input: HTMLInputElement | HTMLSelectElement;
      if (f.kind === 'select') {
        const sel = el('select');
        for (const [v, l] of f.options!) sel.append(new Option(l, v));
        sel.value = init;
        input = sel;
      } else {
        const inp = el('input');
        inp.type = f.kind === 'number' ? 'number' : f.kind === 'date' ? 'date' : 'text';
        if (f.kind === 'number') inp.inputMode = 'decimal';
        inp.value = init;
        input = inp;
      }
      input.setAttribute('aria-label', f.label);
      input.addEventListener('input', () => { values[f.key] = input.value; });
      input.addEventListener('change', () => { values[f.key] = input.value; });
      box.append(el('label', 'fld', f.label, input));
    }
    const row = el('div', 'sheet-actions');
    const save = el('button', 'primary', 'Save');
    save.type = 'button';
    const skip = el('button', 'secondary', 'Not this');
    skip.type = 'button';
    skip.addEventListener('click', () => box.remove());
    save.addEventListener('click', async () => {
      save.disabled = true;
      try {
        await commit(a.type, values, fromDoc, via);
        haptics.tap();
        box.replaceChildren(el('p', 'sub saved', 'Saved.'));
      } catch (e) {
        save.disabled = false;
        toast(errText(e));
      }
    });
    row.append(save, skip);
    box.append(row);
    return box;
  }

  async function keepDoc(fromDoc: boolean): Promise<string | undefined> {
    if (!doc || !fromDoc) return undefined;
    // Several cards can be saved at once: they all share one stored copy.
    doc.saved ??= R.addDocument(doc.file, doc.summary).then((d) => d.id);
    return doc.saved;
  }

  async function commit(type: Action['type'], v: Record<string, string>, fromDoc: boolean, via?: 'photo') {
    const docId = await keepDoc(fromDoc);
    const source = docId ? 'document' : 'chat';
    const need = (x: string, what: string) => { if (!x.trim()) throw new Error(`Add ${what} first.`); return x.trim(); };
    if (type === 'log_meal') {
      Food.addFood({ at: Date.now(), name: need(v.name, 'a name'), kcal: Number(v.calories) || 0, protein: Number(v.protein) || 0, carbs: Number(v.carbs) || 0, fat: Number(v.fat) || 0, source: via ?? 'chat' });
    } else if (type === 'add_medication') {
      const times = [...new Set((v.timesText ?? '').split(/[,\s]+/).filter((t) => /^\d{1,2}:\d{2}$/.test(t)).map((t) => t.padStart(5, '0')))].sort();
      R.addMedication({ name: need(v.name, 'a name'), kind: v.kind === 'supplement' ? 'supplement' : 'medicine', dose: v.dose.trim(), times, notes: v.notes.trim() || undefined, source, docId });
      await syncReminders();
    } else if (type === 'mark_dose_taken') {
      const name = need(v.name, 'a name').toLowerCase();
      const med = R.activeMedications().find((m) => m.name.toLowerCase().includes(name) || name.includes(m.name.toLowerCase()));
      if (!med) throw new Error('No medicine with that name. Add it first.');
      const now = Date.now();
      const due = R.dosesOn(new Date(now)).filter((d) => d.med.id === med.id);
      const pick = due.filter((d) => !R.intakeFor(med.id, d.at)).sort((a, b) => Math.abs(a.at - now) - Math.abs(b.at - now))[0] ?? due.sort((a, b) => Math.abs(a.at - now) - Math.abs(b.at - now))[0];
      R.logIntake(med.id, pick?.at ?? now, 'taken');
    } else {
      R.addNote({ kind: v.kind === 'condition' ? 'condition' : 'injury', title: need(v.title, 'a title'), region: (v.region || null) as RegionId | null, date: v.since ? new Date(`${v.since}T12:00`).getTime() : Date.now(), status: 'active', notes: v.notes.trim() || undefined, source, docId });
    }
    requestRefresh();
  }

  function show(reply: string, actions: Action[], fromDoc = false, via?: 'photo') {
    history.push({ who: 'assistant', text: reply });
    const b = bubble('assistant', reply);
    for (const a of actions) {
      const c = card(a, fromDoc, via);
      log.append(c);
      pop(c);
    }
    if (fromDoc && !actions.length) b.append(el('p', 'sub', 'Nothing to record from this file.'));
    log.scrollTop = log.scrollHeight;
  }

  // ---------- key: only asked for when there is none ----------
  const keyRow = el('div', 'chat-key');
  if (!DEMO && !apiKey.get()) {
    const inp = el('input');
    inp.type = 'password';
    inp.placeholder = 'Gemini API key (free at aistudio.google.com/apikey)';
    inp.autocomplete = 'off';
    inp.setAttribute('aria-label', 'Gemini API key');
    const b = el('button', 'secondary', 'Save key');
    b.type = 'button';
    b.addEventListener('click', () => {
      if (!inp.value.trim()) return;
      apiKey.set(inp.value);
      keyRow.remove();
      toast('Key saved on this phone.');
    });
    keyRow.append(el('p', 'sheet-lead', 'Add your Gemini key to use the chat. It is saved only on this phone.'), inp, b);
  }

  // ---------- composer ----------
  const input = el('input');
  input.type = 'text';
  input.placeholder = 'I had two eggs and toast…';
  input.maxLength = 500;
  input.setAttribute('aria-label', 'Message');
  const send = el('button', 'icon-btn chat-send');
  send.type = 'button';
  send.setAttribute('aria-label', 'Send');
  send.append(svg('send'));
  const picker = (label: string, ic: 'camera' | 'file', accept: string, capture: boolean) => {
    const b = el('label', 'icon-btn chat-attach');
    b.setAttribute('aria-label', label);
    b.title = label;
    const f = el('input');
    f.type = 'file';
    f.accept = accept;
    if (capture) f.setAttribute('capture', 'environment');
    f.hidden = true;
    b.append(svg(ic), f);
    return { b, f };
  };
  const cam = picker('Take a photo of a meal', 'camera', 'image/*', true);
  const gal = picker('Choose a photo or PDF', 'file', 'image/*,application/pdf', false);

  async function ask(text: string) {
    if (busy || !text.trim()) return;
    const key = apiKey.get();
    if (!key && !DEMO) { toast('Add your Gemini key first.'); return; }
    busy = true;
    input.value = '';
    bubble('you', text);
    const wait = typing();
    try {
      const r = await chat(key, history, text);
      history.push({ who: 'you', text });
      wait.remove();
      show(r.reply, r.actions);
    } catch (e) {
      wait.classList.remove('typing');
      wait.textContent = e instanceof GeminiError || e instanceof Error ? errText(e) : 'Something went wrong. Try again.';
    } finally {
      busy = false;
    }
  }
  send.addEventListener('click', () => { void ask(input.value); });
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') void ask(input.value); });

  const kb = (n: number) => (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

  /**
   * A photo or file is only sent after this card is accepted, every time. Photos are shrunk first, on the phone: a 768 px picture
   * is one 258-token tile for Gemini, where the original would be a 4 MB upload. The card says what was saved.
   */
  async function offer(f: File, kinds: ('meal' | 'doc')[]) {
    if (busy) return;
    if (f.size > MAX_FILE) { toast('That file is over 10 MB. Try a smaller one or a photo of the page.'); return; }
    const isImage = f.type.startsWith('image/');
    const box = el('div', 'act-card consent');
    log.append(box);
    let small: Packed | null = null;
    if (isImage) {
      box.append(el('p', 'sub', 'Making the photo smaller…'));
      try { small = await photoToJpeg(f); } catch (e) { box.remove(); toast(errText(e)); return; }
    }
    box.replaceChildren();
    if (small) {
      const img = el('img', 'offer-img');
      img.src = small.dataUrl;
      img.alt = 'The photo you chose';
      box.append(img, el('p', 'offer-save', `Shrunk from ${kb(small.originalBytes)} to ${kb(small.bytes)} on your phone. About ${small.tokens} tokens to read.`));
    }
    box.append(
      el('h5', undefined, 'Send this to Google Gemini?'),
      el('p', 'sub', FREE_TIER_NOTICE),
      el('p', 'sub', 'You will see everything it finds and can edit it before anything is saved.'),
    );
    const row = el('div', 'sheet-actions');
    const no = el('button', 'secondary', 'Cancel');
    no.type = 'button';
    no.addEventListener('click', () => box.remove());
    const go = (label: string, kind: 'meal' | 'doc') => {
      const b = el('button', 'primary', label);
      b.type = 'button';
      b.addEventListener('click', () => { box.remove(); void transmit(f, kind, small); });
      return b;
    };
    for (const k of kinds) row.append(go(k === 'meal' ? 'Read it as a meal' : isImage ? 'Read it as a document' : 'Send and read it', k));
    row.append(no);
    box.append(row);
    log.scrollTop = log.scrollHeight;
  }

  async function transmit(f: File, kind: 'meal' | 'doc', small: Packed | null) {
    const key = apiKey.get();
    if (!key && !DEMO) { toast('Add your Gemini key first.'); return; }
    busy = true;
    const mine = bubble('you', kind === 'meal' ? 'Photo of a meal' : f.name || 'Document');
    if (small) { const im = el('img', 'bubble-img'); im.src = small.dataUrl; im.alt = ''; mine.prepend(im); }
    const wait = typing(kind === 'meal' ? 'Estimating the meal' : 'Reading the document');
    try {
      if (kind === 'meal') {
        // The wait is shown in steps, so it reads as progress.
        const steps = ['Looking at the photo…', 'Separating ingredients…', 'Breaking down macros…', 'Adding it up…'];
        let n = 0;
        const lab = el('span', 'typing-label', steps[0]);
        wait.append(lab);
        const tick = setInterval(() => { n = Math.min(steps.length - 1, n + 1); lab.textContent = steps[n]; }, 1500);
        let est;
        try { est = DEMO && !key ? await demoEstimate(false, '') : await estimateFromPhoto(key, small!.base64, ''); } finally { clearInterval(tick); }
        wait.remove();
        history.push({ who: 'assistant', text: `Meal photo: ${est.name}, about ${Math.round(est.calories)} kcal.` });
        bubble('assistant', `${est.name}: about ${Math.round(est.calories)} kcal (${est.confidence} confidence). Change an amount if it is off, then save.`);
        const card = mealEditor(est);
        log.append(card);
        pop(card);
        log.scrollTop = log.scrollHeight;
      } else {
        let base64: string;
        let mime = f.type;
        if (f.type.startsWith('image/')) {
          base64 = (await photoToJpeg(f, 1280, 0.8)).base64;
          mime = 'image/jpeg';
        } else {
          const buf = new Uint8Array(await f.arrayBuffer());
          let bin = '';
          for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
          base64 = btoa(bin);
          mime = 'application/pdf';
        }
        const r = await readDocument(key, base64, mime);
        doc = { file: f, summary: r.reply };
        wait.remove();
        show(r.reply, r.actions, true);
      }
    } catch (e) {
      wait.classList.remove('typing');
      wait.textContent = errText(e);
    } finally {
      busy = false;
    }
  }

  cam.f.addEventListener('change', () => { const f = cam.f.files?.[0]; cam.f.value = ''; if (f) void offer(f, ['meal']); });
  gal.f.addEventListener('change', () => {
    const f = gal.f.files?.[0];
    gal.f.value = '';
    if (f) void offer(f, f.type.startsWith('image/') ? ['meal', 'doc'] : ['doc']);
  });

  const hints = el('div', 'chat-hints');
  const hint = (label: string, fill: string) => {
    const b = el('button', undefined, label);
    b.type = 'button';
    b.addEventListener('click', () => { input.value = fill; input.focus(); hints.remove(); });
    hints.append(b);
  };
  hint('Log a meal', 'I had ');
  hint('A medicine I take', 'I take ');
  hint('I took my dose', 'I took my ');
  hint('Note an injury', 'I hurt my ');

  bubble('assistant', 'Tell me what you ate, a medicine you take, a dose you took or an injury. Tap the camera to photograph a meal, or the file button for a prescription or report.');
  s.body.append(keyRow, log, hints, el('div', 'chat-bar', undefined, cam.b, gal.b, input, send), el('p', 'sub chat-note', FREE_TIER_NOTICE));
  s.open();
  if (start === 'meal') cam.f.click();
  else if (start === 'doc') gal.f.click();
  else if (question) void ask(question);
  else setTimeout(() => input.focus(), 350);
}

/** The floating button that opens the Add menu from anywhere. */
export function makeChatButton(onClick: () => void): HTMLButtonElement {
  const b = el('button', 'fab');
  b.type = 'button';
  b.hidden = true;
  b.setAttribute('aria-label', 'Add');
  b.append(svg('plus'), el('span', undefined, 'Add'));
  b.addEventListener('click', () => { haptics.tap(); onClick(); });
  document.body.append(b);
  return b;
}

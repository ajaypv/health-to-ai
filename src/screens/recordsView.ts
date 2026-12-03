/**
 * Medicines and supplements, health notes (injuries and conditions) and reminders: the screens for what you tell the app
 * about yourself. The same records can also be added from the chat. Educational tracking only: no advice, no interaction checks.
 */
import { registerAction } from '../core/actions';
import { haptics } from '../core/haptics';
import { askPermission, exactAllowed, openExactSettings, permissionState, prefs, remindersAvailable, savePrefs, syncReminders } from '../core/reminders';
import { requestRefresh, toast } from '../core/ui';
import { DAY, dateTime, el, time } from '../core/util';
import type { Medication, Note } from '../data/records';
import * as R from '../data/records';
import { REGION, REGIONS } from '../data/nutrients';
import type { RegionId } from '../data/nutrients';
import { cardHead, section } from '../ui/components';
import { icon } from '../ui/icons';
import { choice, field, makeSheet } from '../ui/sheet';

const fmtTime = (hhmm: string) => new Date(2000, 0, 1, ...(hhmm.split(':').map(Number) as [number, number])).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dateInput = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Doses taken out of doses due over the last 7 days, or null when nothing was due. */
function adherence(med: Medication): { taken: number; due: number } | null {
  const now = Date.now();
  let due = 0;
  let taken = 0;
  for (let i = 0; i < 7; i++) {
    const day = new Date(now - i * DAY);
    for (const d of R.dosesOn(day)) {
      if (d.med.id !== med.id || d.at > now) continue;
      due++;
      if (R.intakeFor(med.id, d.at)?.status === 'taken') taken++;
    }
  }
  return due ? { taken, due } : null;
}

async function afterMedChange() {
  if (R.activeMedications().some((m) => m.times.length) && remindersAvailable()) {
    if (await askPermission()) await syncReminders();
    else toast('Reminders are off because notifications are not allowed.');
  } else await syncReminders();
  requestRefresh();
}

// ---------- add or edit a medicine ----------
export function openMedEditor(med?: Partial<Medication> & { id?: string }) {
  const s = makeSheet(med?.id ? 'Edit' : 'Add medicine or supplement');
  let kind: Medication['kind'] = med?.kind ?? 'medicine';
  const name = el('input');
  name.type = 'text';
  name.maxLength = 80;
  name.value = med?.name ?? '';
  name.placeholder = 'For example: Vitamin D';
  const dose = el('input');
  dose.type = 'text';
  dose.maxLength = 60;
  dose.value = med?.dose ?? '';
  dose.placeholder = 'For example: 1000 IU, 1 tablet';
  const notes = el('input');
  notes.type = 'text';
  notes.maxLength = 160;
  notes.value = med?.notes ?? '';
  notes.placeholder = 'Optional: with food, from my doctor…';

  const times: string[] = [...(med?.times ?? [])];
  const timeBox = el('div', 'stack');
  const paintTimes = () => {
    timeBox.replaceChildren();
    times.forEach((t, i) => {
      const inp = el('input');
      inp.type = 'time';
      inp.value = t;
      inp.setAttribute('aria-label', `Reminder time ${i + 1}`);
      inp.addEventListener('change', () => { if (inp.value) times[i] = inp.value; });
      const rm = el('button', 'x');
      rm.type = 'button';
      rm.setAttribute('aria-label', 'Remove this time');
      rm.append(icon('close', 'x-ic'));
      rm.addEventListener('click', () => { times.splice(i, 1); paintTimes(); });
      timeBox.append(el('div', 'time-row', undefined, inp, rm));
    });
    if (times.length < 6) {
      const add = el('button', 'secondary', times.length ? 'Add another time' : 'Add a daily reminder time');
      add.type = 'button';
      add.addEventListener('click', () => { times.push(times.length ? '20:00' : '08:00'); paintTimes(); });
      timeBox.append(add);
    }
  };
  paintTimes();

  const save = el('button', 'primary', 'Save');
  save.type = 'button';
  save.addEventListener('click', () => {
    const n = name.value.trim();
    if (!n) { toast('Add a name first.'); name.focus(); return; }
    const clean = [...new Set(times.filter(Boolean))].sort();
    const base = { name: n, kind, dose: dose.value.trim(), times: clean, notes: notes.value.trim() || undefined };
    if (med?.id) R.updateMedication(med.id, base);
    else R.addMedication({ ...base, source: med?.source ?? 'manual', docId: med?.docId });
    haptics.tap();
    s.close();
    void afterMedChange();
  });

  s.body.append(
    choice<Medication['kind']>([['medicine', 'Medicine'], ['supplement', 'Supplement']], kind, (v) => { kind = v; }),
    field('Name', name), field('Dose', dose), field('Reminders', timeBox), field('Note', notes),
    el('p', 'sub', 'The app only keeps track of what you tell it. It does not give medical advice, and it never tells you to start, stop or change a medicine.'),
  );
  if (med?.id) {
    const row = el('div', 'sheet-actions');
    const stop = el('button', 'secondary', 'Mark as stopped');
    stop.type = 'button';
    stop.addEventListener('click', () => { R.updateMedication(med.id!, { endedAt: Date.now() }); s.close(); void afterMedChange(); });
    const del = el('button', 'secondary', 'Delete');
    del.type = 'button';
    del.addEventListener('click', () => { R.removeMedication(med.id!); s.close(); void afterMedChange(); });
    row.append(stop, del);
    s.body.append(save, row);
  } else s.body.append(save);
  s.open();
}

// ---------- add or edit an injury or condition ----------
export function openNoteEditor(note?: Partial<Note> & { id?: string }) {
  const s = makeSheet(note?.id ? 'Edit note' : 'Add an injury or condition');
  let kind: Note['kind'] = note?.kind ?? 'injury';
  const title = el('input');
  title.type = 'text';
  title.maxLength = 80;
  title.value = note?.title ?? '';
  title.placeholder = 'For example: Sprained left ankle';
  const region = el('select');
  region.append(new Option('Not a specific part', ''));
  for (const r of REGIONS) region.append(new Option(r.label, r.id));
  region.value = note?.region ?? '';
  const date = el('input');
  date.type = 'date';
  date.value = dateInput(note?.date ?? Date.now());
  const extra = el('input');
  extra.type = 'text';
  extra.maxLength = 200;
  extra.value = note?.notes ?? '';
  extra.placeholder = 'Optional details';

  const save = el('button', 'primary', 'Save');
  save.type = 'button';
  save.addEventListener('click', () => {
    const t = title.value.trim();
    if (!t) { toast('Add a short title first.'); title.focus(); return; }
    const base = { kind, title: t, region: (region.value || null) as RegionId | null, date: date.value ? new Date(`${date.value}T12:00`).getTime() : Date.now(), notes: extra.value.trim() || undefined };
    if (note?.id) R.updateNote(note.id, base);
    else R.addNote({ ...base, status: 'active', source: note?.source ?? 'manual', docId: note?.docId });
    haptics.tap();
    s.close();
    requestRefresh();
  });
  s.body.append(
    choice<Note['kind']>([['injury', 'Injury'], ['condition', 'Condition']], kind, (v) => { kind = v; }),
    field('Title', title), field('Body part', region), field('Since', date), field('Details', extra),
    el('p', 'sub', 'This marks the part on your body next to your activity. It is a note for you, not a diagnosis.'),
  );
  if (note?.id) {
    const row = el('div', 'sheet-actions');
    const done = el('button', 'secondary', note.status === 'resolved' ? 'Mark as active' : 'Mark as resolved');
    done.type = 'button';
    done.addEventListener('click', () => { R.updateNote(note.id!, { status: note.status === 'resolved' ? 'active' : 'resolved' }); s.close(); requestRefresh(); });
    const del = el('button', 'secondary', 'Delete');
    del.type = 'button';
    del.addEventListener('click', () => { R.removeNote(note.id!); s.close(); requestRefresh(); });
    row.append(done, del);
    s.body.append(save, row);
  } else s.body.append(save);
  s.open();
}

// ---------- the More tab ----------
function medRow(m: Medication): HTMLElement {
  const adh = adherence(m);
  const sub = [m.dose, m.times.length ? m.times.map(fmtTime).join(', ') : 'no reminder', adh ? `${adh.taken} of ${adh.due} doses this week` : ''].filter(Boolean).join(' · ');
  const row = el('li', 'ent', undefined, icon(m.kind === 'supplement' ? 'flower' : 'pulse'),
    el('div', 'grow', undefined, el('b', undefined, m.name), el('small', undefined, sub)));
  const edit = el('button', 'x');
  edit.type = 'button';
  edit.setAttribute('aria-label', `Edit ${m.name}`);
  edit.append(icon('more', 'x-ic'));
  edit.addEventListener('click', () => openMedEditor(m));
  row.append(edit);
  return row;
}

function noteRow(n: Note): HTMLElement {
  const region = n.region ? REGION[n.region].label : 'General';
  const row = el('li', 'ent', undefined, icon('shield'),
    el('div', 'grow', undefined, el('b', undefined, n.title), el('small', undefined, `${region} · since ${new Date(n.date).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}${n.status === 'resolved' ? ' · resolved' : ''}`)));
  const edit = el('button', 'x');
  edit.type = 'button';
  edit.setAttribute('aria-label', `Edit ${n.title}`);
  edit.append(icon('more', 'x-ic'));
  edit.addEventListener('click', () => openNoteEditor(n));
  row.append(edit);
  return row;
}

function remindersCard(): HTMLElement {
  const card = el('div', 'card wide');
  card.append(cardHead(icon('timer'), 'Reminders'));
  if (!remindersAvailable()) {
    card.append(el('p', 'sub', 'Reminders work in the Android app. In a browser they are not available.'));
    return card;
  }
  const p = prefs();
  const toggle = (label: string, sub: string, on: boolean, set: (v: boolean) => void) => {
    const sw = el('input');
    sw.type = 'checkbox';
    sw.className = 'switch';
    sw.checked = on;
    sw.setAttribute('aria-label', label);
    sw.addEventListener('change', async () => {
      haptics.tap();
      if (sw.checked && !(await askPermission())) { sw.checked = false; toast('Allow notifications for this app in Android settings first.'); return; }
      set(sw.checked);
      savePrefs(p);
      await syncReminders();
      requestRefresh();
    });
    return el('li', undefined, undefined, el('div', 'grow', undefined, el('b', undefined, label), el('small', undefined, sub)), sw);
  };
  const ul = el('ul', 'list');
  ul.append(
    toggle('Medicine and supplement doses', 'A notification at each time you set, with Taken, Snooze and Skip', p.meds, (v) => { p.meds = v; }),
    toggle('Meal and snack nudges', 'Up to three a day, skipped when you already logged a meal', p.meals, (v) => { p.meals = v; }),
  );
  card.append(ul);
  if (p.meals) {
    const times = el('div', 'time-grid');
    for (const s of p.slots) {
      const inp = el('input');
      inp.type = 'time';
      inp.value = s.time;
      inp.setAttribute('aria-label', `${s.label} reminder time`);
      inp.addEventListener('change', () => { if (inp.value) { s.time = inp.value; savePrefs(p); void syncReminders(); } });
      const on = el('input');
      on.type = 'checkbox';
      on.checked = s.on;
      on.setAttribute('aria-label', `${s.label} reminder on`);
      on.addEventListener('change', () => { s.on = on.checked; savePrefs(p); void syncReminders(); });
      times.append(el('label', 'time-cell', undefined, on, el('span', undefined, s.label), inp));
    }
    card.append(times);
  }
  const status = el('p', 'sub');
  card.append(status);
  void Promise.all([permissionState(), exactAllowed()]).then(([perm, exact]) => {
    if (perm === 'denied') status.textContent = 'Notifications are blocked for this app. Turn them on in Android settings to get reminders.';
    else if (!exact && (p.meds || p.meals)) {
      status.append('Android may deliver reminders a few minutes late. ');
      const b = el('button', 'link-btn', 'Allow exact alarms');
      b.type = 'button';
      b.addEventListener('click', () => { void openExactSettings(); });
      status.append(b);
    }
  });
  return card;
}

export function recordsNode(): HTMLElement {
  const card = el('div', 'card wide');
  card.append(cardHead(icon('pulse'), 'Medicines and supplements'));
  const meds = R.medications().filter((m) => !m.endedAt);
  if (meds.length) card.append(el('ul', 'list', undefined, ...meds.map(medRow)));
  else card.append(el('p', 'sub', 'Nothing added yet. Add what you take to track doses and get reminders.'));
  const add = el('button', 'primary', 'Add medicine or supplement');
  add.type = 'button';
  add.style.marginTop = '12px';
  add.addEventListener('click', () => { haptics.tap(); openMedEditor(); });
  card.append(add);
  const stopped = R.medications().filter((m) => m.endedAt);
  if (stopped.length) card.append(el('details', 'more', undefined, el('summary', undefined, `Stopped (${stopped.length})`), el('ul', 'list', undefined, ...stopped.map(medRow))));

  const notesCard = el('div', 'card wide');
  notesCard.append(cardHead(icon('shield'), 'Injuries and conditions'));
  const ns = R.healthNotes();
  if (ns.length) notesCard.append(el('ul', 'list', undefined, ...ns.map(noteRow)));
  else notesCard.append(el('p', 'sub', 'Nothing noted. Notes mark the affected part on your body.'));
  const addNote = el('button', 'secondary', 'Add injury or condition');
  addNote.type = 'button';
  addNote.style.marginTop = '12px';
  addNote.addEventListener('click', () => { haptics.tap(); openNoteEditor(); });
  notesCard.append(addNote);

  const wipe = el('button', 'secondary', 'Delete all medicines, notes and documents');
  wipe.type = 'button';
  wipe.addEventListener('click', () => {
    if (!R.medications().length && !R.healthNotes().length && !R.documents().length) { toast('Nothing to delete.'); return; }
    if (!window.confirm('Delete every medicine, dose record, note and saved document on this phone? This cannot be undone.')) return;
    R.removeAllHealthRecords();
    void syncReminders();
    requestRefresh();
    toast('Deleted.');
  });

  return section('records', 'Medicines and notes', card, notesCard, remindersCard(), wipe);
}

// ---------- Home: the next dose ----------
export function doseStrip(): HTMLElement | null {
  if (!R.activeMedications().length) return null;
  const now = Date.now();
  const today = R.dosesOn(new Date(now));
  const answered = today.filter((d) => R.intakeFor(d.med.id, d.at)).length;
  const next = R.nextDose(now);
  const card = el('div', 'card wide dose-strip');
  card.append(cardHead(icon('pulse'), 'Medicines'));
  if (!next) {
    card.append(el('span', 'value', today.length ? 'All done for today' : 'No doses today'), el('p', 'sub', today.length ? `${answered} of ${today.length} doses recorded` : 'Add a reminder time to a medicine to see doses here.'));
    return card;
  }
  const overdue = next.at < now - 5 * 60_000;
  card.append(
    el('span', 'value', next.med.name, el('small', undefined, next.med.dose)),
    el('p', 'sub', `${overdue ? 'Was due' : 'Next'} at ${time(new Date(next.at).toISOString())}${next.at - now > DAY / 2 ? ` (${dateTime(new Date(next.at).toISOString())})` : ''}${today.length ? ` · ${answered} of ${today.length} today` : ''}`),
  );
  const row = el('div', 'sheet-actions');
  const taken = el('button', 'primary', 'Taken');
  taken.type = 'button';
  taken.addEventListener('click', () => { haptics.tap(); R.logIntake(next.med.id, next.at, 'taken'); requestRefresh(); });
  const skip = el('button', 'secondary', 'Skip');
  skip.type = 'button';
  skip.addEventListener('click', () => { haptics.tap(); R.logIntake(next.med.id, next.at, 'skipped'); requestRefresh(); });
  row.append(taken, skip);
  row.style.marginTop = '10px';
  card.append(row);
  return card;
}

export function initRecords() {
  registerAction('add-medicine', () => openMedEditor());
  registerAction('add-note', () => openNoteEditor());
}

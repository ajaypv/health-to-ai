/**
 * Things the user tells the app about themselves: medicines and supplements, doses taken, injuries and conditions, and the
 * documents they came from. Kept on this phone only.
 *
 * Small records live in localStorage as JSON, like the food log. Documents (photos and PDFs) are files, so they go in
 * IndexedDB. Neither is encrypted by the app (the phone's own storage protection applies); that is a known gap in the plan.
 */
import type { RegionId } from './nutrients';

export type Source = 'manual' | 'chat' | 'document';

export interface Medication {
  id: string;
  name: string;
  kind: 'medicine' | 'supplement';
  /** As the user or the document wrote it, for example "500 mg". */
  dose: string;
  /** Times of day, "HH:MM". Empty means no reminder. */
  times: string[];
  addedAt: number;
  endedAt?: number;
  notes?: string;
  source: Source;
  docId?: string;
}

export interface Intake {
  id: string;
  medId: string;
  /** The scheduled moment, in ms. */
  at: number;
  status: 'taken' | 'skipped';
  loggedAt: number;
}

export interface Note {
  id: string;
  kind: 'injury' | 'condition';
  region: RegionId | null;
  title: string;
  /** When it started, in ms. */
  date: number;
  status: 'active' | 'resolved';
  notes?: string;
  source: Source;
  docId?: string;
}

export interface Doc {
  id: string;
  name: string;
  mime: string;
  addedAt: number;
  /** One or two sentences, written by the AI and checked by the user. */
  summary: string;
}

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function load<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}
function save(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage full or blocked */ }
}

const K = { meds: 'h2ai.meds.v1', intakes: 'h2ai.intakes.v1', notes: 'h2ai.notes.v1', docs: 'h2ai.docs.v1' };
let meds = load<Medication>(K.meds);
let intakes = load<Intake>(K.intakes);
let notes = load<Note>(K.notes);
let docs = load<Doc>(K.docs);

export const medications = () => meds;
export const activeMedications = () => meds.filter((m) => !m.endedAt);
export const intakeLog = () => intakes;
export const healthNotes = () => notes;
export const activeNotes = () => notes.filter((n) => n.status === 'active');
export const documents = () => docs;

export function addMedication(m: Omit<Medication, 'id' | 'addedAt'>): Medication {
  const med = { ...m, id: uid(), addedAt: Date.now() };
  meds = [...meds, med];
  save(K.meds, meds);
  return med;
}
export function updateMedication(id: string, patch: Partial<Medication>) {
  meds = meds.map((m) => (m.id === id ? { ...m, ...patch } : m));
  save(K.meds, meds);
}
export function removeMedication(id: string) {
  meds = meds.filter((m) => m.id !== id);
  intakes = intakes.filter((i) => i.medId !== id);
  save(K.meds, meds);
  save(K.intakes, intakes);
}

/** Record a dose as taken or skipped. Recording the same scheduled dose again replaces the earlier answer. */
export function logIntake(medId: string, at: number, status: Intake['status']) {
  intakes = [...intakes.filter((i) => !(i.medId === medId && i.at === at)), { id: uid(), medId, at, status, loggedAt: Date.now() }];
  save(K.intakes, intakes);
}
export const intakeFor = (medId: string, at: number) => intakes.find((i) => i.medId === medId && i.at === at);

export function addNote(n: Omit<Note, 'id'>): Note {
  const note = { ...n, id: uid() };
  notes = [...notes, note];
  save(K.notes, notes);
  return note;
}
export function updateNote(id: string, patch: Partial<Note>) {
  notes = notes.map((n) => (n.id === id ? { ...n, ...patch } : n));
  save(K.notes, notes);
}
export function removeNote(id: string) {
  notes = notes.filter((n) => n.id !== id);
  save(K.notes, notes);
}

// ---------- documents (files in IndexedDB, details in localStorage) ----------
const DB = 'h2ai-docs';
const open = () =>
  new Promise<IDBDatabase>((ok, bad) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => bad(r.error);
  });

export async function addDocument(file: File, summary: string): Promise<Doc> {
  const doc: Doc = { id: uid(), name: file.name || 'Document', mime: file.type, addedAt: Date.now(), summary };
  try {
    const db = await open();
    await new Promise<void>((ok, bad) => {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').put(file, doc.id);
      tx.oncomplete = () => ok();
      tx.onerror = () => bad(tx.error);
    });
  } catch { /* the details are still kept; the original just is not */ }
  docs = [...docs, doc];
  save(K.docs, docs);
  return doc;
}

export async function documentFile(id: string): Promise<Blob | null> {
  try {
    const db = await open();
    return await new Promise((ok) => {
      const r = db.transaction('files').objectStore('files').get(id);
      r.onsuccess = () => ok((r.result as Blob) ?? null);
      r.onerror = () => ok(null);
    });
  } catch {
    return null;
  }
}

// ---------- schedule helpers ----------
const at = (day: Date, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h || 0, m || 0).getTime();
};

/** Every scheduled dose of every active medicine on the given day, in time order. */
export function dosesOn(day: Date) {
  const out: { med: Medication; at: number }[] = [];
  for (const med of activeMedications()) {
    if (new Date(med.addedAt) > new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) continue;
    for (const t of med.times) out.push({ med, at: at(day, t) });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** The next dose not yet answered, from the start of today, or null. Past unanswered doses come first (overdue). */
export function nextDose(now = Date.now()) {
  const today = new Date(now);
  const tomorrow = new Date(now + 24 * 3_600_000);
  const list = [...dosesOn(today), ...dosesOn(tomorrow)];
  return list.find((d) => !intakeFor(d.med.id, d.at) && d.at > now - 6 * 3_600_000) ?? null;
}

export function removeAllHealthRecords() {
  meds = [];
  intakes = [];
  notes = [];
  docs = [];
  for (const k of Object.values(K)) { try { localStorage.removeItem(k); } catch { /* blocked */ } }
  void open().then((db) => { db.transaction('files', 'readwrite').objectStore('files').clear(); }).catch(() => { /* none */ });
}

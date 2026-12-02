import { Clipboard } from '@capacitor/clipboard';
import { Share } from '@capacitor/share';
import { haptics } from '../core/haptics';
import { app } from '../core/store';
import { toast } from '../core/ui';
import { $, DEMO, NATIVE, dayKey, errText } from '../core/util';
import type { AppData } from '../data/health';
import { insightsExport } from '../data/insights';
import { approxTokens, buildExport } from '../data/export';
import type { ExportFormat } from '../data/export';
import type { ExportData } from '../data/types';
import { foodExport } from '../screens/foodView';
import { placesExport } from '../screens/placesView';

export function makeExport(d: AppData): ExportData {
  const s = d.stress;
  const today = dayKey(d.now);
  const stress = s && {
    note: 'Estimated by the app from heart rate compared with resting heart rate, in hours when awake and still. Not a device stress score and not a medical measure.',
    baselineBpm: s.baseline,
    levels: '0-29 relaxed, 30-54 normal, 55-74 raised, 75-100 high',
    now: s.now ?? undefined,
    todayAverage: s.today ?? undefined,
    byDay: s.days.map((x) => ({ date: x.date, score: x.score })),
    byHourToday: s.hours.filter((h) => h.score !== null && dayKey(h.start) === today).map((h) => ({ hour: new Date(h.start).getHours(), score: h.score as number })),
  };
  const o = d.spo2;
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const spo2 = o && {
    latest: { percent: o.latest.value, at: o.latest.at },
    average: r1(o.avg),
    lowest: { percent: o.lowest.value, at: o.lowest.at },
    asleep: o.sleep ? { from: o.sleep.start, to: o.sleep.end, lowest: o.sleep.min.value, average: r1(o.sleep.avg), readings: o.sleep.readings } : undefined,
    byDay: o.days.map((x) => ({ date: x.date, lowest: x.min, average: r1(x.avg) })),
    byHourToday: o.hours.flatMap((v, hour) => (v === null ? [] : [{ hour, lowest: v }])),
  };
  return { source: 'Android Health Connect', generatedAt: d.now.toISOString(), rangeDays: d.days, metrics: d.results, sleep: d.sleep, workouts: d.workouts, places: placesExport(), food: foodExport(), stress: stress ?? undefined, spo2: spo2 ?? undefined, insights: d.insights ? insightsExport(d.insights, d.workouts) : undefined };
}

const sheet = $<HTMLDialogElement>('sheet');
const preview = $<HTMLTextAreaElement>('preview');
const copyBtn = $<HTMLButtonElement>('copyNow');
const shareBtn = $<HTMLButtonElement>('shareNow');
const askBox = $<HTMLInputElement>('withAsk');
const placesBox = $<HTMLInputElement>('withPlaces');
let format: ExportFormat = 'text';

function fillPreview() {
  const data = app.exportData;
  if (!data) return;
  preview.value = buildExport(data, format, { ask: askBox.checked, places: placesBox.checked && !!data.places });
  const wordCount = preview.value.split(/\s+/).filter(Boolean).length;
  $('previewMeta').textContent = `About ${approxTokens(preview.value).toLocaleString()} tokens, ${wordCount.toLocaleString()} words. You can edit the text before copying.`;
  for (const b of $('fmt').querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.fmt === format));
}

export function openCopySheet() {
  const data = app.exportData;
  if (!data) return;
  $('sheetRange').textContent = data.rangeDays === 1 ? 'today' : `the last ${data.rangeDays} days`;
  copyBtn.textContent = 'Copy';
  data.places = placesExport();
  data.food = foodExport();
  $('placesRow').hidden = !data.places;
  fillPreview();
  sheet.showModal();
  preview.scrollTop = 0;
}

async function copyNow() {
  let ok = false;
  try {
    // The native clipboard is the most reliable inside the Android WebView; browsers use the web API.
    if (NATIVE) await Clipboard.write({ string: preview.value });
    else await navigator.clipboard.writeText(preview.value);
    ok = true;
  } catch {
    preview.focus();
    preview.select();
    try { ok = document.execCommand('copy'); } catch { /* fall through */ }
  }
  if (ok) {
    copyBtn.textContent = 'Copied ✓';
    haptics.success();
    toast('Copied. Paste it into your AI app.');
  } else {
    toast('Could not copy. Press and hold the text, then choose Copy.');
  }
}

async function shareNow() {
  try {
    await Share.share({ title: 'My health data', text: preview.value, dialogTitle: 'Send to an AI app' });
  } catch (e) {
    // Closing the share sheet counts as a cancel, not an error.
    if (!/cancel/i.test(errText(e))) toast(`Could not share: ${errText(e)}`);
  }
}

$('sheetClose').addEventListener('click', () => sheet.close());
sheet.addEventListener('click', (ev) => { if (ev.target === sheet) sheet.close(); });
askBox.addEventListener('change', fillPreview);
placesBox.addEventListener('change', fillPreview);
$('fmt').addEventListener('click', (ev) => {
  const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-fmt]');
  if (!btn) return;
  format = btn.dataset.fmt as ExportFormat;
  copyBtn.textContent = 'Copy';
  haptics.select();
  fillPreview();
});
copyBtn.addEventListener('click', () => { void copyNow(); });
shareBtn.addEventListener('click', () => { void shareNow(); });
if (!DEMO) void Share.canShare().then((r) => { shareBtn.hidden = !r.value; }).catch(() => { /* no share sheet here */ });

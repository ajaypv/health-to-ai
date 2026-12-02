import { Clipboard } from '@capacitor/clipboard';
import { Share } from '@capacitor/share';
import { haptics } from '../core/haptics';
import { app } from '../core/store';
import { toast } from '../core/ui';
import { $, DEMO, NATIVE, errText } from '../core/util';
import type { AppData } from '../data/health';
import { approxTokens, buildExport } from '../data/export';
import type { ExportFormat } from '../data/export';
import type { ExportData } from '../data/types';
import { foodExport } from '../screens/foodView';
import { placesExport } from '../screens/placesView';

export function makeExport(d: AppData): ExportData {
  return { source: 'Android Health Connect', generatedAt: d.now.toISOString(), rangeDays: d.days, metrics: d.results, sleep: d.sleep, workouts: d.workouts, places: placesExport(), food: foodExport() };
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

/** A bottom sheet built in code, in the same style as the sheets in index.html. */
import { haptics } from '../core/haptics';
import { el } from '../core/util';
import { svg } from './icons';

export interface Sheet {
  dlg: HTMLDialogElement;
  body: HTMLElement;
  title: HTMLElement;
  open(): void;
  close(): void;
}

export function makeSheet(title: string): Sheet {
  const dlg = el('dialog', 'sheet');
  const body = el('div', 'sheet-body');
  const h = el('h2', undefined, title);
  const x = el('button', 'icon-btn');
  x.type = 'button';
  x.setAttribute('aria-label', 'Close');
  x.append(svg('close'));
  x.addEventListener('click', () => { haptics.tap(); dlg.close(); });
  body.append(el('div', 'sheet-head', undefined, h, x));
  dlg.append(body);
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); });
  // Nothing reads from a closed sheet: drop it so the page does not collect them.
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  return { dlg, body, title: h, open: () => dlg.showModal(), close: () => dlg.close() };
}

export function field(label: string, input: HTMLElement) {
  const l = el('label', 'fld', label);
  l.append(input);
  return l;
}

/** A group of toggle buttons that act as one choice. */
export function choice<T extends string>(options: [T, string][], value: T, onChange: (v: T) => void) {
  const seg = el('div', 'seg');
  seg.setAttribute('role', 'group');
  for (const [v, label] of options) {
    const b = el('button', undefined, label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(v === value));
    b.addEventListener('click', () => {
      for (const o of seg.querySelectorAll('button')) o.setAttribute('aria-pressed', String(o === b));
      onChange(v);
    });
    seg.append(b);
  }
  return seg;
}

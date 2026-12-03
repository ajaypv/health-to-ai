const W = 300;
const H = 56;

/** A small line chart (gaps allowed). Colour comes from the CSS variable `--c` of the element it sits in. */
export function spark(values: (number | null)[], label: string, band?: { lo: number; hi: number } | null): SVGSVGElement {
  const have = values.filter((v): v is number => v !== null);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'spark');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  if (!have.length) return svg;

  let lo = Math.min(...have, ...(band ? [band.lo] : []));
  let hi = Math.max(...have, ...(band ? [band.hi] : []));
  if (hi - lo < 1e-6) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.15;
  lo -= pad; hi += pad;
  const x = (i: number) => 6 + (i / Math.max(1, values.length - 1)) * (W - 12);
  const y = (v: number) => H - 6 - ((v - lo) / (hi - lo)) * (H - 12);

  if (band) {
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', '0');
    rect.setAttribute('width', String(W));
    rect.setAttribute('y', y(band.hi).toFixed(1));
    rect.setAttribute('height', Math.max(2, y(band.lo) - y(band.hi)).toFixed(1));
    rect.setAttribute('rx', '6');
    rect.setAttribute('class', 'spark-band');
    svg.append(rect);
  }

  let d = '';
  let pen = false;
  values.forEach((v, i) => {
    if (v === null) { pen = false; return; }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
    pen = true;
  });
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  line.setAttribute('d', d);
  line.setAttribute('class', 'spark-line');
  svg.append(line);

  // Points on their own (no neighbours to join to) would vanish, so every reading gets a dot when there are few.
  values.forEach((v, i) => {
    if (v === null) return;
    const lonely = values[i - 1] == null && values[i + 1] == null;
    const last = i === values.length - 1 || values.slice(i + 1).every((n) => n === null);
    if (!lonely && !last && have.length > 12) return;
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('cx', x(i).toFixed(1));
    dot.setAttribute('cy', y(v).toFixed(1));
    dot.setAttribute('r', last ? '4' : '3');
    dot.setAttribute('class', last ? 'spark-dot last' : 'spark-dot');
    svg.append(dot);
  });
  return svg;
}

/**
 * Charts, drawn by Chart.js (canvas, touch tooltips, built-in animation). Loaded the first time a chart is shown, with only the
 * parts a bar chart needs, so it stays out of the first screen. Colours come from the app's CSS variables, so light and dark
 * both work.
 */
import type { Chart as ChartType } from 'chart.js';
import { el, prefersReducedMotion } from '../core/util';

let lib: Promise<typeof import('./chartjs')> | null = null;
const load = () => (lib ??= import('./chartjs'));

const live = new Map<string, ChartType>();

const css = (name: string, host: Element) => getComputedStyle(host).getPropertyValue(name).trim();
/** A hex colour with some transparency, which every canvas understands. */
const withAlpha = (c: string, a: number) => {
  const m = /^#([0-9a-f]{6})$/i.exec(c);
  return m ? `rgba(${parseInt(m[1].slice(0, 2), 16)}, ${parseInt(m[1].slice(2, 4), 16)}, ${parseInt(m[1].slice(4), 16)}, ${a})` : c;
};

export interface BarOptions {
  /** Charts with the same key replace each other, so a re-render does not leak the old one. */
  key: string;
  labels: string[];
  values: (number | null)[];
  /** Tooltip heading and body for a bar. */
  title: (i: number) => string;
  body: (i: number, v: number) => string;
  /** Draws a dashed line at this value, and colours bars on or above it fully. */
  goal?: number;
  /** Highlight one bar (the peak hour, or today). */
  mark?: number;
  /** Which labels to show on the bottom axis (all of them when omitted). */
  showLabel?: (i: number) => boolean;
  height?: number;
}

/** A canvas in a box. The chart is drawn once the box is on the page. */
export function barChart(o: BarOptions): HTMLElement {
  const box = el('div', 'chart-box');
  box.style.height = `${o.height ?? 180}px`;
  const canvas = el('canvas');
  const total = o.values.filter((v): v is number => v !== null).reduce((a, b) => a + b, 0);
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Bar chart, ${o.labels.length} bars, ${Math.round(total).toLocaleString()} in total. The numbers are listed below the chart.`);
  box.append(canvas);

  requestAnimationFrame(() => void load().then(({ Chart }) => {
    if (!canvas.isConnected) return;
    live.get(o.key)?.destroy();
    const accent = css('--c', box) || css('--activity', box) || '#ea6a10';
    const muted = css('--muted', box) || '#888';
    const line = css('--line', box) || '#ddd';
    const surface = css('--surface', box) || '#fff';
    const text = css('--text', box) || '#111';
    const soft = withAlpha(accent, 0.38);
    const bg = o.values.map((v, i) => (i === o.mark ? accent : o.goal !== undefined ? (v !== null && v >= o.goal ? accent : soft) : soft));
    const chart = new Chart(canvas, {
      type: 'bar',
      data: { labels: o.labels, datasets: [{ data: o.values, backgroundColor: bg, borderRadius: 6, borderSkipped: false, maxBarThickness: 28, categoryPercentage: 0.82, barPercentage: 0.9 }] },
      options: {
        maintainAspectRatio: false,
        responsive: true,
        animation: prefersReducedMotion() ? false : { duration: 700, easing: 'easeOutQuart' },
        layout: { padding: { top: 16 } },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: muted, font: { size: 10, weight: 600 }, maxRotation: 0, autoSkip: false, callback: (_v, i) => (o.showLabel ? (o.showLabel(i) ? o.labels[i] : '') : o.labels[i]) } },
          y: { beginAtZero: true, grid: { color: line }, border: { display: false }, ticks: { color: muted, font: { size: 10 }, maxTicksLimit: 4, callback: (v) => (Number(v) >= 1000 ? `${Number(v) / 1000}k` : String(v)) } },
        },
        plugins: {
          legend: { display: false },
          tooltip: { backgroundColor: surface, titleColor: text, bodyColor: muted, borderColor: line, borderWidth: 1, padding: 10, cornerRadius: 10, displayColors: false, callbacks: { title: (items) => o.title(items[0].dataIndex), label: (item) => o.body(item.dataIndex, Number(item.raw ?? 0)) } },
        },
      },
      plugins: o.goal === undefined ? [] : [{
        id: 'goal',
        afterDatasetsDraw(c) {
          const y = c.scales.y.getPixelForValue(o.goal!);
          const { left, right, top, bottom } = c.chartArea;
          if (y < top || y > bottom) return;
          const g = c.ctx;
          g.save();
          g.strokeStyle = text;
          g.globalAlpha = 0.45;
          g.setLineDash([5, 5]);
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(left, y);
          g.lineTo(right, y);
          g.stroke();
          g.setLineDash([]);
          g.globalAlpha = 0.8;
          g.fillStyle = text;
          g.font = '600 10px sans-serif';
          g.textAlign = 'right';
          g.fillText(`Goal ${o.goal!.toLocaleString()}`, right, y - 4);
          g.restore();
        },
      }],
    });
    live.set(o.key, chart);
  }).catch(() => { box.replaceChildren(el('p', 'sub', 'The chart could not be drawn.')); }));
  return box;
}

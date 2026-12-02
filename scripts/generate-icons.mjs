// Draws the Health to AI mark (a heart with a pulse line) and writes every Android launcher icon from it.
// Run: node scripts/generate-icons.mjs
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const res = new URL('../android/app/src/main/res/', import.meta.url);
const out = (p) => new URL(p, res);
const BG = '#173F35';
const CREAM = '#F4F1E8';

const HEART = 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z';
const PULSE = 'M4.6 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h4.4';

/** The mark on a `size` square canvas, scaled so the heart is `span` wide. */
function mark({ size, span, fill, line, mask }) {
  const k = span / 24;
  const off = (size - 24 * k) / 2;
  const g = `transform="translate(${off} ${off + k * 0.4}) scale(${k})"`;
  if (mask) {
    return `<defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${size}" height="${size}">
      <g ${g}><path d="${HEART}" fill="#fff"/><path d="${PULSE}" fill="none" stroke="#000" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></g>
    </mask></defs><rect width="${size}" height="${size}" fill="${fill}" mask="url(#m)"/>`;
  }
  return `<g ${g}><path d="${HEART}" fill="${fill}"/><path d="${PULSE}" fill="none" stroke="${line}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

const svg = (size, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${body}</svg>`;
const png = (s, size) => new Resvg(s, { fitTo: { mode: 'width', value: size } }).render().asPng();

const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

// Adaptive layers are 108dp with a 66dp safe circle; the heart sits well inside it.
const fg = svg(108, mark({ size: 108, span: 46, fill: CREAM, line: BG }));
const mono = svg(108, mark({ size: 108, span: 46, fill: '#000', mask: true }));
// Legacy icons (48dp): a rounded square, or a circle for the round one.
const legacy = (round) => svg(48, `<rect width="48" height="48" rx="${round ? 24 : 11}" fill="${BG}"/>${mark({ size: 48, span: 28, fill: CREAM, line: BG })}`);

for (const [d, k] of Object.entries(DENS)) {
  const dir = `mipmap-${d}/`;
  await mkdir(out(dir), { recursive: true });
  await writeFile(out(`${dir}ic_launcher_foreground.png`), png(fg, Math.round(108 * k)));
  await writeFile(out(`${dir}ic_launcher_monochrome.png`), png(mono, Math.round(108 * k)));
  await writeFile(out(`${dir}ic_launcher.png`), png(legacy(false), Math.round(48 * k)));
  await writeFile(out(`${dir}ic_launcher_round.png`), png(legacy(true), Math.round(48 * k)));
}

// The Android 12 splash icon: 240dp canvas, drawn on a green circle by the system. The heart stays inside the
// 160dp circle the system guarantees not to crop. The web launch overlay draws the same picture.
await mkdir(out('drawable-nodpi/'), { recursive: true });
await writeFile(out('drawable-nodpi/splash_icon.png'), png(svg(240, mark({ size: 240, span: 100, fill: CREAM, line: BG })), 960));
for (const dir of ['drawable', 'drawable-land-hdpi', 'drawable-land-mdpi', 'drawable-land-xhdpi', 'drawable-land-xxhdpi', 'drawable-land-xxxhdpi', 'drawable-port-hdpi', 'drawable-port-mdpi', 'drawable-port-xhdpi', 'drawable-port-xxhdpi', 'drawable-port-xxxhdpi']) {
  await rm(out(dir + '/splash.png'), { force: true }); // the template's old splash pictures, no longer used
}

const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>
</adaptive-icon>
`;
await writeFile(out('mipmap-anydpi-v26/ic_launcher.xml'), adaptive);
await writeFile(out('mipmap-anydpi-v26/ic_launcher_round.xml'), adaptive);
await writeFile(out('values/ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${BG}</color>
</resources>
`);
// The template's vector layers are replaced by the mipmaps above.
await rm(out('drawable-v24/ic_launcher_foreground.xml'), { force: true });
await rm(out('drawable/ic_launcher_background.xml'), { force: true });

// A preview of the mark, kept in the repo for the README.
await mkdir(new URL('../docs/', import.meta.url), { recursive: true });
await writeFile(new URL('../docs/icon.png', import.meta.url), png(svg(512, `<rect width="512" height="512" rx="112" fill="${BG}"/>${mark({ size: 512, span: 300, fill: CREAM, line: BG })}`), 512));
console.log('Icons written to', fileURLToPath(res));

/**
 * Builds the phone-sized body model from human-atlas data (BodyParts3D, CC BY 4.0).
 *
 *   node scripts/build-body-model.mjs <folder with atlas.json and body-N.bin.gz> <output folder>
 *
 * It groups the 2,234 anatomy parts into about 14 body regions, drops what the app does not need
 * (arteries and veins except the big ones, ligaments, reproductive parts), simplifies each part further,
 * merges each region into ONE mesh (so the phone draws about 14 meshes, not thousands) and writes
 * body.bin + body.json. Only run when the model needs rebuilding; the output is committed.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';

const [srcDir, outDir] = process.argv.slice(2);
if (!srcDir || !outDir) {
  console.error('usage: node scripts/build-body-model.mjs <src folder> <out folder>');
  process.exit(1);
}

const atlas = JSON.parse(readFileSync(join(srcDir, 'atlas.json'), 'utf8'));

// ---------- which part belongs to which region ----------
const BRAIN_VENTRICLE = /third ventricle|fourth ventricle|lateral ventricle|interventricular foramen/i;
const REGION_RULES = [
  ['skin', (p) => p.name === 'Skin' || (p.system === 'integumentary' && /^lip$/i.test(p.name))],
  ['hair', (p) => p.system === 'integumentary' && /hair|eyebrow/i.test(p.name) && !/pubic/i.test(p.name)],
  ['eyes', (p) => (p.system === 'sensory' && /eyeball|chamber|choroid|corona|cornea|iris|lens|retina|sclera|vitreous/i.test(p.name) && !/plexus/i.test(p.name)) || /optic (nerve|chiasm|tract)/i.test(p.name)],
  ['brain', (p) => (p.system === 'nervous' && !/nerve|ganglion|canal|ethmoidal/i.test(p.name)) || BRAIN_VENTRICLE.test(p.name) || /choroid plexus/i.test(p.name)],
  ['nerves', (p) => p.system === 'nervous' && /nerve|ganglion|canal/i.test(p.name)],
  ['heart', (p) => p.system === 'cardiac' && !BRAIN_VENTRICLE.test(p.name)],
  ['lungs', (p) => p.system === 'respiratory' && /bronch|trachea|epiglottis|lung/i.test(p.name)],
  ['liver', (p) => p.system === 'digestive' && /liver|hepatic|biliary|gallbladder|cystic|bile|pancrea/i.test(p.name)],
  ['gut', (p) => p.system === 'digestive' && !/mesentery|mesocolon|mesoappendix|taenia/i.test(p.name)],
  ['kidneys', (p) => p.system === 'urinary'],
  ['glands', (p) => p.system === 'endocrine' || p.system === 'lymphatic'],
  ['bones', (p) => p.system === 'skeletal' && !/iliotibial/i.test(p.name)],
  ['muscles', (p) => p.system === 'muscular'],
  // Only the large vessels: small ones add weight but no meaning at this size.
  ['blood', (p) => (p.system === 'arterial' || p.system === 'venous') && diag(p) > 0.14],
];

// How much of each region's triangles to keep (tunable). 1 = keep all.
const KEEP = { skin: 0.45, hair: 0.3, eyes: 0.15, brain: 0.22, nerves: 1, heart: 0.6, lungs: 0.4, liver: 0.6, gut: 0.5, kidneys: 1, glands: 1, bones: 0.2, muscles: 0.1, blood: 0.15 };

function diag(p) {
  const [a, b] = p.bounds;
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

const regionOf = (p) => REGION_RULES.find(([, test]) => test(p))?.[0] ?? null;

// ---------- read the chunks ----------
const chunks = atlas.chunks.map((_, i) => {
  const b = gunzipSync(readFileSync(join(srcDir, `body-${i}.bin.gz`)));
  return new DataView(b.buffer, b.byteOffset, b.byteLength);
});

function readPart(p) {
  const dv = chunks[p.chunk];
  const pos = new Float32Array(p.vertexCount * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = dv.getFloat32(p.positions + i * 4, true);
  const idx = new Uint32Array(p.indexCount);
  for (let i = 0; i < idx.length; i++) idx[i] = dv.getUint32(p.indices + i * 4, true);
  return { pos, idx };
}

await MeshoptSimplifier.ready;

/**
 * Simplify one part. The source repeats a vertex wherever the normal changes, and the simplifier treats
 * those repeats as edges it must keep, so it barely reduces anything. So: weld vertices that sit at the
 * same position, simplify, drop unused vertices, then recompute smooth normals from the result.
 */
function simplifyPart({ pos, idx }, keep) {
  const weldOf = new Map();
  const canon = new Uint32Array(pos.length / 3);
  const wPos = [];
  for (let v = 0; v < canon.length; v++) {
    const key = `${pos[v * 3]},${pos[v * 3 + 1]},${pos[v * 3 + 2]}`;
    let w = weldOf.get(key);
    if (w === undefined) {
      w = weldOf.size;
      weldOf.set(key, w);
      wPos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
    }
    canon[v] = w;
  }
  const welded = new Float32Array(wPos);
  let indices = new Uint32Array(idx.length);
  let k = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = canon[idx[i]], b = canon[idx[i + 1]], c = canon[idx[i + 2]];
    if (a === b || b === c || a === c) continue; // collapsed triangle
    indices[k++] = a; indices[k++] = b; indices[k++] = c;
  }
  indices = indices.slice(0, k);

  const target = Math.floor((indices.length * keep) / 3) * 3;
  if (keep < 1 && indices.length > 600 && target >= 36) {
    const [out] = MeshoptSimplifier.simplify(indices, welded, 3, target, 0.12);
    if (out.length >= 3) indices = out;
  }

  const remap = new Map();
  const outPos = [];
  const outIdx = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i++) {
    const v = indices[i];
    let n = remap.get(v);
    if (n === undefined) {
      n = remap.size;
      remap.set(v, n);
      outPos.push(welded[v * 3], welded[v * 3 + 1], welded[v * 3 + 2]);
    }
    outIdx[i] = n;
  }

  // Area-weighted smooth normals, scaled to the 16-bit range the writer below expects.
  const acc = new Float64Array(outPos.length);
  for (let i = 0; i < outIdx.length; i += 3) {
    const a = outIdx[i] * 3, b = outIdx[i + 1] * 3, c = outIdx[i + 2] * 3;
    const ux = outPos[b] - outPos[a], uy = outPos[b + 1] - outPos[a + 1], uz = outPos[b + 2] - outPos[a + 2];
    const vx = outPos[c] - outPos[a], vy = outPos[c + 1] - outPos[a + 1], vz = outPos[c + 2] - outPos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const o of [a, b, c]) { acc[o] += nx; acc[o + 1] += ny; acc[o + 2] += nz; }
  }
  const outNrm = [];
  for (let o = 0; o < acc.length; o += 3) {
    const l = Math.hypot(acc[o], acc[o + 1], acc[o + 2]) || 1;
    outNrm.push((acc[o] / l) * 32767, (acc[o + 1] / l) * 32767, (acc[o + 2] / l) * 32767);
  }
  return { pos: outPos, nrm: outNrm, idx: outIdx };
}

// ---------- build one merged mesh per region ----------
const groups = new Map();
const dropped = new Map();
for (const p of atlas.parts) {
  const r = regionOf(p);
  if (!r) {
    dropped.set(p.system, (dropped.get(p.system) ?? 0) + 1);
    continue;
  }
  if (!groups.has(r)) groups.set(r, []);
  groups.get(r).push(p);
}

// Global box for 16-bit position quantization, from the parts we keep.
const min = [Infinity, Infinity, Infinity];
const max = [-Infinity, -Infinity, -Infinity];
for (const list of groups.values()) {
  for (const p of list) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], p.bounds[0][k]);
      max[k] = Math.max(max[k], p.bounds[1][k]);
    }
  }
}
const size = max.map((m, k) => m - min[k]);

const blobs = [];
let offset = 0;
const push = (typed) => {
  const pad = (4 - (offset % 4)) % 4;
  if (pad) {
    blobs.push(Buffer.alloc(pad));
    offset += pad;
  }
  const start = offset;
  const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
  blobs.push(buf);
  offset += buf.length;
  return start;
};

const manifest = { version: 1, bbox: { min, size }, regions: [] };
const report = [];

for (const [id, list] of groups) {
  const allPos = [];
  const allNrm = [];
  const allIdx = [];
  let base = 0;
  let before = 0;
  const bmin = [Infinity, Infinity, Infinity];
  const bmax = [-Infinity, -Infinity, -Infinity];
  for (const p of list) {
    before += p.indexCount / 3;
    for (let k = 0; k < 3; k++) {
      bmin[k] = Math.min(bmin[k], p.bounds[0][k]);
      bmax[k] = Math.max(bmax[k], p.bounds[1][k]);
    }
    const s = simplifyPart(readPart(p), KEEP[id] ?? 1);
    for (const v of s.pos) allPos.push(v);
    for (const v of s.nrm) allNrm.push(v);
    for (const i of s.idx) allIdx.push(i + base);
    base += s.pos.length / 3;
  }
  const vertexCount = base;

  const pos16 = new Uint16Array(vertexCount * 3);
  for (let i = 0; i < pos16.length; i++) {
    const k = i % 3;
    pos16[i] = Math.max(0, Math.min(65535, Math.round(((allPos[i] - min[k]) / size[k]) * 65535)));
  }
  const nrm8 = new Int8Array(vertexCount * 3);
  for (let i = 0; i < nrm8.length; i++) nrm8[i] = Math.round((allNrm[i] / 32767) * 127);
  const u16 = vertexCount <= 65535;
  const idx = u16 ? Uint16Array.from(allIdx) : Uint32Array.from(allIdx);

  const entry = {
    id,
    parts: list.length,
    vertexCount,
    indexCount: allIdx.length,
    indexType: u16 ? 'u16' : 'u32',
    pos: push(pos16),
    nrm: push(nrm8),
    idx: push(idx),
    center: bmin.map((v, k) => (v + bmax[k]) / 2),
    bounds: [bmin, bmax],
  };
  manifest.regions.push(entry);
  report.push([id, list.length, Math.round(before), Math.round(allIdx.length / 3), vertexCount]);
}

mkdirSync(outDir, { recursive: true });
const bin = Buffer.concat(blobs);
writeFileSync(join(outDir, 'body.bin'), bin);
writeFileSync(join(outDir, 'body.json'), JSON.stringify(manifest));

console.log('region'.padEnd(9), 'parts', 'tris before', 'tris after', 'verts');
let tb = 0;
let ta = 0;
for (const [id, n, b, a, v] of report) {
  console.log(id.padEnd(9), String(n).padStart(5), String(b).padStart(11), String(a).padStart(10), String(v).padStart(6));
  tb += b;
  ta += a;
}
console.log('total'.padEnd(9), ' '.repeat(5), String(tb).padStart(11), String(ta).padStart(10));
console.log(`body.bin ${(bin.length / 1048576).toFixed(2)} MB; dropped parts by system:`, Object.fromEntries(dropped));

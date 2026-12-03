/**
 * The 3D body. A thin three.js scene that draws the pre-built model (public/models, made by scripts/build-body-model.mjs).
 * It knows regions and colours and nothing about food: the Body screen tells it how each region should look.
 *
 * Kept as one long-lived viewer: the screen re-renders often, but making a WebGL context is slow, so the canvas is created
 * once and moved back into the page each time.
 */
// three.js is loaded when the body is first drawn, not at app start, so the first screen does not wait for it.
import type { Mesh, MeshStandardMaterial, Vector3 } from 'three';

export type ViewRegion =
  | 'skin' | 'hair' | 'eyes' | 'brain' | 'nerves' | 'heart' | 'lungs'
  | 'liver' | 'gut' | 'kidneys' | 'glands' | 'bones' | 'muscles' | 'blood';

export interface RegionLook {
  /** CSS colour, such as '#f59e0b'. */
  color: string;
  /** 0 to 1: how strongly it glows. */
  glow: number;
  /** Breathe in and out to draw the eye (a focus area, or a beacon on a part with no data). */
  pulse: boolean;
  /** No data behind this part: drawn as a faint outline. */
  dim?: boolean;
}

interface Manifest {
  bbox: { min: number[]; size: number[] };
  regions: { id: ViewRegion; vertexCount: number; indexCount: number; indexType: 'u16' | 'u32'; pos: number; nrm: number; idx: number; center: number[]; bounds: number[][] }[];
}

/**
 * How each region is drawn when nothing is selected. "Shell" regions are see-through so the organs inside show;
 * `rest` is their opacity then. The rest are solid.
 */
const LAYER: Record<ViewRegion, { shell: boolean; rest: number }> = {
  skin: { shell: true, rest: 0.09 },
  hair: { shell: true, rest: 0 },
  muscles: { shell: true, rest: 0.1 },
  bones: { shell: true, rest: 0.26 },
  blood: { shell: true, rest: 0.34 },
  nerves: { shell: false, rest: 0.7 },
  eyes: { shell: false, rest: 1 },
  brain: { shell: false, rest: 1 },
  heart: { shell: false, rest: 1 },
  lungs: { shell: false, rest: 1 },
  liver: { shell: false, rest: 1 },
  gut: { shell: false, rest: 1 },
  kidneys: { shell: false, rest: 1 },
  glands: { shell: false, rest: 1 },
};
/** When a region is selected, it is drawn this opaque and everything else fades back. */
const SELECTED_OPACITY: Partial<Record<ViewRegion, number>> = { skin: 0.55, muscles: 0.85, hair: 0.9, bones: 0.95, blood: 0.95 };

/** A label that points at a part of the body: a dot on the part, a line out to the side and a short note. */
export interface BodyPin { region: ViewRegion; title: string; note: string; tone: 'watch' | 'good' }

export interface BodyViewer {
  /** Put this in the page. */
  host: HTMLElement;
  /** Labels pointing at parts of the body. They follow the part as the body turns. Pass [] to clear. */
  setPins(pins: BodyPin[]): void;
  /** Resolves once the model is on screen, rejects if WebGL or the model file is not available. */
  ready: Promise<void>;
  setLooks(looks: Partial<Record<ViewRegion, RegionLook>>): void;
  select(region: ViewRegion | null): void;
  onPick(cb: (region: ViewRegion | null) => void): void;
  /** The first-open show: the body turns in, a scan line sweeps head to toe and each part lights as it passes. */
  playIntro(): void;
}

interface Slot {
  mesh: Mesh;
  material: MeshStandardMaterial;
  look: RegionLook;
  opacity: number;
  center: Vector3;
  radius: number;
  /** Top of the part, for the scan line. */
  top: number;
}

let viewer: BodyViewer | null = null;

export function getBodyViewer(reducedMotion: () => boolean): BodyViewer {
  if (!viewer) viewer = createViewer(reducedMotion);
  return viewer;
}

function createViewer(reducedMotion: () => boolean): BodyViewer {
  const host = document.createElement('div');
  host.className = 'body-view';

  let pickCb: (r: ViewRegion | null) => void = () => {};
  let selected: ViewRegion | null = null;
  const slots = new Map<ViewRegion, Slot>();
  // Filled in once the model has loaded; the methods below call through it.
  const flyApi: { flyTo: () => void; intro: () => void; pins: () => void } = { flyTo: () => {}, intro: () => {}, pins: () => {} };

  // ---------- pins: plain DOM over the canvas, placed each frame from the part's position on screen ----------
  const NS = 'http://www.w3.org/2000/svg';
  const overlay = document.createElement('div');
  overlay.className = 'body-pins';
  const lines = document.createElementNS(NS, 'svg');
  lines.setAttribute('class', 'pin-lines');
  lines.setAttribute('aria-hidden', 'true');
  overlay.append(lines);
  host.append(overlay);
  interface PinEl { pin: BodyPin; label: HTMLButtonElement; line: SVGLineElement; dot: SVGCircleElement }
  let pinEls: PinEl[] = [];
  // Looks given before the model has loaded are applied as soon as it has.
  let pending: Partial<Record<ViewRegion, RegionLook>> = {};

  const ready = (async () => {
    const [{ AmbientLight, Box3, BufferAttribute, BufferGeometry, DirectionalLight, Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, Vector2, Vector3, WebGLRenderer }, { OrbitControls }] = await Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js'),
    ]);
    const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    const canvas = renderer.domElement;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', '3D body. The list below describes the same information.');
    host.insertBefore(canvas, overlay);

    const base = import.meta.env.BASE_URL;
    const [manifest, bin] = await Promise.all([
      fetch(`${base}models/body.json`).then((r) => {
        if (!r.ok) throw new Error('model manifest missing');
        return r.json() as Promise<Manifest>;
      }),
      fetch(`${base}models/body.bin`).then((r) => {
        if (!r.ok) throw new Error('model data missing');
        return r.arrayBuffer();
      }),
    ]);

    const scene = new Scene();
    const camera = new PerspectiveCamera(32, 1, 0.05, 20);
    scene.add(camera);
    // Lights ride on the camera, so the body is always lit from the viewer's side.
    scene.add(new AmbientLight(0xffffff, 1.15));
    const key = new DirectionalLight(0xffffff, 2.1);
    key.position.set(0.6, 1, 1.4);
    camera.add(key);
    const fill = new DirectionalLight(0xbcd0ff, 0.7);
    fill.position.set(-1, -0.2, 0.6);
    camera.add(fill);

    const { min, size } = manifest.bbox;
    const bodyCenter = new Vector3(min[0] + size[0] / 2, min[1] + size[1] / 2, min[2] + size[2] / 2);

    // The parts hang off one group so the whole body can turn during the intro.
    const bodyGroup = new Group();
    bodyGroup.position.copy(bodyCenter);
    scene.add(bodyGroup);

    for (const r of manifest.regions) {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Uint16Array(bin, r.pos, r.vertexCount * 3), 3, true));
      g.setAttribute('normal', new BufferAttribute(new Int8Array(bin, r.nrm, r.vertexCount * 3), 3, true));
      g.setIndex(new BufferAttribute(r.indexType === 'u16' ? new Uint16Array(bin, r.idx, r.indexCount) : new Uint32Array(bin, r.idx, r.indexCount), 1));
      const material = new MeshStandardMaterial({ color: '#94a3b8', roughness: 0.55, metalness: 0.02, transparent: true, opacity: 0, emissive: '#94a3b8', emissiveIntensity: 0 });
      const mesh = new Mesh(g, material);
      // Positions are stored as 16-bit fractions of the whole body's box; this puts them back in metres.
      mesh.scale.set(size[0], size[1], size[2]);
      mesh.position.set(min[0] - bodyCenter.x, min[1] - bodyCenter.y, min[2] - bodyCenter.z);
      mesh.renderOrder = LAYER[r.id].shell ? 2 : 1;
      mesh.userData.region = r.id;
      mesh.visible = false;
      bodyGroup.add(mesh);
      const box = new Box3(new Vector3(...r.bounds[0]), new Vector3(...r.bounds[1]));
      const radius = box.getSize(new Vector3()).length() / 2;
      slots.set(r.id, { mesh, material, look: { color: '#94a3b8', glow: 0, pulse: false }, opacity: 0, center: new Vector3(...r.center), radius, top: r.bounds[1][1] });
    }

    // The scan line of the intro.
    const scan = new Mesh(new PlaneGeometry(1.1, 0.012), new MeshBasicMaterial({ color: '#2dd4bf', transparent: true, opacity: 0.9, depthTest: false }));
    scan.renderOrder = 5;
    scan.visible = false;
    scene.add(scan);
    let intro: number | null = null;
    flyApi.intro = () => {
      if (!reducedMotion()) intro = performance.now();
    };
    const INTRO_SECONDS = 3.1;
    const ease = (x: number) => 1 - Math.pow(1 - x, 3);

    const controls = new OrbitControls(camera, canvas);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minPolarAngle = Math.PI * 0.32;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.rotateSpeed = 0.8;
    // Let a vertical swipe scroll the page; sideways swipes turn the body.
    canvas.style.touchAction = 'pan-y';

    // ---------- framing ----------
    let fitDistance = 3.4;
    const goal = { target: bodyCenter.clone(), distance: 3.4 };
    const tween = { active: false };
    const fit = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const vFov = MathUtils.degToRad(camera.fov);
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
      fitDistance = Math.max((size[1] / 2) / Math.tan(vFov / 2), (size[0] * 0.62) / Math.tan(hFov / 2)) * 1.12;
      controls.minDistance = 0.45;
      controls.maxDistance = fitDistance * 1.6;
      if (!selected) goal.distance = fitDistance;
    };
    camera.position.set(bodyCenter.x, bodyCenter.y, bodyCenter.z + fitDistance);
    controls.target.copy(bodyCenter);
    fit();
    camera.position.set(bodyCenter.x, bodyCenter.y, bodyCenter.z + fitDistance);
    controls.update();

    const flyTo = () => {
      if (selected) {
        const s = slots.get(selected);
        if (s) {
          goal.target = s.center.clone();
          goal.distance = Math.max(0.7, Math.min(fitDistance, s.radius * 3.2));
        }
      } else {
        goal.target = bodyCenter.clone();
        goal.distance = fitDistance;
      }
      if (reducedMotion()) {
        const dir = camera.position.clone().sub(controls.target).normalize();
        controls.target.copy(goal.target);
        camera.position.copy(goal.target).addScaledVector(dir, goal.distance);
        controls.update();
      } else tween.active = true;
    };
    flyApi.flyTo = flyTo;

    // ---------- the loop ----------
    let visible = false;
    let raf = 0;
    const clock = performance.now();
    const tmp = new Vector3();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const t = (now - clock) / 1000;
      const calm = reducedMotion();

      if (tween.active) {
        const to = tmp.copy(camera.position).sub(controls.target);
        const dist = to.length();
        const k = 0.14;
        controls.target.lerp(goal.target, k);
        const nd = dist + (goal.distance - dist) * k;
        camera.position.copy(controls.target).addScaledVector(to.normalize(), nd);
        if (controls.target.distanceTo(goal.target) < 0.002 && Math.abs(nd - goal.distance) < 0.004) tween.active = false;
      }
      controls.update();

      const ti = intro === null ? 99 : (now - intro) / 1000;
      const introOn = ti < INTRO_SECONDS;
      if (!introOn) intro = null;
      bodyGroup.rotation.y = introOn ? -(1 - ease(Math.min(1, ti / 1.5))) * 1.2 : 0;
      const sweep = Math.min(1, Math.max(0, (ti - 0.5) / 2));
      const scanY = min[1] + size[1] - sweep * size[1];
      scan.visible = introOn && sweep > 0 && sweep < 1;
      scan.position.set(bodyCenter.x, scanY, bodyCenter.z + 0.2);

      for (const [id, s] of slots) {
        const layer = LAYER[id];
        const faint = selected === null && s.look.dim === true;
        const target = faint ? (layer.shell ? 0.04 : 0.2) : selected === null ? layer.rest : id === selected ? (SELECTED_OPACITY[id] ?? 1) : layer.shell ? 0.04 : 0.13;
        s.opacity += (target - s.opacity) * 0.16;
        const pulsing = s.look.pulse && !calm && (selected === null || id === selected);
        const wave = pulsing ? 0.5 + 0.5 * Math.sin(t * 2.4) : 0;
        const dimmed = selected !== null && id !== selected;
        const glow = dimmed ? 0 : s.look.glow;
        const m = s.material;
        // During the intro a part is hidden until the scan line reaches it, and flashes as the line passes.
        const edge = layer.shell ? s.top - 0.02 : s.center.y;
        const reveal = introOn ? Math.min(1, Math.max(0, (edge - scanY) / 0.12)) : 1;
        const flash = introOn && !layer.shell ? Math.max(0, 1 - Math.abs(s.center.y - scanY) / 0.14) * 0.7 : 0;
        m.emissiveIntensity = glow * 0.5 + (pulsing ? wave * 0.55 : 0) + (id === selected ? 0.25 : 0) + flash;
        // A see-through region that needs attention breathes in opacity as well, or its pulse would never be seen.
        const bump = pulsing && !dimmed ? wave * (layer.shell ? 0.26 : faint ? 0.4 : 0) : 0;
        m.opacity = Math.min(1, Math.max(0, s.opacity + bump)) * reveal;
        m.depthWrite = m.opacity > 0.9;
        s.mesh.visible = m.opacity > 0.012;
      }
      renderer.render(scene, camera);
      if (pinEls.length) placePins(!introOn);
    };

    // Put each pin's dot on its part and its label at the side of the body, nudged apart so labels never overlap.
    const proj = new Vector3();
    const placePins = (show: boolean) => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      const items = pinEls.map((p) => {
        const s = slots.get(p.pin.region);
        const on = show && !!s && (selected === null || selected === p.pin.region);
        if (!on || !s) return { p, on: false, x: 0, y: 0, side: 0 };
        proj.copy(s.center).project(camera);
        const x = (proj.x * 0.5 + 0.5) * w;
        const y = (-proj.y * 0.5 + 0.5) * h;
        return { p, on: proj.z < 1 && x > 0 && x < w && y > 0 && y < h, x, y, side: x < w / 2 ? 0 : 1 };
      });
      for (const side of [0, 1]) {
        const col = items.filter((i) => i.on && i.side === side).sort((a, b) => a.y - b.y);
        let prev = -1e9;
        for (const i of col) {
          const hh = i.p.label.offsetHeight || 40;
          const ly = Math.min(h - hh / 2 - 4, Math.max(hh / 2 + 4, Math.max(i.y, prev + hh + 6)));
          prev = ly;
          const lw = i.p.label.offsetWidth;
          const ex = side === 0 ? 8 + lw : w - 8 - lw;
          i.p.label.style.top = `${ly}px`;
          i.p.label.style.left = side === 0 ? '8px' : 'auto';
          i.p.label.style.right = side === 1 ? '8px' : 'auto';
          i.p.line.setAttribute('x1', String(i.x));
          i.p.line.setAttribute('y1', String(i.y));
          i.p.line.setAttribute('x2', String(ex));
          i.p.line.setAttribute('y2', String(ly));
          i.p.dot.setAttribute('cx', String(i.x));
          i.p.dot.setAttribute('cy', String(i.y));
        }
      }
      for (const i of items) {
        i.p.label.style.visibility = i.p.line.style.visibility = i.p.dot.style.visibility = i.on ? 'visible' : 'hidden';
      }
    };
    flyApi.pins = () => placePins(true);
    const run = () => {
      const should = visible && !document.hidden;
      if (should && !raf) raf = requestAnimationFrame(frame);
      else if (!should && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      run();
    }).observe(host);
    document.addEventListener('visibilitychange', run);
    new ResizeObserver(fit).observe(host);

    // ---------- tapping a part ----------
    const ray = new Raycaster();
    const ndc = new Vector2();
    let down: { x: number; y: number; at: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY, at: performance.now() };
    });
    canvas.addEventListener('pointerup', (e) => {
      const d = down;
      down = null;
      if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.at > 500) return;
      const rect = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -(((e.clientY - rect.top) / rect.height) * 2 - 1));
      ray.setFromCamera(ndc, camera);
      // Faint shells (skin, muscles, hair) are not tappable, they would swallow every tap. Judged by how a region is drawn at rest,
      // so that other parts can still be tapped while one is selected. The selected part is always tappable.
      const targets = [...slots].filter(([id, s]) => s.mesh.visible && (LAYER[id].rest >= 0.2 || id === selected)).map(([, s]) => s.mesh);
      const hits = ray.intersectObjects(targets, false);
      // Organs sit behind see-through bones, so a solid part wins over a nearer see-through one.
      const hit = hits.find((h) => !LAYER[h.object.userData.region as ViewRegion].shell) ?? hits[0];
      pickCb((hit?.object.userData.region as ViewRegion | undefined) ?? null);
    });
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  })();

  const api: BodyViewer = {
    host,
    ready,
    setPins(pins) {
      const same = pins.length === pinEls.length && pins.every((p, i) => p.region === pinEls[i].pin.region && p.title === pinEls[i].pin.title && p.note === pinEls[i].pin.note && p.tone === pinEls[i].pin.tone);
      if (same) return;
      for (const p of pinEls) { p.label.remove(); p.line.remove(); p.dot.remove(); }
      pinEls = pins.map((pin) => {
        const label = document.createElement('button');
        label.type = 'button';
        label.className = `pin-label ${pin.tone}`;
        label.setAttribute('aria-label', `${pin.title}: ${pin.note}`);
        const b = document.createElement('b');
        b.textContent = pin.title;
        const s = document.createElement('span');
        s.textContent = pin.note;
        label.append(b, s);
        label.style.visibility = 'hidden';
        label.addEventListener('click', () => pickCb(pin.region));
        const line = document.createElementNS(NS, 'line');
        line.setAttribute('class', `pin-line ${pin.tone}`);
        const dot = document.createElementNS(NS, 'circle');
        dot.setAttribute('class', `pin-dot ${pin.tone}`);
        dot.setAttribute('r', '4');
        lines.append(line, dot);
        overlay.append(label);
        return { pin, label, line, dot };
      });
    },
    setLooks(looks) {
      for (const [id, look] of Object.entries(looks) as [ViewRegion, RegionLook][]) {
        const s = slots.get(id);
        if (!s) continue;
        s.look = look;
        s.material.color.set(look.color);
        s.material.emissive.set(look.color);
      }
      pending = looks;
    },
    select(region) {
      selected = region;
      flyApi.flyTo();
    },
    onPick(cb) {
      pickCb = cb;
    },
    playIntro() {
      flyApi.intro();
    },
  };
  void ready
    .then(() => {
      api.setLooks(pending);
      if (selected) flyApi.flyTo();
    })
    .catch(() => {});
  return api;
}

/**
 * Standalone Three.js venue scene, laid out after the club's hall floor plan:
 * a 40 x 20 m court on a 48 x 28 m floor, stands on four sides, a support wing
 * behind, outdoor fields beside the hall and campus buildings around it.
 * This module is only loaded when the 3D view is opened.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { VenueArea, VenuePartId, Weather } from '../../engine';
import { supportRooms } from './rooms';

export interface SceneModel {
  area: VenueArea;
  level: number;
  capacity: number;
  attendance: number;
  tiers: Partial<Record<VenuePartId, number>>;
  fieldOwned: boolean;
  primaryColor: string;
  weather: Weather;
  night: boolean;
  /** Opens the hall so the rooms can be seen. */
  cutaway: boolean;
}

export type CameraPreset = 'overview' | 'court' | 'stands' | 'top';

export interface VenueScene {
  update: (model: SceneModel) => void;
  preset: (name: CameraPreset) => void;
  zoom: (factor: number) => void;
  rotate: (radians: number) => void;
  dispose: () => void;
}

export function createVenueScene(
  host: HTMLElement,
  onSelect: (id: VenuePartId | 'level') => void,
  reducedMotion: boolean,
  lowQuality = false,
): VenueScene {
  const renderer = new THREE.WebGLRenderer({ antialias: !lowQuality });
  renderer.setPixelRatio(lowQuality ? 1 : Math.min(window.devicePixelRatio, 1.75));
  host.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'none';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 1500);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 8;
  controls.maxDistance = 320;
  controls.enableDamping = !reducedMotion;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x5c6066, 1.6);
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(-60, 120, -40);
  scene.add(hemi, sun);

  let root = new THREE.Group();
  scene.add(root);
  let area: VenueArea | null = null;
  const pickable: THREE.Object3D[] = [];

  const material = (color: THREE.ColorRepresentation, opacity = 1) =>
    new THREE.MeshLambertMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });

  function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: THREE.ColorRepresentation, part?: VenuePartId | 'level', opacity = 1) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material(color, opacity));
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    root.add(mesh);
    if (part) {
      mesh.userData.part = part;
      pickable.push(mesh);
    }
    return mesh;
  }

  function courtLines(cx: number, cz: number, y: number) {
    const w = 0.12;
    for (const dz of [-10, 10]) box(cx - 20, cx + 20, y, y + 0.02, cz + dz - w / 2, cz + dz + w / 2, 0xffffff);
    for (const dx of [-20, 0, 20]) box(cx + dx - w / 2, cx + dx + w / 2, y, y + 0.02, cz - 10, cz + 10, 0xffffff);
  }

  function korfs(cx: number, cz: number, part?: VenuePartId) {
    // Posts at one third of each half from the end line, korf 3.5 m high.
    for (const side of [-1, 1]) {
      const x = cx + side * (20 - 40 / 6);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.5, 10), material(0xcbd5e1));
      post.position.set(x, 1.75, cz);
      const korf = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.25, 16, 1, true), new THREE.MeshLambertMaterial({ color: 0xfacc15, side: THREE.DoubleSide }));
      korf.position.set(x - side * 0.25, 3.38, cz);
      root.add(post, korf);
      if (part) {
        post.userData.part = part;
        korf.userData.part = part;
        pickable.push(post, korf);
      }
    }
  }

  function crowd(seats: Array<[number, number, number]>, share: number, color: string) {
    // A fixed pseudo-random order, so the crowd does not jump around between updates.
    const filled = seats.filter((_, i) => ((i * 7919) % 1000) / 1000 < share);
    const bodies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.75, 0.42), material(0xffffff), Math.max(1, filled.length));
    const dummy = new THREE.Object3D();
    const tones = [new THREE.Color(color), new THREE.Color(color), new THREE.Color(0xe5e7eb), new THREE.Color(0x334155)];
    filled.forEach(([x, y, z], i) => {
      dummy.position.set(x, y + 0.38, z);
      dummy.updateMatrix();
      bodies.setMatrixAt(i, dummy.matrix);
      bodies.setColorAt(i, tones[(i * 31) % tones.length]!);
    });
    bodies.count = filled.length;
    root.add(bodies);
  }

  function hall(m: SceneModel, t: (id: VenuePartId) => number) {
    const rows = Math.min(9, Math.max(3, Math.round((m.capacity - 700) / 200)));
    const hx = 26 + rows * 0.8;
    const hz = 16 + rows * 0.8;
    const height = 9 + m.level;
    box(-hx, hx, -0.4, 0, -hz, hz, 0x9a9a94);
    box(-24, 24, 0, 0.04, -14, 14, 0x27496b);
    box(-20, 20, 0.04, 0.08, -10, 10, [0x3473ad, 0x2f86c8, 0x1d9bdd, 0x14263c][t('floor')]!, 'floor');
    courtLines(0, 0, 0.09);
    korfs(0, 0);
    const seats: Array<[number, number, number]> = [];
    for (let r = 0; r < rows; r++) {
      const a = 24 + r * 0.8;
      const b = 14 + r * 0.8;
      const y = 0.6 + r * 0.4;
      box(-a - 0.8, a + 0.8, 0, y, b, b + 0.8, 0xbcb7ae, 'stands');
      box(-a - 0.8, a + 0.8, 0, y, -b - 0.8, -b, 0xbcb7ae, 'stands');
      box(-a - 0.8, -a, 0, y, -b, b, 0xbcb7ae, 'stands');
      box(a, a + 0.8, 0, y, -b, b, 0xbcb7ae, 'stands');
      for (let x = -a; x <= a; x += 0.9) seats.push([x, y, b + 0.4], [x, y, -b - 0.4]);
      for (let z = -b + 0.5; z <= b - 0.5; z += 0.9) seats.push([a + 0.4, y, z], [-a - 0.4, y, z]);
    }
    crowd(seats, Math.min(1, m.attendance / m.capacity) * (lowQuality ? 0.4 : 1), m.primaryColor);
    if (!m.cutaway) {
      // Low walls so the court stays visible; roof trusses show the roof upgrade.
      box(-hx - 0.3, -hx, 0, height, -hz, hz, 0x64748b, 'level', 0.25);
      box(-hx, hx, 0, height, -hz - 0.3, -hz, 0x64748b, 'level', 0.25);
      for (let x = -hx; x <= hx + 0.1; x += hx / 3) box(x - 0.15, x + 0.15, height, height + 0.3 + t('roof') * 0.15, -hz, hz, t('roof') ? 0xe2e8f0 : 0x94a3b8, 'roof');
      for (let x = -16; x <= 16; x += 8) {
        for (const z of [-6, 6]) box(x - 0.9, x + 0.9, height - 0.5, height - 0.2, z - 0.3, z + 0.3, t('lights') ? 0xfff3b0 : 0x52525b, 'lights');
      }
      const s = 1.2 + t('scoreboard') * 0.4;
      box(-s, s, height - 3.4, height - 1.4, -s, s, t('scoreboard') ? 0x1d4ed8 : 0x1f2937, 'scoreboard');
    }
    // Support wing behind the north stand: rooms light up when built.
    const wz = -hz - 0.5;
    box(-hx, hx, -0.3, 0, wz - 12, wz, 0xa8a29e);
    for (const room of supportRooms(hx, t)) {
      const z0 = wz - 10;
      const x1 = room.x + room.w;
      if (m.cutaway) {
        box(room.x, x1, 0, 0.1, z0, z0 + room.d, room.color, room.part);
        box(room.x, x1, 0, 2.2, z0, z0 + 0.25, room.color, room.part, 0.9);
        box(room.x, room.x + 0.25, 0, 2.2, z0, z0 + room.d, room.color, room.part, 0.9);
        for (const f of room.furniture) {
          box(room.x + f.x, room.x + f.x + f.w, 0.1, 0.1 + f.h, z0 + f.z, z0 + f.z + f.d, f.color, room.part);
        }
      } else {
        const y = room.part === 'hospitality' ? 3.4 : 0;
        box(room.x, x1, y, y + 3, z0, z0 + room.d, room.color, room.part, 0.85);
        if (y > 0) box(room.x, x1, 0, 3, z0, z0 + room.d, 0x94a3b8, 'level');
      }
    }
    // Car park and accessible entrance on the east side.
    box(hx + 0.5, hx + 8, -0.3, -0.05, -10, 12, 0x3f3f46, 'access');
    for (let i = 0; i < t('access') * 3; i++) {
      const x = hx + 1.5 + (i % 2) * 3.5;
      const z = -9 + Math.floor(i / 2) * 3.6;
      box(x, x + 2, -0.05, 1, z, z + 2.6, i % 3 ? 0xcbd5e1 : m.primaryColor, 'access');
    }
    // Camera platform on the TV side.
    box(-1.75, 1.75, rows * 0.4 + 0.6, rows * 0.4 + 0.8, hz - 2.6, hz - 0.1, 0x2b2f33);
  }

  function field(cx: number, cz: number, m: SceneModel, t: (id: VenuePartId) => number) {
    const grass = t('surface') >= 2 ? 0x2f9e44 : t('surface') === 1 ? 0x3f8f4a : 0x5f8a48;
    box(cx - 24, cx + 24, -0.2, 0, cz - 14, cz + 14, grass, 'surface');
    courtLines(cx, cz, 0.01);
    korfs(cx, cz, 'korfs');
    for (let i = 0; i <= t('drainage'); i++) {
      if (t('drainage')) box(cx - 24, cx + 24, -0.05, 0.02, cz - 13.8 + i * 0.5, cz - 13.6 + i * 0.5, 0x38bdf8, 'drainage');
    }
    const masts: Array<[number, number]> = [[-25, -15], [25, 15], [25, -15], [-25, 15]];
    for (const [x, z] of masts.slice(0, t('floodlights') ? 1 + t('floodlights') : 0)) {
      box(cx + x - 0.2, cx + x + 0.2, 0, 14, cz + z - 0.2, cz + z + 0.2, 0x9aa0a6, 'floodlights');
      box(cx + x - 1, cx + x + 1, 14, 14.8, cz + z - 0.6, cz + z + 0.6, 0xfff3b0, 'floodlights');
    }
    for (let r = 0; r < t('fieldStand') * 2; r++) box(cx - 16, cx + 16, 0, 0.6 + r * 0.45, cz - 16 - (r + 1) * 0.9, cz - 16 - r * 0.9, m.primaryColor, 'fieldStand');
    box(cx - 24, cx - 14, 0, t('fieldChanging') ? 1.5 + t('fieldChanging') : 0.2, cz + 18, cz + 22, t('fieldChanging') ? 0xa78bfa : 0x6b7280, 'fieldChanging');
    box(cx + 16, cx + 19 + t('storage') * 2, 0, t('storage') ? 2.4 : 0.2, cz + 18, cz + 21, t('storage') ? 0xb45309 : 0x6b7280, 'storage');
    if (!m.fieldOwned) {
      for (const z of [-17, 17]) box(cx - 26, cx + 26, 0.9, 1.05, cz + z, cz + z + 0.1, 0xf97316);
    }
  }

  function campus(m: SceneModel, t: (id: VenuePartId) => number) {
    const plot = (id: VenuePartId, x0: number, x1: number, z0: number, z1: number, h: number, color: number) => {
      const tier = t(id);
      if (tier) box(x0, x1, 0, h + tier * 1.5, z0, z1, color, id);
      else box(x0, x1, 0, 0.15, z0, z1, 0x94a3b8, id, 0.35);
    };
    box(-90, 90, -0.6, -0.2, -70, 70, 0x5b7a4d);
    box(-30, 30, 0, 8 + m.level, -22, 22, 0xcbd5e1, 'level', 0.95);
    box(-30, 30, 0, 6, -34, -22, 0x94a3b8, 'level');
    for (let i = 0; i < t('solar') * 3; i++) box(-28, 28, 8 + m.level, 8.4 + m.level, -18 + i * 6, -15 + i * 6, 0x1c2d4f, 'solar');
    plot('solar', 32, 36, -34, -28, 1, 0x56606a);
    plot('trainingHall', 36, 68, -22, 14, 6, 0x60a5fa);
    plot('physioCentre', -54, -34, -34, -18, 4, 0x2dd4bf);
    plot('mediaLab', -54, -34, -10, 6, 3, 0xc084fc);
    if (t('skyboxes')) for (let i = 0; i < 4; i++) box(30, 33, 6, 6 + t('skyboxes') * 1.2, -18 + i * 9, -11 + i * 9, m.primaryColor, 'skyboxes');
    else box(30, 31, 6, 7, -18, 18, 0x94a3b8, 'skyboxes', 0.4);
    field(0, 42, m, t);
    for (let i = 0; i < t('extraFields'); i++) field(i ? -56 : 56, 42, m, t);
    if (!t('extraFields')) plot('extraFields', 34, 70, 30, 56, 0, 0x94a3b8);
  }

  let weatherPoints: THREE.Points | null = null;

  function rebuild(m: SceneModel) {
    root.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    scene.remove(root);
    root = new THREE.Group();
    scene.add(root);
    pickable.length = 0;
    weatherPoints = null;
    const t = (id: VenuePartId) => m.tiers[id] ?? 0;
    if (m.area === 'hall') hall(m, t);
    else if (m.area === 'field') {
      box(-40, 40, -0.6, -0.2, -28, 28, 0x6b7f56);
      field(0, 0, m, t);
    } else campus(m, t);

    if (m.area !== 'hall' && m.weather !== 'dry') {
      const count = m.weather === 'rain' ? 900 : 300;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) positions.set([((i * 37) % 160) - 80, (i * 13) % 30, ((i * 53) % 120) - 60], i * 3);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      weatherPoints = new THREE.Points(geometry, new THREE.PointsMaterial({ color: m.weather === 'rain' ? 0x7dd3fc : 0xf1f5f9, size: 0.35 }));
      root.add(weatherPoints);
    }
    scene.background = new THREE.Color(m.night ? 0x0b1020 : 0xbfd7ea);
    hemi.intensity = m.night ? 0.9 : 1.6;
    sun.intensity = m.night ? 0.25 : 1.2;
  }

  // Newly built parts rise out of the ground.
  let growing: THREE.Object3D[] = [];
  let grow = 1;
  let previous: Partial<Record<VenuePartId, number>> = {};
  function startGrowth(tiers: Partial<Record<VenuePartId, number>>, sameArea: boolean) {
    const raised = new Set(
      (Object.keys(tiers) as VenuePartId[]).filter((id) => (tiers[id] ?? 0) > (previous[id] ?? 0)),
    );
    previous = { ...tiers };
    growing = sameArea && !reducedMotion ? pickable.filter((o) => raised.has(o.userData.part as VenuePartId)) : [];
    for (const o of growing) o.userData.baseY = o.position.y;
    grow = growing.length ? 0.05 : 1;
    scaleGrowing();
  }
  function scaleGrowing() {
    for (const o of growing) {
      o.scale.y = grow;
      o.position.y = (o.userData.baseY as number) * grow;
    }
  }

  const DISTANCE: Record<VenueArea, number> = { hall: 1, field: 1, campus: 2 };
  let dirty = true;

  function preset(name: CameraPreset) {
    const k = DISTANCE[area ?? 'hall'];
    const spots: Record<CameraPreset, [number, number, number]> = {
      overview: [52 * k, 40 * k, 58 * k],
      court: [0, 14, 30],
      stands: [-30, 9, -6],
      top: [0, 105 * k, 0.1],
    };
    camera.position.set(...spots[name]);
    controls.target.set(0, name === 'stands' ? 2 : 0, 0);
    controls.update();
    dirty = true;
  }

  // Click (not drag) picks a part.
  const ray = new THREE.Raycaster();
  let down: [number, number] = [0, 0];
  const onDown = (e: PointerEvent) => (down = [e.clientX, e.clientY]);
  const onUp = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(pickable, false).find((h) => !(((h.object as THREE.Mesh).material as THREE.Material).opacity < 0.3));
    if (hit) onSelect(hit.object.userData.part as VenuePartId | 'level');
  };
  renderer.domElement.addEventListener('pointerdown', onDown);
  renderer.domElement.addEventListener('pointerup', onUp);
  controls.addEventListener('change', () => (dirty = true));

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  // Render only while visible, and only when something changed or weather moves.
  let visible = true;
  let frame = 0;
  const loop = () => {
    frame = requestAnimationFrame(loop);
    controls.update();
    if (grow < 1) {
      grow = Math.min(1, grow + 0.02);
      scaleGrowing();
      dirty = true;
    }
    if (weatherPoints && !reducedMotion && !lowQuality) {
      const attr = weatherPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) attr.setY(i, (attr.getY(i) - 0.35 + 30) % 30);
      attr.needsUpdate = true;
      dirty = true;
    }
    if (!dirty) return;
    dirty = false;
    renderer.render(scene, camera);
  };
  const sync = () => {
    cancelAnimationFrame(frame);
    if (visible && !document.hidden) {
      dirty = true;
      loop();
    }
  };
  const seen = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting;
    sync();
  });
  seen.observe(host);
  document.addEventListener('visibilitychange', sync);
  resize();
  sync();

  return {
    update: (model) => {
      const changedArea = area !== model.area;
      area = model.area;
      rebuild(model);
      startGrowth(model.tiers, !changedArea);
      if (changedArea) preset('overview');
      dirty = true;
    },
    preset,
    zoom: (factor) => {
      camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);
      controls.update();
      dirty = true;
    },
    rotate: (radians) => {
      camera.position.sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), radians).add(controls.target);
      controls.update();
      dirty = true;
    },
    dispose: () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      seen.disconnect();
      document.removeEventListener('visibilitychange', sync);
      controls.dispose();
      root.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/** Three.js renderer for a live match. Loaded only when the 3D view is opened. */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { KORF_POSITIONS } from '../../engine';
import type { MatchEvent, MatchFrame, Player } from '../../engine';
import { KORF_HEIGHT, type Vec } from '../prototype3d/sim';
import { BALL_RADIUS, CHEST, KORF_DEPTH, KORF_RADIUS, eventsSince, latestShot, passPath, RIM_AT, shotPath, toWorld, type BallPath } from './motion';

export type MatchCamera = 'broadcast' | 'orbit';

export interface SceneTeams {
  homeColor: string;
  awayColor: string;
  femaleColor: string;
  maleColor: string;
  players: Map<string, Player>;
}

interface Body {
  group: THREE.Group;
  target: Vec;
  jumpUntil: number;
}

const JUMP_MS = 500;
const TRAIL = 7;

export function createLiveScene(host: HTMLElement, lowQuality: boolean, teams: SceneTeams) {
  const renderer = new THREE.WebGLRenderer({ antialias: !lowQuality });
  renderer.setPixelRatio(lowQuality ? 1 : Math.min(window.devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = !lowQuality;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 250);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.maxDistance = 90;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(4, 20, 8);
  sun.castShadow = !lowQuality;
  sun.shadow.camera.left = sun.shadow.camera.bottom = -24;
  sun.shadow.camera.right = sun.shadow.camera.top = 24;
  scene.add(sun);

  const materials = new Map<string, THREE.MeshLambertMaterial>();
  const mat = (color: string) => {
    let m = materials.get(color);
    if (!m) materials.set(color, (m = new THREE.MeshLambertMaterial({ color: new THREE.Color(color) })));
    return m;
  };
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };
  mesh(new THREE.BoxGeometry(48, 0.2, 28), mat('#27496b'), 0, -0.11).receiveShadow = true;
  mesh(new THREE.BoxGeometry(40, 0.02, 20), mat('#2f7fc4')).receiveShadow = true;
  for (const z of [-10, 10]) mesh(new THREE.BoxGeometry(40, 0.03, 0.08), mat('#ffffff'), 0, 0.02, z);
  for (const x of [-20, 0, 20]) mesh(new THREE.BoxGeometry(0.08, 0.03, 20), mat('#ffffff'), x, 0.02);
  const basket = new THREE.MeshLambertMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
  for (const spot of [KORF_POSITIONS.left, KORF_POSITIONS.right]) {
    const { x, z } = toWorld(spot);
    // The post stands behind the basket, so the ball can drop through it.
    const behind = x > 0 ? KORF_RADIUS : -KORF_RADIUS;
    mesh(new THREE.CylinderGeometry(0.07, 0.07, KORF_HEIGHT, 8), mat('#cbd5e1'), x + behind, KORF_HEIGHT / 2, z);
    // An open basket with a thicker edge top and bottom; the rim is at 3.5 m.
    mesh(new THREE.CylinderGeometry(KORF_RADIUS, KORF_RADIUS, KORF_DEPTH, 24, 1, true), basket, x, KORF_HEIGHT - KORF_DEPTH / 2, z);
    for (const y of [KORF_HEIGHT, KORF_HEIGHT - KORF_DEPTH]) {
      mesh(new THREE.TorusGeometry(KORF_RADIUS, 0.05, 8, 24), mat('#eab308'), x, y, z).rotation.x = Math.PI / 2;
    }
  }

  const capsule = new THREE.CapsuleGeometry(0.3, 0.95, 4, 10);
  const head = new THREE.SphereGeometry(0.18, 12, 10);
  const ring = new THREE.TorusGeometry(0.48, 0.07, 6, 24);
  const bodies = new Map<string, Body>();
  const addBody = (id: string, team: 'home' | 'away', at: Vec): Body => {
    const group = new THREE.Group();
    const body = new THREE.Mesh(capsule, mat(team === 'home' ? teams.homeColor : teams.awayColor));
    body.position.y = 0.82;
    const top = new THREE.Mesh(head, mat('#d6a37c'));
    top.position.y = 1.78;
    // The floor ring shows gender, in the same colours as the 2D view.
    const base = new THREE.Mesh(ring, mat(teams.players.get(id)?.gender === 'F' ? teams.femaleColor : teams.maleColor));
    base.rotation.x = Math.PI / 2;
    base.position.y = 0.05;
    body.castShadow = top.castShadow = true;
    group.add(body, top, base);
    group.position.set(at.x, 0, at.z);
    scene.add(group);
    const entry = { group, target: at, jumpUntil: 0 };
    bodies.set(id, entry);
    return entry;
  };

  // Larger than a real ball, with a short trail, so it can be followed from the side line.
  const ballGeometry = new THREE.SphereGeometry(BALL_RADIUS, 16, 12);
  const ball = mesh(ballGeometry, mat('#fde047'), 0, CHEST);
  ball.castShadow = true;
  const trail = Array.from({ length: TRAIL }, (_, i) => {
    const t = mesh(ballGeometry, new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.35 * (1 - i / TRAIL) }));
    t.scale.setScalar(0.85 - i * 0.08);
    t.visible = false;
    return t;
  });
  const halo = mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 28), mat('#fde047'), 0, 0.08);
  halo.rotation.x = Math.PI / 2;

  let holderId: string | null = null;
  let flightKey = '';
  let lastEvent: MatchEvent | undefined;
  let started = false;
  let anim: { path: BallPath; start: number; duration: number } | null = null;

  const update = (frame: MatchFrame, events: MatchEvent[], tickMs: number) => {
    const now = performance.now();
    const fresh = eventsSince(events, lastEvent);
    lastEvent = events[events.length - 1];
    const onCourt = new Set<string>();
    for (const p of frame.players) {
      onCourt.add(p.id);
      const at = toWorld(p);
      (bodies.get(p.id) ?? addBody(p.id, p.team, at)).target = at;
    }
    for (const [id, body] of bodies) body.group.visible = onCourt.has(id);
    holderId = frame.ball.holderId;

    const flight = frame.ball.flight;
    const key = flight ? `${flight.type}:${flight.fromX}:${flight.fromY}:${flight.toX}:${flight.toY}` : '';
    const newFlight = flight !== null && key !== flightKey;
    flightKey = key;
    // Events from before the view opened are not replayed.
    const shot = started ? latestShot(fresh) : null;
    started = true;
    // A goal records no position: use the shot's flight, or the shooter's spot for a penalty.
    const origin =
      shot &&
      (shot.from ??
        (flight?.type === 'shot' ? { x: flight.fromX, y: flight.fromY } : frame.players.find((p) => p.id === shot.shooterId)));
    if (shot && origin) {
      const holder = frame.players.find((p) => p.id === holderId);
      const duration = Math.min(1300, Math.max(800, tickMs * 2));
      anim = { path: shotPath(origin, shot.scored, holder ?? origin), start: now, duration };
      const shooter = bodies.get(shot.shooterId);
      if (shooter) shooter.jumpUntil = now + JUMP_MS;
      const rebounder = !shot.scored && holderId ? bodies.get(holderId) : undefined;
      if (rebounder) rebounder.jumpUntil = now + duration + JUMP_MS / 2;
    } else if (newFlight && flight.type === 'pass') {
      anim = {
        path: passPath({ x: flight.fromX, y: flight.fromY }, { x: flight.toX, y: flight.toY }),
        start: now,
        duration: Math.min(700, Math.max(220, tickMs * 1.2)),
      };
    }
  };

  let cameraMode: MatchCamera = 'broadcast';
  const setCamera = (mode: MatchCamera) => {
    cameraMode = mode;
    controls.enabled = mode === 'orbit';
    controls.target.set(0, 1, 0);
    camera.position.set(mode === 'orbit' ? -18 : 0, mode === 'orbit' ? 20 : 17, mode === 'orbit' ? 30 : 23);
    controls.update();
  };
  setCamera('broadcast');

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  let raf = 0;
  let last = performance.now();
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    // Glide toward the latest frame instead of jumping each simulated second.
    const ease = Math.min(1, dt * 7);
    for (const body of bodies.values()) {
      const { position } = body.group;
      position.x += (body.target.x - position.x) * ease;
      position.z += (body.target.z - position.z) * ease;
      const left = body.jumpUntil - now;
      position.y = left > 0 && left < JUMP_MS ? Math.sin((left / JUMP_MS) * Math.PI) * 0.55 : 0;
    }

    const holder = holderId ? bodies.get(holderId) : undefined;
    const progress = anim ? (now - anim.start) / anim.duration : 1;
    if (anim && progress < 1) {
      const at = anim.path(Math.max(0, progress));
      ball.position.set(at.x, at.y, at.z);
      trail.forEach((t, i) => {
        const back = progress - (i + 1) * 0.035;
        // No trail across the bounce on the rim.
        t.visible = back > 0 && !(progress >= RIM_AT && back < RIM_AT);
        if (t.visible) {
          const q = anim!.path(back);
          t.position.set(q.x, q.y, q.z);
        }
      });
    } else {
      anim = null;
      trail.forEach((t) => (t.visible = false));
      if (holder) ball.position.set(holder.group.position.x + 0.45, CHEST, holder.group.position.z + 0.25);
    }
    halo.visible = !!holder && !anim;
    if (holder) halo.position.set(holder.group.position.x, 0.08, holder.group.position.z);

    if (cameraMode === 'broadcast') {
      // A TV camera on the side line that pans with the ball. Narrow screens stand further back.
      const back = Math.max(1, 1.7 / camera.aspect);
      controls.target.x += (ball.position.x * 0.75 - controls.target.x) * Math.min(1, dt * 2);
      camera.position.set(controls.target.x, 17 * back, 23 * back);
      camera.lookAt(controls.target);
    } else controls.update();
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);

  return {
    update,
    setCamera,
    dispose: () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      for (const m of materials.values()) m.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

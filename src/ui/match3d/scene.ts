/** Three.js renderer for a live match. Loaded only when the 3D view is opened. */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { KORF_POSITIONS } from '../../engine';
import type { MatchEvent, MatchFrame, Player } from '../../engine';
import { KORF_HEIGHT, type Vec } from '../prototype3d/sim';
import { BALL_RADIUS, CHEST, KORF_DEPTH, KORF_RADIUS, eventsSince, latestShot, passPath, RIM_AT, shotPath, toWorld, type BallPath } from './motion';
import { createHall, type HallModel } from './hall';
import { createPlayerMeshes, type PlayerLook } from './players';
import { ACTION_MS, actionPose, stancePose, turnToward, type Action, type Stance } from './pose';

export type MatchCamera = 'broadcast' | 'orbit';

export interface SceneTeams {
  homeColor: string;
  homeSecondary: string;
  awayColor: string;
  awaySecondary: string;
  femaleColor: string;
  maleColor: string;
  players: Map<string, Player>;
  hall: HallModel;
}

interface Body {
  team: 'home' | 'away';
  x: number;
  z: number;
  target: Vec;
  heading: number;
  /** Running cycle, advanced by the distance covered. */
  phase: number;
  speed: number;
  visible: boolean;
  jumpUntil: number;
  action: { kind: Action; start: number } | null;
  look: PlayerLook;
}

const JUMP_MS = 500;
const TRAIL = 7;
const SKIN = ['#f1c9a5', '#d6a37c', '#b07c55', '#8d5a3b'];
const HAIR = ['#2b1d14', '#5a3a22', '#c99a4b', '#8a3b1c', '#171717'];
/** Players closer to the ball holder than this raise an arm to defend. */
const DEFEND_RANGE = 2.4;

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
  const hall = createHall(scene, teams.hall, lowQuality);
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

  const figures = createPlayerMeshes(scene, teams.players.size, lowQuality);
  const bodies = new Map<string, Body>();
  const addBody = (id: string, team: 'home' | 'away', at: Vec): Body => {
    const player = teams.players.get(id);
    const hash = [...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7);
    const body: Body = {
      team,
      x: at.x,
      z: at.z,
      target: at,
      heading: 0,
      phase: hash % 6,
      speed: 0,
      visible: true,
      jumpUntil: 0,
      action: null,
      look: {
        shirt: team === 'home' ? teams.homeColor : teams.awayColor,
        shorts: team === 'home' ? teams.homeSecondary : teams.awaySecondary,
        skin: SKIN[hash % SKIN.length]!,
        hair: HAIR[(hash >>> 3) % HAIR.length]!,
        // The floor ring shows gender, in the same colours as the 2D view.
        ring: player?.gender === 'F' ? teams.femaleColor : teams.maleColor,
        // Drawn a little larger than life, keeping the differences in height.
        scale: ((player?.heightCm ?? 178) / 180) * 1.12,
      },
    };
    bodies.set(id, body);
    return body;
  };
  const act = (id: string | null | undefined, kind: Action, start: number) => {
    const body = id ? bodies.get(id) : undefined;
    if (body) body.action = { kind, start };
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
    hall.setScore(frame.homeGoals, frame.awayGoals, now);
    const onCourt = new Set<string>();
    for (const p of frame.players) {
      onCourt.add(p.id);
      const at = toWorld(p);
      (bodies.get(p.id) ?? addBody(p.id, p.team, at)).target = at;
    }
    for (const [id, body] of bodies) body.visible = onCourt.has(id);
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
      act(shot.shooterId, 'shoot', now);
      const rebounder = !shot.scored && holderId ? bodies.get(holderId) : undefined;
      if (rebounder) {
        rebounder.jumpUntil = now + duration + JUMP_MS / 2;
        act(holderId, 'rebound', now + duration - ACTION_MS.rebound / 2);
      }
    } else if (newFlight && flight.type === 'pass') {
      const passer = frame.players.reduce<{ id: string; gap: number } | null>((best, p) => {
        const gap = Math.hypot(p.x - flight.fromX, p.y - flight.fromY);
        return !best || gap < best.gap ? { id: p.id, gap } : best;
      }, null);
      act(passer?.id, 'pass', now);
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
    controls.target.set(0, 2, 0);
    camera.position.set(mode === 'orbit' ? -18 : 0, mode === 'orbit' ? 20 : 15, mode === 'orbit' ? 30 : 26);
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
    const holder = holderId ? bodies.get(holderId) : undefined;
    figures.begin();
    for (const [id, body] of bodies) {
      const dx = (body.target.x - body.x) * ease;
      const dz = (body.target.z - body.z) * ease;
      body.x += dx;
      body.z += dz;
      const speed = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
      body.speed += (speed - body.speed) * Math.min(1, dt * 8);
      const running = body.speed > 0.7;
      // Feet keep pace with the floor, but never blur.
      body.phase += running ? Math.min(Math.hypot(dx, dz) * 3.2, dt * 16) : dt * 2;
      // Face the way you run; standing still, face the ball.
      const heading = running ? Math.atan2(dx, dz) : Math.atan2(ball.position.x - body.x, ball.position.z - body.z);
      body.heading = turnToward(body.heading, heading, dt * 9);
      if (!body.visible) continue;

      let stance: Stance = running ? 'run' : 'idle';
      if (id === holderId) stance = running ? 'run' : 'hold';
      else if (!running && holder && holder.team !== body.team && Math.hypot(holder.x - body.x, holder.z - body.z) < DEFEND_RANGE) stance = 'defend';
      let pose = stancePose(stance, body.phase);
      if (body.action) {
        const t = (now - body.action.start) / ACTION_MS[body.action.kind];
        pose = actionPose(pose, body.action.kind, t);
        if (t >= 1) body.action = null;
      }
      const left = body.jumpUntil - now;
      const lift = left > 0 && left < JUMP_MS ? Math.sin((left / JUMP_MS) * Math.PI) * 0.55 : 0;
      figures.add(body.x, lift, body.z, body.heading, pose, body.look);
    }
    figures.end();
    hall.animate(now);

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
      // Held in front of the chest.
      if (holder) {
        ball.position.set(
          holder.x + Math.sin(holder.heading) * 0.55,
          CHEST * holder.look.scale,
          holder.z + Math.cos(holder.heading) * 0.55,
        );
      }
    }
    halo.visible = !!holder && !anim;
    if (holder) halo.position.set(holder.x, 0.08, holder.z);

    if (cameraMode === 'broadcast') {
      // A TV camera on the side line that pans with the ball. Narrow screens stand further back.
      const back = Math.max(1, 1.7 / camera.aspect);
      controls.target.x += (ball.position.x * 0.75 - controls.target.x) * Math.min(1, dt * 2);
      camera.position.set(controls.target.x, 15 * back, 26 * back);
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
      figures.dispose();
      hall.dispose();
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

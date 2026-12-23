/** The home club's hall around the court, built from its venue data. */
import * as THREE from 'three';
import type { MatchFrame } from '../../engine';
import { timeLeft } from './motion';

export interface HallModel {
  name: string;
  color: string;
  homeCode: string;
  awayCode: string;
  /** Hall level 1-5. */
  level: number;
  capacity: number;
  attendance: number;
  floorTier: number;
  lightsTier: number;
  scoreboardTier: number;
  hospitalityTier: number;
}

export const FLOOR_COLORS = ['#3473ad', '#2f86c8', '#1d9bdd', '#14263c'];

/** Stand rows grow with the number of seats, as in the venue view. */
export function standRows(capacity: number): number {
  return Math.min(9, Math.max(3, Math.round((capacity - 700) / 200)));
}

function textTexture(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const write = (text: string, background: string, ink: string) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(height * 0.55)}px system-ui, sans-serif`;
    ctx.fillText(text, width / 2, height / 2, width * 0.94);
    texture.needsUpdate = true;
  };
  return { texture, write };
}

/** The last five seconds of a possession show in red. */
const shotInk = (seconds: number) => (seconds <= 5 ? '#f87171' : '#4ade80');

/** Score on top, time left and shot clock underneath. */
function boardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 448;
  canvas.height = 208;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const write = (score: string, time: string, shot: number) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 448, 208);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.font = '800 68px system-ui, sans-serif';
    ctx.fillText(score, 224, 56, 424);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 64px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(time, 24, 150, 290);
    ctx.textAlign = 'right';
    ctx.fillStyle = shotInk(shot);
    ctx.font = '800 80px ui-monospace, monospace';
    ctx.fillText(String(shot), 424, 150);
    texture.needsUpdate = true;
  };
  return { texture, write };
}

export function createHall(scene: THREE.Scene, m: HallModel, lowQuality: boolean) {
  const group = new THREE.Group();
  scene.add(group);
  const textures: THREE.Texture[] = [];
  const box = (w: number, h: number, d: number, color: THREE.ColorRepresentation, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  const rows = standRows(m.capacity);
  const hx = 26 + rows * 0.8;
  const hz = 16 + rows * 0.8;
  const height = 9 + m.level;

  box(hx * 2, 0.2, hz * 2, '#8d8d87', 0, -0.3, 0);
  box(48, 0.2, 28, '#27496b', 0, -0.11, 0).receiveShadow = true;
  box(40, 0.02, 20, FLOOR_COLORS[m.floorTier] ?? FLOOR_COLORS[0]!, 0, 0, 0).receiveShadow = true;
  for (const z of [-10, 10]) box(40, 0.03, 0.08, '#ffffff', 0, 0.02, z);
  for (const x of [-20, 0, 20]) box(0.08, 0.03, 20, '#ffffff', x, 0.02, 0);

  // Stands on four sides, one step per row.
  const seats: Array<[number, number, number]> = [];
  for (let r = 0; r < rows; r++) {
    const a = 24 + r * 0.8;
    const b = 14 + r * 0.8;
    const y = 0.5 + r * 0.4;
    for (const s of [-1, 1]) {
      box(a * 2 + 1.6, y, 0.8, '#bcb7ae', 0, y / 2, s * (b + 0.4));
      box(0.8, y, b * 2, '#bcb7ae', s * (a + 0.4), y / 2, 0);
      for (let x = -a; x <= a; x += 0.9) seats.push([x, y, s * (b + 0.4)]);
      for (let z = -b + 0.5; z <= b - 0.5; z += 0.9) seats.push([s * (a + 0.4), y, z]);
    }
  }
  // A fixed pseudo-random order, so the same seats are taken every time.
  const share = Math.min(1, m.attendance / m.capacity) * (lowQuality ? 0.5 : 1);
  const taken = seats.filter((_, i) => ((i * 7919) % 1000) / 1000 < share);
  const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.75, 0.42), new THREE.MeshLambertMaterial({ color: 0xffffff }), Math.max(1, taken.length));
  const dummy = new THREE.Object3D();
  const tones = [m.color, m.color, '#e5e7eb', '#334155'].map((c) => new THREE.Color(c));
  taken.forEach(([x, y, z], i) => {
    dummy.position.set(x, y + 0.38, z);
    dummy.updateMatrix();
    crowd.setMatrixAt(i, dummy.matrix);
    crowd.setColorAt(i, tones[(i * 31) % tones.length]!);
  });
  crowd.count = taken.length;
  group.add(crowd);

  // Walls face inward, so a camera outside the hall looks straight through them.
  const wall = (width: number, x: number, z: number, turn: number) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshLambertMaterial({ color: '#3b4456' }));
    mesh.position.set(x, height / 2 - 0.2, z);
    mesh.rotation.y = turn;
    group.add(mesh);
    // A band in the club colour and the lamps under the roof.
    const band = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.9), new THREE.MeshBasicMaterial({ color: m.color }));
    band.position.set(x, height - 3.4, z);
    band.rotation.y = turn;
    band.translateZ(0.05);
    group.add(band);
    for (let i = -2; i <= 2; i++) {
      const lamp = new THREE.Mesh(new THREE.PlaneGeometry(1.6 + m.lightsTier * 0.3, 0.45), new THREE.MeshBasicMaterial({ color: m.lightsTier ? '#fff3b0' : '#a8a29e' }));
      lamp.position.set(x, height - 0.9, z);
      lamp.rotation.y = turn;
      lamp.translateZ(0.05);
      lamp.translateX((i * width) / 6);
      group.add(lamp);
    }
  };
  wall(hx * 2, 0, -hz, 0);
  wall(hx * 2, 0, hz, Math.PI);
  wall(hz * 2, -hx, 0, Math.PI / 2);
  wall(hz * 2, hx, 0, -Math.PI / 2);

  const sign = (width: number, h: number, pixels: [number, number], x: number, y: number) => {
    const t = textTexture(...pixels);
    textures.push(t.texture);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, h), new THREE.MeshBasicMaterial({ map: t.texture }));
    mesh.position.set(x, y, -hz + 0.1);
    group.add(mesh);
    return t.write;
  };
  sign(16, 1.6, [640, 64], 0, height - 2.2)(m.name, m.color, '#ffffff');
  const size = 1 + m.scoreboardTier * 0.18;
  const board = boardTexture();
  textures.push(board.texture);
  const scoreboard = new THREE.Mesh(new THREE.PlaneGeometry(7 * size, 3.25 * size), new THREE.MeshBasicMaterial({ map: board.texture }));
  scoreboard.position.set(-13, height - 5.4, -hz + 0.12);
  group.add(scoreboard);

  // A shot clock on a post behind each end line. Sprites turn to face any camera.
  const shotClock = textTexture(128, 96);
  textures.push(shotClock.texture);
  const clockMaterial = new THREE.SpriteMaterial({ map: shotClock.texture });
  for (const x of [-22, 22]) {
    box(0.12, 2.2, 0.12, '#64748b', x, 1.1, -6);
    const sprite = new THREE.Sprite(clockMaterial);
    sprite.position.set(x, 2.8, -6);
    sprite.scale.set(2, 1.5, 1);
    group.add(sprite);
  }

  // Hospitality: a lit balcony on the far wall that widens with each tier.
  if (m.hospitalityTier > 0) {
    const width = 6 + m.hospitalityTier * 3;
    box(width, 0.3, 2.2, '#e2e8f0', 13, height - 6.6, -hz + 1.1);
    box(width, 1.6, 0.2, '#fde68a', 13, height - 5.7, -hz + 0.2);
    box(width, 0.8, 0.1, '#94a3b8', 13, height - 6.1, -hz + 2.2);
  }
  // Team benches along the camera side of the court.
  for (const s of [-1, 1]) box(7, 0.5, 0.7, s < 0 ? m.color : '#64748b', s * 9, 0.25, 12);

  let score = '';
  let shown = '';
  let cheerUntil = 0;
  return {
    setBoard: (frame: MatchFrame, now: number) => {
      const next = `${m.homeCode} ${frame.homeGoals} - ${frame.awayGoals} ${m.awayCode}`;
      if (score && next !== score) cheerUntil = now + 1200;
      score = next;
      const time = timeLeft(frame.half, frame.second);
      const shot = Math.ceil(frame.shotClock);
      // Redraw only when something on the boards changes.
      const key = `${next}|${time}|${shot}`;
      if (key === shown) return;
      shown = key;
      board.write(next, time, shot);
      shotClock.write(String(shot), '#0f172a', shotInk(shot));
    },
    /** The crowd jumps after a goal. */
    animate: (now: number) => {
      crowd.position.y = now < cheerUntil ? Math.abs(Math.sin(now / 90)) * 0.25 : 0;
    },
    dispose: () => {
      group.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      clockMaterial.dispose();
      crowd.dispose();
      for (const t of textures) t.dispose();
      scene.remove(group);
    },
  };
}

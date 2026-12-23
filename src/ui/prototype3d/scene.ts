/** Three.js renderer for the 3D match prototype. Loaded only on the prototype route. */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { KORF, KORF_HEIGHT, sequenceAt } from './sim';

export type Quality = 'high' | 'low';
export type CameraMode = 'broadcast' | 'orbit';

export interface Metrics {
  fps: number;
  drawCalls: number;
  triangles: number;
  label: string;
  goals: number;
}

export function createMatchScene(
  host: HTMLElement,
  quality: Quality,
  onMetrics: (m: Metrics) => void,
  fullMatch = false,
  onFrame?: (ms: number) => void,
) {
  const renderer = new THREE.WebGLRenderer({ antialias: quality === 'high' });
  renderer.setPixelRatio(quality === 'high' ? Math.min(window.devicePixelRatio, 1.75) : 1);
  renderer.shadowMap.enabled = quality === 'high';
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(9, 1.5, 0);
  controls.maxPolarAngle = Math.PI * 0.48;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(4, 20, 8);
  sun.castShadow = quality === 'high';
  sun.shadow.camera.left = sun.shadow.camera.bottom = -24;
  sun.shadow.camera.right = sun.shadow.camera.top = 24;
  scene.add(sun);

  const mat = (color: number) => new THREE.MeshLambertMaterial({ color });
  const add = (geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, mat(color));
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  };
  add(new THREE.BoxGeometry(48, 0.2, 28), 0x27496b, 0, -0.11, 0).receiveShadow = true;
  add(new THREE.BoxGeometry(40, 0.02, 20), 0x2f7fc4, 0, 0, 0).receiveShadow = true;
  for (const z of [-10, 10]) add(new THREE.BoxGeometry(40, 0.03, 0.08), 0xffffff, 0, 0.02, z);
  for (const x of [-20, 0, 20]) add(new THREE.BoxGeometry(0.08, 0.03, 20), 0xffffff, x, 0.02, 0);
  for (const side of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.06, 0.06, KORF_HEIGHT, 8), 0xcbd5e1, side * (KORF.x + 0.25), KORF_HEIGHT / 2, KORF.z);
    const basket = add(new THREE.CylinderGeometry(0.25, 0.25, 0.25, 20, 1, true), 0xfacc15, side * KORF.x, KORF_HEIGHT - 0.125, KORF.z);
    (basket.material as THREE.Material).side = THREE.DoubleSide;
  }

  // A full match has 8 against 8: the second four of each side mirror on the other half.
  const half = sequenceAt(0).players;
  const bodies = (fullMatch ? [...half, ...half] : half).map((p) => {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, p.female ? 0.85 : 0.95, 4, 10), mat(p.attacker ? 0xdc2626 : 0xf8fafc));
    body.position.y = 0.85;
    // The women wear a yellow band, so the matching rule is readable.
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), mat(p.female ? 0xfacc15 : 0x8d6e63));
    head.position.y = 1.75;
    body.castShadow = head.castShadow = true;
    group.add(body, head);
    scene.add(group);
    return group;
  });
  const ball = add(new THREE.SphereGeometry(0.115, 16, 12), 0xfde047, 0, 0, 0);
  ball.castShadow = true;

  let cameraMode: CameraMode = 'broadcast';
  const setCamera = (mode: CameraMode) => {
    cameraMode = mode;
    controls.enabled = mode === 'orbit';
    camera.position.set(mode === 'orbit' ? -4 : 9, mode === 'orbit' ? 9 : 8, mode === 'orbit' ? 14 : 22);
    controls.target.set(9, 1.5, 0);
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

  let frame = 0;
  let playing = true;
  let time = 0;
  let last = performance.now();
  let frames = 0;
  let since = last;
  let fps = 0;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    if (now > last) onFrame?.(now - last);
    last = now;
    if (playing) time += dt;
    const state = sequenceAt(time);
    bodies.forEach((body, i) => {
      const p = state.players[i % state.players.length]!;
      body.position.set(i < state.players.length ? p.pos.x : -p.pos.x, p.pos.y, p.pos.z);
    });
    ball.position.set(state.ball.x, state.ball.y, state.ball.z);
    if (cameraMode === 'broadcast') {
      // Slow pan that follows the ball, like a TV camera on the side line.
      controls.target.x += (state.ball.x - controls.target.x) * Math.min(1, dt * 2);
      camera.lookAt(controls.target);
    } else controls.update();
    renderer.render(scene, camera);
    frames++;
    if (now - since >= 500) {
      fps = Math.round((frames * 1000) / (now - since));
      frames = 0;
      since = now;
      onMetrics({ fps, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, label: state.label, goals: state.goals });
    }
  };
  frame = requestAnimationFrame(loop);

  return {
    setCamera,
    setPlaying: (value: boolean) => (playing = value),
    dispose: () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

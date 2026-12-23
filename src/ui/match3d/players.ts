/** Jointed players. All bodies share a few instanced meshes, so 16 of them stay cheap to draw. */
import * as THREE from 'three';
import type { Pose } from './pose';

export interface PlayerLook {
  shirt: string;
  shorts: string;
  skin: string;
  hair: string;
  ring: string;
  /** Body size, 1 = 1.80 m. */
  scale: number;
}

type Shape = 'torso' | 'hips' | 'head' | 'hair' | 'upperArm' | 'forearm' | 'thigh' | 'shin' | 'shoe' | 'ring';
type Paint = 'shirt' | 'shorts' | 'skin' | 'hair' | 'ring' | 'shoe';

const HIP = 0.95;

export function createPlayerMeshes(scene: THREE.Scene, capacity: number, lowQuality: boolean) {
  const sides = lowQuality ? 6 : 10;
  const limb = (radius: number, length: number) => {
    const g = new THREE.CapsuleGeometry(radius, length - radius, 3, sides);
    // Limbs hang from their joint.
    g.translate(0, -length / 2, 0);
    return g;
  };
  const geometries: Record<Shape, THREE.BufferGeometry> = {
    torso: new THREE.CapsuleGeometry(0.19, 0.36, 4, sides).scale(1.1, 1, 0.75),
    hips: new THREE.CylinderGeometry(0.19, 0.2, 0.24, sides).scale(1, 1, 0.75),
    head: new THREE.SphereGeometry(0.14, sides + 2, sides),
    hair: new THREE.SphereGeometry(0.15, sides + 2, sides, 0, Math.PI * 2, 0, Math.PI * 0.55),
    upperArm: limb(0.062, 0.32),
    forearm: limb(0.052, 0.34),
    thigh: limb(0.095, 0.45),
    shin: limb(0.07, 0.45),
    shoe: new THREE.BoxGeometry(0.14, 0.09, 0.28),
    ring: new THREE.TorusGeometry(0.46, 0.05, 6, 24).rotateX(Math.PI / 2),
  };

  // The skeleton is never added to the scene: it only works out where each part goes.
  const root = new THREE.Object3D();
  const node = (parent: THREE.Object3D, x: number, y: number, z = 0) => {
    const n = new THREE.Object3D();
    n.position.set(x, y, z);
    parent.add(n);
    return n;
  };
  const parts: Array<{ shape: Shape; paint: Paint; node: THREE.Object3D }> = [];
  const part = (shape: Shape, paint: Paint, parent: THREE.Object3D, y = 0, z = 0) => parts.push({ shape, paint, node: node(parent, 0, y, z) });

  const ring = node(root, 0, 0.05);
  part('ring', 'ring', ring);
  const pelvis = node(root, 0, HIP);
  part('hips', 'shorts', pelvis);
  const chest = node(pelvis, 0, 0.08);
  part('torso', 'shirt', chest, 0.3);
  part('head', 'skin', chest, 0.74);
  part('hair', 'hair', chest, 0.76, -0.01);
  const arms = [-1, 1].map((side) => {
    const shoulder = node(chest, side * 0.27, 0.5);
    part('upperArm', 'shirt', shoulder);
    const elbow = node(shoulder, 0, -0.32);
    part('forearm', 'skin', elbow);
    return { shoulder, elbow };
  });
  const legs = [-1, 1].map((side) => {
    const hip = node(pelvis, side * 0.11, -0.04);
    part('thigh', 'shorts', hip);
    const knee = node(hip, 0, -0.43);
    part('shin', 'skin', knee);
    part('shoe', 'shoe', knee, -0.45, 0.06);
    return { hip, knee };
  });

  const white = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const meshes = new Map<Shape, THREE.InstancedMesh>();
  for (const shape of Object.keys(geometries) as Shape[]) {
    const perPlayer = parts.filter((p) => p.shape === shape).length;
    const mesh = new THREE.InstancedMesh(geometries[shape], white, capacity * perPlayer);
    mesh.frustumCulled = false;
    mesh.castShadow = !lowQuality && shape !== 'ring';
    mesh.count = 0;
    meshes.set(shape, mesh);
    scene.add(mesh);
  }

  const used = new Map<Shape, number>();
  const color = new THREE.Color();

  return {
    begin: () => used.clear(),
    add: (x: number, lift: number, z: number, heading: number, pose: Pose, look: PlayerLook) => {
      root.position.set(x, 0, z);
      root.rotation.y = heading;
      root.scale.setScalar(look.scale);
      ring.position.y = 0.05;
      pelvis.position.y = HIP + pose.bob + lift / look.scale;
      chest.rotation.x = pose.lean;
      const armAngles = [pose.leftArm, pose.rightArm];
      const elbowAngles = [pose.leftElbow, pose.rightElbow];
      arms.forEach((a, i) => {
        a.shoulder.rotation.x = -armAngles[i]!;
        a.elbow.rotation.x = -elbowAngles[i]!;
      });
      const hipAngles = [pose.leftHip, pose.rightHip];
      const kneeAngles = [pose.leftKnee, pose.rightKnee];
      legs.forEach((l, i) => {
        l.hip.rotation.x = -hipAngles[i]!;
        l.knee.rotation.x = kneeAngles[i]!;
      });
      root.updateMatrixWorld(true);
      for (const p of parts) {
        const mesh = meshes.get(p.shape)!;
        const index = used.get(p.shape) ?? 0;
        mesh.setMatrixAt(index, p.node.matrixWorld);
        mesh.setColorAt(index, color.set(p.paint === 'shoe' ? '#f1f5f9' : look[p.paint]));
        used.set(p.shape, index + 1);
      }
    },
    end: () => {
      for (const [shape, mesh] of meshes) {
        mesh.count = used.get(shape) ?? 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
    dispose: () => {
      for (const mesh of meshes.values()) mesh.dispose();
      for (const g of Object.values(geometries)) g.dispose();
      white.dispose();
    },
  };
}

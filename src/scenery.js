import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { beachPlan, driftwoodPlan } from './beachplan.js';

const dummy = new THREE.Object3D();

// Per-model color variation. Instance colors multiply the texture, so values near white keep the kit's look.
const TINTS = {
  Grass_Wispy_Tall: (random, color) => color.setHSL(0.11 + random() * 0.03, 0.35, 0.72 + random() * 0.2),
  Grass_Wispy_Short: (random, color) => color.setHSL(0.11 + random() * 0.03, 0.35, 0.72 + random() * 0.2),
  // Sun and salt bleach dead wood, so it is paler than the kit's bark.
  DeadTree_4: (random, color) => color.setRGB(2.2, 2.1, 1.95),
  // The rock texture was desaturated when packed, so a slight warm tint is all it needs.
  ...Object.fromEntries(['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'].map((name) => [name, (random, color) => color.setRGB(1, 0.97, 0.92).multiplyScalar(0.85 + random() * 0.25)])),
};

// Every mesh in a model becomes one InstancedMesh, so a model with bark and leaves draws in two calls however many copies there are.
const instance = (scene, items, name) => {
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse((node) => { if (node.isMesh) meshes.push(node); });
  let seed = name.length * 7919;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const color = new THREE.Color();
  return meshes.map((mesh) => {
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    const instanced = new THREE.InstancedMesh(geometry, mesh.material, items.length);
    items.forEach((item, i) => {
      dummy.position.set(item.x, item.y, item.z);
      dummy.rotation.set(item.tilt, item.turn, item.roll, 'YXZ');
      dummy.scale.setScalar(item.scale);
      dummy.updateMatrix();
      instanced.setMatrixAt(i, dummy.matrix);
      (TINTS[name] ?? ((r, c) => c.setRGB(1, 1, 1)))(random, color);
      instanced.setColorAt(i, color);
    });
    instanced.castShadow = true;
    instanced.receiveShadow = true;
    instanced.computeBoundingSphere();
    return instanced;
  });
};

// A bleached log: a tapered trunk with a gentle bend and two broken-off branch stubs. Its length runs along x.
const createLog = ({ length }) => {
  const trunk = new THREE.CylinderGeometry(0.11, 0.17, length, 9, 6).rotateZ(Math.PI / 2);
  const position = trunk.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const along = position.getX(i) / length;
    position.setZ(i, position.getZ(i) + 0.18 * Math.sin(along * Math.PI));
  }
  const stub = (at, angle, size) => new THREE.CylinderGeometry(0.03, 0.06, size, 6).translate(0, size / 2, 0).rotateZ(angle).translate(at * length, 0.05, 0.14 * Math.sin((at + 0.5) * Math.PI));
  const geometry = mergeGeometries([trunk.toNonIndexed(), stub(0.18, -0.9, 0.45).toNonIndexed(), stub(-0.25, 0.7, 0.32).toNonIndexed()]);
  geometry.computeVertexNormals();
  return geometry;
};

const DRIFTWOOD_COLOR = 0xa39581;

// Logs lie half a radius into the sand, as if the tide had pushed them there.
const createDriftwood = (highTide) => {
  const material = new THREE.MeshStandardMaterial({ color: DRIFTWOOD_COLOR, roughness: 1, flatShading: true });
  return driftwoodPlan(highTide).map((log) => {
    const mesh = new THREE.Mesh(createLog(log), material);
    mesh.position.set(log.x, log.y + 0.05, log.z);
    mesh.rotation.y = log.turn;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  });
};

// Dune grass, beach morning glory, yuccas, shrubs, pines, dead trees, driftwood and rocks from the Stylized Nature MegaKit.
export const createScenery = (models, counts, highTide) => {
  const plan = beachPlan(counts, highTide);
  const byModel = plan.reduce((groups, item) => ({ ...groups, [item.model]: [...(groups[item.model] ?? []), item] }), {});
  const group = new THREE.Group();
  Object.entries(byModel).forEach(([name, items]) => group.add(...instance(models[name].scene, items, name)));
  group.add(...createDriftwood(highTide));
  return group;
};

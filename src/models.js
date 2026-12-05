import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BEACH_MODELS } from './beachplan.js';

const loader = new GLTFLoader();
const load = (name) => loader.loadAsync(`assets/models/${name}.glb`);

const colored = (mesh) => {
  const geometry = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrixWorld);
  const { position, normal } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) colors.set([mesh.material.color.r, mesh.material.color.g, mesh.material.color.b], i * 3);
  const flat = new THREE.BufferGeometry();
  flat.setAttribute('position', position);
  flat.setAttribute('normal', normal);
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
};

// Merges a colored static model into one geometry, length 1 along z, resting on y = 0.
const mergedUnitLength = (scene) => {
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse((node) => { if (node.isMesh) meshes.push(colored(node)); });
  const geometry = mergeGeometries(meshes);
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const scale = 1 / (max.z - min.z);
  geometry.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2);
  geometry.scale(scale, scale, scale);
  return geometry;
};

export const loadModels = async () => {
  const names = ['turtle-backup', 'gull-backup', 'raccoon', 'volunteer-clips', 'volunteer-clips-2', 'volunteer-male', 'hair-parted', 'volunteer-female', 'hair-buns'];
  const [turtle, gull, raccoon, clips, moreClips, male, parted, female, buns] = await Promise.all(names.map(load));
  const beach = await Promise.all(BEACH_MODELS.map((name) => loader.loadAsync(`assets/models/beach/${name}.glb`)));
  return {
    turtle: mergedUnitLength(turtle.scene), gull, raccoon,
    // Quaternius's base characters and animation library share one skeleton, so the clips play on both volunteers.
    volunteerClips: [...clips.animations, ...moreClips.animations],
    volunteers: [{ body: male, hair: parted }, { body: female, hair: buns }],
    beach: Object.fromEntries(BEACH_MODELS.map((name, i) => [name, beach[i]])),
  };
};

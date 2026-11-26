// Copies a GLB, keeping only the named animation clips, and drops the buffer data the removed clips used.
// --no-mesh also drops the model, leaving only the skeleton and the clips, for animation files whose clips play on another model.
// Usage: node scripts/keep-clips.mjs <in.glb> <out.glb> [--no-mesh] Clip_One Clip_Two ...
import { readFileSync, writeFileSync } from 'node:fs';

const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const pad4 = (n) => (n + 3) & ~3;

const readGlb = (bytes) => {
  const jsonLength = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8'));
  const binStart = 20 + jsonLength;
  const bin = bytes.subarray(binStart + 8, binStart + 8 + bytes.readUInt32LE(binStart));
  return { json, bin };
};

const chunk = (type, data, fill) => {
  const padded = Buffer.alloc(pad4(data.length), fill);
  data.copy(padded);
  const header = Buffer.alloc(8);
  header.writeUInt32LE(padded.length, 0);
  header.writeUInt32LE(type, 4);
  return Buffer.concat([header, padded]);
};

const writeGlb = (json, bin) => {
  const body = Buffer.concat([chunk(JSON_CHUNK, Buffer.from(JSON.stringify(json)), 0x20), chunk(BIN_CHUNK, bin, 0)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([header, body]);
};

// Pure: the accessor indices that the meshes, skins and kept clips still reference.
const usedAccessors = (json) => {
  const used = new Set();
  (json.meshes ?? []).forEach((mesh) => mesh.primitives.forEach((p) => {
    Object.values(p.attributes).forEach((a) => used.add(a));
    if (p.indices !== undefined) used.add(p.indices);
    (p.targets ?? []).forEach((t) => Object.values(t).forEach((a) => used.add(a)));
  }));
  (json.skins ?? []).forEach((s) => { if (s.inverseBindMatrices !== undefined) used.add(s.inverseBindMatrices); });
  (json.animations ?? []).forEach((a) => a.samplers.forEach((s) => { used.add(s.input); used.add(s.output); }));
  return used;
};

// Pure: a new json and binary chunk with only the used accessors, each in its own buffer view.
const compact = (json, bin) => {
  const used = [...usedAccessors(json)].sort((a, b) => a - b);
  const remap = new Map(used.map((old, i) => [old, i]));
  const pieces = [];
  let offset = 0;
  const bufferViews = [];
  const accessors = used.map((old, i) => {
    const accessor = json.accessors[old];
    const view = json.bufferViews[accessor.bufferView];
    const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const size = view.byteStride ? view.byteStride * accessor.count : view.byteLength - (accessor.byteOffset ?? 0);
    const data = bin.subarray(start, start + size);
    pieces.push(data, Buffer.alloc(pad4(data.length) - data.length));
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.length, ...(view.byteStride ? { byteStride: view.byteStride } : {}), ...(view.target ? { target: view.target } : {}) });
    offset += pad4(data.length);
    const { byteOffset, ...rest } = accessor;
    return { ...rest, bufferView: i };
  });
  const at = (index) => remap.get(index);
  const meshes = (json.meshes ?? []).map((mesh) => ({
    ...mesh,
    primitives: mesh.primitives.map((p) => ({
      ...p,
      attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, v]) => [k, at(v)])),
      ...(p.indices !== undefined ? { indices: at(p.indices) } : {}),
      ...(p.targets ? { targets: p.targets.map((t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, at(v)]))) } : {}),
    })),
  }));
  const skins = (json.skins ?? []).map((s) => (s.inverseBindMatrices !== undefined ? { ...s, inverseBindMatrices: at(s.inverseBindMatrices) } : s));
  const animations = (json.animations ?? []).map((a) => ({ ...a, samplers: a.samplers.map((s) => ({ ...s, input: at(s.input), output: at(s.output) })) }));
  const out = Buffer.concat(pieces);
  return { json: { ...json, accessors, bufferViews, meshes, skins, animations, buffers: [{ byteLength: out.length }] }, bin: out };
};

// Pure: the json without meshes, skins or materials. Nodes keep their names and transforms, so clips still find their bones.
const withoutMeshes = (json) => ({
  ...json,
  nodes: json.nodes.map(({ mesh, skin, ...node }) => node),
  meshes: [], skins: [], materials: [], textures: [], images: [], samplers: [],
});

const [input, output, ...rest] = process.argv.slice(2);
const noMesh = rest.includes('--no-mesh');
const keep = rest.filter((arg) => arg !== '--no-mesh');
if (!input || !output || keep.length === 0) {
  console.error('usage: node scripts/keep-clips.mjs <in.glb> <out.glb> Clip ...');
  process.exit(1);
}
const { json, bin } = readGlb(readFileSync(input));
if (json.images?.length) throw new Error('this script does not handle embedded images');
const missing = keep.filter((name) => !json.animations.some((a) => a.name === name));
if (missing.length) throw new Error(`no clip named ${missing.join(', ')}`);
const clipsOnly = { ...json, animations: json.animations.filter((a) => keep.includes(a.name)) };
const kept = noMesh ? withoutMeshes(clipsOnly) : clipsOnly;
const result = compact(kept, bin);
writeFileSync(output, writeGlb(result.json, result.bin));
console.log(`${output}: ${result.json.animations.map((a) => a.name).join(', ')} (${(result.bin.length / 1e6).toFixed(2)} MB)`);

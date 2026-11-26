// Packs a .gltf with its .bin and images into one .glb. Images come from --images <dir>, matched by the file name the .gltf uses,
// so a folder of resized copies can stand in for the originals. --drop-roughness removes roughness maps, which matter little at a distance.
// Usage: node scripts/pack-gltf.mjs <in.gltf> <out.glb> --images <dir> [--drop-roughness]
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';

const pad4 = (n) => (n + 3) & ~3;
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

const chunk = (type, data, fill) => {
  const padded = Buffer.alloc(pad4(data.length), fill);
  data.copy(padded);
  const header = Buffer.alloc(8);
  header.writeUInt32LE(padded.length, 0);
  header.writeUInt32LE(type, 4);
  return Buffer.concat([header, padded]);
};

const glb = (json, bin) => {
  const body = Buffer.concat([chunk(0x4e4f534a, Buffer.from(JSON.stringify(json)), 0x20), chunk(0x004e4942, bin, 0)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([header, body]);
};

// Pure: the material without its roughness texture, and the texture indices nothing uses any more.
const withoutRoughness = (material) => {
  const { metallicRoughnessTexture, ...pbr } = material.pbrMetallicRoughness ?? {};
  return { ...material, pbrMetallicRoughness: { ...pbr, ...(metallicRoughnessTexture ? { roughnessFactor: pbr.roughnessFactor ?? 0.8 } : {}) } };
};

const usedTextures = (materials) => new Set(materials.flatMap((m) => [
  m.normalTexture?.index, m.emissiveTexture?.index, m.occlusionTexture?.index,
  m.pbrMetallicRoughness?.baseColorTexture?.index, m.pbrMetallicRoughness?.metallicRoughnessTexture?.index,
]).filter((i) => i !== undefined));

const args = process.argv.slice(2);
const [input, output] = args;
const imageDir = args[args.indexOf('--images') + 1];
if (!input || !output || !args.includes('--images')) {
  console.error('usage: node scripts/pack-gltf.mjs <in.gltf> <out.glb> --images <dir> [--drop-roughness]');
  process.exit(1);
}
const source = JSON.parse(readFileSync(input, 'utf8'));
const materials = args.includes('--drop-roughness') ? source.materials.map(withoutRoughness) : source.materials;
const keepTextures = [...usedTextures(materials)].sort((a, b) => a - b);
const textureIndex = new Map(keepTextures.map((old, i) => [old, i]));
const keepImages = [...new Set(keepTextures.map((t) => source.textures[t].source))].sort((a, b) => a - b);
const imageIndex = new Map(keepImages.map((old, i) => [old, i]));

const geometry = readFileSync(join(dirname(input), source.buffers[0].uri));
if (source.buffers.length !== 1) throw new Error('expected one buffer');
const imageFiles = keepImages.map((i) => {
  // A resized copy may have a different extension, so match on the name without it.
  const stem = basename(source.images[i].uri, extname(source.images[i].uri));
  const found = ['.jpg', '.png'].map((ext) => join(imageDir, stem + ext)).find((path) => { try { readFileSync(path); return true; } catch { return false; } });
  if (!found) throw new Error(`no image for ${source.images[i].uri} in ${imageDir}`);
  return { path: found, data: readFileSync(found) };
});

let offset = pad4(geometry.length);
const imageViews = imageFiles.map(({ data }) => {
  const view = { buffer: 0, byteOffset: offset, byteLength: data.length };
  offset += pad4(data.length);
  return view;
});
const bin = Buffer.concat([geometry, Buffer.alloc(pad4(geometry.length) - geometry.length), ...imageFiles.flatMap(({ data }) => [data, Buffer.alloc(pad4(data.length) - data.length)])]);

const remapTexture = (ref) => (ref ? { ...ref, index: textureIndex.get(ref.index) } : undefined);
const json = {
  ...source,
  buffers: [{ byteLength: bin.length }],
  bufferViews: [...source.bufferViews, ...imageViews],
  images: imageFiles.map(({ path }, i) => ({ name: basename(path), mimeType: MIME[extname(path)], bufferView: source.bufferViews.length + i })),
  textures: keepTextures.map((t) => ({ ...source.textures[t], source: imageIndex.get(source.textures[t].source) })),
  materials: materials.map((m) => JSON.parse(JSON.stringify({
    ...m,
    normalTexture: remapTexture(m.normalTexture),
    pbrMetallicRoughness: m.pbrMetallicRoughness && {
      ...m.pbrMetallicRoughness,
      baseColorTexture: remapTexture(m.pbrMetallicRoughness.baseColorTexture),
      metallicRoughnessTexture: remapTexture(m.pbrMetallicRoughness.metallicRoughnessTexture),
    },
  }))),
};
writeFileSync(output, glb(json, bin));
console.log(`${output}: ${(bin.length / 1e6).toFixed(2)} MB, images ${imageFiles.map(({ path }) => basename(path)).join(', ')}`);

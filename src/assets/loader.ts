import * as THREE from "three";
import { buildModel, type BuiltModel, type ModelDef } from "./modelBuilder";

const TILE = new Set([
  "floor_planks.png",
  "snow_ground.png",
  "road_snow.png",
  "log_bark.png",
  "wood_counter.png",
  "wood_trim.png",
  "conveyor_slats.png",
  "conveyor_rail.png",
  "stone.png",
  "iron.png",
]);

const TEXTURES = [
  "floor_planks.png",
  "log_bark.png",
  "log_top.png",
  "snow_ground.png",
  "wood_counter.png",
  "wood_trim.png",
  "pad_base.png",
  "pad_brackets.png",
  "pad_icons.png",
  "digits_atlas.png",
  "cash_icon.png",
  "bill.png",
  "mug.png",
  "choc_bar.png",
  "bubble_customer.png",
  "bubble_cauldron.png",
  "hero_atlas.png",
  "chef_atlas.png",
  "customer_atlas.png",
  "car_atlas.png",
  "iron.png",
  "cocoa_swirl.png",
  "flame_sheet.png",
  "road_snow.png",
  "conveyor_slats.png",
  "conveyor_rail.png",
  "beam_streaks.png",
  "beam_flame.png",
  "beam_floor.png",
  "ring_glow.png",
  "glow_radial.png",
  "trail.png",
  "puff.png",
  "steam.png",
  "headlight_cone.png",
  "snowflake.png",
  "stone.png",
  "gate_panel.png",
  "menu_board.png",
  "lantern_glass.png",
  "pine_snow.png",
];

const MODELS = [
  "hero",
  "chef",
  "customer",
  "car",
  "cauldron",
  "fire_pit",
  "lantern",
  "menu_board",
  "crate",
  "cash_tray",
  "choc_tray",
  "input_bin",
  "gate",
  "pine",
  "bar",
  "mug",
  "bill",
  "log_post",
];

export type Assets = {
  tex: Map<string, THREE.Texture>;
  models: Map<string, ModelDef>;
};

function prep(tex: THREE.Texture, file: string) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (TILE.has(file)) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

export async function loadAssets(): Promise<Assets> {
  const loader = new THREE.TextureLoader();
  const tex = new Map<string, THREE.Texture>();
  await Promise.all(
    TEXTURES.map(async (file) => {
      try {
        const t = prep(await loader.loadAsync(`/assets/textures/${file}`), file);
        tex.set(file, t);
        tex.set(file.replace(/\.png$/, ""), t);
      } catch {
        /* missing art falls back to flat colour in the caller */
      }
    }),
  );
  const models = new Map<string, ModelDef>();
  await Promise.all(
    MODELS.map(async (name) => {
      try {
        const res = await fetch(`/assets/models/${name}.json`);
        if (!res.ok) return;
        models.set(name, (await res.json()) as ModelDef);
      } catch {
        /* placeholder capsule */
      }
    }),
  );
  return { tex, models };
}

export function textureOf(assets: Assets, file: string) {
  return assets.tex.get(file) ?? assets.tex.get(file.replace(/\.png$/, "")) ?? null;
}

export function buildNamed(assets: Assets, name: string): BuiltModel | null {
  const def = assets.models.get(name);
  if (!def) return null;
  const maps = new Map<string, THREE.Texture>();
  let w = 1024;
  let h = 1024;
  if (def.textures) {
    for (const [key, file] of Object.entries(def.textures)) {
      const t = textureOf(assets, file);
      if (!t) continue;
      maps.set(key, t);
      const img = t.image as { width?: number; height?: number } | undefined;
      if (img?.width && img?.height) {
        w = img.width;
        h = img.height;
      }
    }
  }
  return buildModel(def, maps, { w, h });
}

/** Geometry centred on its bounding-box centre, for instancing. */
export function centeredGeometry(built: BuiltModel) {
  built.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(built.root.matrixWorld).invert();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  for (const mesh of built.meshes) {
    if (!mesh.visible) continue;
    const g = mesh.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
    geos.push(g);
    mats.push(mesh.material as THREE.Material);
  }
  if (!geos.length) return null;
  const merged = geos.length === 1 ? geos[0] : mergeGeos(geos);
  merged.computeBoundingBox();
  const c = merged.boundingBox!.getCenter(new THREE.Vector3());
  merged.translate(-c.x, -c.y, -c.z);
  return { geo: merged, mat: mats[0] };
}

function mergeGeos(geos: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry();
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  for (const g of geos) {
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    const u = g.getAttribute("uv");
    const idx = g.getIndex();
    const push = (i: number) => {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      if (n) normals.push(n.getX(i), n.getY(i), n.getZ(i));
      if (u) uvs.push(u.getX(i), u.getY(i));
      else uvs.push(0, 0);
    };
    if (idx) for (let i = 0; i < idx.count; i++) push(idx.getX(i));
    else for (let i = 0; i < p.count; i++) push(i);
  }
  out.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  if (normals.length) out.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return out;
}

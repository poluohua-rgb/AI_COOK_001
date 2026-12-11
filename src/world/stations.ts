import * as THREE from "three";
import layout from "../data/layout.json";
import timeline from "../data/timeline.json";
import { buildNamed, textureOf, type Assets } from "../assets/loader";
import { clamp, popOvershoot } from "../util/math";
import { cocoaAngle, triggerGreen } from "../sim/phase";
import { padNumber } from "../sim/ledger";

type PadId = "pad1" | "pad2" | "pad3" | "pad4";

type PadVis = { visible: number[]; popIn: number[] | null; vanish: number[] | null };

export type Stations = {
  group: THREE.Group;
  cocoa: THREE.Object3D | null;
  pads: { id: PadId; root: THREE.Group; label: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; shown: number }[];
  triggerBrackets: THREE.Mesh;
  update: (t: number) => void;
};

const S = 256;

export function createStations(assets: Assets): Stations {
  const group = new THREE.Group();
  const cauldron = buildNamed(assets, "cauldron");
  let cocoa: THREE.Object3D | null = null;
  if (cauldron) {
    const c = layout.objects.find((o) => o.id === "cauldron")!;
    cauldron.root.position.set(c.pos![0], 0, c.pos![2]);
    cocoa = cauldron.joints.get("cocoa") ?? null;
    group.add(cauldron.root);
  }
  const bin = buildNamed(assets, "input_bin");
  if (bin) {
    const o = layout.objects.find((x) => x.id === "input_bin")!;
    bin.root.position.set((o.box!.x[0] + o.box!.x[1]) / 2, 0, (o.box!.z[0] + o.box!.z[1]) / 2);
    group.add(bin.root);
  }

  const baseTex = textureOf(assets, "pad_base.png");
  const bracketTex = textureOf(assets, "pad_brackets.png");
  const pads: Stations["pads"] = [];
  for (const p of layout.upgradePads) {
    const root = new THREE.Group();
    root.position.set(p.pos[0], 0.012, p.pos[1]);
    root.add(decal(p.size, baseTex, "#9E6550"));
    const brackets = decal(p.size, bracketTex, "#ffffff");
    brackets.position.y = 0.001;
    root.add(brackets);
    const canvas = document.createElement("canvas");
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext("2d")!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(p.size, p.size),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
    );
    label.rotation.x = -Math.PI / 2;
    label.position.y = 0.002;
    label.renderOrder = 1;
    root.add(label);
    group.add(root);
    const rec = {
      id: p.id as PadId,
      root,
      label: canvas,
      ctx,
      tex,
      shown: -1,
    };
    pads.push(rec);
    paintPad(assets, rec, p.cost, p.icon, p.cost);
  }

  const trigger = layout.objects.find((o) => o.id === "trigger_pad")!;
  const triggerRoot = new THREE.Group();
  triggerRoot.position.set(trigger.pos![0], 0.012, trigger.pos![2]);
  triggerRoot.add(decal(trigger.size ?? 0.8, baseTex, "#9E6550"));
  const triggerBrackets = decal(trigger.size ?? 0.8, bracketTex, "#ffffff");
  triggerBrackets.position.y = 0.001;
  triggerRoot.add(triggerBrackets);
  triggerRoot.visible = false;
  group.add(triggerRoot);

  const update = (t: number) => {
    if (cocoa) cocoa.rotation.y = cocoaAngle(t);
    const green = triggerGreen(t);
    (triggerBrackets.material as THREE.MeshBasicMaterial).color.set(green ? "#3CF62B" : "#ffffff");
    for (const pad of pads) {
      const spec = layout.upgradePads.find((p) => p.id === pad.id)!;
      const vis = (timeline.pads as unknown as Record<string, PadVis>)[pad.id];
      const scale = padScale(vis, t);
      pad.root.visible = scale > 0.001;
      pad.root.scale.setScalar(scale);
      const spending = timeline.cash.spends.some((s) => s.pad === pad.id && t >= s.t0 && t < s.t1);
      const brackets = pad.root.children[1] as THREE.Mesh;
      (brackets.material as THREE.MeshBasicMaterial).color.set(spending ? "#5CE638" : "#ffffff");
      const n = padNumber(pad.id, spec.cost, t);
      if (n !== pad.shown) {
        pad.shown = n;
        paintPad(assets, pad, n, spec.icon, spec.cost);
        pad.tex.needsUpdate = true;
      }
    }
  };
  update(0);
  return { group, cocoa, pads, triggerBrackets, update };
}

function padScale(vis: PadVis, t: number) {
  if (vis.vanish && t >= vis.vanish[0]) {
    const u = clamp((t - vis.vanish[0]) / (vis.vanish[1] - vis.vanish[0] || 0.1), 0, 1);
    return 1 - u;
  }
  if (t < vis.visible[0]) return 0;
  if (t >= vis.visible[1]) return 0;
  if (vis.popIn && t < vis.popIn[1]) {
    const u = clamp((t - vis.popIn[0]) / (vis.popIn[1] - vis.popIn[0] || 0.3), 0, 1);
    return popOvershoot(u);
  }
  return 1;
}

function decal(size: number, map: THREE.Texture | null, color: string) {
  const mat = new THREE.MeshBasicMaterial({
    map: map ?? undefined,
    color: map ? "#ffffff" : color,
    transparent: true,
    depthWrite: false,
    opacity: map ? 1 : 0.65,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 1;
  return mesh;
}

/**
 * Architecture draws the icon in the upper half (v = −Z) and the number in the lower half.
 * The reference reads the number along +Z with glyph-up toward +X, so the canvas is
 * rotated 90° clockwise onto the decal (u = +X, v = −Z).
 */
function paintPad(assets: Assets, pad: Stations["pads"][number], value: number, icon: string | null, cost: number) {
  const src = document.createElement("canvas");
  src.width = S;
  src.height = S;
  const g = src.getContext("2d")!;
  g.clearRect(0, 0, S, S);
  const pad4 = cost >= 100;
  const pad1 = icon === "chef" && !pad4;
  const boost = pad4 ? 1.45 : pad1 ? 1.3 : 1;
  const iconMul = (icon === "conveyor" ? 1.7 : icon === "chef" ? 1.4 : 1) * (pad1 ? 1.3 : 1);
  if (icon && value > 0) {
    const icons = textureOf(assets, "pad_icons.png");
    const img = icons?.image as CanvasImageSource | undefined;
    if (img) {
      const cell = icon === "conveyor" ? 1 : 0;
      const iw = 128 * iconMul;
      const ih = 96 * iconMul;
      g.drawImage(img, cell * 128, 0, 128, 128, (S - iw) / 2, 8, iw, ih);
    }
  }
  const digits = textureOf(assets, "digits_atlas.png");
  const cash = textureOf(assets, "cash_icon.png");
  const text = String(Math.max(0, value));
  const dw = 48;
  const dh = 64;
  const scale = (cost >= 100 ? 2.2 : 0.55 * 2.6 * (icon === "chef" ? 1.4 : 1)) * boost;
  const gw = dw * scale;
  const gh = dh * scale;
  const rowW = text.length * gw;
  const cashW = 36 * (scale / 0.55);
  const row = rowW + (value > 0 ? cashW + 8 : 0);
  const fit = row > 236 ? 236 / row : 1;
  const gw2 = gw * fit;
  const gh2 = gh * fit;
  const cashW2 = cashW * fit;
  let x = (S - row * fit) / 2;
  const y = (S - gh2) / 2;
  if (value > 0 && cash?.image) {
    g.drawImage(cash.image as CanvasImageSource, x, y + gh2 * 0.15, cashW2, cashW2);
    x += cashW2 + 8 * fit;
  }
  const dimg = digits?.image as CanvasImageSource | undefined;
  if (dimg) {
    for (const ch of text) {
      const d = ch.charCodeAt(0) - 48;
      if (d >= 0 && d <= 9) g.drawImage(dimg, d * 48, 0, 48, 64, x, y, gw2, gh2);
      x += gw2;
    }
  } else {
    g.fillStyle = "#3A2018";
    g.font = "bold 48px sans-serif";
    g.textAlign = "center";
    g.fillText(text, S / 2, 200);
  }
  const ctx = pad.ctx;
  ctx.clearRect(0, 0, S, S);
  ctx.setTransform(0, 1, -1, 0, S, 0);
  ctx.drawImage(src, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

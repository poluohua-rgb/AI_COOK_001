import * as THREE from "three";
import type { BuiltModel } from "../assets/modelBuilder";
import { DEG } from "../util/math";

export function poseJoint(model: BuiltModel, id: string, x: number, y: number, z: number) {
  const node = model.joints.get(id);
  const rest = model.restRot.get(id);
  if (!node || !rest) return;
  node.rotation.set(rest.x + x, rest.y + y, rest.z + z);
}

export function resetPose(model: BuiltModel, ids: string[]) {
  for (const id of ids) poseJoint(model, id, 0, 0, 0);
}

const LIMBS = ["legL", "legR", "armL", "armR", "torso", "hips"];

export function applyLocomotion(
  model: BuiltModel,
  phase: number,
  moving: boolean,
  speed: number,
  carrying: boolean,
  idleT: number,
) {
  resetPose(model, LIMBS);
  if (moving) {
    const s = Math.sin(phase * Math.PI * 2);
    const bob = Math.abs(Math.sin(phase * Math.PI * 2)) * 0.06;
    poseJoint(model, "legL", s * 42 * DEG, 0, 0);
    poseJoint(model, "legR", -s * 42 * DEG, 0, 0);
    if (!carrying) {
      poseJoint(model, "armL", -s * 48 * DEG, 10 * DEG, 0);
      poseJoint(model, "armR", s * 48 * DEG, -10 * DEG, 0);
    }
    poseJoint(model, "hips", 0, 0, s * 8 * DEG);
    const lean = Math.min(8, speed * 2.5) * DEG;
    poseJoint(model, "torso", lean, 0, 0);
    return bob;
  }
  const breathe = Math.sin(idleT * 1.2 * Math.PI * 2) * 0.02;
  if (!carrying) {
    poseJoint(model, "armL", 0, 8 * DEG, 0);
    poseJoint(model, "armR", 0, -8 * DEG, 0);
  }
  return breathe;
}

export function applyCarryArms(model: BuiltModel, kind: "bars" | "mugs" | "cash") {
  if (kind === "cash") return;
  if (kind === "mugs") {
    poseJoint(model, "armL", -55 * DEG, 40 * DEG, 0);
    poseJoint(model, "armR", -55 * DEG, -40 * DEG, 0);
  } else {
    poseJoint(model, "armL", -70 * DEG, 18 * DEG, 0);
    poseJoint(model, "armR", -70 * DEG, -18 * DEG, 0);
  }
}

const POT = new THREE.Vector3();
const spoonHome = new WeakMap<THREE.Object3D, { parent: THREE.Object3D; pos: THREE.Vector3; rot: THREE.Euler }>();

/** Park the spoon in the cauldron, orbiting the cocoa at 2.5 Hz. */
export function dipSpoon(model: BuiltModel, root: THREE.Object3D, t: number, on: boolean) {
  const spoon = model.joints.get("spoon");
  if (!spoon) return;
  if (!on) {
    const home = spoonHome.get(spoon);
    if (home && spoon.parent !== home.parent) {
      home.parent.attach(spoon);
      spoon.position.copy(home.pos);
      spoon.rotation.copy(home.rot);
    }
    return;
  }
  if (!spoonHome.has(spoon) && spoon.parent) {
    spoonHome.set(spoon, { parent: spoon.parent, pos: spoon.position.clone(), rot: spoon.rotation.clone() });
  }
  if (spoon.parent !== root) root.attach(spoon);
  const w = t * 2.5 * Math.PI * 2;
  const r = 0.14;
  // Cocoa sits at y 0.76. The bowl is 0.56 below the joint, so the joint
  // has to ride above the rim or the whole spoon stays inside the iron.
  POT.set(4.62 + Math.cos(w) * r, 1.22, 3.73 + Math.sin(w) * r);
  root.updateWorldMatrix(true, false);
  root.worldToLocal(POT);
  spoon.position.copy(POT);
  spoon.rotation.set(-0.65, w, 0);
}

export function setSpoonVisible(model: BuiltModel, on: boolean) {
  for (const mesh of model.meshes) {
    if (mesh.name === "spoon_mesh" || mesh.name === "spoonBowl_mesh") mesh.visible = on;
  }
}

export function showMesh(root: THREE.Object3D, name: string, on: boolean) {
  const m = root.getObjectByName(name);
  if (m) m.visible = on;
}

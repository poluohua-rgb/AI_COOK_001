import type { BuiltModel } from "../assets/modelBuilder";
import timeline from "../data/timeline.json";
import { chefStirring } from "../sim/phase";
import { clamp, easeOutBack, DEG } from "../util/math";
import { applyLocomotion, poseJoint, setSpoonVisible } from "./anim";

export function createChef(model: BuiltModel) {
  setSpoonVisible(model, true);
  const root = model.root;
  const update = (t: number) => {
    const spawn = timeline.chef.spawnAt;
    if (t < spawn) {
      root.visible = false;
      return;
    }
    root.visible = true;
    const popU = clamp((t - spawn) / 0.2, 0, 1);
    const sc = 0.6 + 0.4 * easeOutBack(popU);
    root.scale.setScalar(Math.max(0.6, Math.min(1.15, sc)));
    const [wx0, wz0] = timeline.chef.walk;
    const [sx, sz] = timeline.chef.spawnPos;
    const [dx, dz] = timeline.chef.walkTo;
    let x = sx;
    let z = sz;
    let moving = false;
    if (t >= wx0 && t < wz0) {
      const u = (t - wx0) / (wz0 - wx0);
      x = sx + (dx - sx) * u;
      z = sz + (dz - sz) * u;
      moving = true;
    } else if (t >= wz0) {
      x = dx;
      z = dz;
    }
    const bob = applyLocomotion(model, (t - wx0) * 4.5, moving, 2.4, false, t);
    const [fx, fz] = timeline.chef.faceToward;
    const heading = t >= wz0 ? Math.atan2(fx - dx, fz - dz) : Math.atan2(dx - sx, dz - sz);
    if (chefStirring(t)) {
      const twist = Math.sin(t * 2.5 * Math.PI * 2) * 6 * DEG;
      poseJoint(model, "torso", 15 * DEG, twist, 0);
      poseJoint(model, "armR", -80 * DEG, -8 * DEG, 0);
      poseJoint(model, "armL", -40 * DEG, 18 * DEG, 0);
      const spoon = model.joints.get("spoon");
      const rest = model.restRot.get("spoon");
      if (spoon && rest) {
        spoon.rotation.set(rest.x + Math.sin(t * 2.5 * Math.PI * 2) * 0.35, rest.y, rest.z);
      }
    }
    root.position.set(x, bob, z);
    root.rotation.y = heading;
  };
  return { root, update };
}

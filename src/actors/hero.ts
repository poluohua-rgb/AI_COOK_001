import type { BuiltModel } from "../assets/modelBuilder";
import timeline from "../data/timeline.json";
import { carryKind, heroAction } from "../sim/phase";
import { sampleHero } from "../util/track";
import { clamp, DEG } from "../util/math";
import { applyCarryArms, applyLocomotion, poseJoint, setSpoonVisible } from "./anim";

export function createHero(model: BuiltModel) {
  setSpoonVisible(model, false);
  const root = model.root;
  const update = (t: number) => {
    const h = sampleHero(t);
    const carry = carryKind(t);
    const action = heroAction(t);
    const bob = applyLocomotion(model, h.dist / 1.3, h.moving && action == null, h.v, carry != null, t);
    if (carry && action !== "stir") applyCarryArms(model, carry);
    setSpoonVisible(model, action === "stir");
    if (action === "stir") {
      const twist = Math.sin(t * 2.5 * Math.PI * 2) * 6 * DEG;
      poseJoint(model, "torso", 15 * DEG, twist, 0);
      poseJoint(model, "armR", -80 * DEG, -10 * DEG, 0);
      poseJoint(model, "armL", -40 * DEG, 20 * DEG, 0);
      const spoon = model.joints.get("spoon");
      const rest = model.restRot.get("spoon");
      if (spoon && rest) {
        spoon.rotation.set(rest.x + Math.sin(t * 2.5 * Math.PI * 2) * 0.4, rest.y, rest.z + Math.cos(t * 2.5 * Math.PI * 2) * 0.35);
      }
    } else if (action === "toss") {
      const flick = tossFlick(t);
      poseJoint(model, "armL", flick.left * DEG, 20 * DEG, 0);
      poseJoint(model, "armR", flick.right * DEG, -20 * DEG, 0);
    }
    root.position.set(h.x, bob, h.z);
    root.rotation.y = h.heading;
  };
  return { root, update };
}

function tossFlick(t: number) {
  let left = -20;
  let right = -20;
  for (const w of timeline.hero.actions) {
    if (w.type !== "toss" || t < w.t0 || t >= w.t1) continue;
    for (let k = 0; k < 4; k++) {
      const t0 = w.t0 + k * 0.1;
      const u = clamp((t - t0) / 0.1, 0, 1);
      if (t < t0 || t > t0 + 0.12) continue;
      const pitch = u < 0.45 ? -20 + (-95 - -20) * (u / 0.45) : -95 + (-60 - -95) * ((u - 0.45) / 0.55);
      if (k < 2) left = pitch;
      else right = pitch;
    }
  }
  return { left, right };
}

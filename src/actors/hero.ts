import type { BuiltModel } from "../assets/modelBuilder";
import timeline from "../data/timeline.json";
import { carryKind, heroAction } from "../sim/phase";
import { sampleHero } from "../util/track";
import { clamp, DEG } from "../util/math";
import { applyCarryArms, applyLocomotion, dipSpoon, poseJoint, setSpoonVisible } from "./anim";

export function createHero(model: BuiltModel) {
  setSpoonVisible(model, false);
  const root = model.root;
  const update = (t: number) => {
    const h = sampleHero(t);
    const carry = carryKind(t);
    const action = heroAction(t);
    const armsFull = carry === "bars" || carry === "mugs";
    const bob = applyLocomotion(model, h.dist / 1.3, h.moving && action == null, h.v, armsFull, t);
    if (armsFull && action !== "stir") applyCarryArms(model, carry);
    setSpoonVisible(model, action === "stir");
    const stirring = action === "stir";
    if (stirring) {
      poseJoint(model, "torso", 34 * DEG, 0, 0);
      poseJoint(model, "armR", -82 * DEG, -6 * DEG, 8 * DEG);
      poseJoint(model, "armL", -78 * DEG, 8 * DEG, -8 * DEG);
    } else if (action === "toss") {
      const flick = tossFlick(t);
      poseJoint(model, "armL", flick.left * DEG, 20 * DEG, 0);
      poseJoint(model, "armR", flick.right * DEG, -20 * DEG, 0);
    }
    root.position.set(h.x, bob, h.z);
    let yaw = stirring ? Math.atan2(4.62 - h.x, 3.73 - h.z) : h.heading;
    // +120° showed the hood. −35° turns the face toward the drive-thru (screen right).
    if (!stirring && t >= 47.8 && t < 49.47) yaw = (-12 * Math.PI) / 180;
    root.rotation.y = yaw;
    dipSpoon(model, root, t, stirring);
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

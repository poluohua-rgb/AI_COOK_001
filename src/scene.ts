import * as THREE from "three";
import { GAMEPLAY_END } from "./config";
import { loadAssets, buildNamed, type Assets } from "./assets/loader";
import { createRenderer, createSceneTarget, createReduceTarget } from "./render/renderer";
import { createCamera, poseCamera } from "./render/camera";
import { Composite } from "./render/composite";
import { createLights, updateLights } from "./render/lighting";
import { createEnvironment } from "./world/environment";
import { createStations } from "./world/stations";
import { createBelts } from "./world/belts";
import { createItems } from "./sim/items";
import { createCustomers } from "./sim/customers";
import { createCars } from "./sim/cars";
import { createHero } from "./actors/hero";
import { createChef } from "./actors/chef";
import { createSnow } from "./fx/snow";
import { createBeams } from "./fx/beams";
import { createGlows } from "./fx/glows";
import { createFire } from "./fx/fire";
import { createSteam } from "./fx/steam";
import { createPuffs } from "./fx/puffs";
import { createBubbles } from "./ui/bubbles";
import { createOutro } from "./outro/outro";
import { createDebug } from "./debug/overlay";
import { beatAt } from "./sim/phase";
import { easeOutBack } from "./util/math";
import type { BuiltModel } from "./assets/modelBuilder";

export type SceneApp = {
  ready: Promise<void>;
  seek: (t: number) => Promise<void>;
  render: (t: number) => void;
  duration: number;
  fps: number;
};

export async function createSceneApp(canvas: HTMLCanvasElement, opts: { debug: boolean; model: string | null }): Promise<SceneApp> {
  const renderer = createRenderer(canvas);
  const assets = await loadAssets();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#d9dae8");
  const camera = createCamera();
  const { hemi, dir } = createLights(scene);
  void hemi;
  const sceneRT = createSceneTarget();
  const reduceRT = createReduceTarget();
  const blurRT = createReduceTarget();
  const composite = new Composite();
  const outro = await createOutro();

  let renderAt: (t: number) => void;

  if (opts.model) {
    const built = buildNamed(assets, opts.model);
    const root = built?.root ?? capsule(1.78, "#53D7E5");
    scene.add(root);
    const ref = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 1.78, 0.05),
      new THREE.MeshBasicMaterial({ color: "#ff00ff" }),
    );
    ref.position.y = 0.89;
    scene.add(ref);
    renderAt = (t) => {
      root.rotation.y = t;
      poseCamera(camera, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setRenderTarget(sceneRT);
      renderer.setViewport(0, 0, 480, 388);
      renderer.clear();
      renderer.render(scene, camera);
      paint(renderer, composite, sceneRT, outro.tex, false, reduceRT, blurRT);
    };
  } else {
    const env = createEnvironment(assets);
    const stations = createStations(assets);
    const belts = createBelts(assets);
    const items = createItems(assets);
    const customers = createCustomers(assets);
    const heroModel = requireModel(assets, "hero");
    const chefModel = requireModel(assets, "chef");
    const hero = createHero(heroModel);
    const chef = createChef(chefModel);
    const carProto = buildNamed(assets, "car");
    const cars = carProto ? createCars(carProto, assets) : null;
    const snow = createSnow(assets);
    const beams = createBeams(assets);
    const glows = createGlows(assets);
    const fire = createFire(assets);
    const steam = createSteam(assets);
    const puffs = createPuffs(assets);
    const bubbles = createBubbles(assets);
    scene.add(env.group, stations.group, belts.group, items.group, customers.group, hero.root, chef.root);
    scene.add(beams.group, glows.group, fire.group, steam.group, puffs.group, bubbles.group);
    if (cars) scene.add(cars.group, cars.lights);
    const debug = opts.debug ? createDebug(scene) : null;

    renderAt = (t) => {
      const play = Math.min(t, GAMEPLAY_END - 0.034);
      hero.update(play);
      chef.update(play);
      stations.update(play);
      belts.update(play);
      items.update(play);
      customers.update(play);
      cars?.update(play);
      beams.update(play);
      glows.update(play);
      fire.update(play);
      steam.update(play);
      puffs.update(play);
      const marks = [...customers.bubbles.map((b) => ({ ...b, s: b.s })), ...(cars?.bubbles ?? [])];
      bubbles.update(play, marks);
      env.neLogs.visible = play < 47.72;
      if (play >= 47.72) {
        const u = Math.min(1, (play - 47.72) / 0.2);
        env.driveThru.visible = true;
        env.driveThru.scale.setScalar(0.9 + 0.1 * easeOutBack(u));
      } else {
        env.driveThru.visible = false;
      }
      snow.update(play);
      debug?.setHud(`${play.toFixed(2)}  ${beatAt(play)}`);
      if (t >= GAMEPLAY_END) {
        outro.draw(t);
        paint(renderer, composite, sceneRT, outro.tex, true, reduceRT, blurRT);
        return;
      }
      poseCamera(camera, t);
      updateLights(dir, t);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setRenderTarget(sceneRT);
      renderer.setViewport(0, 0, 480, 388);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.clearDepth();
      renderer.render(snow.scene, snow.camera);
      paint(renderer, composite, sceneRT, outro.tex, false, reduceRT, blurRT);
    };
  }

  let readyResolve: () => void = () => {};
  const ready = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });
  const seek = (t: number) => {
    renderAt(t);
    const gl = renderer.getContext();
    gl.finish();
    return Promise.resolve();
  };
  renderAt(0);
  readyResolve();
  return { ready, seek, render: renderAt, duration: 53.5, fps: 30 };
}

function paint(
  renderer: THREE.WebGLRenderer,
  composite: Composite,
  sceneRT: THREE.WebGLRenderTarget,
  outroTex: THREE.Texture,
  outro: boolean,
  reduceRT: THREE.WebGLRenderTarget,
  blurRT: THREE.WebGLRenderTarget,
) {
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  composite.render(renderer, outro ? outroTex : sceneRT.texture, outro, reduceRT, blurRT);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setRenderTarget(null);
}

function requireModel(assets: Assets, name: string): BuiltModel {
  const built = buildNamed(assets, name);
  if (built) return built;
  const root = capsule(name === "chef" ? 1.86 : 1.78, name === "hero" ? "#53D7E5" : "#F7EDEA");
  return {
    root,
    joints: new Map(),
    sockets: new Map(),
    restRot: new Map(),
    restPos: new Map(),
    meshes: [],
    measured: { height: 1.78, width: 1 },
  };
}

function capsule(h: number, color: string) {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.28, Math.max(0.2, h - 0.56), 4, 8),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.position.y = h / 2;
  mesh.castShadow = true;
  g.add(mesh);
  return g;
}

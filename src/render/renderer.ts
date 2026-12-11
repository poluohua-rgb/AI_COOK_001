import * as THREE from "three";
import { CANVAS_H, CANVAS_W, GAME_VIEW } from "../config";

export function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    preserveDrawingBuffer: true,
    alpha: false,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(CANVAS_W, CANVAS_H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.autoClear = false;
  renderer.setClearColor(0xd9dae8, 1);
  return renderer;
}

export function createSceneTarget() {
  let samples = 4;
  let rt: THREE.WebGLRenderTarget;
  try {
    rt = new THREE.WebGLRenderTarget(CANVAS_W, GAME_VIEW.h, {
      samples,
      colorSpace: THREE.SRGBColorSpace,
      depthBuffer: true,
      stencilBuffer: false,
    });
  } catch {
    samples = 0;
    rt = new THREE.WebGLRenderTarget(CANVAS_W, GAME_VIEW.h, {
      samples: 0,
      colorSpace: THREE.SRGBColorSpace,
      depthBuffer: true,
    });
  }
  rt.texture.generateMipmaps = false;
  rt.texture.minFilter = THREE.LinearFilter;
  rt.texture.magFilter = THREE.LinearFilter;
  rt.samples = samples;
  return rt;
}

export function createReduceTarget() {
  const rt = new THREE.WebGLRenderTarget(CANVAS_W, 2, {
    depthBuffer: false,
    stencilBuffer: false,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearFilter,
  });
  rt.texture.generateMipmaps = false;
  rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
  return rt;
}

import * as THREE from "three";
import { CANVAS_H, CANVAS_W, GAME_VIEW, OUTRO_VIEW } from "../config";

const REDUCE_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const LIN_TO_SRGB = /* glsl */ `
vec3 linToSrgb(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(0.4166667)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}
`;

const REDUCE_FS = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tScene;
uniform float uH;
uniform float uLinear;
out vec4 frag;
${LIN_TO_SRGB}
void main() {
  bool top = gl_FragCoord.y > 1.0;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 60; i++) {
    float v = top
      ? 1.0 - (float(i) + 0.5) / uH
      : (float(i) + 0.5) / uH;
    vec3 s = texture(tScene, vec2(vUv.x, v)).rgb;
    acc += uLinear > 0.5 ? linToSrgb(s) : s;
  }
  frag = vec4(acc / 60.0, 1.0);
}
`;

const BLUR_FS = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tReduced;
uniform float uW[241];
out vec4 frag;
void main() {
  vec3 acc = vec3(0.0);
  float sum = 0.0;
  for (int i = -120; i <= 120; i++) {
    float ww = uW[i + 120];
    float x = clamp(vUv.x + float(i) / 480.0, 0.0, 1.0);
    acc += texture(tReduced, vec2(x, vUv.y)).rgb * ww;
    sum += ww;
  }
  frag = vec4(acc / sum, 1.0);
}
`;

const COMPOSE_FS = /* glsl */ `
precision highp float;
uniform sampler2D tScene;
uniform sampler2D tBlur;
uniform float uOutro;
uniform float uLinear;
uniform float uH;
uniform float uY0;
uniform float uGain;
out vec4 frag;
${LIN_TO_SRGB}
void main() {
  float r = 479.5 - gl_FragCoord.y;
  float y0 = uY0;
  float h = uH;
  if (r >= y0 && r < y0 + h) {
    float v = 1.0 - (r - y0 + 0.5) / h;
    float u = gl_FragCoord.x / 480.0;
    vec3 s = texture(tScene, vec2(u, v)).rgb;
    frag = vec4(uLinear > 0.5 ? linToSrgb(s) : s, 1.0);
  } else {
    bool topBar = r < y0;
    float u = gl_FragCoord.x / 480.0;
    float bv = topBar ? 0.75 : 0.25;
    vec3 edge = texture(tBlur, vec2(u, bv)).rgb;
    float span = topBar ? y0 : (480.0 - (y0 + h));
    float dist = topBar ? (y0 - r) / max(span, 1.0) : (r - (y0 + h - 1.0)) / max(span, 1.0);
    dist = clamp(dist, 0.0, 1.0);
    float ramp = mix(1.0, 0.92, dist);
    frag = vec4(edge * uGain * ramp, 1.0);
  }
}
`;

function gaussWeights() {
  const w = new Float32Array(241);
  const sigma = 40;
  let sum = 0;
  for (let i = -120; i <= 120; i++) {
    const g = Math.exp(-0.5 * (i / sigma) ** 2);
    w[i + 120] = g;
    sum += g;
  }
  for (let i = 0; i < 241; i++) w[i] /= sum;
  return w;
}

function fullScreenScene(mat: THREE.ShaderMaterial) {
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { scene, cam };
}

export class Composite {
  private reduceMat: THREE.ShaderMaterial;
  private blurMat: THREE.ShaderMaterial;
  private composeMat: THREE.ShaderMaterial;
  private reduce: ReturnType<typeof fullScreenScene>;
  private blur: ReturnType<typeof fullScreenScene>;
  private compose: ReturnType<typeof fullScreenScene>;

  constructor() {
    this.reduceMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: {
        tScene: { value: null },
        uH: { value: GAME_VIEW.h },
        uLinear: { value: 1 },
      },
      vertexShader: REDUCE_VS,
      fragmentShader: REDUCE_FS,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    });
    this.blurMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: {
        tReduced: { value: null },
        uW: { value: gaussWeights() },
      },
      vertexShader: REDUCE_VS,
      fragmentShader: BLUR_FS,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    });
    this.composeMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: {
        tScene: { value: null },
        tBlur: { value: null },
        uOutro: { value: 0 },
        uLinear: { value: 1 },
        uH: { value: GAME_VIEW.h },
        uY0: { value: GAME_VIEW.y0 },
        uGain: { value: 0.37 },
      },
      vertexShader: REDUCE_VS,
      fragmentShader: COMPOSE_FS,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    });
    this.reduce = fullScreenScene(this.reduceMat);
    this.blur = fullScreenScene(this.blurMat);
    this.compose = fullScreenScene(this.composeMat);
  }

  /**
   * Scene and outro textures are sampled as raw display bytes (no second gamma).
   * Caller sets renderer.outputColorSpace to LinearSRGBColorSpace for these passes.
   */
  render(
    renderer: THREE.WebGLRenderer,
    sceneTex: THREE.Texture,
    outro: boolean,
    reduceRT: THREE.WebGLRenderTarget,
    blurRT: THREE.WebGLRenderTarget,
  ) {
    const h = outro ? OUTRO_VIEW.h : GAME_VIEW.h;
    const y0 = outro ? OUTRO_VIEW.y0 : GAME_VIEW.y0;
    sceneTex.colorSpace = THREE.LinearSRGBColorSpace;
    const linear = outro ? 0 : 1;
    this.reduceMat.uniforms.tScene.value = sceneTex;
    this.reduceMat.uniforms.uH.value = h;
    this.reduceMat.uniforms.uLinear.value = linear;
    renderer.setRenderTarget(reduceRT);
    renderer.setViewport(0, 0, CANVAS_W, 2);
    renderer.clear();
    renderer.render(this.reduce.scene, this.reduce.cam);

    this.blurMat.uniforms.tReduced.value = reduceRT.texture;
    renderer.setRenderTarget(blurRT);
    renderer.clear();
    renderer.render(this.blur.scene, this.blur.cam);

    this.composeMat.uniforms.tScene.value = sceneTex;
    this.composeMat.uniforms.tBlur.value = blurRT.texture;
    this.composeMat.uniforms.uOutro.value = outro ? 1 : 0;
    this.composeMat.uniforms.uLinear.value = linear;
    this.composeMat.uniforms.uH.value = h;
    this.composeMat.uniforms.uY0.value = y0;
    this.composeMat.uniforms.uGain.value = outro ? 0.92 : 0.37;
    renderer.setRenderTarget(null);
    renderer.setViewport(0, 0, CANVAS_W, CANVAS_H);
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.render(this.compose.scene, this.compose.cam);
  }
}

/** Runtime constants. Camera numbers are the measured rig (architecture §4.2). */

export const FPS = 30;
export const DURATION = 53.5;
export const GAMEPLAY_END = 49.5;

export const CANVAS_W = 480;
export const CANVAS_H = 480;

export const GAME_VIEW = { y0: 46, h: 388 };
export const OUTRO_VIEW = { y0: 105, h: 270 };

export const CAM_FOV = 10.717;
export const CAM_ASPECT = 480 / 388;
export const CAM_NEAR = 20;
export const CAM_FAR = 80;
export const CAM_Y = 28.2843;
export const CAM_OFFSET = 20;

/**
 * Hemisphere is about 2.6× the written 1.15 so shadowed vertical faces
 * (fence, crate, mug) are not stuck near half albedo. Sun is trimmed so
 * the lit floor stays in the #DC9E74–#F5BB92 band.
 */
export const LIGHT = {
  hemiIntensity: 2.7,
  hemiSky: 0xffe6c8,
  hemiGround: 0xf2c094,
  dirIntensity: 1.35,
  dirColor: 0xfff1d8,
  shadowMap: 2048,
  shadowExtent: 11,
};

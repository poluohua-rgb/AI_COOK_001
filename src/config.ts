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

/** Tuned so lit surfaces land on the §7 swatches (Lambert is albedo/π). */
export const LIGHT = {
  hemiIntensity: 2.05,
  hemiSky: 0xccd9f0,
  hemiGround: 0xc4a090,
  dirIntensity: 2.9,
  dirColor: 0xfff1e0,
  shadowMap: 2048,
  shadowExtent: 11,
};

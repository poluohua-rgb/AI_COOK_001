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
 * Cool daylight the albedo pass was painted for. Hemisphere-dominant so faces
 * turned away from the sun stay bright and shadows stay soft. Sun sits at
 * (target + 6, 24, target − 2.6).
 */
export const LIGHT = {
  hemiIntensity: 2.72,
  hemiSky: 0xEAEEF8,
  hemiGround: 0xccd0dc,
  dirIntensity: 0.85,
  dirColor: 0xf2f6ff,
  shadowMap: 2048,
  shadowExtent: 11,
};

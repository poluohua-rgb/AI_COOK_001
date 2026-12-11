import { DURATION } from "./config";
import { createSceneApp } from "./scene";
import { beatAt } from "./sim/phase";

const canvas = document.getElementById("c") as HTMLCanvasElement;
const params = new URLSearchParams(location.search);
const capture = params.get("capture") === "1";
const debug = params.get("debug") === "1" && !capture;
const model = params.get("model");
const from = Number(params.get("from") ?? params.get("t") ?? "0");
const rate = Number(params.get("rate") ?? "1");
const frozen = params.has("t") && params.get("play") !== "1";

type SceneAPI = {
  ready: Promise<void>;
  seek: (t: number) => Promise<void>;
  duration: number;
  fps: number;
};

void boot();

async function boot() {
  const app = await createSceneApp(canvas, { debug, model });
  (window as unknown as { __scene: SceneAPI }).__scene = {
    ready: app.ready,
    seek: app.seek,
    duration: DURATION,
    fps: 30,
  };
  if (capture) return;
  const start = performance.now();
  const loop = (now: number) => {
    const t = frozen ? from : ((now - start) * 0.001 * rate + from) % DURATION;
    app.render(t);
    if (debug) {
      const hud = document.getElementById("hud");
      if (hud) {
        hud.style.display = "block";
        hud.textContent = `${t.toFixed(2)}s  ${beatAt(t)}`;
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

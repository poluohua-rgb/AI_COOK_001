import * as THREE from "three";
import { clamp, easeOutBack, easeOutCubic } from "../util/math";

const W = 480;
const H = 270;

type Box = [number, number, number, number];
type Layout = { whiteout: { letters: string; boxes: Box[] }; survival: { letters: string; boxes: Box[] } };

export async function createOutro() {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const letters = document.createElement("canvas");
  letters.width = W;
  letters.height = H;
  const lg = letters.getContext("2d")!;
  const mask = document.createElement("canvas");
  mask.width = W;
  mask.height = H;
  const mg = mask.getContext("2d")!;
  const earthLayer = document.createElement("canvas");
  earthLayer.width = W;
  earthLayer.height = H;
  const eg = earthLayer.getContext("2d")!;
  const pool = document.createElement("canvas");
  pool.width = 64;
  pool.height = 64;
  const pg = pool.getContext("2d")!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;

  const [snow, earth, hero, whiteout, survival, cta, pill, ios, android, disclaimer, torch, glow, layout] = await Promise.all([
    img("outro_snow.png"),
    img("outro_earth.png"),
    img("outro_hero.png"),
    img("outro_logo_whiteout.png"),
    img("outro_logo_survival.png"),
    img("outro_cta.png"),
    img("outro_search_pill.png"),
    img("outro_badge_ios.png"),
    img("outro_badge_android.png"),
    img("outro_disclaimer.png"),
    img("outro_torch_flame.png"),
    img("glow_radial.png"),
    fetch("/assets/textures/outro_logo_layout.json").then((r) => r.json() as Promise<Layout>),
  ]);

  const draw = (t: number) => {
    const g = ctx;
    g.clearRect(0, 0, W, H);
    if (snow) g.drawImage(snow, 0, 0, W, H);
    else {
      g.fillStyle = "#ECEFF2";
      g.fillRect(0, 0, W, H);
    }

    const feet = heroPos(t);
    if (t >= 49.88) trench(g, feet.x, feet.y - 105);
    if (t >= 50.33 && earth) paintEarth(g, mg, mask, eg, earthLayer, earth, t);
    const walking = t < 50.33;
    const bob = walking ? 0 : Math.sin((t - 50.33) * 1.2 * Math.PI * 2);
    const cell = walking ? Math.floor(t * 8) % 2 : bob < 0 ? 3 : 2;
    const bx = feet.x - 14;
    const by = feet.y - 32 - 105;
    if (t >= 49.88 && hero) {
      const cw = hero.width / 4;
      g.drawImage(hero, cell * cw, 0, cw, hero.height, bx, by, 28, 32);
      const fx = bx + 25.8;
      const fy = by + 4.6;
      const flick = 0.85 + 0.15 * Math.sin(t * 10 * Math.PI * 2);
      if (torch) {
        const frame = Math.floor(t * 12) % 4;
        const dw = 14;
        const dh = 14;
        const ax = (32 / 64) * dw;
        const ay = (60 / 64) * dh;
        g.drawImage(torch, frame * 64, 0, 64, 64, fx - ax, fy - ay, dw, dh);
      }
      if (glow) {
        pg.clearRect(0, 0, 64, 64);
        pg.drawImage(glow, 0, 0, 64, 64);
        pg.globalCompositeOperation = "source-atop";
        pg.fillStyle = "#FFB830";
        pg.fillRect(0, 0, 64, 64);
        pg.globalCompositeOperation = "source-over";
        g.save();
        g.globalAlpha = 0.7 * flick;
        g.drawImage(pool, fx - 16, fy - 2, 32, 22);
        g.restore();
      }
    }

    lg.clearRect(0, 0, W, H);
    paintWord(lg, whiteout, layout.whiteout, t, 50.4);
    paintWord(lg, survival, layout.survival, t, 50.48);
    if (t >= 50.65 && t <= 50.8) {
      const boxes = layout.survival.boxes;
      let tall = boxes[0];
      for (const b of boxes) if (b[3] - b[1] > tall[3] - tall[1]) tall = b;
      const u = 1 - Math.abs(t - 50.72) / 0.08;
      if (u > 0 && tall) {
        const cx = (tall[0] + tall[2]) / 2;
        const cy = (tall[1] + tall[3]) / 2 - 105;
        const flash = g.createRadialGradient(cx, cy, 2, cx, cy, 38);
        flash.addColorStop(0, `rgba(255,248,107,${0.95 * u})`);
        flash.addColorStop(0.45, `rgba(255,220,70,${0.45 * u})`);
        flash.addColorStop(1, "rgba(255,248,107,0)");
        g.fillStyle = flash;
        g.fillRect(cx - 42, cy - 42, 84, 84);
      }
    }
    if (t >= 50.97 && t <= 51.27) {
      const u = (t - 50.97) / 0.3;
      const x = 140 + (345 - 140) * u;
      lg.save();
      lg.globalCompositeOperation = "source-atop";
      lg.translate(x, 210 - 105);
      lg.rotate((20 * Math.PI) / 180);
      lg.fillStyle = "rgba(255,255,255,0.8)";
      lg.fillRect(-9, -50, 18, 100);
      lg.restore();
    }
    g.drawImage(letters, 0, 0);

    if (t >= 50.62 && cta) {
      const u = clamp((t - 50.62) / 0.18, 0, 1);
      g.save();
      g.filter = "contrast(1.35)";
      stretch(g, cta, 164, 259, 159, 17, 0.8 + 0.2 * u, 1);
      g.restore();
    }
    if (pill) popSprite(g, pill, t, 51.1, 114, 340, 123, 17);
    if (ios) popSprite(g, ios, t, 51.2, 246, 340, 58, 17);
    if (android) popSprite(g, android, t, 51.27, 308, 340, 59, 17);
    if (t >= 51.1 && disclaimer) {
      g.drawImage(disclaimer, 150, 364 - 2 - 105, 180, 4);
    }
    tex.needsUpdate = true;
  };
  return { canvas, tex, draw };
}

function img(name: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = `/assets/textures/${name}`;
  });
}

function heroPos(t: number) {
  if (t <= 49.83) {
    const u = clamp((t - 49.5) / 0.33, 0, 1);
    return { x: -16 + 16 * u, y: 350 + (340 - 350) * u };
  }
  if (t <= 50.33) {
    const u = clamp((t - 49.83) / 0.5, 0, 1);
    return { x: 112 * u, y: 340 + (294 - 340) * u };
  }
  return { x: 112, y: 294 };
}

function trench(g: CanvasRenderingContext2D, x: number, y: number) {
  g.save();
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(-20, 352 - 105);
  g.lineTo(x, y);
  g.shadowColor = "rgba(143,162,190,0.65)";
  g.shadowBlur = 12;
  g.strokeStyle = "#8FA2BE";
  g.globalAlpha = 0.55;
  g.lineWidth = 25;
  g.stroke();
  g.shadowBlur = 0;
  g.strokeStyle = "#EDF3FA";
  g.globalAlpha = 0.75;
  g.lineWidth = 7;
  g.stroke();
  g.restore();
}

function paintEarth(
  g: CanvasRenderingContext2D,
  mg: CanvasRenderingContext2D,
  mask: HTMLCanvasElement,
  eg: CanvasRenderingContext2D,
  earthLayer: HTMLCanvasElement,
  earth: HTMLImageElement,
  t: number,
) {
  const u = clamp((t - 50.33) / 0.27, 0, 1);
  const e = easeOutCubic(u);
  const cx = 238;
  const cy = 236 - 105;
  const rx = Math.max(2, 148 * e);
  const ry = Math.max(2, 104 * e);
  mg.clearRect(0, 0, W, H);
  mg.fillStyle = "#ffffff";
  mg.beginPath();
  const n = 72;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rip = 1 + 0.035 * Math.sin(5 * a + t * 1.4) + 0.02 * Math.sin(8 * a - 1.1);
    const x = cx + Math.cos(a) * rx * rip;
    const y = cy + Math.sin(a) * ry * rip;
    if (i === 0) mg.moveTo(x, y);
    else mg.lineTo(x, y);
  }
  mg.closePath();
  mg.fill();
  eg.setTransform(1, 0, 0, 1, 0, 0);
  eg.clearRect(0, 0, W, H);
  eg.drawImage(earth, cx - rx, cy - ry, rx * 2, ry * 2);
  eg.globalCompositeOperation = "destination-in";
  eg.filter = "blur(18px)";
  eg.drawImage(mask, 0, 0);
  eg.filter = "none";
  eg.globalCompositeOperation = "source-over";
  g.drawImage(earthLayer, 0, 0);
}

function paintWord(
  g: CanvasRenderingContext2D,
  sheet: HTMLImageElement | null,
  word: { letters: string; boxes: Box[] },
  t: number,
  t0: number,
) {
  if (!sheet) return;
  const cw = sheet.width / word.letters.length;
  word.boxes.forEach((box, k) => {
    const start = t0 + 0.02 * k;
    if (t < start) return;
    const u = clamp((t - start) / 0.32, 0, 1);
    const sc = 2.6 + (1 - 2.6) * easeOutBack(Math.min(1, u));
    const x0 = box[0];
    const y0 = box[1] - 105;
    const bw = box[2] - box[0];
    const bh = box[3] - box[1];
    const spin = (1 - u) * ((k % 2 === 0 ? 6 : -6) * Math.PI) / 180;
    g.save();
    g.globalAlpha = 1;
    g.translate(x0 + bw / 2, y0 + bh / 2);
    g.rotate(spin);
    g.scale(sc, sc);
    g.shadowColor = "rgba(20,32,58,0.45)";
    g.shadowBlur = 10;
    g.shadowOffsetY = 8 * (1 - u);
    g.drawImage(sheet, k * cw, 0, cw, sheet.height, -bw / 2, -bh / 2, bw, bh);
    g.restore();
  });
}

function stretch(
  g: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  sc: number,
  alpha: number,
) {
  g.save();
  g.globalAlpha = alpha;
  g.translate(x + w / 2, y + h / 2 - 105);
  g.scale(sc, sc);
  g.drawImage(image, -w / 2, -h / 2, w, h);
  g.restore();
}

function popSprite(
  g: CanvasRenderingContext2D,
  image: HTMLImageElement,
  t: number,
  t0: number,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  if (t < t0) return;
  const u = clamp((t - t0) / 0.12, 0, 1);
  stretch(g, image, x, y, w, h, 0.6 + 0.4 * easeOutBack(u), 1);
}

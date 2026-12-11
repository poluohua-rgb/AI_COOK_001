import * as THREE from "three";
import { clamp, easeOutBack, easeOutCubic } from "../util/math";

const W = 480;
const H = 270;

export function createOutro() {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const draw = (t: number) => {
    const g = ctx;
    g.clearRect(0, 0, W, H);
    g.fillStyle = "#ECEFF2";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "rgba(255,255,255,0.35)";
    g.beginPath();
    g.ellipse(120, 80, 160, 28, 0, 0, Math.PI * 2);
    g.ellipse(360, 160, 140, 22, 0, 0, Math.PI * 2);
    g.fill();

    const hero = heroPos(t);
    trench(g, hero.x, hero.y - 105);
    const hx = hero.x;
    const hy = hero.y - 105;
    const bob = t > 50.33 ? Math.sin((t - 50.33) * 1.2 * Math.PI * 2) : 0;
    g.fillStyle = "#53D7E5";
    g.fillRect(hx - 10, hy - 16 + bob, 20, 22);
    g.fillStyle = "#267DB6";
    g.fillRect(hx - 8, hy + 4 + bob, 16, 8);
    const flick = 0.7 + 0.3 * Math.sin(t * 10 * Math.PI * 2);
    g.fillStyle = `rgba(255,232,145,${0.35 * flick})`;
    g.beginPath();
    g.arc(hx + 12, hy - 8 + bob, 14, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#FFE891";
    g.fillRect(hx + 8, hy - 16 + bob, 6, 12);

    if (t >= 50.33) {
      const u = clamp((t - 50.33) / 0.27, 0, 1);
      const e = easeOutCubic(u);
      const ow = 330 * e;
      const oh = 188 * e;
      const cx = 252;
      const cy = 240 - 105;
      g.save();
      g.beginPath();
      g.ellipse(cx, cy, Math.max(1, ow / 2), Math.max(1, oh / 2), 0, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = "#CE9D8B";
      g.fillRect(cx - ow / 2, cy - oh / 2, ow, oh);
      g.restore();
      g.strokeStyle = "rgba(255,255,255,0.85)";
      g.lineWidth = 6;
      g.beginPath();
      g.ellipse(cx, cy, Math.max(1, ow / 2), Math.max(1, oh / 2), 0, 0, Math.PI * 2);
      g.stroke();
    }

    word(g, "WHITEOUT", 148, 191 - 105, 333 - 148, 33, t, 50.4, "#FFFFFF");
    word(g, "SURVIVAL", 190, 222 - 105, 316 - 190, 23, t, 50.48, "#FBE250");
    if (t >= 50.62) {
      const u = clamp((t - 50.62) / 0.18, 0, 1);
      g.save();
      g.globalAlpha = u;
      g.translate(243.5, 267.5 - 105);
      g.scale(0.8 + 0.2 * u, 0.8 + 0.2 * u);
      g.fillStyle = "#FFFFFF";
      g.font = "bold 16px Liberation Sans, DejaVu Sans, sans-serif";
      g.textAlign = "center";
      g.fillText("PLAY FREE NOW", 0, 6);
      g.restore();
    }
    if (t >= 50.97 && t <= 51.27) {
      const u = (t - 50.97) / 0.3;
      const x = 140 + (345 - 140) * u;
      g.save();
      g.translate(x, 210 - 105);
      g.rotate((20 * Math.PI) / 180);
      g.fillStyle = "rgba(255,255,255,0.8)";
      g.fillRect(-9, -40, 18, 80);
      g.restore();
    }
    popPill(g, t, 51.1, 114, 340 - 105, 123, 17, "#F4F7FB", "Search");
    popPill(g, t, 51.2, 246, 340 - 105, 58, 17, "#111111", "iOS");
    popPill(g, t, 51.27, 308, 340 - 105, 59, 17, "#111111", "Play");
    if (t >= 51.1) {
      g.globalAlpha = 0.8;
      g.fillStyle = "#C5C8CC";
      g.font = "8px Liberation Sans, DejaVu Sans, sans-serif";
      g.textAlign = "center";
      g.fillText("Original ad recreation. Not an official store listing.", 240, 364 - 105);
      g.globalAlpha = 1;
    }
    tex.needsUpdate = true;
  };
  return { canvas, tex, draw };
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
  g.strokeStyle = "#A2AFCA";
  g.lineWidth = 18;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(-20, 352 - 105);
  g.lineTo(x, y);
  g.stroke();
  g.strokeStyle = "#8E9BB8";
  g.lineWidth = 4;
  g.stroke();
}

function word(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
  t0: number,
  color: string,
) {
  g.font = `bold ${Math.round(h * 0.72)}px Liberation Sans, DejaVu Sans, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const cw = w / text.length;
  for (let k = 0; k < text.length; k++) {
    const start = t0 + 0.02 * k;
    if (t < start) continue;
    const u = clamp((t - start) / 0.18, 0, 1);
    const sc = 2.2 + (1 - 2.2) * easeOutBack(Math.min(1, u));
    g.save();
    g.globalAlpha = Math.min(1, u * 1.4);
    g.translate(x + cw * (k + 0.5), y + h / 2);
    g.scale(sc, sc);
    g.fillStyle = color;
    g.fillText(text[k], 0, 0);
    g.restore();
  }
}

function popPill(
  g: CanvasRenderingContext2D,
  t: number,
  t0: number,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  label: string,
) {
  if (t < t0) return;
  const u = clamp((t - t0) / 0.12, 0, 1);
  const sc = 0.6 + 0.4 * easeOutBack(u);
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.scale(sc, sc);
  g.fillStyle = fill;
  roundRect(g, -w / 2, -h / 2, w, h, 8);
  g.fill();
  g.fillStyle = fill === "#111111" ? "#ffffff" : "#333333";
  g.font = "bold 11px Liberation Sans, DejaVu Sans, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(label, 0, 1);
  g.restore();
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

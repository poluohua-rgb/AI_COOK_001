import { spawn } from "node:child_process";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";
import ffmpegPath from "ffmpeg-static";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const get = (flag, fallback = "") => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const refVideo = get("--ref");
const refFrames = get("--ref-frames", resolve("/cursor/stores/bc-61cc9a0f-87e8-4fcf-ba05-9d4ebe37f13d/internal/reference/frames"));
const outDir = resolve(root, "captures/compare");
const ff = ffmpegPath || "ffmpeg";

await mkdir(outDir, { recursive: true });
await mkdir(resolve(outDir, "pairs"), { recursive: true });
await mkdir(resolve(outDir, "sheets"), { recursive: true });

const times = JSON.parse(await readFile(resolve(root, "tools/ref-times.json"), "utf8"));
const beats = [
  ["B1", 0, 1], ["B2", 1, 3], ["B3", 3, 5], ["B4", 5.8, 9.27], ["B5", 9.27, 12],
  ["B6", 12, 14.6], ["B7", 14.6, 16.4], ["B8", 16.4, 18], ["B9", 18, 23], ["B10", 23, 29.8],
  ["B11", 29.8, 31.6], ["B12", 31.6, 35.8], ["B13", 35.8, 40.6], ["B14", 40.6, 44.8],
  ["B15", 44.8, 48], ["B16", 48, 49.5], ["B17", 49.5, 53.5],
];

const swatches = [
  { name: "floor", t: 0, px: [174, 297], hex: "F5B788" },
  { name: "floorN", t: 0, px: [295, 181], hex: "F6BA8B" },
  { name: "cash", t: 0, px: [334, 184], hex: "F9BF92" },
  { name: "counter", t: 0, px: [176, 186], hex: "E39978" },
  { name: "bin", t: 0, px: [393, 283], hex: "EFA870" },
  { name: "snow", t: 0, px: [14, 356], hex: "C8D4E3" },
  { name: "snowFence", t: 0, px: [47, 328], hex: "BCC7D8" },
  { name: "stone", t: 0, px: [144, 419], hex: "AEAABE" },
  { name: "bank", t: 48.4, px: [435, 108], hex: "DCE5EF" },
  { name: "drive", t: 48.4, px: [319, 246], hex: "DC9F81" },
];

const rows = [];
for (const row of times) {
  const buildPath = resolve(root, "captures/frames", `${row.name}.png`);
  let buildPng = null;
  try {
    buildPng = PNG.sync.read(await readFile(buildPath));
  } catch {
    continue;
  }
  const refPath = await ensureRef(row);
  if (!refPath) continue;
  const refPng = await loadImage(refPath);
  const pair = resolve(outDir, "pairs", `${row.name}.jpg`);
  try {
    await readFile(pair);
  } catch {
    await writePair(refPng, buildPng, pair);
  }
  const ssim = await ssimOf(refPath, buildPath);
  const hero = heroDelta(refPng, buildPng);
  const letter = letterbox(buildPng, row.t);
  rows.push({ name: row.name, t: row.t, beat: beatOf(row.t), ssim, hero, letter });
  process.stdout.write(`\r${row.name} ssim=${ssim?.toFixed?.(3) ?? "-"}   `);
}

const byBeat = {};
for (const r of rows) {
  byBeat[r.beat] ??= [];
  byBeat[r.beat].push(r.ssim ?? 0);
}
const beatMean = Object.entries(byBeat).map(([beat, xs]) => ({
  beat,
  ssim: xs.reduce((a, b) => a + b, 0) / xs.length,
  n: xs.length,
})).sort((a, b) => a.ssim - b.ssim);

const heroOk = rows.filter((r) => r.hero && r.hero.delta != null && r.hero.delta <= 6).length;
const heroN = rows.filter((r) => r.hero && r.hero.delta != null).length;
const colours = [];
for (const s of swatches) {
  const name = `t_${s.t.toFixed(2).padStart(6, "0")}`;
  const alt = times.find((t) => Math.abs(t.t - s.t) < 0.02);
  const file = resolve(root, "captures/frames", `${alt?.name ?? name}.png`);
  try {
    const png = PNG.sync.read(await readFile(file));
    const rgb = pixel(png, s.px[0], s.px[1]);
    const ref = hexRgb(s.hex);
    colours.push({ ...s, build: rgb, dE: deltaE(rgb, ref) });
  } catch {
    colours.push({ ...s, build: null, dE: null });
  }
}

await sheets();

const report = {
  frames: rows.length,
  heroWithin6px: heroN ? heroOk / heroN : null,
  heroOk,
  heroN,
  beats: beatMean,
  colours,
  worst: rows.slice().sort((a, b) => (a.ssim ?? 1) - (b.ssim ?? 1)).slice(0, 12),
  scores: rows.map((r) => ({
    name: r.name,
    t: r.t,
    beat: r.beat,
    ssim: r.ssim,
    hero: r.hero?.delta ?? null,
  })),
};
await writeFile(resolve(outDir, "report.json"), JSON.stringify(report, null, 2));
const md = [
  "# Compare report",
  "",
  `Frames: ${rows.length}`,
  `Hero blob within 6 px: ${heroOk}/${heroN} (${heroN ? ((100 * heroOk) / heroN).toFixed(1) : "n/a"}%)`,
  "",
  "## Beats (lowest SSIM first)",
  "",
  ...beatMean.map((b) => `- ${b.beat}: ${b.ssim.toFixed(3)} (n=${b.n})`),
  "",
  "## Colour ΔE76",
  "",
  ...colours.map((c) => `- ${c.name} @ ${c.t}: ${c.dE == null ? "missing" : c.dE.toFixed(1)}`),
  "",
  "## Worst frames",
  "",
  ...report.worst.map((r) => `- ${r.name} t=${r.t} ${r.beat} ssim=${r.ssim?.toFixed?.(3)} hero=${r.hero?.delta?.toFixed?.(1) ?? "-"}`),
  "",
].join("\n");
await writeFile(resolve(outDir, "report.md"), md);
console.log("\n" + md);
try {
  await sideBySide();
} catch (err) {
  console.error("side-by-side video failed:", err instanceof Error ? err.message : err);
}

function beatOf(t) {
  for (const [id, a, b] of beats) if (t >= a && t < b) return id;
  return "B17";
}

async function ensureRef(row) {
  const jpg = resolve(refFrames, `${row.name}.jpg`);
  const png = resolve(refFrames, `${row.name}.png`);
  try {
    await readFile(jpg);
    return jpg;
  } catch { /* */ }
  try {
    await readFile(png);
    return png;
  } catch { /* */ }
  if (!refVideo) return null;
  const dest = resolve(outDir, "ref", `${row.name}.png`);
  await mkdir(dirname(dest), { recursive: true });
  await run(ff, ["-y", "-ss", String(row.t), "-i", refVideo, "-frames:v", "1", dest]);
  return dest;
}

async function loadImage(file) {
  if (file.endsWith(".png")) return PNG.sync.read(await readFile(file));
  const dest = resolve(outDir, "ref", `${file.split("/").pop()}.png`);
  await mkdir(dirname(dest), { recursive: true });
  try {
    return PNG.sync.read(await readFile(dest));
  } catch {
    await run(ff, ["-y", "-i", file, dest]);
    return PNG.sync.read(await readFile(dest));
  }
}

async function writePair(refPng, buildPng, dest) {
  const w = 480;
  const h = 480;
  const out = new PNG({ width: w * 3, height: h });
  blit(out, refPng, 0, 0);
  blit(out, buildPng, w, 0);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * refPng.width + x) * 4;
      const j = (y * buildPng.width + x) * 4;
      const o = (y * out.width + (w * 2 + x)) * 4;
      out.data[o] = Math.min(255, Math.abs(refPng.data[i] - buildPng.data[j]) * 3);
      out.data[o + 1] = Math.min(255, Math.abs(refPng.data[i + 1] - buildPng.data[j + 1]) * 3);
      out.data[o + 2] = Math.min(255, Math.abs(refPng.data[i + 2] - buildPng.data[j + 2]) * 3);
      out.data[o + 3] = 255;
    }
  }
  const tmp = dest.replace(/\.jpg$/, ".png");
  await writeFile(tmp, PNG.sync.write(out));
  await run(ff, ["-y", "-i", tmp, "-q:v", "4", dest]);
}

function blit(dst, src, ox, oy) {
  const w = Math.min(480, src.width);
  const h = Math.min(480, src.height);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = (y * src.width + x) * 4;
      const d = ((oy + y) * dst.width + (ox + x)) * 4;
      dst.data[d] = src.data[s];
      dst.data[d + 1] = src.data[s + 1];
      dst.data[d + 2] = src.data[s + 2];
      dst.data[d + 3] = 255;
    }
  }
}

function pixel(png, x, y) {
  const ix = Math.max(0, Math.min(png.width - 1, x | 0));
  const iy = Math.max(0, Math.min(png.height - 1, y | 0));
  const i = (iy * png.width + ix) * 4;
  return [png.data[i], png.data[i + 1], png.data[i + 2]];
}

function hexRgb(hex) {
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
}

function deltaE(a, b) {
  const A = lab(a);
  const B = lab(b);
  return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
}

function lab([r, g, b]) {
  const lin = (c) => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  let X = R * 0.4124 + G * 0.3576 + B * 0.1805;
  let Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  let Z = R * 0.0193 + G * 0.1192 + B * 0.9505;
  X /= 0.95047;
  Z /= 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

function heroDelta(refPng, buildPng) {
  const a = blob(refPng);
  const b = blob(buildPng);
  if (!a || !b) return { delta: null, ref: a, build: b };
  return { delta: Math.hypot(a.x - b.x, a.y - b.y), ref: a, build: b };
}

function blob(png) {
  const w = png.width;
  const h = png.height;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = png.data[i * 4];
    const g = png.data[i * 4 + 1];
    const b = png.data[i * 4 + 2];
    const y = (i / w) | 0;
    const { hh, s, v } = hsv(r, g, b);
    if (y > 80 && y < 420 && hh >= 198 && hh <= 225 && s > 0.32 && v > 0.5) mask[i] = 1;
  }
  const seen = new Uint8Array(w * h);
  let best = null;
  const stack = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || seen[i]) continue;
    stack.push(i);
    seen[i] = 1;
    const pixels = [];
    while (stack.length) {
      const p = stack.pop();
      const x = p % w;
      const y = (p / w) | 0;
      pixels.push({ x, y });
      if (x > 0 && mask[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack.push(p - 1); }
      if (x + 1 < w && mask[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack.push(p + 1); }
      if (y > 0 && mask[p - w] && !seen[p - w]) { seen[p - w] = 1; stack.push(p - w); }
      if (y + 1 < h && mask[p + w] && !seen[p + w]) { seen[p + w] = 1; stack.push(p + w); }
    }
    if (pixels.length < 25) continue;
    let top = pixels[0].y;
    for (const p of pixels) if (p.y < top) top = p.y;
    if (!best || top < best.top) best = { n: pixels.length, pixels, top };
  }
  if (!best) return null;
  let minY = best.pixels[0].y;
  for (const p of best.pixels) if (p.y < minY) minY = p.y;
  const crown = best.pixels.filter((p) => p.y <= minY + 4);
  let sx = 0;
  for (const p of crown) sx += p.x;
  return { n: best.n, x: sx / crown.length, y: minY };
}

function hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { hh: h, s: max === 0 ? 0 : d / max, v: max };
}

function letterbox(png, t) {
  const outro = t >= 49.5;
  const y0 = outro ? 105 : 46;
  const y1 = outro ? 374 : 433;
  const bar = meanRow(png, 10);
  const mid = meanRow(png, (y0 + y1) / 2);
  const edge = meanRow(png, y0);
  return { bar, mid, edge, active: Math.hypot(mid[0] - bar[0], mid[1] - bar[1], mid[2] - bar[2]) };
}

function meanRow(png, y) {
  const iy = Math.max(0, Math.min(png.height - 1, y | 0));
  let r = 0, g = 0, b = 0;
  for (let x = 0; x < png.width; x++) {
    const i = (iy * png.width + x) * 4;
    r += png.data[i]; g += png.data[i + 1]; b += png.data[i + 2];
  }
  return [r / png.width, g / png.width, b / png.width];
}

async function ssimOf(a, b) {
  const pngA = a.endsWith(".png") ? a : await toPng(a);
  const pngB = b;
  const text = await run(ff, ["-i", pngA, "-i", pngB, "-lavfi", "ssim", "-f", "null", "-"]);
  const m = text.match(/All:([0-9.]+)/);
  return m ? Number(m[1]) : null;
}

async function toPng(file) {
  const dest = resolve(outDir, "ref", `${file.split("/").pop()}.png`);
  await mkdir(dirname(dest), { recursive: true });
  try {
    await readFile(dest);
  } catch {
    await run(ff, ["-y", "-i", file, dest]);
  }
  return dest;
}

async function sheets() {
  const names = await readdir(resolve(root, "captures/frames")).catch(() => []);
  for (let s = 0; s < 9; s++) {
    const t0 = s * 6;
    const frames = [];
    for (let k = 0; k < 30; k++) {
      const t = t0 + k * 0.2;
      const hit = times.find((row) => Math.abs(row.t - t) < 0.02) || { name: `t_${t.toFixed(2).padStart(6, "0")}`, t };
      if (names.includes(`${hit.name}.png`) || names.includes(sheetName(t))) frames.push(hit);
    }
    if (!frames.length) continue;
    const thumb = 80;
    const sheet = new PNG({ width: thumb * Math.max(frames.length, 1), height: thumb * 2 });
    for (let i = 0; i < frames.length; i++) {
      const ref = await ensureRef(frames[i]);
      const build = resolve(root, "captures/frames", `${frames[i].name}.png`);
      try {
        const r = await loadImage(ref);
        const b = PNG.sync.read(await readFile(build));
        stamp(sheet, r, i * thumb, 0, thumb);
        stamp(sheet, b, i * thumb, thumb, thumb);
      } catch { /* missing pair */ }
    }
    const png = resolve(outDir, "sheets", `sheet_${String(s + 1).padStart(2, "0")}.png`);
    await writeFile(png, PNG.sync.write(sheet));
    await run(ff, ["-y", "-i", png, "-q:v", "5", png.replace(/\.png$/, ".jpg")]);
  }
}

function sheetName(t) {
  return `t_${t.toFixed(2).padStart(6, "0")}.png`;
}

function stamp(dst, src, ox, oy, size) {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sx = Math.min(src.width - 1, ((x + 0.5) * src.width) / size | 0);
      const sy = Math.min(src.height - 1, ((y + 0.5) * src.height) / size | 0);
      const s = (sy * src.width + sx) * 4;
      const d = ((oy + y) * dst.width + (ox + x)) * 4;
      dst.data[d] = src.data[s];
      dst.data[d + 1] = src.data[s + 1];
      dst.data[d + 2] = src.data[s + 2];
      dst.data[d + 3] = 255;
    }
  }
}

async function sideBySide() {
  const build = resolve(root, "captures/build.mp4");
  try {
    await readFile(build);
  } catch {
    return;
  }
  if (!refVideo) return;
  const out = resolve(outDir, "side_by_side.mp4");
  await run(ff, [
    "-y", "-i", refVideo, "-i", build,
    "-filter_complex",
    "[0:v]scale=480:480,setsar=1[a];[1:v]scale=480:480,setsar=1[b];[a][b]hstack[v]",
    "-map", "[v]", "-map", "0:a:0?",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-c:a", "aac", "-shortest", out,
  ]);
}

function run(cmd, cmdArgs) {
  return new Promise((resolvePromise, reject) => {
    const proc = spawn(cmd, cmdArgs, { stdio: ["ignore", "pipe", "pipe"] });
    let text = "";
    proc.stdout.on("data", (d) => { text += d.toString(); });
    proc.stderr.on("data", (d) => { text += d.toString(); });
    proc.on("exit", (code) => (code === 0 ? resolvePromise(text) : reject(new Error(text.slice(-500)))));
  });
}

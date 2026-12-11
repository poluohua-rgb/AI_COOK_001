import { spawn } from "node:child_process";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import ffmpegPath from "ffmpeg-static";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const get = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const mode = get("--times", "ref");
const jobs = Math.max(1, Number(get("--jobs", "1")));
const givenUrl = get("--url", "");

const times = await collectTimes(mode);

let server = null;
let url = givenUrl;
if (!url) {
  const port = 4173 + Math.floor(Math.random() * 200);
  url = `http://127.0.0.1:${port}`;
  server = spawn("npx", ["vite", "preview", "--port", String(port), "--strictPort", "--host", "127.0.0.1"], {
    cwd: root,
    stdio: "inherit",
  });
  await waitFor(url, 60);
}

const browser = await chromium.launch({
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--force-device-scale-factor=1"],
});

const slices = Array.from({ length: jobs }, () => []);
times.forEach((item, i) => slices[i % jobs].push(item));

await Promise.all(slices.map((slice, job) => runJob(browser, url, slice, job)));
await browser.close();

if (mode === "all") {
  await encodeVideo();
}

if (server) server.kill("SIGTERM");
console.log(`captured ${times.length} frames`);

async function runJob(browser, url, slice, job) {
  if (!slice.length) return;
  const page = await browser.newPage({ viewport: { width: 480, height: 480 }, deviceScaleFactor: 1 });
  await page.goto(`${url}/?capture=1`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__scene && window.__scene.ready);
  await page.evaluate(() => window.__scene.ready);
  for (const item of slice) {
    await page.evaluate((t) => window.__scene.seek(t), item.t);
    const data = await page.evaluate(() => document.querySelector("canvas").toDataURL("image/png"));
    const buf = Buffer.from(data.split(",")[1], "base64");
    const file = item.file;
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, buf);
    if (job === 0) process.stdout.write(`\r${item.name}   `);
  }
  await page.close();
}

async function collectTimes(mode) {
  if (mode.startsWith("probe:")) {
    return mode
      .slice(6)
      .split(",")
      .map((s) => Number(s))
      .filter((t) => Number.isFinite(t))
      .map((t) => ({
        name: t.toFixed(2),
        t,
        file: resolve(root, "captures/probe", `${t.toFixed(2)}.png`),
      }));
  }
  if (mode === "all") {
    const out = [];
    for (let i = 0; i < 1605; i++) {
      out.push({ name: String(i).padStart(5, "0"), t: i / 30, file: resolve(root, "captures/all", `${String(i).padStart(5, "0")}.png`) });
    }
    return out;
  }
  if (mode.includes(",")) {
    return mode.split(",").map((s) => {
      const t = Number(s);
      const name = t.toFixed(2);
      return { name, t, file: resolve(root, "captures/probe", `${name}.png`) };
    });
  }
  if (mode.includes(":")) {
    const [a, b] = mode.split(":").map(Number);
    const out = [];
    for (let i = a; i <= b; i++) {
      out.push({ name: String(i).padStart(5, "0"), t: i / 30, file: resolve(root, "captures/range", `${String(i).padStart(5, "0")}.png`) });
    }
    return out;
  }
  const list = JSON.parse(await readFile(resolve(root, "tools/ref-times.json"), "utf8"));
  return list.map((row) => ({
    name: row.name,
    t: row.t,
    file: resolve(root, "captures/frames", `${row.name}.png`),
  }));
}

function waitFor(url, seconds) {
  const deadline = Date.now() + seconds * 1000;
  return new Promise((resolvePromise, reject) => {
    const tick = async () => {
      try {
        const res = await fetch(url);
        if (res.ok || res.status === 404) return resolvePromise();
      } catch {
        /* not up */
      }
      if (Date.now() > deadline) return reject(new Error(`preview did not start: ${url}`));
      setTimeout(tick, 400);
    };
    setTimeout(tick, 600);
  });
}

function encodeVideo() {
  return new Promise((resolvePromise, reject) => {
    const ff = ffmpegPath || "ffmpeg";
    const out = resolve(root, "captures/build.mp4");
    const proc = spawn(
      ff,
      ["-y", "-framerate", "30", "-i", resolve(root, "captures/all/%05d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", out],
      { stdio: "inherit" },
    );
    proc.on("exit", (code) => (code === 0 ? resolvePromise() : reject(new Error("ffmpeg " + code))));
  });
}

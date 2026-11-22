#!/usr/bin/env node
/* =============================================================================
   render.mjs — headless renderer for the Param Kisan studio
   -----------------------------------------------------------------------------
   Drives the real page in Chrome, screenshots each frame, and hands the PNGs to
   ffmpeg. No GUI, no timeline, no manual export.

     node render.mjs --still=2.4
     node render.mjs --sheet=0,1.5,3,4.5,6,7.5,9,10.5,12,13.5 --cols=4
     node render.mjs --clip
     node render.mjs --clip --from=0 --to=5.2 --fps=30 --out=out/shotA.mp4
     node render.mjs --frames --fps=30        (frames only, no encode)

   Flags:
     --scene=<id>       which episode to load (default ep001)
     --still=<t>        one PNG at time t
     --sheet=a,b,c      contact sheet at those times
     --cols=<n>         sheet columns (default 4)
     --thumb=<px>       sheet thumbnail width (default 300)
     --clip             render every frame and encode an MP4
     --frames           render frames but do not encode
     --fps=<n>          default 30
     --from=<s>         clip start (default 0)
     --to=<s>           clip end (default: scene duration)
     --out=<path>       output file
     --keep-frames      don't wipe out/frames afterwards
     --chrome=<path>    override the browser binary
   ========================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import ffmpegPath from 'ffmpeg-static';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'out');
const FRAMES = path.join(OUT, 'frames');

/* ------------------------------------------------------------------- args -- */

function parseArgs(argv) {
  const a = { _: [] };
  for (const raw of argv.slice(2)) {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(raw);
    if (!m) { a._.push(raw); continue; }
    const key = m[1];
    const val = m[2];
    a[key] = val === undefined ? true : val;
  }
  return a;
}

const args = parseArgs(process.argv);
const fps = Number(args.fps || 30);
const scene = args.scene && args.scene !== true ? String(args.scene) : 'ep001';

/* One episode is just a list of script files. The timing file is optional so a
   brand-new scene can be drawn before its narration is recorded. */
const ENGINE = [
  'engine/core.js',
  `engine/vo/${scene}.js`,
  'engine/cast.js',
  'engine/props.js',
  'engine/kitchen.js',
  `engine/scenes/${scene}.js`,
  'engine/main.js',
].filter((f) => fs.existsSync(path.join(ROOT, f)));

/* ----------------------------------------------------------------- chrome -- */

function findChrome(explicit) {
  const candidates = [
    explicit,
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);

  for (const p of candidates) {
    try { if (fs.statSync(p).isFile()) return p; } catch { /* keep looking */ }
  }
  throw new Error('No Chrome/Edge found. Pass --chrome=<path> or set CHROME_PATH.');
}

/* -------------------------------------------------------------------- html -- */

/* Photographs and other bitmaps live in assets/ and are listed in
   assets/manifest.json. The page is built with setContent(), so a relative file
   URL would not resolve: every image is inlined as a data URL instead. */
const MANIFEST = path.join(ROOT, 'assets/manifest.json');

function buildAssets() {
  if (!fs.existsSync(MANIFEST)) return {};
  const map = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const out = {};
  for (const [key, rel] of Object.entries(map)) {
    const file = path.join(ROOT, rel);
    if (!fs.existsSync(file)) { console.warn(`asset missing: ${rel}`); continue; }
    const ext = path.extname(file).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    out[key] = `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
  }
  return out;
}

function buildHtml() {
  const js = ENGINE
    .map((f) => `/* ===== ${f} ===== */\n${fs.readFileSync(path.join(ROOT, f), 'utf8')}`)
    .join('\n');

  const assets = JSON.stringify(buildAssets());

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  html, body { margin: 0; padding: 0; background: #0d0d0d; overflow: hidden; }
  canvas { display: block; }
</style>
</head>
<body>
  <canvas id="stage" width="1080" height="1920"></canvas>
  <script>window.__ASSETS = ${assets};<\/script>
  <script>
${js}
  <\/script>
</body>
</html>`;
}

/* ------------------------------------------------------------------ launch -- */

async function openPage(chrome) {
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: 'new',
    args: [
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--disable-lcd-text',
      '--font-render-hinting=none',
      '--allow-file-access-from-files',
    ],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
  await page.setContent(buildHtml(), { waitUntil: 'load' });
  await page.waitForFunction('typeof window.__renderFrame === "function"', { timeout: 20000 });
  await page.waitForFunction('window.__assetsReady === true', { timeout: 30000 });

  const size = await page.evaluate(() => window.__SIZE);
  await page.setViewport({ width: size.w, height: size.h, deviceScaleFactor: 1 });

  return { browser, page };
}

/* ------------------------------------------------------------------ output -- */

function writeDataUrl(dataUrl, file) {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
}

function ensureDir(d) {
  fs.rmSync(d, { recursive: true, force: true });
  fs.mkdirSync(d, { recursive: true });
}

/** Evenly spaced times covering the whole episode, with a nudge off the seams. */
function defaultSheetTimes(duration) {
  const n = 12;
  const out = [];
  for (let i = 0; i < n; i++) out.push(Number(((i + 0.5) * (duration / n)).toFixed(2)));
  return out;
}

/* ------------------------------------------------------------------ ffmpeg -- */

function encode(pattern, out, fpsIn) {
  return new Promise((resolve, reject) => {
    const ffArgs = [
      '-y',
      '-framerate', String(fpsIn),
      '-i', pattern,
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
      out,
    ];

    const p = spawn(ffmpegPath, ffArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
    let tail = '';
    p.stderr.on('data', (d) => {
      tail += d.toString();
      const m = /frame=\s*(\d+)/g;
      let last = null, r;
      while ((r = m.exec(tail))) last = r[1];
      if (last) process.stdout.write(`\r  encoding frame ${last}   `);
    });
    p.on('error', reject);
    p.on('close', (code) => {
      process.stdout.write('\r' + ' '.repeat(40) + '\r');
      code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}\n${tail.slice(-1500)}`));
    });
  });
}

/* -------------------------------------------------------------------- main -- */

async function main() {
  const chrome = findChrome(args.chrome === true ? undefined : args.chrome);
  const { browser, page } = await openPage(chrome);

  try {
    const duration = await page.evaluate(() => window.__DURATION);
    console.log(`scene: ${scene}  ${duration}s @ ${fps}fps  |  browser: ${chrome}`);

    /* ---- cast sheet --------------------------------------------------- */
    if (args.cast) {
      const file = path.resolve(ROOT, args.out && args.out !== true ? args.out : 'assets/param_character_sheet.png');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const url = await page.evaluate(() => window.__castSheet());
      writeDataUrl(url, file);
      console.log(`cast   -> ${file}`);
    }

    /* ---- one still ---------------------------------------------------- */
    if (args.still !== undefined) {
      const t = Number(args.still === true ? 1 : args.still);
      const file = path.resolve(ROOT, args.out && args.out !== true ? args.out : 'out/still.png');
      const url = await page.evaluate((tt) => window.__still(tt), t);
      writeDataUrl(url, file);
      console.log(`still  ${t}s -> ${file}`);
    }

    /* ---- contact sheet ------------------------------------------------- */
    if (args.sheet !== undefined) {
      const times = args.sheet === true
        ? defaultSheetTimes(duration)
        : String(args.sheet).split(',').map(Number).filter((n) => !Number.isNaN(n));
      const cols = Number(args.cols || 4);
      const thumb = Number(args.thumb || 300);
      const file = path.resolve(ROOT, args.out && args.out !== true ? args.out : 'out/sheet.png');
      const url = await page.evaluate(
        (ts, c, w) => window.__contactSheet(ts, c, w), times, cols, thumb);
      writeDataUrl(url, file);
      console.log(`sheet  ${times.length} frames -> ${file}`);
    }

    /* ---- frames / clip -------------------------------------------------- */
    if (args.clip || args.frames) {
      const from = Number(args.from || 0);
      const to = Number(args.to || duration);
      const total = Math.max(1, Math.round((to - from) * fps));

      ensureDir(FRAMES);
      const started = Date.now();

      for (let i = 0; i < total; i++) {
        const t = from + i / fps;
        await page.evaluate((tt) => window.__renderFrame(tt), t);
        const buf = await page.screenshot({ type: 'png' });
        fs.writeFileSync(path.join(FRAMES, `f${String(i).padStart(5, '0')}.png`), buf);

        if (i % 15 === 0 || i === total - 1) {
          const pct = ((i + 1) / total * 100).toFixed(0);
          const secs = ((Date.now() - started) / 1000).toFixed(1);
          process.stdout.write(`\r  frames ${i + 1}/${total}  ${pct}%  ${secs}s   `);
        }
      }
      process.stdout.write('\n');

      if (args.clip) {
        const file = path.resolve(ROOT, args.out && args.out !== true ? args.out : `out/${scene}.mp4`);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        await encode(path.join(FRAMES, 'f%05d.png'), file, fps);
        console.log(`clip   -> ${file}`);
      }

      if (!args['keep-frames']) fs.rmSync(FRAMES, { recursive: true, force: true });
    }

    if (!args.still && !args.sheet && !args.clip && !args.frames && !args.cast) {
      console.log('nothing to do. try --still=2 --sheet=0,3,6 --cast --clip');
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('\n' + (err && err.stack ? err.stack : err));
  process.exit(1);
});

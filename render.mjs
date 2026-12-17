#!/usr/bin/env node
/* =============================================================================
   render.mjs — headless renderer for the Param Kisan studio
   -----------------------------------------------------------------------------
   Drives the real page in Chrome, captures frames across parallel worker contexts,
   and streams them directly into ffmpeg. No GUI, no timeline, no manual export.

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
     --clip             render every frame and encode an MP4 (also builds carousel for cook scenes unless --no-carousel)
     --carousel         render 1080x1080 Instagram carousel slides, preview sheet & caption.txt into out/<scene>_carousel/
     --carousel-out=<d> override carousel output directory
     --no-carousel      skip automatic carousel export during --clip on cook scenes
     --frames           render frames to out/frames without encoding
     --fps=<n>          default 30
     --from=<s>         clip start (default 0)
     --to=<s>           clip end (default: scene duration)
     --out=<path>       output file
     --keep-frames      also save PNGs in out/frames when rendering --clip
     --chrome=<path>    override the browser binary
     --quality=<q>      3D quality: high (default) | preview | low
     --workers=<n>      parallel render workers for --clip / --frames (default: auto)
     --lossless         use lossless PNG pipe instead of 0.98 SIMD JPEG for --clip
   ========================================================================== */

import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { once } from 'node:events';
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

/* Check whether the scene actually uses voiceover timings before loading vo/<scene>.js */
const sceneFile = path.join(ROOT, `engine/scenes/${scene}.js`);
const sceneSource = fs.existsSync(sceneFile) ? fs.readFileSync(sceneFile, 'utf8') : '';
const usesVo = /\bE\.VO\b/.test(sceneSource);
const isCookScene = /^cook\d+/i.test(scene) || /\bE\.(woodTop|K3D)\b/.test(sceneSource);

/* One episode is just a list of script files. Skip unused modules per scene type. */
const ENGINE = [
  'engine/core.js',
  usesVo ? `engine/vo/${scene}.js` : null,
  'engine/cast.js',
  'engine/props.js',
  isCookScene && !args['2d'] ? 'engine/kitchen3d.js' : null,
  'engine/kitchen.js',
  isCookScene || args.carousel ? 'engine/carousel.js' : null,
  `engine/scenes/${scene}.js`,
  'engine/main.js',
].filter((f) => f && fs.existsSync(path.join(ROOT, f)));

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

const MANIFEST = path.join(ROOT, 'assets/manifest.json');

/**
 * Serve manifest assets as lightweight HTTP URLs from the local server rather
 * than multi-megabyte Base64 data URLs, and filter to assets used by the scene.
 */
function buildAssets() {
  if (!fs.existsSync(MANIFEST)) return {};
  const map = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const out = {};
  for (const [key, rel] of Object.entries(map)) {
    const file = path.join(ROOT, rel);
    if (!fs.existsSync(file)) { console.warn(`asset missing: ${rel}`); continue; }
    if (sceneSource && key !== 'param_logo' && !(isCookScene && key === 'table_wood_bg') && !sceneSource.includes(key)) continue;
    out[key] = '/' + String(rel).replace(/\\/g, '/').replace(/^\/+/, '');
  }
  return out;
}

function buildHtml() {
  const assets = JSON.stringify(buildAssets());
  const force2d = Boolean(args['2d']) || !isCookScene;
  /* 3D quality tier: high (default for renders) | preview | low */
  const quality = args.quality && args.quality !== true ? String(args.quality) : 'high';
  const engineUrls = JSON.stringify(ENGINE.map((f) => '/' + f));

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  html, body { margin: 0; padding: 0; background: #0d0d0d; overflow: hidden; }
  canvas { display: block; }
</style>
<script type="importmap">
{
  "imports": {
    "three": "/node_modules/three/build/three.module.js",
    "three/addons/": "/node_modules/three/examples/jsm/"
  }
}
<\/script>
</head>
<body>
  <canvas id="stage" width="1080" height="1920"></canvas>
  <script>
    window.__ASSETS = ${assets};
    window.__FORCE_2D = ${force2d};
    window.__K3D_QUALITY = ${JSON.stringify(quality)};
  <\/script>
  <script type="module">
    if (!window.__FORCE_2D) {
      try {
        const THREE = await import('three');
        const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { BokehPass }, { OutputPass }, { GTAOPass }, { ShaderPass }, { GLTFLoader }, { HDRLoader }, SkeletonUtils] = await Promise.all([
          import('three/addons/postprocessing/EffectComposer.js'),
          import('three/addons/postprocessing/RenderPass.js'),
          import('three/addons/postprocessing/UnrealBloomPass.js'),
          import('three/addons/postprocessing/BokehPass.js'),
          import('three/addons/postprocessing/OutputPass.js'),
          import('three/addons/postprocessing/GTAOPass.js'),
          import('three/addons/postprocessing/ShaderPass.js'),
          import('three/addons/loaders/GLTFLoader.js'),
          import('three/addons/loaders/HDRLoader.js'),
          import('three/addons/utils/SkeletonUtils.js'),
        ]);
        window.THREE = THREE;
        window.THREE_ADDONS = { EffectComposer, RenderPass, UnrealBloomPass, BokehPass, OutputPass, GTAOPass, ShaderPass, GLTFLoader, HDRLoader, SkeletonUtils };
        const pbrLoader = new THREE.TextureLoader();
        const pbrSlots = ['terracotta', 'ceramic', 'cast_iron', 'brass', 'linen'];
        window.__PBR_MAPS = {};
        await Promise.all([
          new GLTFLoader().loadAsync('/assets/hand_right.glb')
            .then((g) => { window.__HAND_GLTF = g; })
            .catch((handErr) => { console.warn('[three] hand_right.glb load skipped:', handErr); }),
          new HDRLoader().loadAsync('/assets/env/studio_small_03_1k.hdr')
            .then((hdr) => { window.__STUDIO_HDRI = hdr; })
            .catch((hdrErr) => { console.warn('[three] studio HDRI load skipped:', hdrErr); }),
          ...pbrSlots.map(async (slot) => {
            try {
              const [diff, normal, rough] = await Promise.all([
                pbrLoader.loadAsync('/assets/pbr/' + slot + '/diff.jpg'),
                pbrLoader.loadAsync('/assets/pbr/' + slot + '/nor_gl.jpg'),
                pbrLoader.loadAsync('/assets/pbr/' + slot + '/rough.jpg'),
              ]);
              window.__PBR_MAPS[slot] = { diff, normal, rough };
            } catch (pbrErr) {
              console.warn('[three] PBR pack load skipped (' + slot + '):', pbrErr);
            }
          }),
        ]);
      } catch (err) {
        console.warn('[three] load failed, falling back to 2D:', err);
      }
    }
    const files = ${engineUrls};
    for (const src of files) {
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = resolve;
        s.onerror = () => reject(new Error('Failed to load ' + src));
        document.body.appendChild(s);
      });
    }
  <\/script>
</body>
</html>`;
}

/* ------------------------------------------------------------------ launch -- */

function startLocalServer(html) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/' || urlPath === '/index.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        res.end(html);
        return;
      }
      const file = path.join(ROOT, path.normalize(urlPath).replace(/^(\.\.[/\\])+/, ''));
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404).end('not found');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      const mime = ext === '.js' || ext === '.mjs' ? 'text/javascript; charset=utf-8'
        : ext === '.json' ? 'application/json; charset=utf-8'
        : ext === '.png' ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
        : ext === '.webp' ? 'image/webp'
        : ext === '.svg' ? 'image/svg+xml'
        : ext === '.glb' ? 'model/gltf-binary'
        : ext === '.hdr' ? 'application/octet-stream'
        : 'application/octet-stream';
      res.writeHead(200, { 'content-type': mime, 'cache-control': 'public, max-age=3600' });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

async function launchBrowser(chrome) {
  return puppeteer.launch({
    executablePath: chrome,
    headless: 'new',
    args: [
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--disable-lcd-text',
      '--font-render-hinting=none',
      '--allow-file-access-from-files',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--force_high_performance_gpu',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
    ],
  });
}

async function createRenderPage(browser, port, workerId = 0, useIsolatedContext = false) {
  const context = useIsolatedContext ? await browser.createBrowserContext() : null;
  const page = context ? await context.newPage() : await browser.newPage();

  if (workerId === 0) {
    page.on('pageerror', (err) => console.error('[pageerror]', err));
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.type() === 'warn' || msg.type() === 'warning') {
        const loc = msg.location && msg.location();
        if (loc && /favicon\.ico$/.test(loc.url || '')) return;
        console.warn(`[browser ${msg.type()}] ${msg.text()}${loc && loc.url ? ' (' + loc.url + ')' : ''}`);
      }
    });
  }

  await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${port}/?w=${workerId}`, { waitUntil: 'load' });
  await page.waitForFunction('typeof window.__renderFrame === "function"', { timeout: 30000 });
  await page.waitForFunction('window.__assetsReady === true', { timeout: 30000 });

  const size = await page.evaluate(() => window.__SIZE);
  await page.setViewport({ width: size.w, height: size.h, deviceScaleFactor: 1 });

  return { page, context, size };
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

function resolveWritableOut(targetPath) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const canWrite = (p) => {
    if (!fs.existsSync(p)) return true;
    try {
      const fd = fs.openSync(p, 'r+');
      fs.closeSync(fd);
      return true;
    } catch {
      return false;
    }
  };
  if (canWrite(targetPath)) return targetPath;
  const ext = path.extname(targetPath);
  const stem = targetPath.slice(0, targetPath.length - ext.length);
  for (let v = 2; v <= 20; v++) {
    const candidate = `${stem}_v${v}${ext}`;
    if (canWrite(candidate)) {
      console.warn(`note: ${path.basename(targetPath)} is locked (open in player); writing to ${path.basename(candidate)}`);
      return candidate;
    }
  }
  return targetPath;
}

function resolveMusicFile() {
  if (args['no-music']) return null;
  if (args.music && args.music !== true) {
    const custom = path.resolve(ROOT, args.music);
    return fs.existsSync(custom) ? custom : null;
  }
  if (!isCookScene) return null;
  for (const rel of ['assets/audio/Carefree.mp3', 'assets/audio/Jalandhar.mp3', 'assets/audio/cooking_theme.wav']) {
    const p = path.resolve(ROOT, rel);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/**
 * Start an ffmpeg process that reads concatenated image frames directly from stdin,
 * eliminating disk round-trips and overlapping H.264 encode with rendering.
 * Optionally muxes a background music track with smooth fade-in and fade-out.
 */
function startFfmpegPipe(out, fpsIn, codec = 'mjpeg', musicOpts = null) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const ffArgs = [
    '-y',
    '-f', 'image2pipe',
    '-c:v', codec,
    '-framerate', String(fpsIn),
    '-i', 'pipe:0',
  ];

  const hasMusic = Boolean(musicOpts && musicOpts.file && fs.existsSync(musicOpts.file));
  if (hasMusic) {
    ffArgs.push('-stream_loop', '-1', '-i', musicOpts.file);
  }

  ffArgs.push(
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '18',
    '-pix_fmt', 'yuv420p',
  );

  if (hasMusic) {
    const clipDur = Math.max(2.0, Number(musicOpts.duration || 27.0));
    const fadeOutDur = Math.min(1.8, clipDur * 0.25);
    const fadeOutStart = Math.max(0, clipDur - fadeOutDur).toFixed(2);
    ffArgs.push(
      '-map', '0:v:0',
      '-map', '1:a:0',
      '-af', `volume=0.88,afade=t=in:st=0:d=0.45,afade=t=out:st=${fadeOutStart}:d=${fadeOutDur.toFixed(2)}`,
      '-c:a', 'aac',
      '-b:a', '192k',
      '-ar', '44100',
      '-ac', '2',
      '-shortest',
    );
  }

  ffArgs.push('-movflags', '+faststart', out);

  const proc = spawn(ffmpegPath, ffArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
  proc.stdin.on('error', () => {});
  let tail = '';
  proc.stderr.on('data', (d) => {
    tail += d.toString();
    if (tail.length > 4000) tail = tail.slice(-2000);
  });

  const done = new Promise((resolve, reject) => {
    proc.on('error', reject);
    proc.on('close', (code) => {
      code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}\n${tail.slice(-1500)}`));
    });
  });

  return { proc, stdin: proc.stdin, done };
}

/* -------------------------------------------------------------------- main -- */

function chooseWorkerCount(totalFrames) {
  if (args.workers && args.workers !== true) {
    return Math.max(1, Math.min(totalFrames, Number(args.workers) || 1));
  }
  const cpuCount = os.cpus().length || 4;
  /* 3D scenes share the GPU across tabs, so 3 workers nicely overlap CPU Canvas2D,
     GPU post-processing, and CDP capture without VRAM thrashing; 2D scales higher. */
  const ideal = isCookScene && !args['2d']
    ? Math.min(3, Math.max(2, Math.floor(cpuCount / 4)))
    : Math.min(6, Math.max(2, Math.floor(cpuCount / 2)));
  return Math.max(1, Math.min(totalFrames, ideal));
}

async function main() {
  const chrome = findChrome(args.chrome === true ? undefined : args.chrome);
  const html = buildHtml();
  const { srv, port } = await startLocalServer(html);
  const browser = await launchBrowser(chrome);

  try {
    const primary = await createRenderPage(browser, port, 0, true);
    const { page } = primary;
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
      const writeDiskFrames = Boolean(args.frames || args['keep-frames']);
      const usePng = Boolean(writeDiskFrames || args.lossless);
      const pipeMime = usePng ? 'image/png' : 'image/jpeg';
      const pipeCodec = usePng ? 'png' : 'mjpeg';
      const workerCount = chooseWorkerCount(total);

      if (writeDiskFrames) ensureDir(FRAMES);

      /* Spawn additional isolated worker contexts in parallel */
      const extraWorkers = await Promise.all(
        Array.from({ length: workerCount - 1 }, (_, idx) =>
          createRenderPage(browser, port, idx + 1, true)
        )
      );
      const workers = [primary, ...extraWorkers];

      const outFile = args.clip
        ? resolveWritableOut(path.resolve(ROOT, args.out && args.out !== true ? args.out : `out/${scene}.mp4`))
        : null;
      const musicFile = outFile ? resolveMusicFile() : null;
      const clipDur = Math.max(0.1, to - from);
      if (musicFile) console.log(`music  <- ${path.relative(ROOT, musicFile)}`);
      const ff = outFile ? startFfmpegPipe(outFile, fps, pipeCodec, musicFile ? { file: musicFile, duration: clipDur } : null) : null;

      const started = Date.now();
      let nextFrame = 0;
      let completed = 0;
      let nextToPipe = 0;
      const readyBuffers = new Map();
      let flushing = false;

      async function flushPipe() {
        if (!ff || flushing) return;
        flushing = true;
        try {
          while (readyBuffers.has(nextToPipe)) {
            const buf = readyBuffers.get(nextToPipe);
            readyBuffers.delete(nextToPipe);
            nextToPipe++;
            if (!ff.stdin.write(buf)) {
              await once(ff.stdin, 'drain');
            }
          }
        } finally {
          flushing = false;
        }
      }

      /* Throttle worker scheduling if out-of-order buffer grows beyond 3x workers */
      const maxBuffered = workerCount * 4;

      await Promise.all(workers.map(async (w) => {
        while (true) {
          while (ff && readyBuffers.size >= maxBuffered) {
            await new Promise((r) => setTimeout(r, 10));
          }
          const i = nextFrame++;
          if (i >= total) break;

          const t = from + i / fps;
          /* Render & encode directly off #stage in one CDP call (bypasses slow ~850ms
             Page.captureScreenshot browser-window compositor synchronization). */
          const dataUrl = await w.page.evaluate((tt, mime) => {
            window.__renderFrame(tt);
            const c = document.getElementById('stage');
            return mime === 'image/png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.98);
          }, t, pipeMime);
          const buf = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');

          if (writeDiskFrames) {
            await fs.promises.writeFile(
              path.join(FRAMES, `f${String(i).padStart(5, '0')}.png`),
              buf
            );
          }

          if (ff) {
            readyBuffers.set(i, buf);
            await flushPipe();
          }

          completed++;
          if (completed % 10 === 0 || completed === total) {
            const pct = (completed / total * 100).toFixed(0);
            const secs = ((Date.now() - started) / 1000).toFixed(1);
            process.stdout.write(`\r  frames ${completed}/${total} (${workerCount}w)  ${pct}%  ${secs}s   `);
          }
        }
      }));

      await flushPipe();
      process.stdout.write('\n');

      if (ff) {
        ff.stdin.end();
        await ff.done;
        console.log(`clip   -> ${outFile}`);
      }
    }

    /* ---- Instagram Carousel Post (1080x1080 slides + preview sheet + caption.txt) ---- */
    const wantCarousel = Boolean(args.carousel || (args.clip && isCookScene && !args['no-carousel']));
    if (wantCarousel) {
      const hasCarousel = await page.evaluate(() => Boolean(window.E && window.E.Carousel));
      if (hasCarousel) {
        const carouselDir = path.resolve(
          ROOT,
          args['carousel-out'] && args['carousel-out'] !== true
            ? args['carousel-out']
            : `out/${scene}_carousel`
        );
        ensureDir(carouselDir);

        const { spec, caption } = await page.evaluate(() => ({
          spec: window.E.Carousel.getSpec(),
          caption: window.E.Carousel.buildCaption(),
        }));

        const slideDataUrls = [];
        for (let i = 0; i < spec.slides.length; i++) {
          const slide = spec.slides[i];
          const dataUrl = await page.evaluate((idx) => {
            window.E.Carousel.renderSlide(idx);
            return document.getElementById('stage').toDataURL('image/png');
          }, i);
          const buf = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
          const filePath = path.join(carouselDir, `${slide.id}.png`);
          await fs.promises.writeFile(filePath, buf);
          slideDataUrls.push(dataUrl);
        }

        /* Stitch a compact preview contact sheet of all carousel slides */
        const previewDataUrl = await page.evaluate(async (urls) => {
          const cols = Math.min(4, urls.length);
          const rows = Math.ceil(urls.length / cols);
          const thumb = 540;
          const gap = 16;
          const cv = document.createElement('canvas');
          cv.width = cols * thumb + (cols + 1) * gap;
          cv.height = rows * thumb + (rows + 1) * gap;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#1C140E';
          ctx.fillRect(0, 0, cv.width, cv.height);
          for (let i = 0; i < urls.length; i++) {
            const img = await new Promise((res, rej) => {
              const im = new Image();
              im.onload = () => res(im);
              im.onerror = rej;
              im.src = urls[i];
            });
            const col = i % cols;
            const row = Math.floor(i / cols);
            ctx.drawImage(img, gap + col * (thumb + gap), gap + row * (thumb + gap), thumb, thumb);
          }
          return cv.toDataURL('image/png');
        }, slideDataUrls);
        const previewBuf = Buffer.from(previewDataUrl.slice(previewDataUrl.indexOf(',') + 1), 'base64');
        await fs.promises.writeFile(path.join(carouselDir, 'carousel_preview.png'), previewBuf);
        await fs.promises.writeFile(path.join(carouselDir, 'caption.txt'), caption, 'utf8');

        console.log(`carousel ${spec.slides.length} slides -> ${carouselDir}`);
      }
    }

    if (!args.still && !args.sheet && !args.clip && !args.frames && !args.cast && !args.carousel) {
      console.log('nothing to do. try --still=2 --sheet=0,3,6 --cast --clip --carousel');
    }
  } finally {
    await browser.close();
    if (typeof srv.closeAllConnections === 'function') srv.closeAllConnections();
    srv.close();
  }
}

main().catch((err) => {
  console.error('\n' + (err && err.stack ? err.stack : err));
  process.exit(1);
});

/* =============================================================================
   engine/kitchen3d.js — Three.js 3D Photorealistic Studio Kitchen Engine
   -----------------------------------------------------------------------------
   Upgrades the Param Kisan cooking series (cook001..cookNNN) from flat 2D
   orthographic shapes into a real 3D WebGL tabletop studio:
     - Perspective 3D studio camera (~17°–21° hero food-photography angle)
       with subtle cinematic breathing & focus lock
     - PBR materials + RoomEnvironment IBL reflections + PCFSoftShadowMap
     - Three-point studio lighting + dynamic flickering gas-flame point light
     - Real optical Bokeh Depth of Field + tasteful specular Bloom + ACES Filmic
     - Sculpted 3D LatheGeometry vessels (cast-iron kadhai, hammered brass bowl,
       earthen terracotta clay pot, glazed stoneware serving plate, domed lid)
     - High-res dynamic food-surface texture + 3D floating bubbles/spices/garnish
     - Elevated 3D articulated hands, stainless katori/kettle/spoon/whisk,
       wooden spatula, 3D parabolic liquid pour streams, 3D tumbling spice rain,
       and volumetric 3D rising steam
     HD pass (rendering upgrade):
     - Quality tiers (QUALITY): 'high' = 2x SSAA + 4x MSAA HalfFloat composer,
       4096 PCF soft shadows; 'preview' (desktop studio); 'low' (mobile)
     - Procedural HDR studio environment (softboxes aligned with key/fill/rim)
       replaces the dim RoomEnvironment; one consistent environmentIntensity
     - Physically based metals (metalness 1, brushed anisotropic steel,
       lacquered hammered brass), glass-ceramic hob, clay/linen/skin sheen
     - Hi-res procedural textures (same designs, 2-4x density), CPU-derived
       normal maps instead of bump maps, max anisotropy + trilinear mips
     - Arc-length-resampled smooth lathe profiles, polar-subdivided food and
       dish discs (no faceted cones), denser silhouettes where visible
     - GTAO + contact-shadow decals, subtle HDR-threshold bloom, light grade
     - Shared materials/geometries across pools, dispose() for teardown
     - Zero per-frame geometry/texture allocations (fully pooled & deterministic)
   ========================================================================== */
(function () {
  const E = (window.E = window.E || {});
  const TAU = Math.PI * 2;

  /* Disabled if Three.js wasn't loaded or if ?mode=2d / window.__FORCE_2D is set */
  const force2D =
    Boolean(window.__FORCE_2D) ||
    (typeof location !== 'undefined' &&
      new URLSearchParams(location.search).get('mode') === '2d');

  if (force2D || !window.THREE) {
    E.K3D = null;
    return;
  }

  const THREE = window.THREE;
  const ADDONS = window.THREE_ADDONS || {};

  /* ------------------------------------------------ deterministic PRNG --- */
  function hash(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }

  /* World conversion: 100 stage px = 1 world unit, centered at (540, 540). */
  const S = 1 / 100;
  function wx(px) { return (px - 540) * S; }
  function wz(py) { return (py - 540) * S; }

  /* ------------------------------------------------- quality profile --- */
  /* 'high'    : offline render.mjs — 2x supersampling + MSAA, 4K shadows, full post
     'preview' : desktop studio scrub — native res + MSAA, full post
     'low'     : mobile / weak GPU — native res, no GTAO/bloom/DoF, smaller maps
     Pick with window.__K3D_QUALITY or ?quality=high|preview|low. */
  const QUALITY = (function () {
    let q = window.__K3D_QUALITY;
    try {
      const p = new URLSearchParams(location.search).get('quality');
      if (p) q = p;
    } catch (e) { /* no location */ }
    if (!q) {
      const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
      q = coarse ? 'low' : 'preview';
    }
    const P = {
      high:    { name: 'high',    pixelRatio: 1.5, msaa: 4, shadowMap: 2048, texScale: 2, gtao: true,  bloom: true,  dof: true,  grade: true },
      preview: { name: 'preview', pixelRatio: 1,   msaa: 4, shadowMap: 2048, texScale: 2, gtao: true,  bloom: true,  dof: true,  grade: true },
      low:     { name: 'low',     pixelRatio: 1,   msaa: 2, shadowMap: 1024, texScale: 1, gtao: false, bloom: false, dof: false, grade: true },
    };
    return P[q] || P.preview;
  })();

  /* Shared GPU resources: one material/geometry instance per key, reused by pooled actors. */
  const sharedCache = new Map();
  function shared(key, factory) {
    let v = sharedCache.get(key);
    if (!v) { v = factory(); sharedCache.set(key, v); }
    return v;
  }

  /**
   * Smooth a lathe profile: centripetal Catmull-Rom through the ORIGINAL control
   * points (so proportions are preserved), resampled at uniform arc length so
   * the lathe's v-coordinate is not stretched and shading has no creases.
   */
  function smoothProfile(pts, samples) {
    const v3 = pts.map((p) => new THREE.Vector3(p.x, p.y, 0));
    const curve = new THREE.CatmullRomCurve3(v3, false, 'centripetal');
    const n = samples || 160;
    const out = curve.getSpacedPoints(n).map((p) => new THREE.Vector2(Math.max(0, p.x), Math.max(0, p.y)));
    /* Pin both ends exactly onto the axis / original endpoints */
    out[0].set(pts[0].x, pts[0].y);
    out[out.length - 1].set(pts[pts.length - 1].x, pts[pts.length - 1].y);
    return out;
  }

  /**
   * Polar-subdivided unit disc in the XZ plane (UVs identical to CircleGeometry),
   * so radial displacement (meniscus, dish dome) is actually representable.
   */
  function makePolarDisc(radialSegs, rings, heightFn) {
    const geo = new THREE.RingGeometry(0.0005, 1.0, radialSegs, rings);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, heightFn(Math.hypot(x, z)));
    }
    geo.computeVertexNormals();
    return geo;
  }

  /* ------------------------------------------- procedural PBR textures --- */

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  /* Max anisotropy is filled in by init() once the renderer exists. */
  let MAX_ANISO = 8;

  /**
   * High-resolution canvas for procedural textures. The context is pre-scaled,
   * so every texture keeps drawing in its ORIGINAL logical coordinates (identical
   * design) while the backing store is 2-4x denser (crisper fibres, pores, specks).
   */
  function makeHiCanvas(W, H, maxPx) {
    const k = Math.max(1, Math.min(QUALITY.texScale, Math.floor((maxPx || 2048) / Math.max(W, H))));
    const c = makeCanvas(W * k, H * k);
    const g = c.getContext('2d', { willReadFrequently: false });
    g.scale(k, k);
    return { c, g, k };
  }

  /** Trilinear + max-anisotropy filtering, optional sRGB + repeat. */
  function finishTex(tex, o) {
    o = o || {};
    if (o.srgb) tex.colorSpace = THREE.SRGBColorSpace;
    if (o.repeat) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(o.repeat[0], o.repeat[1]);
    }
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = MAX_ANISO;
    return tex;
  }

  /**
   * Derive a tangent-space (OpenGL, +Y) normal map from a greyscale height canvas.
   * Normal maps mip-filter correctly, unlike bumpMap's screen-space derivatives
   * which shimmer and alias. Sobel with wrap-around keeps tiling seamless.
   */
  function heightToNormal(heightCanvas, strength, repeat) {
    const w = heightCanvas.width, h = heightCanvas.height;
    const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
    const out = makeCanvas(w, h);
    const og = out.getContext('2d');
    const img = og.createImageData(w, h);
    const dst = img.data;
    const H = new Float32Array(w * h);
    for (let i = 0, j = 0; i < H.length; i++, j += 4) H[i] = src[j] / 255;
    /* Strength is defined per logical texel, so it is resolution independent */
    const s = strength * (w / 512);
    for (let y = 0; y < h; y++) {
      const ym = ((y - 1 + h) % h) * w, y0 = y * w, yp = ((y + 1) % h) * w;
      for (let x = 0; x < w; x++) {
        const xm = (x - 1 + w) % w, xp = (x + 1) % w;
        const dx = (H[ym + xp] + 2 * H[y0 + xp] + H[yp + xp]) - (H[ym + xm] + 2 * H[y0 + xm] + H[yp + xm]);
        const dy = (H[yp + xm] + 2 * H[yp + x] + H[yp + xp]) - (H[ym + xm] + 2 * H[ym + x] + H[ym + xp]);
        let nx = -dx * s * 0.125, ny = dy * s * 0.125, nz = 1;
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        const o = (y0 + x) * 4;
        dst[o] = (nx * inv * 0.5 + 0.5) * 255;
        dst[o + 1] = (ny * inv * 0.5 + 0.5) * 255;
        dst[o + 2] = (nz * inv * 0.5 + 0.5) * 255;
        dst[o + 3] = 255;
      }
    }
    og.putImageData(img, 0, 0);
    return finishTex(new THREE.CanvasTexture(out), { repeat });
  }

  /** Rich walnut butcher-block countertop (diffuse + bump + roughness). */
  function createWoodTextures() {
    const W = 1024, H = 1024;
    const { c: diffC, g: d } = makeHiCanvas(W, H, 4096);
    const { c: bumpC, g: b } = makeHiCanvas(W, H, 4096);
    const { c: roughC, g: r } = makeHiCanvas(W, H, 4096);

    const planks = 7;
    const ph = H / planks;

    d.fillStyle = '#5E3B23';
    d.fillRect(0, 0, W, H);
    b.fillStyle = '#888888';
    b.fillRect(0, 0, W, H);
    r.fillStyle = '#B0B0B0';
    r.fillRect(0, 0, W, H);

    const tones = ['#734A2D', '#623D24', '#7C5133', '#59361F', '#6C4529', '#774D30', '#5E3A22'];

    for (let i = 0; i < planks; i++) {
      const y0 = i * ph;
      const base = tones[i % tones.length];
      const g = d.createLinearGradient(0, y0, 0, y0 + ph);
      g.addColorStop(0, base);
      g.addColorStop(0.5, i % 2 ? '#6E462B' : '#653F25');
      g.addColorStop(1, '#52321C');
      d.fillStyle = g;
      d.fillRect(0, y0, W, ph);

      /* Horizontal wood grain fibers */
      for (let f = 0; f < 56; f++) {
        const fy = y0 + hash(i * 97 + f * 3.1) * ph;
        const dark = hash(i * 41 + f * 7.3) > 0.44;
        const amp = 2 + hash(i * 19 + f * 5.7) * 5;
        const freq = 0.004 + hash(i * 11 + f) * 0.008;
        const phase = hash(i * 29 + f * 2.3) * TAU;
        const lw = 0.9 + hash(i * 53 + f) * 2.6;

        d.strokeStyle = dark
          ? `rgba(38,20,9,${0.14 + hash(f * 13) * 0.16})`
          : `rgba(176,122,74,${0.08 + hash(f * 17) * 0.10})`;
        d.lineWidth = lw;
        d.beginPath();
        for (let x = 0; x <= W; x += 24) {
          const yy = fy + Math.sin(x * freq + phase) * amp;
          if (x === 0) d.moveTo(x, yy); else d.lineTo(x, yy);
        }
        d.stroke();

        b.strokeStyle = dark ? 'rgba(60,60,60,0.34)' : 'rgba(185,185,185,0.22)';
        b.lineWidth = lw;
        b.beginPath();
        for (let x = 0; x <= W; x += 24) {
          const yy = fy + Math.sin(x * freq + phase) * amp;
          if (x === 0) b.moveTo(x, yy); else b.lineTo(x, yy);
        }
        b.stroke();

        r.strokeStyle = dark ? 'rgba(215,215,215,0.25)' : 'rgba(130,130,130,0.22)';
        r.lineWidth = lw;
        r.beginPath();
        for (let x = 0; x <= W; x += 24) {
          const yy = fy + Math.sin(x * freq + phase) * amp;
          if (x === 0) r.moveTo(x, yy); else r.lineTo(x, yy);
        }
        r.stroke();
      }

      /* Subtle natural elongated wood knot */
      if (hash(i * 131 + 5) > 0.52) {
        const kx = 140 + hash(i * 71) * (W - 280);
        const ky = y0 + ph * (0.30 + hash(i * 83) * 0.40);
        const kr = 10 + hash(i * 61) * 10;
        const kg = d.createRadialGradient(kx, ky, 1, kx, ky, kr * 2.0);
        kg.addColorStop(0, 'rgba(42,22,10,0.22)');
        kg.addColorStop(0.55, 'rgba(54,28,14,0.10)');
        kg.addColorStop(1, 'rgba(54,28,14,0)');
        d.fillStyle = kg;
        d.beginPath();
        d.ellipse(kx, ky, kr * 3.2, kr * 0.62, 0, 0, TAU);
        d.fill();
      }

      /* Beveled plank seam groove */
      d.fillStyle = 'rgba(24,12,5,0.62)';
      d.fillRect(0, y0, W, 3.2);
      d.fillStyle = 'rgba(195,142,92,0.16)';
      d.fillRect(0, y0 + 3.2, W, 2.0);

      b.fillStyle = '#181818';
      b.fillRect(0, y0, W, 4);
      b.fillStyle = '#B8B8B8';
      b.fillRect(0, y0 + 4, W, 2);

      r.fillStyle = '#F0F0F0';
      r.fillRect(0, y0, W, 4);

      /* Vertical staggered butt-joint */
      const jx = Math.floor(((i * 317 + 190) % (W - 180)) + 90);
      d.fillStyle = 'rgba(24,12,5,0.50)';
      d.fillRect(jx, y0, 2.4, ph);
      b.fillStyle = '#202020';
      b.fillRect(jx, y0, 3, ph);
    }

    /* HD micro-detail: short open-pore streaks batched into 2 paths (dark/light)
       instead of 12,000 individual stroke() calls for fast startup. */
    for (const isDark of [true, false]) {
      d.strokeStyle = isDark ? 'rgba(30,15,6,0.08)' : 'rgba(190,140,90,0.04)';
      b.strokeStyle = isDark ? 'rgba(70,70,70,0.30)' : 'rgba(170,170,170,0.12)';
      d.lineWidth = b.lineWidth = 0.55;
      d.beginPath();
      b.beginPath();
      for (let i = 0; i < 6000; i++) {
        if ((hash(i * 5.3) > 0.35) !== isDark) continue;
        const px = hash(i * 1.31 + 7) * W;
        const py = hash(i * 2.17 + 3) * H;
        const len = 6 + hash(i * 3.7) * 22;
        const dy = (hash(i * 9.1) - 0.5) * 0.8;
        d.moveTo(px, py);
        d.lineTo(px + len, py + dy);
        b.moveTo(px, py);
        b.lineTo(px + len, py + dy);
      }
      d.stroke();
      b.stroke();
    }

    const rep = [1.5, 1.5];
    const diff = finishTex(new THREE.CanvasTexture(diffC), { srgb: true, repeat: rep });
    const rough = finishTex(new THREE.CanvasTexture(roughC), { repeat: rep });
    const normal = heightToNormal(bumpC, 1.6, rep);

    return { diff, rough, normal };
  }

  /** Seasoned cast-iron micro-pitted normal map (batched by grey bucket). */
  function createCastIronTexture() {
    const W = 512, H = 512;
    const { c, g } = makeHiCanvas(W, H, 2048);
    g.fillStyle = '#808080';
    g.fillRect(0, 0, W, H);
    const buckets = 8;
    for (let b = 0; b < buckets; b++) {
      const v = Math.floor(85 + ((b + 0.5) / buckets) * 90);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath();
      for (let i = b; i < 6500; i += buckets) {
        const x = hash(i * 1.7 + 3) * W;
        const y = hash(i * 2.9 + 11) * H;
        const rad = 0.8 + hash(i * 4.3) * 2.4;
        g.moveTo(x + rad, y);
        g.arc(x, y, rad, 0, TAU);
      }
      g.fill();
    }
    return { userData: { normal: heightToNormal(c, 1.1, [4, 2]) } };
  }

  /** Hammered Indian brass dimple normal + roughness maps. */
  function createHammeredBrassTexture() {
    const W = 512, H = 512;
    const { c, g } = makeHiCanvas(W, H, 2048);
    g.fillStyle = '#A8A8A8';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 360; i++) {
      const x = hash(i * 3.3 + 7) * W;
      const y = hash(i * 5.1 + 19) * H;
      const rad = 11 + hash(i * 7.7) * 10;
      const rg = g.createRadialGradient(x, y, 0, x, y, rad);
      rg.addColorStop(0, 'rgba(42,42,42,0.52)');
      rg.addColorStop(0.68, 'rgba(92,92,92,0.22)');
      rg.addColorStop(1, 'rgba(180,180,180,0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(x, y, rad, 0, TAU);
      g.fill();
    }
    const normal = heightToNormal(c, 1.4, [3, 1.5]);

    /* Roughness variation: polished dimple floors, slightly duller ridges + fine
       circumferential polishing marks batched into 2 strokes. */
    const { c: rc, g: rg } = makeHiCanvas(W, H, 2048);
    rg.drawImage(c, 0, 0, W, H);
    rg.globalCompositeOperation = 'source-over';
    rg.fillStyle = 'rgba(128,128,128,0.55)';
    rg.fillRect(0, 0, W, H);
    for (const hi of [true, false]) {
      rg.strokeStyle = hi ? 'rgba(200,200,200,0.10)' : 'rgba(70,70,70,0.10)';
      rg.lineWidth = 0.75;
      rg.beginPath();
      for (let i = 0; i < 1400; i++) {
        if ((hash(i * 6.3) > 0.5) !== hi) continue;
        const yy = hash(i * 4.1 + 2) * H;
        rg.moveTo(0, yy);
        rg.lineTo(W, yy + (hash(i * 2.9) - 0.5) * 1.5);
      }
      rg.stroke();
    }
    const rough = finishTex(new THREE.CanvasTexture(rc), { repeat: [3, 1.5] });
    return { userData: { normal, rough } };
  }

  /** Wheel-thrown porous terracotta clay normal + diffuse textures. */
  function createTerracottaTextures() {
    const W = 512, H = 512;
    const { c: diffC, g: d } = makeHiCanvas(W, H, 2048);
    const { c: bumpC, g: b } = makeHiCanvas(W, H, 2048);

    const grad = d.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#9E4D31');
    grad.addColorStop(0.5, '#B45D3E');
    grad.addColorStop(1, '#7D3A24');
    d.fillStyle = grad;
    d.fillRect(0, 0, W, H);

    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);

    /* Subtle horizontal wheel-throwing bands */
    for (let y = 0; y < H; y += 6) {
      const k = Math.sin(y * 0.25) * 0.5 + 0.5;
      d.fillStyle = k > 0.5 ? 'rgba(220,150,110,0.06)' : 'rgba(55,22,12,0.08)';
      d.fillRect(0, y, W, 3);
      const bv = Math.floor(110 + k * 42);
      b.fillStyle = `rgb(${bv},${bv},${bv})`;
      b.fillRect(0, y, W, 3);
    }

    /* Fine mineral speckles & clay pores batched into light/dark passes */
    for (const light of [true, false]) {
      d.fillStyle = light ? 'rgba(235,195,165,0.14)' : 'rgba(52,22,12,0.18)';
      const bv = light ? 158 : 72;
      b.fillStyle = `rgb(${bv},${bv},${bv})`;
      d.beginPath();
      b.beginPath();
      for (let i = 0; i < 4200; i++) {
        if ((hash(i * 9.3) > 0.65) !== light) continue;
        const x = hash(i * 2.1 + 5) * W;
        const y = hash(i * 3.7 + 13) * H;
        const rad = 0.6 + hash(i * 6.1) * 1.8;
        d.moveTo(x + rad, y);
        d.arc(x, y, rad, 0, TAU);
        b.moveTo(x + rad, y);
        b.arc(x, y, rad, 0, TAU);
      }
      d.fill();
      b.fill();
    }

    const diff = finishTex(new THREE.CanvasTexture(diffC), { srgb: true, repeat: [2, 1] });
    const normal = heightToNormal(bumpC, 0.9, [2, 1]);
    return { diff, normal };
  }

  /** Artisanal warm speckled stoneware ceramic plate texture. */
  function createCeramicTexture() {
    const W = 512, H = 512;
    const { c, g } = makeHiCanvas(W, H, 2048);
    g.fillStyle = '#F6F1E7';
    g.fillRect(0, 0, W, H);
    /* Subtle hand-glazed concentric warmth batched into 2 fills */
    for (const warm of [true, false]) {
      g.fillStyle = warm ? 'rgba(130,104,78,0.13)' : 'rgba(92,70,50,0.18)';
      g.beginPath();
      for (let i = 0; i < 1600; i++) {
        if ((hash(i * 3.1) > 0.3) !== warm) continue;
        const x = hash(i * 1.9 + 21) * W;
        const y = hash(i * 4.7 + 33) * H;
        const r = 0.5 + hash(i * 8.1) * 1.2;
        g.moveTo(x + r, y);
        g.arc(x, y, r, 0, TAU);
      }
      g.fill();
    }
    return finishTex(new THREE.CanvasTexture(c), { srgb: true, repeat: [1, 1] });
  }

  /** Woven dark sage linen kitchen towel texture. */
  function createLinenTextures() {
    const W = 256, H = 256;
    const { c: diffC, g: d } = makeHiCanvas(W, H, 1024);
    const { c: bumpC, g: b } = makeHiCanvas(W, H, 1024);
    d.fillStyle = '#2B4C3B';
    d.fillRect(0, 0, W, H);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 6) {
      d.fillStyle = x % 24 === 0 ? 'rgba(244,236,218,0.22)' : 'rgba(255,255,255,0.05)';
      d.fillRect(x, 0, 2, H);
      b.fillStyle = '#B8B8B8';
      b.fillRect(x, 0, 2, H);
    }
    for (let y = 0; y < H; y += 6) {
      d.fillStyle = y % 24 === 0 ? 'rgba(244,236,218,0.22)' : 'rgba(0,0,0,0.08)';
      d.fillRect(0, y, W, 2);
      b.fillStyle = '#585858';
      b.fillRect(0, y, W, 2);
    }
    const diff = finishTex(new THREE.CanvasTexture(diffC), { srgb: true, repeat: [3, 4] });
    const normal = heightToNormal(bumpC, 0.6, [3, 4]);
    return { diff, normal };
  }

  /** Soft volumetric cloud sprite texture for 3D rising steam. */
  function createSteamSpriteTexture() {
    const W = 256, H = 256;
    const c = makeCanvas(W, H), g = c.getContext('2d');
    for (let i = 0; i < 7; i++) {
      const cx = W * (0.36 + hash(i * 7.1 + 2) * 0.28);
      const cy = H * (0.36 + hash(i * 11.3 + 5) * 0.28);
      const rad = W * (0.22 + hash(i * 3.9) * 0.22);
      const rg = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      rg.addColorStop(0, 'rgba(255,252,246,0.28)');
      rg.addColorStop(0.52, 'rgba(255,248,238,0.12)');
      rg.addColorStop(1, 'rgba(255,248,238,0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(cx, cy, rad, 0, TAU);
      g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Soft radial glow texture for gas flames & warm ambient fire glow. */
  function createGlowTexture(inner, mid, outer) {
    const W = 256, H = 256;
    const c = makeCanvas(W, H), g = c.getContext('2d');
    const rg = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
    rg.addColorStop(0, inner);
    rg.addColorStop(0.45, mid);
    rg.addColorStop(1, outer);
    g.fillStyle = rg;
    g.fillRect(0, 0, W, H);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /* ------------------------------------------------ 3D mesh factories --- */

  /**
   * Contact shadow: a soft occlusion decal right where a vessel meets the table.
   * The key light's PCF shadow is offset and wide; real objects also show a
   * tight dark ring at the contact line (ambient occlusion), which IBL alone
   * cannot produce. Child of the vessel, so it scales/hides with it.
   */
  function addContactShadow(group, footprint, strength) {
    const tex = shared('tex:contact', () => {
      const N = 256;
      const c = makeCanvas(N, N), g = c.getContext('2d');
      const rg = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
      rg.addColorStop(0.00, 'rgba(0,0,0,0.85)');
      rg.addColorStop(0.58, 'rgba(0,0,0,0.78)');
      rg.addColorStop(0.66, 'rgba(0,0,0,0.42)');
      rg.addColorStop(0.80, 'rgba(0,0,0,0.12)');
      rg.addColorStop(1.00, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, N, N);
      return finishTex(new THREE.CanvasTexture(c));
    });
    const geo = shared('geo:contact', () => {
      const gg = new THREE.PlaneGeometry(1, 1);
      gg.rotateX(-Math.PI / 2);
      return gg;
    });
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0x140a04,
      transparent: true,
      opacity: strength == null ? 0.55 : strength,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const m = new THREE.Mesh(geo, mat);
    const d = footprint * 2 * 1.6;
    m.scale.set(d, 1, d);
    m.position.y = -0.002;
    m.renderOrder = 1;
    m.userData.noAO = true;
    group.add(m);
    group.userData.contact = m;
    return m;
  }

  /** Sculpted LatheGeometry matte-satin white ceramic kadhai with stoneware rim & molded loop handles. */
  function buildKadhai(ceramicTex) {
    const g = new THREE.Group();

    /* Outer + inner profile in normalized radius r = 1.0 (scaled to actual R at runtime) */
    const pts = [
      new THREE.Vector2(0.00, 0.00),
      new THREE.Vector2(0.42, 0.01),
      new THREE.Vector2(0.68, 0.08),
      new THREE.Vector2(0.86, 0.22),
      new THREE.Vector2(0.96, 0.36),
      new THREE.Vector2(1.01, 0.43), // outer rolled lip
      new THREE.Vector2(1.00, 0.46),
      new THREE.Vector2(0.95, 0.46),
      new THREE.Vector2(0.91, 0.41), // inner lip
      new THREE.Vector2(0.84, 0.25),
      new THREE.Vector2(0.66, 0.11),
      new THREE.Vector2(0.40, 0.05),
      new THREE.Vector2(0.00, 0.045),
    ];
    const bodyGeo = new THREE.LatheGeometry(smoothProfile(pts, 180), 128);
    /* Satin-matte artisanal white ceramic cookware (soft glaze, zero harsh mirror glare) */
    const bodyMat = new THREE.MeshPhysicalMaterial({
      map: ceramicTex,
      color: 0xf4f0e8,
      metalness: 0.0,
      roughness: 0.56,
      clearcoat: 0.14,
      clearcoatRoughness: 0.42,
      specularIntensity: 0.28,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    /* Subtle exposed unglazed stoneware rim trim framing the white ceramic interior */
    const rimGeo = new THREE.TorusGeometry(0.975, 0.025, 20, 160);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xcabca9,
      metalness: 0.0,
      roughness: 0.78,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = 0.448;
    rim.castShadow = true;
    g.add(rim);

    /* Twin molded white ceramic side loop handles */
    const handleMat = new THREE.MeshPhysicalMaterial({
      map: ceramicTex,
      color: 0xeee9df,
      metalness: 0.0,
      roughness: 0.58,
      clearcoat: 0.12,
      clearcoatRoughness: 0.44,
      specularIntensity: 0.24,
    });

    for (const dir of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(dir * 0.94, 0.37, -0.22),
        new THREE.Vector3(dir * 1.18, 0.42, -0.15),
        new THREE.Vector3(dir * 1.24, 0.45, 0.00),
        new THREE.Vector3(dir * 1.18, 0.42, 0.15),
        new THREE.Vector3(dir * 0.94, 0.37, 0.22),
      ]);
      const hGeo = new THREE.TubeGeometry(curve, 48, 0.038, 16, false);
      const handle = new THREE.Mesh(hGeo, handleMat);
      handle.castShadow = true;
      handle.receiveShadow = true;
      g.add(handle);
    }

    addContactShadow(g, 0.5, 0.5);
    return g;
  }

  /** Hammered metallic Indian brass katori / mixing bowl (cook003 Panchamrit). */
  function buildBrassBowl(hammerBump) {
    const g = new THREE.Group();
    const pts = [
      new THREE.Vector2(0.00, 0.00),
      new THREE.Vector2(0.46, 0.00),
      new THREE.Vector2(0.56, 0.04),
      new THREE.Vector2(0.76, 0.14),
      new THREE.Vector2(0.92, 0.30),
      new THREE.Vector2(1.00, 0.44),
      new THREE.Vector2(1.02, 0.49),
      new THREE.Vector2(0.96, 0.51),
      new THREE.Vector2(0.91, 0.46),
      new THREE.Vector2(0.84, 0.30),
      new THREE.Vector2(0.66, 0.14),
      new THREE.Vector2(0.42, 0.05),
      new THREE.Vector2(0.00, 0.04),
    ];
    const bodyGeo = new THREE.LatheGeometry(smoothProfile(pts, 180), 128);
    /* Warm antique matte-satin brass: soft golden glow without harsh mirror hotspots */
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: 0xc59a4a,
      metalness: 0.58,
      roughness: 0.60,
      roughnessMap: hammerBump.userData.rough,
      normalMap: hammerBump.userData.normal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      specularIntensity: 0.35,
    });
    const body = new THREE.Mesh(bodyGeo, brassMat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    /* Warm satin-brushed brass lip accent */
    const rimGeo = new THREE.TorusGeometry(0.975, 0.028, 20, 160);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xc89e4e,
      metalness: 0.58,
      roughness: 0.54,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = 0.495;
    rim.castShadow = true;
    g.add(rim);

    /* Decorative engraved shoulder ring */
    const bandGeo = new THREE.TorusGeometry(0.995, 0.012, 12, 160);
    bandGeo.rotateX(Math.PI / 2);
    const band = new THREE.Mesh(bandGeo, rimMat);
    band.position.y = 0.43;
    g.add(band);

    addContactShadow(g, 0.54, 0.55);
    return g;
  }

  /** Hand-thrown earthen terracotta clay pot (cook004 Ragi Ambali). */
  function buildClayBowl(clayTex) {
    const g = new THREE.Group();
    const pts = [
      new THREE.Vector2(0.00, 0.00),
      new THREE.Vector2(0.50, 0.00),
      new THREE.Vector2(0.74, 0.08),
      new THREE.Vector2(0.94, 0.24),
      new THREE.Vector2(1.01, 0.39),
      new THREE.Vector2(0.97, 0.48),
      new THREE.Vector2(1.01, 0.53), // rounded hand-thrown terracotta lip
      new THREE.Vector2(0.95, 0.55),
      new THREE.Vector2(0.88, 0.49),
      new THREE.Vector2(0.84, 0.34),
      new THREE.Vector2(0.68, 0.15),
      new THREE.Vector2(0.42, 0.06),
      new THREE.Vector2(0.00, 0.05),
    ];
    const bodyGeo = new THREE.LatheGeometry(smoothProfile(pts, 180), 128);
    /* Unglazed terracotta: fully dielectric, very rough, with a dusty sheen lobe */
    const clayMat = new THREE.MeshPhysicalMaterial({
      map: clayTex.diff,
      normalMap: clayTex.normal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.35,
      sheenRoughness: 0.8,
      sheenColor: new THREE.Color(0xe7a786),
    });
    const body = new THREE.Mesh(bodyGeo, clayMat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    /* Slightly darker toasted earthenware rim collar */
    const rimGeo = new THREE.TorusGeometry(0.955, 0.036, 20, 160);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x9b4d33,
      normalMap: clayTex.normal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.84,
      metalness: 0.0,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = 0.525;
    rim.castShadow = true;
    g.add(rim);

    addContactShadow(g, 0.54, 0.6);
    return g;
  }

  /** Domed cooking/fermentation lid (switches cleanly between clay, brass, or steel). */
  function buildLid(clayTex) {
    const g = new THREE.Group();
    const pts = [
      new THREE.Vector2(0.00, 0.28),
      new THREE.Vector2(0.24, 0.27),
      new THREE.Vector2(0.58, 0.21),
      new THREE.Vector2(0.84, 0.11),
      new THREE.Vector2(0.98, 0.03),
      new THREE.Vector2(1.01, 0.00),
      new THREE.Vector2(0.94, 0.00),
      new THREE.Vector2(0.82, 0.08),
      new THREE.Vector2(0.45, 0.20),
      new THREE.Vector2(0.00, 0.24),
    ];
    const domeGeo = new THREE.LatheGeometry(smoothProfile(pts, 140), 128);
    const lidMat = new THREE.MeshStandardMaterial({
      color: 0xb45d3e,
      map: clayTex.diff,
      normalMap: clayTex.normal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.82,
      metalness: 0.05,
    });
    const dome = new THREE.Mesh(domeGeo, lidMat);
    dome.castShadow = true;
    dome.receiveShadow = true;
    g.add(dome);

    /* Turned knob handle at apex */
    const knobPts = [
      new THREE.Vector2(0.00, 0.26),
      new THREE.Vector2(0.08, 0.26),
      new THREE.Vector2(0.055, 0.34),
      new THREE.Vector2(0.13, 0.39),
      new THREE.Vector2(0.11, 0.44),
      new THREE.Vector2(0.00, 0.45),
    ];
    const knob = new THREE.Mesh(new THREE.LatheGeometry(smoothProfile(knobPts, 48), 64), lidMat);
    knob.castShadow = true;
    g.add(knob);

    g.userData.mat = lidMat;
    g.userData.clayTex = clayTex;
    return g;
  }

  /** Artisanal glazed stoneware ceramic serving plate. */
  function buildServingPlate(ceramicTex) {
    const g = new THREE.Group();
    const pts = [
      new THREE.Vector2(0.00, 0.00),
      new THREE.Vector2(0.58, 0.00),
      new THREE.Vector2(0.64, 0.03),
      new THREE.Vector2(0.84, 0.11),
      new THREE.Vector2(0.98, 0.20),
      new THREE.Vector2(1.01, 0.23), // raised rim edge
      new THREE.Vector2(0.98, 0.245),
      new THREE.Vector2(0.92, 0.22),
      new THREE.Vector2(0.75, 0.12),
      new THREE.Vector2(0.62, 0.075), // inner recessed well floor
      new THREE.Vector2(0.00, 0.068),
    ];
    const plateGeo = new THREE.LatheGeometry(smoothProfile(pts, 160), 160);
    /* Matte satin stoneware glaze (kept matte per the series look) */
    const plateMat = new THREE.MeshPhysicalMaterial({
      map: ceramicTex,
      color: 0xe0d6c6,
      roughness: 0.52,
      metalness: 0.0,
      clearcoat: 0.22,
      clearcoatRoughness: 0.38,
      ior: 1.52,
    });
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.castShadow = true;
    plate.receiveShadow = true;
    g.add(plate);

    /* Subtle warm toasted stoneware rim ring */
    const rimGeo = new THREE.TorusGeometry(0.985, 0.017, 16, 160);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = new THREE.MeshPhysicalMaterial({
      color: 0xa48665,
      roughness: 0.44,
      clearcoat: 0.35,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = 0.238;
    g.add(rim);

    /* Delicate inner well ring */
    const wellGeo = new THREE.TorusGeometry(0.755, 0.008, 8, 160);
    wellGeo.rotateX(Math.PI / 2);
    const wellMat = new THREE.MeshStandardMaterial({
      color: 0xbfa98c,
      roughness: 0.44,
    });
    const well = new THREE.Mesh(wellGeo, wellMat);
    well.position.y = 0.122;
    g.add(well);

    addContactShadow(g, 0.62, 0.5);
    return g;
  }

  /** Sculpted 3D domed food-dish mesh sitting inside the serving plate. */
  function buildPlatedDishMesh() {
    /* Gentle photographic mound rising in center so top-down dish photo feels 3D */
    /* Polar-subdivided disc: the old CircleGeometry had no interior vertices, so
       this "dome" rendered as a 72-facet cone with a pointed centre. */
    const geo = makePolarDisc(128, 48, (r) =>
      /* Smooth raised pillow dome (higher at center, tucked neatly at rim) */
      Math.pow(Math.max(0, 1 - r * r), 0.72) * 0.26
    );

    const mat = new THREE.MeshStandardMaterial({
      color: 0xe2dcd2,
      roughness: 0.62,
      metalness: 0.0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Glossy obsidian glass hob + cast-iron burner grates + 3D volumetric blue flames. */
  function buildStoveHob(ironBump, glowBlue, glowOrange) {
    const g = new THREE.Group();

    /* Rounded dark ceramic-glass cooktop slab */
    const w = 7.45, h = 7.15, rad = 0.38;
    const shape = new THREE.Shape();
    const x0 = -w / 2, y0 = -h / 2;
    shape.moveTo(x0 + rad, y0);
    shape.lineTo(x0 + w - rad, y0);
    shape.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + rad);
    shape.lineTo(x0 + w, y0 + h - rad);
    shape.quadraticCurveTo(x0 + w, y0 + h, x0 + w - rad, y0 + h);
    shape.lineTo(x0 + rad, y0 + h);
    shape.quadraticCurveTo(x0, y0 + h, x0, y0 + h - rad);
    shape.lineTo(x0, y0 + rad);
    shape.quadraticCurveTo(x0, y0, x0 + rad, y0);

    const slabGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 4,
    });
    slabGeo.rotateX(Math.PI / 2);
    /* Matte satin ceramic cooktop: non-glare charcoal surface */
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x131519,
      roughness: 0.52,
      metalness: 0.0,
      clearcoat: 0.12,
      clearcoatRoughness: 0.48,
      ior: 1.48,
      specularIntensity: 0.35,
    });
    const slab = new THREE.Mesh(slabGeo, glassMat);
    slab.position.y = 0.19;
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);

    /* Subtle metallic hairline inlay bezel around cooktop */
    const bezelGeo = new THREE.RingGeometry(3.05, 3.12, 64);
    bezelGeo.rotateX(-Math.PI / 2);
    const bezel = new THREE.Mesh(
      bezelGeo,
      new THREE.MeshStandardMaterial({ color: 0x5c626c, metalness: 1.0, roughness: 0.25 })
    );
    bezel.position.set(0, 0.235, 0.08);
    g.add(bezel);

    /* Touch indicator LEDs at back-right of hob */
    const leds = [];
    for (let i = 0; i < 5; i++) {
      const ledMat = new THREE.MeshStandardMaterial({
        color: i < 2 ? 0xff7a2f : 0x383c44,
        emissive: i < 2 ? 0xff5a18 : 0x000000,
        emissiveIntensity: i < 2 ? 1.8 : 0,
        roughness: 0.3,
      });
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.14), ledMat);
      led.position.set(1.75 + i * 0.26, 0.235, -3.15);
      g.add(led);
      leds.push(led);
    }

    /* Recessed burner drip bowl */
    const dripGeo = new THREE.CylinderGeometry(1.55, 1.35, 0.06, 96);
    const dripMat = new THREE.MeshStandardMaterial({
      color: 0x26282c,
      metalness: 1.0,
      roughness: 0.42,
    });
    const drip = new THREE.Mesh(dripGeo, dripMat);
    drip.position.set(0, 0.24, 0.08);
    drip.receiveShadow = true;
    g.add(drip);

    /* Brass burner crown */
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.05, 0.12, 96),
      new THREE.MeshStandardMaterial({ color: 0xa8873f, metalness: 1.0, roughness: 0.36 })
    );
    crown.position.set(0, 0.30, 0.08);
    g.add(crown);

    /* Cast-iron 4-prong pan support grates */
    const grateMat = new THREE.MeshStandardMaterial({
      color: 0x232428,
      metalness: 0.6,
      roughness: 0.58,
      normalMap: ironBump.userData.normal,
      normalScale: new THREE.Vector2(0.5, 0.5),
    });
    const grateRing = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.075, 16, 128), grateMat);
    grateRing.rotation.x = Math.PI / 2;
    grateRing.position.set(0, 0.34, 0.08);
    grateRing.castShadow = true;
    grateRing.receiveShadow = true;
    g.add(grateRing);

    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const prong = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.12, 0.14), grateMat);
      prong.position.set(Math.cos(ang) * 2.18, 0.35, 0.08 + Math.sin(ang) * 2.18);
      prong.rotation.y = -ang;
      prong.castShadow = true;
      g.add(prong);
    }

    /* 3D Volumetric Blue/Orange Flame Petals around burner crown */
    const flameGroup = new THREE.Group();
    flameGroup.position.set(0, 0.34, 0.08);
    const flames = [];
    const flameMatBlue = new THREE.MeshBasicMaterial({
      color: 0x3ea4ff,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flameMatTip = new THREE.MeshBasicMaterial({
      color: 0xffa640,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coneGeo = new THREE.ConeGeometry(0.11, 0.42, 8);
    coneGeo.rotateZ(-Math.PI / 2);
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * TAU;
      const fg = new THREE.Group();
      fg.rotation.y = -ang;
      const blue = new THREE.Mesh(coneGeo, flameMatBlue);
      blue.position.set(1.16, 0.02, 0);
      fg.add(blue);
      const tip = new THREE.Mesh(coneGeo, flameMatTip);
      tip.scale.set(0.65, 0.55, 0.55);
      tip.position.set(1.28, 0.03, 0);
      fg.add(tip);
      flameGroup.add(fg);
      flames.push({ fg, ang, idx: i });
    }

    /* Soft additive heat-glow halo on hob glass under kadhai */
    const glowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshBasicMaterial({
        map: glowBlue,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    glowPlane.userData.noAO = true;
    glowPlane.rotation.x = -Math.PI / 2;
    glowPlane.position.y = -0.08;
    flameGroup.add(glowPlane);

    const warmGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.4),
      new THREE.MeshBasicMaterial({
        map: glowOrange,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    warmGlow.rotation.x = -Math.PI / 2;
    warmGlow.position.y = -0.07;
    warmGlow.userData.noAO = true;
    flameGroup.add(warmGlow);
    flameGroup.userData.noAO = true;

    g.add(flameGroup);

    g.userData = { flameGroup, flames, glowPlane, warmGlow, leds };
    return g;
  }

  /** Folded woven linen kitchen towel resting on the walnut counter. */
  function buildLinenTowel(linenTex) {
    const geo = new THREE.BoxGeometry(2.35, 0.09, 3.15, 48, 2, 64);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const ripple = Math.sin(x * 2.4 + z * 1.1) * 0.025 + Math.cos(z * 1.8) * 0.015;
      if (y > 0) pos.setY(i, y + ripple);
    }
    geo.computeVertexNormals();
    /* Woven cotton/linen: rough dielectric with a fabric sheen lobe */
    const mat = new THREE.MeshPhysicalMaterial({
      map: linenTex.diff,
      normalMap: linenTex.normal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.6,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color(0x6f8f7c),
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Sculpted 3D natural right hand + seamless wrist/forearm + rolled linen cuff.
   * Local coords when entering from right (yaw = -Math.PI):
   *   +X : wrist -> knuckles (toward vessel)
   *   +Y : dorsal back-of-hand (facing up)
   *   +Z : radial / THUMB & INDEX side (upper side on screen)
   *   -Z : ulnar / PINKY side (lower side on screen)
   */
  function buildHand3D(linenTex) {
    const g = new THREE.Group();
    const skinMat = shared('mat:skin', () => new THREE.MeshPhysicalMaterial({
      color: 0xc6885e,
      roughness: 0.76,
      metalness: 0.0,
      sheen: 0.16,
      sheenColor: new THREE.Color(0xe69f78),
      sheenRoughness: 0.68,
      specularIntensity: 0.22,
    }));
    /* Low-contrast natural nail bed so nails never flash bright white */
    const nailMat = shared('mat:nail', () => new THREE.MeshPhysicalMaterial({
      color: 0xcf9772,
      roughness: 0.56,
      metalness: 0.0,
      clearcoat: 0.14,
      clearcoatRoughness: 0.45,
      specularIntensity: 0.25,
    }));
    const cuffMat = shared('mat:cuff', () => new THREE.MeshPhysicalMaterial({
      color: 0x2f3b34,
      normalMap: linenTex ? linenTex.normal : null,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.45,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0x63756a),
    }));

    /* One-piece seamless analytical forearm -> oval wrist -> broad metacarpal palm mesh
       (monotonic smoothstep loft: zero spline overshoot and zero wrist GTAO seam!) */
    const armPalmGeo = shared('geo:armPalmSeamless', () => {
      const sstep = (a, b, v) => {
        const k = clamp((v - a) / (b - a), 0, 1);
        return k * k * (3 - 2 * k);
      };
      const NX = 44;
      const NR = 36;
      const xMin = -2.54, xMax = 0.53;
      const pos = [];
      const idx = [];

      for (let ix = 0; ix <= NX; ix++) {
        /* Concentrate rings smoothly near the wrist & knuckle cap for crisp curvature */
        const u = ix / NX;
        const x = lerp(xMin, xMax, u);

        /* Natural plump human forearm tapering gently to oval wrist, then flaring to palm */
        const armT = clamp((x + 2.50) / 2.30, 0, 1);
        const palmT = sstep(-0.30, 0.16, x);
        const knuckT = sstep(0.20, 0.46, x);

        let ry = lerp(0.295, 0.232, armT);          // plump forearm height -> wrist height
        ry = lerp(ry, 0.184, palmT);                // wrist -> flattened metacarpal palm
        ry = lerp(ry, 0.150, knuckT);               // palm -> knuckle ridge

        let rz = lerp(0.335, 0.268, armT);          // forearm width -> oval wrist width
        rz = lerp(rz, 0.365, palmT);                // wrist -> broad 4-finger palm width
        rz = lerp(rz, 0.348, knuckT);               // palm -> knuckle span

        /* Smooth rounded end-caps at sleeve butt (x < -2.48) and distal knuckle edge (x > 0.43) */
        let cap = 1.0;
        if (x < -2.48) {
          const k = clamp((-2.48 - x) / 0.06, 0, 1);
          cap = Math.sqrt(Math.max(0.0004, 1 - k * k));
        } else if (x > 0.43) {
          const k = clamp((x - 0.43) / 0.10, 0, 1);
          cap = Math.sqrt(Math.max(0.0004, 1 - k * k));
        }
        ry *= cap;
        rz *= lerp(0.75, 1.0, cap) * (cap < 0.05 ? cap * 20 : 1);

        const yOff = -0.012 * palmT * (1 - 0.4 * knuckT);
        const zOff = 0.016 * palmT * (1 - 0.5 * knuckT);
        for (let ir = 0; ir <= NR; ir++) {
          const a = (ir / NR) * TAU;
          const sy = Math.sin(a);
          const yShape = sy > 0 ? sy * 1.04 : sy * 0.93;
          pos.push(x, yOff + Math.max(0.003, ry) * yShape, zOff + Math.max(0.003, rz) * Math.cos(a));
        }
      }
      const stride = NR + 1;
      for (let ix = 0; ix < NX; ix++) {
        for (let ir = 0; ir < NR; ir++) {
          const a = ix * stride + ir;
          const b = (ix + 1) * stride + ir;
          const c = (ix + 1) * stride + (ir + 1);
          const d = ix * stride + (ir + 1);
          idx.push(a, b, c, a, c, d);
        }
      }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      gg.setIndex(idx);
      gg.computeVertexNormals();
      return gg;
    });
    const armPalm = new THREE.Mesh(armPalmGeo, skinMat);
    armPalm.castShadow = true;
    armPalm.receiveShadow = true;
    g.add(armPalm);

    /* Rolled linen shirt sleeve cuff */
    const cuffGeo = shared('geo:cuff', () => {
      const gg = new THREE.CylinderGeometry(0.41, 0.45, 1.65, 40);
      gg.rotateZ(Math.PI / 2);
      return gg;
    });
    const cuff = new THREE.Mesh(cuffGeo, cuffMat);
    cuff.position.set(-2.32, 0.01, 0);
    cuff.scale.set(1, 0.78, 1.06);
    cuff.castShadow = true;
    g.add(cuff);

    /* Subtle fleshy thenar thumb muscle mound on radial (+Z) palmar base */
    const thenarGeo = shared('geo:thenar', () => new THREE.SphereGeometry(0.22, 24, 18));
    const thenar = new THREE.Mesh(thenarGeo, skinMat);
    thenar.position.set(0.15, -0.055, 0.21);
    thenar.scale.set(1.05, 0.58, 0.78);
    thenar.rotation.y = -0.32;
    thenar.castShadow = true;
    g.add(thenar);

    /* Helper to build one tapered phalanx segment along +X from 0 to len */
    const makePhalanx = (key, r, len) => {
      const geo = shared('geo:phx_' + key, () => {
        const gg = new THREE.CapsuleGeometry(r, Math.max(0.02, len - r * 0.8), 10, 18);
        gg.rotateZ(Math.PI / 2);
        return gg;
      });
      const m = new THREE.Mesh(geo, skinMat);
      m.position.set(len * 0.5, 0, 0);
      m.scale.set(1, 0.86, 1);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };

    /* 4 Multi-Joint Fingers (3 phalanges each: Index at +Z -> Pinky at -Z for Right Hand) */
    const fingers = [];
    const fSpecs = [
      { id: 'idx', x: 0.50, z:  0.245, len: 0.58, r: 0.080, spread: -0.05 },
      { id: 'mid', x: 0.53, z:  0.082, len: 0.64, r: 0.084, spread: -0.01 },
      { id: 'rng', x: 0.50, z: -0.082, len: 0.59, r: 0.080, spread:  0.04 },
      { id: 'pnk', x: 0.45, z: -0.238, len: 0.47, r: 0.070, spread:  0.10 },
    ];
    for (const fs of fSpecs) {
      const l1 = fs.len * 0.45, l2 = fs.len * 0.31, l3 = fs.len * 0.24;

      const mcp = new THREE.Group();
      mcp.position.set(fs.x, -0.01, fs.z);
      mcp.rotation.y = fs.spread;
      mcp.add(makePhalanx(fs.id + '1', fs.r, l1));

      const pip = new THREE.Group();
      pip.position.set(l1, 0, 0);
      pip.add(makePhalanx(fs.id + '2', fs.r * 0.88, l2));
      mcp.add(pip);

      const dip = new THREE.Group();
      dip.position.set(l2, 0, 0);
      dip.add(makePhalanx(fs.id + '3', fs.r * 0.76, l3));

      const nail = new THREE.Mesh(
        shared('geo:nail_' + fs.id, () => new THREE.SphereGeometry(fs.r * 0.56, 14, 10)),
        nailMat
      );
      nail.scale.set(1.15, 0.22, 0.84);
      nail.position.set(l3 * 0.68, fs.r * 0.52, 0);
      dip.add(nail);

      pip.add(dip);
      g.add(mcp);
      fingers.push({ mcp, pip, dip, baseSpread: fs.spread });
    }

    /* 2-Joint Opposable Right Thumb on +Z (radial side) */
    const thumbCmc = new THREE.Group();
    thumbCmc.position.set(0.14, -0.065, 0.25);
    thumbCmc.rotation.order = 'YZX';
    const tl1 = 0.29, tl2 = 0.23;
    thumbCmc.add(makePhalanx('th1', 0.094, tl1));

    const thumbIp = new THREE.Group();
    thumbIp.position.set(tl1, 0, 0);
    thumbIp.rotation.order = 'YZX';
    thumbIp.add(makePhalanx('th2', 0.082, tl2));

    const tNail = new THREE.Mesh(
      shared('geo:nail_th', () => new THREE.SphereGeometry(0.052, 14, 10)),
      nailMat
    );
    tNail.scale.set(1.15, 0.22, 0.86);
    tNail.position.set(tl2 * 0.66, 0.045, 0);
    thumbIp.add(tNail);

    thumbCmc.add(thumbIp);
    g.add(thumbCmc);

    /* 3D anchors inside the hand for exact tool shaft / handle / pinch alignment */
    const gripSocket = new THREE.Object3D();
    gripSocket.position.set(0.32, -0.17, 0.07);
    g.add(gripSocket);

    const pinchTip = new THREE.Object3D();
    pinchTip.position.set(0.76, -0.28, 0.18);
    g.add(pinchTip);

    g.userData = { fingers, thumbCmc, thumbIp, gripSocket, pinchTip };
    return g;
  }

  /** Small brushed stainless-steel prep katori (carried by handBowl). */
  /** Matte bead-blasted / satin dark pewter-steel for utensils (zero mirror glare). */
  function sharedSteel() {
    return shared('mat:steel', () => new THREE.MeshPhysicalMaterial({
      color: 0x767c84,
      metalness: 0.28,
      roughness: 0.74,
      specularIntensity: 0.22,
    }));
  }
  /** Warm handcrafted matte walnut wood for utensil handles (whisk, spoon, spatula). */
  function sharedHandleWood() {
    return shared('mat:handleWood', () => new THREE.MeshPhysicalMaterial({
      color: 0x6b472b,
      roughness: 0.80,
      metalness: 0.0,
      specularIntensity: 0.18,
    }));
  }
  function buildSteelKatori() {
    const g = new THREE.Group();
    const pts = [
      new THREE.Vector2(0.00, 0.00),
      new THREE.Vector2(0.32, 0.01),
      new THREE.Vector2(0.46, 0.14),
      new THREE.Vector2(0.50, 0.34),
      new THREE.Vector2(0.53, 0.38),
      new THREE.Vector2(0.47, 0.38),
      new THREE.Vector2(0.44, 0.22),
      new THREE.Vector2(0.30, 0.06),
      new THREE.Vector2(0.00, 0.05),
    ];
    const steelMat = sharedSteel();
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(smoothProfile(pts, 120), 96), steelMat);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    g.add(bowl);

    /* Ingredient contents fill inside katori */
    const fillMat = new THREE.MeshStandardMaterial({
      color: 0xf0c248,
      roughness: 0.58,
      metalness: 0.0,
    });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(0.45, 64), fillMat);
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.28;
    g.add(fill);

    /* Anchor at front katori pouring lip (+X = 0.50, y = 0.36) */
    const lipTip = new THREE.Object3D();
    lipTip.position.set(0.50, 0.36, 0);
    g.add(lipTip);

    g.userData = { fill, fillMat, lipTip };
    return g;
  }

  /** Matte stoneware-pewter pouring kettle with charcoal lid & matte D-handle (handKettle). */
  function buildSteelKettle() {
    const g = new THREE.Group();
    const steelMat = sharedSteel();
    const darkMat = shared('mat:bakelite', () => new THREE.MeshPhysicalMaterial({
      color: 0x26282c,
      roughness: 0.82,
      metalness: 0.0,
      specularIntensity: 0.18,
    }));
    const woodKnobMat = sharedHandleWood();

    /* Kettle body (+X is spout direction) */
    const pts = [
      new THREE.Vector2(0.00, 0.00),
      new THREE.Vector2(0.54, 0.02),
      new THREE.Vector2(0.68, 0.24),
      new THREE.Vector2(0.62, 0.64),
      new THREE.Vector2(0.48, 0.84),
      new THREE.Vector2(0.50, 0.87),
      new THREE.Vector2(0.44, 0.88),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(smoothProfile(pts, 100), 96), steelMat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    /* Non-glare matte charcoal inset lid so overhead key light never blows out white */
    const lidPts = [
      new THREE.Vector2(0.44, 0.875),
      new THREE.Vector2(0.38, 0.91),
      new THREE.Vector2(0.16, 0.935),
      new THREE.Vector2(0.00, 0.94),
    ];
    const kettleLid = new THREE.Mesh(new THREE.LatheGeometry(smoothProfile(lidPts, 32), 64), darkMat);
    kettleLid.castShadow = true;
    g.add(kettleLid);

    /* Matte walnut finial knob on lid */
    const knob = new THREE.Mesh(shared('geo:kettleKnob', () => new THREE.SphereGeometry(0.105, 28, 20)), woodKnobMat);
    knob.position.set(0, 1.01, 0);
    knob.scale.set(1.1, 0.82, 1.1);
    knob.castShadow = true;
    g.add(knob);

    /* Graceful S-curve pouring spout along +X */
    const spCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.56, 0.24, 0),
      new THREE.Vector3(0.84, 0.46, 0),
      new THREE.Vector3(1.04, 0.76, 0),
      new THREE.Vector3(1.20, 0.82, 0),
    ]);
    const spout = new THREE.Mesh(new THREE.TubeGeometry(spCurve, 40, 0.082, 20, false), steelMat);
    spout.castShadow = true;
    g.add(spout);

    /* Rear ergonomic D-handle along -X */
    const hCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.52, 0.76, 0),
      new THREE.Vector3(-0.96, 0.75, 0),
      new THREE.Vector3(-1.02, 0.52, 0),
      new THREE.Vector3(-0.96, 0.30, 0),
      new THREE.Vector3(-0.60, 0.24, 0),
    ]);
    const handle = new THREE.Mesh(new THREE.TubeGeometry(hCurve, 40, 0.072, 16, false), darkMat);
    handle.castShadow = true;
    g.add(handle);

    /* Exact 3D anchors: spoutTip for pour stream & handleGrip for natural finger wrap */
    const spoutTip = new THREE.Object3D();
    spoutTip.position.set(1.22, 0.82, 0);
    g.add(spoutTip);

    const handleGrip = new THREE.Object3D();
    handleGrip.position.set(-0.98, 0.56, 0);
    g.add(handleGrip);

    g.userData = { spoutTip, handleGrip };
    return g;
  }

  /** Matte culinary spoon with turned walnut handle & satin pewter bowl (handSpoon). */
  function buildSteelSpoon() {
    const g = new THREE.Group();
    const steelMat = sharedSteel();
    const woodMat = sharedHandleWood();

    /* Turned walnut grip handle extending from -0.25 (butt end behind palm) through +0.85 */
    const hGeo = new THREE.CapsuleGeometry(0.056, 1.05, 10, 20);
    hGeo.rotateZ(Math.PI / 2);
    const handle = new THREE.Mesh(hGeo, woodMat);
    handle.position.set(0.32, 0, 0);
    handle.castShadow = true;
    g.add(handle);

    /* Satin metal neck connecting handle to spoon bowl */
    const neckGeo = new THREE.CylinderGeometry(0.036, 0.046, 0.48, 16);
    neckGeo.rotateZ(Math.PI / 2);
    const neck = new THREE.Mesh(neckGeo, steelMat);
    neck.position.set(1.06, 0, 0);
    neck.castShadow = true;
    g.add(neck);

    /* Concave oval spoon bowl at tip (+X = 1.52) */
    const bowlGeo = new THREE.SphereGeometry(0.32, 48, 24, 0, TAU, Math.PI * 0.5, Math.PI * 0.5);
    const bowl = new THREE.Mesh(bowlGeo, steelMat);
    bowl.scale.set(1.35, 0.42, 0.86);
    bowl.position.set(1.52, 0.02, 0);
    bowl.castShadow = true;
    g.add(bowl);

    const fillMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4c44e,
      roughness: 0.42,
      clearcoat: 0.2,
    });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(0.28, 24), fillMat);
    fill.rotation.x = -Math.PI / 2;
    fill.scale.set(1.25, 0.82, 1);
    fill.position.set(1.52, -0.02, 0);
    g.add(fill);

    const lipTip = new THREE.Object3D();
    lipTip.position.set(1.58, 0.0, 0);
    g.add(lipTip);

    g.userData = { fill, fillMat, lipTip };
    return g;
  }

  /** Sculpted 3D matte teakwood cooking spatula (handSpatula). */
  function buildWoodSpatula(woodDiff) {
    const g = new THREE.Group();
    const woodMat = shared('mat:spatula', () => new THREE.MeshPhysicalMaterial({
      map: woodDiff,
      color: 0xc89562,
      roughness: 0.78,
      metalness: 0.0,
      specularIntensity: 0.18,
    }));
    /* Handle starts at -0.24 so butt end protrudes naturally behind the closed palm */
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.080, 1.78, 28), woodMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0.65, 0, 0);
    handle.castShadow = true;
    g.add(handle);

    /* Tapered flat spatula paddle */
    const paddleGeo = new THREE.BoxGeometry(0.92, 0.055, 0.44);
    const paddle = new THREE.Mesh(paddleGeo, woodMat);
    paddle.position.set(1.78, -0.03, 0);
    paddle.rotation.z = -0.10;
    paddle.castShadow = true;
    g.add(paddle);

    return g;
  }

  /** Matte walnut-handled balloon whisk with non-glare dark satin wires (cook003 / cook004). */
  function buildWireWhisk() {
    const g = new THREE.Group();
    const handleMat = sharedHandleWood();
    const wireMat = shared('mat:whiskWire', () => new THREE.MeshPhysicalMaterial({
      color: 0x5c626a,
      metalness: 0.25,
      roughness: 0.74,
      specularIntensity: 0.16,
    }));

    /* Ergonomic turned wooden handle extending from -0.24 (behind palm) to +1.28 */
    const handleGeo = new THREE.CapsuleGeometry(0.082, 1.36, 12, 24);
    handleGeo.rotateZ(Math.PI / 2);
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.set(0.52, 0, 0);
    handle.castShadow = true;
    g.add(handle);

    /* Matte dark ferrule collar where wires join wooden handle */
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.086, 0.18, 24), wireMat);
    ferrule.rotation.z = Math.PI / 2;
    ferrule.position.set(1.34, 0, 0);
    ferrule.castShadow = true;
    g.add(ferrule);

    const head = new THREE.Group();
    head.position.set(1.42, 0, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.00, 0, 0),
        new THREE.Vector3(0.38, Math.sin(a) * 0.25, Math.cos(a) * 0.25),
        new THREE.Vector3(0.88, Math.sin(a) * 0.28, Math.cos(a) * 0.28),
        new THREE.Vector3(1.04, 0, 0),
        new THREE.Vector3(0.88, -Math.sin(a) * 0.28, -Math.cos(a) * 0.28),
        new THREE.Vector3(0.38, -Math.sin(a) * 0.25, -Math.cos(a) * 0.25),
        new THREE.Vector3(0.00, 0, 0),
      ]);
      const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 56, 0.016, 8, false), wireMat);
      wire.castShadow = true;
      head.add(wire);
    }
    g.add(head);
    g.userData = { head };
    return g;
  }

  /** 3D Fresh lemon half (handLemon) + 3D plated lemon wedge (lemonWedge). */
  function buildLemonHalf() {
    const g = new THREE.Group();
    const peelMat = shared('mat:lemonPeel', () => new THREE.MeshPhysicalMaterial({
      color: 0xf2c938,
      roughness: 0.42,
      metalness: 0.0,
      clearcoat: 0.3,
      clearcoatRoughness: 0.35,
    }));
    const pulpMat = shared('mat:lemonPulp', () => new THREE.MeshPhysicalMaterial({
      color: 0xffe670,
      roughness: 0.18,
      clearcoat: 0.85,
    }));
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 48, 24, 0, TAU, 0, Math.PI * 0.52),
      peelMat
    );
    dome.castShadow = true;
    g.add(dome);

    const cut = new THREE.Mesh(new THREE.CircleGeometry(0.41, 48), pulpMat);
    cut.rotation.x = Math.PI / 2;
    g.add(cut);
    return g;
  }

  function buildLemonWedge3D() {
    const g = new THREE.Group();
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 0.48, 0, Math.PI, false);
    shape.closePath();
    const peelGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 3,
    });
    peelGeo.center();
    const peel = new THREE.Mesh(
      peelGeo,
      new THREE.MeshStandardMaterial({ color: 0xefc32c, roughness: 0.44 })
    );
    peel.castShadow = true;
    g.add(peel);

    /* White pith border + juicy translucent yellow citrus segments facing upward (+Z) */
    const pith = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 24, 0, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xf7f1dc, roughness: 0.65, side: THREE.DoubleSide })
    );
    pith.position.set(0, -0.02, 0.162);
    g.add(pith);

    const pulp = new THREE.Mesh(
      new THREE.CircleGeometry(0.36, 24, 0, Math.PI),
      new THREE.MeshPhysicalMaterial({
        color: 0xfde252,
        roughness: 0.16,
        clearcoat: 0.85,
        side: THREE.DoubleSide,
      })
    );
    pulp.position.set(0, -0.02, 0.168);
    g.add(pulp);

    /* Citrus segment divider spokes */
    const spokeMat = new THREE.MeshBasicMaterial({ color: 0xf9f4e2 });
    for (let i = 1; i <= 4; i++) {
      const a = (i / 5) * Math.PI;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.018, 0.008), spokeMat);
      spoke.position.set(Math.cos(a) * 0.17, -0.02 + Math.sin(a) * 0.17, 0.174);
      spoke.rotation.z = a;
      g.add(spoke);
    }

    return g;
  }

  /** Decorative 3D wooden or brass serving spoon beside plated dish. */
  function buildTableSpoon3D(woodDiff) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      map: woodDiff,
      color: 0xc28a54,
      roughness: 0.48,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 1.45, 12, 24), mat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(-0.28, 0.10, 0);
    handle.castShadow = true;
    g.add(handle);

    /* Solid sculpted oval spoon bowl facing upward */
    const bowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 48, 24, 0, TAU, Math.PI * 0.52, Math.PI * 0.48),
      mat
    );
    bowl.scale.set(1.42, 0.48, 0.88);
    bowl.position.set(0.76, 0.16, 0);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    g.add(bowl);

    g.userData = { mat, woodDiff };
    return g;
  }

  /* -------------------------------------------- 3D engine singleton --- */

  let initialized = false;
  let glCanvas = null;
  let renderer = null;
  let composer = null;
  let bokehPass = null;
  let bloomPass = null;
  let gtaoPass = null;
  let gradePass = null;
  let envRT = null;
  let FOOD_RES = 1024;
  let scene = null;
  let camera = null;
  let keyLight = null;
  let flameLight = null;

  /* Dynamic food-surface offscreen 2D canvas + CanvasTexture pool (2 slots for multi-vessel transitions) */
  let foodGeoShared = null;
  let foodPool = [];

  /* Dish photo textures cache */
  const dishTextures = new Map();

  /* Lazy texture bank & pooled scene objects */
  let texBank = null;
  let counterMesh = null;
  let towelMesh = null;
  let hobGroup = null;
  let kadhaiMesh = null;
  let brassBowlMesh = null;
  let clayBowlMesh = null;
  let lidMesh = null;
  let plateMesh = null;
  let platedDishMesh = null;
  let lemonWedgePool = [];
  let tableSpoonMesh = null;
  let chutneyBowlMesh = null;

  /* Pooled actors (up to 2 simultaneous hands/tools) */
  let handPool = [];
  let katoriPool = [];
  let kettlePool = [];
  let spoonPool = [];
  let spatulaPool = [];
  let whiskPool = [];
  let lemonHandPool = [];

  /* Pooled 3D parabolic pour stream + impact ripples */
  const STREAM_SEGS = 28;
  const STREAM_RAD_SEGS = 12;
  let streamPool = [];
  let ripplePool = [];

  /* Instanced pools for 3D ingredients (falling, in katori, and in cooking vessel) */
  const MAX_PARTICLES = 380;
  let sphereInst = null;     // mustard, curd dollops, fine powder/flour
  let flatInst = null;       // veined 3D arched botanical leaves & petals (curry, coriander, tulsi, rose, poha)
  let cubeInst = null;       // faceted 3D crystals (mishri rock sugar, ginger)
  let onionDiceInst = null;  // curved multi-layered red-onion bulb-scale dice (burgundy skin + ivory flesh)
  let onionSliceInst = null; // curved multi-layered onion crescent slivers
  let ringInst = null;       // 3-lobed hollow green chilli cross-sections with pith septa & teardrop seeds
  let seedInst = null;       // 5-ridged tapered curved seeds (cumin/jeera, dal, peanuts, almonds, saffron)
  let cashewInst = null;     // curved 3D crescent cashew nuts
  let bubbleInst = null;
  let steamSprites = [];
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const tmpVec = new THREE.Vector3();

  /* Frame state */
  const frame = {
    active: false,
    t: 0,
    camZoom: 1,
    camRot: 0,
    hasCard: false,
    servingFactor: 0,
    activeVessel: null, // { type, x, z, r, floorY, rimY, scale }
    panDrawn: false,
    foodCount: 0,
    foodGloss: 0.45,
    handCount: 0,
    katoriCount: 0,
    kettleCount: 0,
    spoonCount: 0,
    spatulaCount: 0,
    whiskCount: 0,
    lemonHandCount: 0,
    lemonWedgeCount: 0,
    streamCount: 0,
    sphereCount: 0,
    flatCount: 0,
    cubeCount: 0,
    onionDiceCount: 0,
    onionSliceCount: 0,
    ringCount: 0,
    seedCount: 0,
    cashewCount: 0,
    bubbleCount: 0,
    steamCount: 0,
    activeSpoutPos: null,
    activeBowlLip: null,
    activePinchPos: null,
    activeBowlObj: null,
    pendingStreams: [],
    pendingRains: [],
    camMatrix: null, // DOMMatrix captured right after camBegin
  };

  /* ---- Procedural Vertex-Colored Botanical 3D Ingredient Builders ---- */

  function createColoredGeoBuilder() {
    const pos = [];
    const nor = [];
    const col = [];
    const uvs = [];
    let hasUV = false;
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const fn = new THREE.Vector3();

    const pushVert = (p, n, c, uv) => {
      pos.push(p[0], p[1], p[2]);
      nor.push(n[0], n[1], n[2]);
      col.push(c.r, c.g, c.b);
      if (uv) {
        hasUV = true;
        uvs.push(uv[0], uv[1]);
      } else {
        uvs.push(0, 0);
      }
    };

    return {
      /* CCW quad (p0, p1, p2, p3) with flat knife-cut face normal or explicit smooth normals + optional UVs */
      quad(p0, p1, p2, p3, c0, c1, c2, c3, n0, n1, n2, n3, uv0, uv1, uv2, uv3) {
        let na = n0, nb = n1, nc = n2, nd = n3;
        if (!na) {
          ab.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
          ac.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]);
          fn.crossVectors(ab, ac);
          if (fn.lengthSq() < 1e-12) {
            ac.set(p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]);
            fn.crossVectors(ab, ac);
          }
          fn.normalize();
          na = nb = nc = nd = [fn.x, fn.y, fn.z];
        }
        pushVert(p0, na, c0, uv0); pushVert(p1, nb, c1, uv1); pushVert(p2, nc, c2, uv2);
        pushVert(p0, na, c0, uv0); pushVert(p2, nc, c2, uv2); pushVert(p3, nd, c3, uv3);
      },
      tri(p0, p1, p2, c0, c1, c2, n0, n1, n2, uv0, uv1, uv2) {
        let na = n0, nb = n1, nc = n2;
        if (!na) {
          ab.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
          ac.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]);
          fn.crossVectors(ab, ac).normalize();
          na = nb = nc = [fn.x, fn.y, fn.z];
        }
        pushVert(p0, na, c0, uv0); pushVert(p1, nb, c1, uv1); pushVert(p2, nc, c2, uv2);
      },
      build() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        if (hasUV) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        return g;
      },
    };
  }

  /**
   * Procedural 256x256 macro red-onion atlas (diffuse + normal map) matched to real Indian
   * chopped red onion photography (ambali_dish.jpg):
   * - u [0.0..0.5], v [0.0..1.0]: Outer convex violet-magenta veined onion scale face
   * - u [0.5..1.0], v [0.0..0.5]: Inner concave pearlescent lilac-white face with soft purple rim
   * - u [0.5..1.0], v [0.5..1.0]: Layered knife-cut side cross-section (violet skin -> pink -> pearl -> 2nd purple seam)
   */
  function createRedOnionTexture() {
    const W = 256, H = 256;
    const diffC = makeCanvas(W, H);
    const d = diffC.getContext('2d');
    const bumpC = makeCanvas(W, H);
    const b = bumpC.getContext('2d');
    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);

    /* 1. Left half (x: 0..128, y: 0..256): Outer orchid-violet veined scale face */
    const og = d.createLinearGradient(0, 0, 128, 0);
    og.addColorStop(0.00, '#c98bb6');
    og.addColorStop(0.16, '#a44b89');
    og.addColorStop(0.50, '#8d3674');
    og.addColorStop(0.84, '#a8528e');
    og.addColorStop(1.00, '#cca0bf');
    d.fillStyle = og;
    d.fillRect(0, 0, 128, 256);

    /* Crisp parallel longitudinal red-onion vascular veins (white-lilac & deeper magenta ribs) */
    for (let x = 2; x < 128; x += 4) {
      const k = hash(x * 3.7);
      const isLight = (x % 8 === 2);
      d.fillStyle = isLight
        ? `rgba(244,226,238,${0.26 + k * 0.24})`
        : `rgba(104,26,82,${0.24 + k * 0.22})`;
      d.fillRect(x, 0, isLight ? 2.2 : 1.6, 256);
      const bv = isLight ? 156 : 108;
      b.fillStyle = `rgb(${bv},${bv},${bv})`;
      b.fillRect(x, 0, 2, 256);
    }
    /* Soft translucent lavender-white fade right along top/bottom knife-cut ends */
    const edgeTop = d.createLinearGradient(0, 0, 0, 28);
    edgeTop.addColorStop(0, 'rgba(240,224,235,0.68)');
    edgeTop.addColorStop(1, 'rgba(240,224,235,0)');
    d.fillStyle = edgeTop;
    d.fillRect(0, 0, 128, 28);
    const edgeBot = d.createLinearGradient(0, 228, 0, 256);
    edgeBot.addColorStop(0, 'rgba(240,224,235,0)');
    edgeBot.addColorStop(1, 'rgba(240,224,235,0.68)');
    d.fillStyle = edgeBot;
    d.fillRect(0, 228, 128, 28);

    /* 2. Right-bottom in Canvas (Three.js v [0.0..0.5] -> canvas y: 128..256): Inner pearlescent lilac-white face */
    const ig = d.createRadialGradient(192, 192, 12, 192, 192, 68);
    ig.addColorStop(0.00, '#f5edf3');
    ig.addColorStop(0.58, '#eadbe7');
    ig.addColorStop(0.84, '#cc95bc');
    ig.addColorStop(1.00, '#9a4480');
    d.fillStyle = ig;
    d.fillRect(128, 128, 128, 128);
    for (let x = 132; x < 254; x += 5) {
      d.fillStyle = 'rgba(156,74,132,0.13)';
      d.fillRect(x, 128, 1.5, 128);
      b.fillStyle = 'rgb(142,142,142)';
      b.fillRect(x, 128, 1.5, 128);
    }

    /* 3. Right-top in Canvas (Three.js v [0.5..1.0] -> canvas y: 0..128): Multi-layered cut side cross-section
       y=0 (v=1.0 outer skin) -> y=128 (v=0.5 inner pearl), showing distinct nested purple/white onion rings! */
    const sg = d.createLinearGradient(128, 0, 128, 128);
    sg.addColorStop(0.00, '#7e2a66'); // vibrant red-violet outer epidermis
    sg.addColorStop(0.16, '#9f4484'); // orchid-magenta sub-layer
    sg.addColorStop(0.32, '#d8a9ca'); // translucent lavender-pink transition
    sg.addColorStop(0.46, '#f2e8f0'); // juicy pearl-lavender outer scale flesh
    sg.addColorStop(0.56, '#a94f8d'); // crisp 2nd concentric purple onion-layer membrane!
    sg.addColorStop(0.68, '#eddde9'); // inner scale pearl flesh
    sg.addColorStop(0.86, '#f4ecf2'); // translucent milky-lilac core
    sg.addColorStop(1.00, '#cfa0c1'); // inner membrane tint
    d.fillStyle = sg;
    d.fillRect(128, 0, 128, 128);

    /* Subtle groove in normal map along the 2nd layer seam (y = 72) + fine vertical cellular grain */
    b.fillStyle = 'rgb(76,76,76)';
    b.fillRect(128, 69, 128, 6);
    for (let x = 130; x < 256; x += 4) {
      d.fillStyle = 'rgba(255,245,252,0.08)';
      d.fillRect(x, 0, 1.2, 128);
    }

    const diff = finishTex(new THREE.CanvasTexture(diffC), { srgb: true });
    const normal = heightToNormal(bumpC, 0.75);
    return { diff, normal };
  }

  /**
   * Sculpted authentic chopped red-onion pieces (`isCrescent=false` for finely diced onion squares,
   * `isCrescent=true` for curved sliced onion crescents).
   * - Diced onion: broad gently-cupped square/trapezoid tiles with UV-mapped veined orchid-violet
   *   outer scale, translucent pearlescent lilac-white inner scale, and crisp 2-layer striped cut walls.
   */
  function buildOnionPieceGeometry(isCrescent) {
    const gb = createColoredGeoBuilder();
    const white = new THREE.Color(0xffffff);

    if (!isCrescent) {
      const W = 0.148;
      const L = 0.132;
      const H = 0.048;
      const NU = 5, NV = 3, NW = 4;

      const pt = (u, v, w) => {
        /* Slight organic knife-chop taper so dice look hand-cut, not stamped cubes */
        const trap = 1 + 0.10 * (w - 0.5);
        const seamIndent = (v > 0.30 && v < 0.70) ? 0.965 : 1.0; // subtle 2-layer shelf on side cut walls
        const x = (u - 0.5) * W * trap * seamIndent;
        const z = (w - 0.5) * L * seamIndent;
        const arch = -0.015 * Math.pow(2 * u - 1, 2) - 0.004 * Math.pow(2 * w - 1, 2);
        const y = (v - 0.5) * H + arch;
        return [x, y, z];
      };

      /* Top broad convex outer violet-veined face (v = 1) -> UV u:[0.03..0.47], v:[0.03..0.97] */
      for (let iu = 0; iu < NU; iu++) {
        const u0 = iu / NU, u1 = (iu + 1) / NU;
        const tu0 = lerp(0.03, 0.47, u0), tu1 = lerp(0.03, 0.47, u1);
        for (let iw = 0; iw < NW; iw++) {
          const w0 = iw / NW, w1 = (iw + 1) / NW;
          const tv0 = lerp(0.03, 0.97, w0), tv1 = lerp(0.03, 0.97, w1);
          gb.quad(
            pt(u0, 1, w0), pt(u0, 1, w1), pt(u1, 1, w1), pt(u1, 1, w0),
            white, white, white, white, null, null, null, null,
            [tu0, tv0], [tu0, tv1], [tu1, tv1], [tu1, tv0]
          );
        }
      }

      /* Bottom broad concave pearl-lavender purple-rimmed face (v = 0) -> UV u:[0.53..0.97], v:[0.03..0.47] */
      for (let iu = 0; iu < NU; iu++) {
        const u0 = iu / NU, u1 = (iu + 1) / NU;
        const tu0 = lerp(0.53, 0.97, u0), tu1 = lerp(0.53, 0.97, u1);
        for (let iw = 0; iw < NW; iw++) {
          const w0 = iw / NW, w1 = (iw + 1) / NW;
          const tv0 = lerp(0.03, 0.47, w0), tv1 = lerp(0.03, 0.47, w1);
          gb.quad(
            pt(u0, 0, w0), pt(u1, 0, w0), pt(u1, 0, w1), pt(u0, 0, w1),
            white, white, white, white, null, null, null, null,
            [tu0, tv0], [tu1, tv0], [tu1, tv1], [tu0, tv1]
          );
        }
      }

      /* 4 crisp multi-layered knife-cut side walls -> UV u:[0.53..0.97], v:[0.52..0.98] (v=1 -> outer violet skin) */
      for (let iv = 0; iv < NV; iv++) {
        const v0 = iv / NV, v1 = (iv + 1) / NV;
        const tv0 = lerp(0.52, 0.98, v0), tv1 = lerp(0.52, 0.98, v1);
        for (let iw = 0; iw < NW; iw++) {
          const w0 = iw / NW, w1 = (iw + 1) / NW;
          const tu0 = lerp(0.53, 0.97, w0), tu1 = lerp(0.53, 0.97, w1);
          gb.quad(
            pt(1, v0, w0), pt(1, v1, w0), pt(1, v1, w1), pt(1, v0, w1),
            white, white, white, white, null, null, null, null,
            [tu0, tv0], [tu0, tv1], [tu1, tv1], [tu1, tv0]
          );
          gb.quad(
            pt(0, v0, w0), pt(0, v0, w1), pt(0, v1, w1), pt(0, v1, w0),
            white, white, white, white, null, null, null, null,
            [tu0, tv0], [tu1, tv0], [tu1, tv1], [tu0, tv1]
          );
        }
        for (let iu = 0; iu < NU; iu++) {
          const u0 = iu / NU, u1 = (iu + 1) / NU;
          const tu0 = lerp(0.53, 0.97, u0), tu1 = lerp(0.53, 0.97, u1);
          gb.quad(
            pt(u0, v0, 1), pt(u1, v0, 1), pt(u1, v1, 1), pt(u0, v1, 1),
            white, white, white, white, null, null, null, null,
            [tu0, tv0], [tu1, tv0], [tu1, tv1], [tu0, tv1]
          );
          gb.quad(
            pt(u0, v0, 0), pt(u0, v1, 0), pt(u1, v1, 0), pt(u1, v0, 0),
            white, white, white, white, null, null, null, null,
            [tu0, tv0], [tu0, tv1], [tu1, tv1], [tu1, tv0]
          );
        }
      }
      return gb.build();
    }

    /* Sliced onion crescents (cook001 poha / cook002 upma): thin curved translucent sliver with violet outer edge */
    const rIn = 0.155, rOut = 0.192, rMid = 0.5 * (rIn + rOut);
    const arcSpan = 1.28, height = 0.044;
    const NU = 3, NV = 2, NW = 12;
    const pt = (u, v, w) => {
      const ang = (w - 0.5) * arcSpan;
      const r = lerp(rIn, rOut, u);
      const endTaper = 1 - 0.54 * Math.pow(2 * w - 1, 4);
      const rCurved = r * (1 + 0.05 * Math.sin(v * Math.PI));
      return [
        rCurved * Math.cos(ang) - rMid,
        (v - 0.5) * height * endTaper,
        rCurved * Math.sin(ang),
      ];
    };
    const radN = (w, sign) => {
      const ang = (w - 0.5) * arcSpan;
      return [sign * Math.cos(ang), 0, sign * Math.sin(ang)];
    };
    for (let iv = 0; iv < NV; iv++) {
      const v0 = iv / NV, v1 = (iv + 1) / NV;
      for (let iw = 0; iw < NW; iw++) {
        const w0 = iw / NW, w1 = (iw + 1) / NW;
        const tu0 = lerp(0.04, 0.46, w0), tu1 = lerp(0.04, 0.46, w1);
        const tv0 = lerp(0.10, 0.90, v0), tv1 = lerp(0.10, 0.90, v1);
        gb.quad(
          pt(1, v0, w0), pt(1, v1, w0), pt(1, v1, w1), pt(1, v0, w1),
          white, white, white, white, radN(w0, 1), radN(w0, 1), radN(w1, 1), radN(w1, 1),
          [tu0, tv0], [tu0, tv1], [tu1, tv1], [tu1, tv0]
        );
        gb.quad(
          pt(0, v0, w0), pt(0, v0, w1), pt(0, v1, w1), pt(0, v1, w0),
          white, white, white, white, radN(w0, -1), radN(w1, -1), radN(w1, -1), radN(w0, -1),
          [lerp(0.55, 0.95, w0), lerp(0.05, 0.45, v0)], [lerp(0.55, 0.95, w1), lerp(0.05, 0.45, v0)],
          [lerp(0.55, 0.95, w1), lerp(0.05, 0.45, v1)], [lerp(0.55, 0.95, w0), lerp(0.05, 0.45, v1)]
        );
      }
    }
    for (let iu = 0; iu < NU; iu++) {
      const u0 = iu / NU, u1 = (iu + 1) / NU;
      const tv0 = lerp(0.52, 0.98, u0), tv1 = lerp(0.52, 0.98, u1);
      for (let iw = 0; iw < NW; iw++) {
        const w0 = iw / NW, w1 = (iw + 1) / NW;
        const tu0 = lerp(0.54, 0.96, w0), tu1 = lerp(0.54, 0.96, w1);
        gb.quad(
          pt(u0, 1, w0), pt(u0, 1, w1), pt(u1, 1, w1), pt(u1, 1, w0),
          white, white, white, white, null, null, null, null,
          [tu0, tv0], [tu1, tv0], [tu1, tv1], [tu0, tv1]
        );
        gb.quad(
          pt(u0, 0, w0), pt(u1, 0, w0), pt(u1, 0, w1), pt(u0, 0, w1),
          white, white, white, white, null, null, null, null,
          [tu0, tv0], [tu0, tv1], [tu1, tv1], [tu1, tv0]
        );
      }
      for (let iv = 0; iv < NV; iv++) {
        const v0 = iv / NV, v1 = (iv + 1) / NV;
        const tu0 = lerp(0.54, 0.96, v0), tu1 = lerp(0.54, 0.96, v1);
        gb.quad(
          pt(u0, v0, 0), pt(u0, v1, 0), pt(u1, v1, 0), pt(u1, v0, 0),
          white, white, white, white, null, null, null, null,
          [tu0, tv0], [tu1, tv0], [tu1, tv1], [tu0, tv1]
        );
        gb.quad(
          pt(u0, v0, 1), pt(u1, v0, 1), pt(u1, v1, 1), pt(u0, v1, 1),
          white, white, white, white, null, null, null, null,
          [tu0, tv0], [tu0, tv1], [tu1, tv1], [tu1, tv0]
        );
      }
    }
    return gb.build();
  }

  /**
   * Sculpted authentic Indian green chilli (`hari mirch`) cross-section slice:
   * - Organic 3-lobed pericarp contour (not a uniform geometric donut)
   * - Deep forest-olive outer skin, radial chlorophyll-to-chartreuse cut flesh gradient
   * - Truly HOLLOW 3-chambered interior so liquid shows through underneath
   * - 3 slender pale cream-pith placenta septa + central hub + 3 tiny flattened teardrop seeds
   */
  function buildChilliSliceGeometry() {
    const gb = createColoredGeoBuilder();
    const N = 27; // divisible by 3 lobes
    const NR = 3; // radial flesh rings across pericarp wall
    const rOutBase = 0.060;
    const rInBase = 0.036;
    const halfH = 0.015;

    const cSkinDark = new THREE.Color(0x163d0e);
    const cSkinMid = new THREE.Color(0x215416);
    const cFleshOuter = new THREE.Color(0x2a681b);
    const cFleshMid = new THREE.Color(0x56962f);
    const cFleshInner = new THREE.Color(0xbad685);
    const cPith = new THREE.Color(0xe5ecc2);
    const cPithCore = new THREE.Color(0xf0f2d4);
    const cSeedCenter = new THREE.Color(0xf4df96);
    const cSeedRim = new THREE.Color(0xd1ae56);

    const lobeOut = (th) => rOutBase * (1 + 0.075 * Math.cos(3 * th + 0.45) + 0.03 * Math.sin(2 * th - 0.6));
    const lobeIn = (th) => rInBase * (1 + 0.11 * Math.cos(3 * th + 0.45) + 0.03 * Math.sin(2 * th - 0.6));

    const fleshCol = (u) => {
      const c = new THREE.Color();
      if (u < 0.5) c.copy(cFleshInner).lerp(cFleshMid, u / 0.5);
      else c.copy(cFleshMid).lerp(cFleshOuter, (u - 0.5) / 0.5);
      return c;
    };

    const ringPt = (u, y, th, bulge) => {
      const r = lerp(lobeIn(th), lobeOut(th) + (bulge || 0), u);
      return [r * Math.cos(th), y, r * Math.sin(th)];
    };

    for (let i = 0; i < N; i++) {
      const th0 = (i / N) * TAU;
      const th1 = ((i + 1) / N) * TAU;
      const nOut0 = [Math.cos(th0), 0, Math.sin(th0)];
      const nOut1 = [Math.cos(th1), 0, Math.sin(th1)];
      const nIn0 = [-Math.cos(th0), 0, -Math.sin(th0)];
      const nIn1 = [-Math.cos(th1), 0, -Math.sin(th1)];

      /* Outer dark-green epidermis (2 vertical bands for subtle natural barrel curvature) */
      const sk0 = (i % 2 === 0) ? cSkinDark : cSkinMid;
      const sk1 = ((i + 1) % 2 === 0) ? cSkinDark : cSkinMid;
      gb.quad(
        ringPt(1, -halfH, th0, 0), ringPt(1, 0, th0, 0.0022), ringPt(1, 0, th1, 0.0022), ringPt(1, -halfH, th1, 0),
        sk0, sk0, sk1, sk1, nOut0, nOut0, nOut1, nOut1
      );
      gb.quad(
        ringPt(1, 0, th0, 0.0022), ringPt(1, halfH, th0, 0), ringPt(1, halfH, th1, 0), ringPt(1, 0, th1, 0.0022),
        sk0, sk0, sk1, sk1, nOut0, nOut0, nOut1, nOut1
      );

      /* Inner pale endocarp chamber wall */
      gb.quad(
        ringPt(0, -halfH, th0, 0), ringPt(0, -halfH, th1, 0), ringPt(0, halfH, th1, 0), ringPt(0, halfH, th0, 0),
        cFleshInner, cFleshInner, cFleshInner, cFleshInner, nIn0, nIn1, nIn1, nIn0
      );

      /* Top & bottom flat knife-cut pericarp flesh rings */
      for (let ir = 0; ir < NR; ir++) {
        const u0 = ir / NR, u1 = (ir + 1) / NR;
        const cf0 = fleshCol(u0), cf1 = fleshCol(u1);
        gb.quad(
          ringPt(u0, halfH, th0, 0), ringPt(u0, halfH, th1, 0), ringPt(u1, halfH, th1, 0), ringPt(u1, halfH, th0, 0),
          cf0, cf0, cf1, cf1
        );
        gb.quad(
          ringPt(u0, -halfH, th0, 0), ringPt(u1, -halfH, th0, 0), ringPt(u1, -halfH, th1, 0), ringPt(u0, -halfH, th1, 0),
          cf0, cf1, cf1, cf0
        );
      }
    }

    /* Central pale placenta hub (r = 0.0072) + 3 slender radial pith septa leaving 3 open hollow chambers */
    const pY = halfH * 0.78;
    const hubR = 0.0072;
    for (let s = 0; s < 6; s++) {
      const a0 = (s / 6) * TAU, a1 = ((s + 1) / 6) * TAU;
      const p0t = [hubR * Math.cos(a0), pY, hubR * Math.sin(a0)];
      const p1t = [hubR * Math.cos(a1), pY, hubR * Math.sin(a1)];
      const p0b = [hubR * Math.cos(a0), -pY, hubR * Math.sin(a0)];
      const p1b = [hubR * Math.cos(a1), -pY, hubR * Math.sin(a1)];
      gb.tri([0, pY, 0], p0t, p1t, cPithCore, cPith, cPith);
      gb.tri([0, -pY, 0], p1b, p0b, cPithCore, cPith, cPith);
      gb.quad(p0b, p0t, p1t, p1b, cPith, cPith, cPith, cPith);
    }

    for (let k = 0; k < 3; k++) {
      const ang = -0.45 / 3 + (k * TAU) / 3 + Math.PI / 3; // joins inner pericarp valleys cleanly
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const nx = -sa, nz = ca;
      const r0 = hubR * 0.75;
      const r1 = lobeIn(ang) + 0.0025;
      const hw0 = 0.0038, hw1 = 0.0026;

      const A0 = [ca * r0 + nx * hw0, pY, sa * r0 + nz * hw0];
      const B0 = [ca * r0 - nx * hw0, pY, sa * r0 - nz * hw0];
      const B1 = [ca * r1 - nx * hw1, pY, sa * r1 - nz * hw1];
      const A1 = [ca * r1 + nx * hw1, pY, sa * r1 + nz * hw1];

      const A0b = [A0[0], -pY, A0[2]], B0b = [B0[0], -pY, B0[2]];
      const B1b = [B1[0], -pY, B1[2]], A1b = [A1[0], -pY, A1[2]];

      gb.quad(A0, B0, B1, A1, cPithCore, cPithCore, cFleshInner, cFleshInner);
      gb.quad(B0b, A0b, A1b, B1b, cPithCore, cPithCore, cFleshInner, cFleshInner);
      gb.quad(A0b, A0, A1, A1b, cPith, cPith, cFleshInner, cFleshInner);
      gb.quad(B1b, B1, B0, B0b, cFleshInner, cFleshInner, cPith, cPith);
    }

    /* 3 tiny flattened cream-gold teardrop chilli seeds nestled inside the hollow locule chambers */
    for (let k = 0; k < 3; k++) {
      const sAng = -0.45 / 3 + (k * TAU) / 3 + Math.PI / 3 + 0.56;
      const cx = Math.cos(sAng) * 0.0185;
      const cz = Math.sin(sAng) * 0.0185;
      const cy = (k - 1) * 0.0020;
      const yaw = sAng + 0.35;
      const cyw = Math.cos(yaw), syw = Math.sin(yaw);
      const tilt = (k % 2 === 0 ? 1 : -1) * 0.16;
      const SN = 8;
      const sLen = 0.0102, sWid = 0.0076, sThk = 0.0034;

      const seedRimPt = (i, yOff) => {
        const a = (i / SN) * TAU;
        /* Teardrop contour pointed toward central placenta */
        const pinch = 1 - 0.28 * Math.cos(a);
        const lx = Math.cos(a) * sLen;
        const lz = Math.sin(a) * sWid * pinch;
        const ly = yOff + lx * tilt;
        return [
          cx + lx * cyw - lz * syw,
          cy + ly,
          cz + lx * syw + lz * cyw,
        ];
      };

      const topC = [cx, cy + sThk, cz];
      const botC = [cx, cy - sThk, cz];
      for (let i = 0; i < SN; i++) {
        const t0 = seedRimPt(i, sThk * 0.35), t1 = seedRimPt(i + 1, sThk * 0.35);
        const b0 = seedRimPt(i, -sThk * 0.35), b1 = seedRimPt(i + 1, -sThk * 0.35);
        gb.tri(topC, t0, t1, cSeedCenter, cSeedRim, cSeedRim);
        gb.tri(botC, b1, b0, cSeedCenter, cSeedRim, cSeedRim);
        gb.quad(b0, t0, t1, b1, cSeedRim, cSeedRim, cSeedRim, cSeedRim);
      }
    }

    return gb.build();
  }

  /**
   * 3D arched & V-creased botanical leaf blade with pale central midrib & pinnate vein shading.
   * Tinted per-instance via `setColorAt` for curry leaves, coriander, tulsi, rose petals & poha.
   */
  function buildBotanicalLeafGeometry() {
    const gb = createColoredGeoBuilder();
    const NX = 8, NZ = 6;
    const len = 0.175, wid = 0.108, thick = 0.007;

    const bladePt = (ix, iz, top) => {
      const u = ix / NX;            // 0 (stem base) -> 1 (pointed tip)
      const v = (iz / NZ) * 2 - 1;  // -1 -> +1 across width
      const env = Math.sin(Math.pow(u, 0.72) * Math.PI) * (1 - 0.18 * u);
      const x = (u - 0.48) * len;
      const z = v * (wid * 0.5) * env + 0.006 * Math.sin(u * Math.PI);
      const archY = 0.014 * Math.sin(u * Math.PI) - 0.008 * u * u;
      const vFoldY = 0.011 * Math.abs(v) * env;
      const halfT = thick * (0.35 + 0.65 * (1 - Math.abs(v))) * (0.4 + 0.6 * env);
      return [x, archY + vFoldY + (top ? halfT : -halfT), z];
    };

    const bladeCol = (ix, iz) => {
      const u = ix / NX;
      const av = Math.abs((iz / NZ) * 2 - 1);
      const midrib = Math.exp(-av * av * 38) * (1 - 0.3 * u);
      const pinnate = Math.pow(0.5 + 0.5 * Math.cos((u * 11 - av * 4.5) * Math.PI), 4) * 0.12 * (1 - av * 0.5);
      const lum = clamp(0.88 + 0.22 * midrib + pinnate - 0.06 * av, 0.78, 1.15);
      return new THREE.Color(lum, lum * 1.02, lum * 0.94);
    };

    for (let ix = 0; ix < NX; ix++) {
      for (let iz = 0; iz < NZ; iz++) {
        const c00 = bladeCol(ix, iz), c10 = bladeCol(ix + 1, iz);
        const c11 = bladeCol(ix + 1, iz + 1), c01 = bladeCol(ix, iz + 1);
        gb.quad(
          bladePt(ix, iz, true), bladePt(ix, iz + 1, true), bladePt(ix + 1, iz + 1, true), bladePt(ix + 1, iz, true),
          c00, c01, c11, c10
        );
        gb.quad(
          bladePt(ix, iz, false), bladePt(ix + 1, iz, false), bladePt(ix + 1, iz + 1, false), bladePt(ix, iz + 1, false),
          c00, c10, c11, c01
        );
      }
    }
    return gb.build();
  }

  /**
   * Pointed, gently curved, 5-ridged botanical seed spindle (`jeera`/cumin, dal, almonds, saffron).
   */
  function buildTaperedSeedGeometry() {
    const gb = createColoredGeoBuilder();
    const NU = 8, NV = 10;
    const len = 0.112, rad = 0.022;

    const pt = (iu, iv) => {
      const u = iu / NU;
      const phi = (iv / NV) * TAU;
      const env = Math.sin(u * Math.PI) * (0.85 + 0.22 * Math.sin(u * Math.PI));
      const ridge = 1 + 0.14 * Math.cos(5 * phi);
      const r = Math.max(0.0018, rad * env * ridge);
      const x = (u - 0.5) * len;
      const bendZ = 0.008 * Math.sin(u * Math.PI);
      return [x, r * Math.sin(phi), r * Math.cos(phi) + bendZ];
    };

    const col = (iv) => {
      const phi = (iv / NV) * TAU;
      const ridgeK = 0.5 + 0.5 * Math.cos(5 * phi);
      const lum = lerp(0.84, 1.12, ridgeK);
      return new THREE.Color(lum, lum * 0.99, lum * 0.95);
    };

    for (let iu = 0; iu < NU; iu++) {
      for (let iv = 0; iv < NV; iv++) {
        const c0 = col(iv), c1 = col(iv + 1);
        gb.quad(pt(iu, iv), pt(iu + 1, iv), pt(iu + 1, iv + 1), pt(iu, iv + 1), c0, c0, c1, c1);
      }
    }
    return gb.build();
  }

  function buildReusableStreamMesh() {
    const geo = new THREE.CylinderGeometry(1, 1, 1, STREAM_RAD_SEGS, STREAM_SEGS, false);
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xf4c44e,
      roughness: 0.08,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Update a reusable tube mesh in-place along a 3D cubic curve from p0 to p1. */
  function updateStreamGeometry(mesh, p0, p1, radius0, radius1, k, t, waveAmp) {
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const ringVerts = STREAM_RAD_SEGS + 1;

    /* Smooth downward gravity arc from elevated hand/spout to vessel liquid */
    const mid = new THREE.Vector3(
      lerp(p0.x, p1.x, 0.52),
      lerp(p0.y, p1.y, 0.34) + 0.18,
      lerp(p0.z, p1.z, 0.52)
    );
    const endNow = new THREE.Vector3();
    const curPt = new THREE.Vector3();
    const nextPt = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3();
    const binorm = new THREE.Vector3();

    const evalCurve = (u, out) => {
      const m = 1 - u;
      out.set(
        m * m * p0.x + 2 * m * u * mid.x + u * u * p1.x,
        m * m * p0.y + 2 * m * u * mid.y + u * u * p1.y,
        m * m * p0.z + 2 * m * u * mid.z + u * u * p1.z
      );
      if (waveAmp > 0) {
        const w = Math.sin(u * 14 - t * 18) * waveAmp * Math.sin(u * Math.PI);
        out.z += w;
      }
      return out;
    };

    for (let j = 0; j <= STREAM_SEGS; j++) {
      const frac = j / STREAM_SEGS;
      const u = frac * clamp(k, 0.02, 1);
      evalCurve(u, curPt);
      evalCurve(Math.min(1, u + 0.02), nextPt);
      tangent.subVectors(nextPt, curPt).normalize();
      if (tangent.lengthSq() < 0.0001) tangent.set(0, -1, 0);

      side.crossVectors(tangent, up);
      if (side.lengthSq() < 0.001) side.set(1, 0, 0);
      side.normalize();
      binorm.crossVectors(tangent, side).normalize();

      /* Subtle necking + organic liquid pulse along stream */
      const pulse = 1 + 0.08 * Math.sin(u * 18 - t * 22);
      const rad = lerp(radius0, radius1, frac) * pulse;

      for (let i = 0; i <= STREAM_RAD_SEGS; i++) {
        const ang = (i / STREAM_RAD_SEGS) * TAU;
        const ca = Math.cos(ang) * rad;
        const sa = Math.sin(ang) * rad;
        const idx = j * ringVerts + i;
        if (idx < pos.count) {
          pos.setXYZ(
            idx,
            curPt.x + side.x * ca + binorm.x * sa,
            curPt.y + side.y * ca + binorm.y * sa,
            curPt.z + side.z * ca + binorm.z * sa
          );
        }
      }
    }

    /* Collapse top & bottom cap rings cleanly onto endpoints */
    evalCurve(0, endNow);
    const bodyVerts = (STREAM_SEGS + 1) * ringVerts;
    for (let idx = bodyVerts; idx < pos.count; idx++) {
      pos.setXYZ(idx, endNow.x, endNow.y, endNow.z);
    }

    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  /**
   * Procedural HDR studio environment (an "HDRI" built in code, so renders stay
   * deterministic and offline). Softboxes have radiance > 1 and sit exactly on
   * the directions of the key / fill / rim lights below, so reflections on
   * brass, steel and glass agree with the cast shadows. A warm table-bounce disc
   * underneath tints vertical surfaces like a real wooden counter would.
   */
  function buildStudioEnvironment(rend) {
    const env = new THREE.Scene();
    const geos = [], mats = [];
    const basic = (r, g, b, k) => {
      const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
      m.color.setRGB(r * k, g * k, b * k);
      mats.push(m);
      return m;
    };
    const add = (geo, mat, pos, look) => {
      geos.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      if (look) m.lookAt(0, 0, 0);
      env.add(m);
      return m;
    };

    /* Dim warm-grey studio walls */
    add(new THREE.BoxGeometry(40, 40, 40), basic(0.040, 0.034, 0.028, 2.0), new THREE.Vector3(0, 8, 0), false)
      .material.side = THREE.BackSide;
    /* Wooden table bounce below the horizon */
    const floor = add(new THREE.CircleGeometry(30, 64), basic(0.20, 0.11, 0.06, 0.55), new THREE.Vector3(0, -1.2, 0), false);
    floor.rotation.x = -Math.PI / 2;

    const dir = (x, y, z, d) => new THREE.Vector3(x, y, z).normalize().multiplyScalar(d);
    /* Key softbox (5200K) — diffused studio radiance so matte cookware never blows out */
    add(new THREE.PlaneGeometry(10, 10), basic(1.0, 0.93, 0.83, 1.35), dir(-6.8, 13.2, -3.8, 13), true);
    /* Broad overhead scrim for a soft top gradient */
    const ceil = add(new THREE.PlaneGeometry(16, 16), basic(1.0, 0.97, 0.92, 0.28), new THREE.Vector3(0, 15, 0), false);
    ceil.rotation.x = Math.PI / 2;
    /* Low warm bounce cards ringing the set */
    const band = add(new THREE.CylinderGeometry(14, 14, 3.5, 64, 1, true), basic(1.0, 0.9, 0.78, 0.18), new THREE.Vector3(0, 1.6, 0), false);
    band.material.side = THREE.BackSide;
    /* Front fill strip (neutral, 5600K) */
    add(new THREE.PlaneGeometry(12, 3.2), basic(1.0, 0.97, 0.93, 0.75), dir(2.2, 6.5, 9.0, 13), true);
    /* Warm rim strip (3500K) */
    add(new THREE.PlaneGeometry(3.2, 11), basic(1.0, 0.80, 0.56, 1.05), dir(7.5, 6.8, -6.2, 13), true);

    const pmrem = new THREE.PMREMGenerator(rend);
    const rt = pmrem.fromScene(env, 0.02);
    pmrem.dispose();
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    return rt;
  }

  function init() {
    if (initialized) return;
    initialized = true;

    const W = E.W || 1080, H = E.H || 1080;
    glCanvas = document.createElement('canvas');
    glCanvas.width = W;
    glCanvas.height = H;

    renderer = new THREE.WebGLRenderer({
      canvas: glCanvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
      precision: 'highp',
    });
    /* 'high' renders at 1.5x + 4x MSAA and is box-downsampled into the stage (SSAA) */
    renderer.setPixelRatio(QUALITY.pixelRatio);
    renderer.setSize(W, H, false);
    renderer.shadowMap.enabled = true;
    /* PCFSoftShadowMap was removed in r187; PCF + shadow.radius is the soft path */
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.84;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    MAX_ANISO = renderer.capabilities.getMaxAnisotropy();

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x28190e);

    /* HDR studio image-based lighting (diffuse + soft matte reflections) */
    envRT = buildStudioEnvironment(renderer);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.72;

    /* Cinematic hero food-photography perspective camera (~21° off vertical) */
    camera = new THREE.PerspectiveCamera(35, W / H, 0.5, 60);
    camera.position.set(0, 15.2, 6.0);
    camera.lookAt(0, 0.38, -0.15);

    /* ---- Three-point warm food studio lighting. The HDR environment now carries
       the ambient/soft fill, so the hemisphere is only a faint sky/table tint. ---- */
    const hemi = new THREE.HemisphereLight(0xeef4ff, 0x5c3920, 0.12);
    scene.add(hemi);

    keyLight = new THREE.DirectionalLight(0xfff1dc, 1.6);
    keyLight.position.set(-6.8, 13.2, -3.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(QUALITY.shadowMap, QUALITY.shadowMap);
    keyLight.shadow.camera.near = 6;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -7.4;
    keyLight.shadow.camera.right = 7.4;
    keyLight.shadow.camera.top = 7.4;
    keyLight.shadow.camera.bottom = -7.4;
    keyLight.shadow.bias = -0.00025;
    keyLight.shadow.normalBias = 0.018;
    /* Softbox-sized penumbra; radius is in shadow-map texels, so scale with map size */
    keyLight.shadow.radius = 4 * (QUALITY.shadowMap / 2048);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffd79e, 0.4);
    rimLight.position.set(7.5, 6.8, -6.2);
    scene.add(rimLight);

    const frontFill = new THREE.DirectionalLight(0xfff4e6, 0.12);
    frontFill.position.set(2.2, 6.5, 9.0);
    scene.add(frontFill);

    /* Dynamic warm flame point light beneath the stove grate */
    flameLight = new THREE.PointLight(0xff7c2e, 0, 9.5, 1.8);
    flameLight.position.set(0, 0.42, -0.24);
    scene.add(flameLight);

    /* ---- Base Environment Textures (vessel textures are built lazily on demand) ---- */
    const woodTex = createWoodTextures();
    const linenTex = createLinenTextures();
    const steamTex = createSteamSpriteTexture();
    texBank = {
      woodTex,
      linenTex,
      iron: null,
      brass: null,
      clay: null,
      ceramic: null,
      glowBlue: null,
      glowOrange: null,
      getIron() { return this.iron || (this.iron = createCastIronTexture()); },
      getBrass() { return this.brass || (this.brass = createHammeredBrassTexture()); },
      getClay() { return this.clay || (this.clay = createTerracottaTextures()); },
      getCeramic() { return this.ceramic || (this.ceramic = createCeramicTexture()); },
      getGlowBlue() {
        return this.glowBlue || (this.glowBlue = createGlowTexture('rgba(80,175,255,0.85)', 'rgba(35,120,255,0.28)', 'rgba(10,40,120,0)'));
      },
      getGlowOrange() {
        return this.glowOrange || (this.glowOrange = createGlowTexture('rgba(255,155,55,0.75)', 'rgba(255,95,25,0.22)', 'rgba(180,40,0,0)'));
      },
    };

    /* ---- Static & Reusable Environment Meshes ---- */
    const counterGeo = new THREE.PlaneGeometry(26, 26);
    counterGeo.rotateX(-Math.PI / 2);
    const counterMat = new THREE.MeshPhysicalMaterial({
      map: woodTex.diff,
      normalMap: woodTex.normal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: woodTex.rough,
      roughness: 0.80,
      metalness: 0.0,
      /* Oiled butcher-block: a faint, broad coat sheen over the grain */
      clearcoat: 0.05,
      clearcoatRoughness: 0.6,
    });
    counterMesh = new THREE.Mesh(counterGeo, counterMat);
    counterMesh.receiveShadow = true;
    scene.add(counterMesh);

    towelMesh = buildLinenTowel(linenTex);
    towelMesh.position.set(-4.65, 0.045, 2.75);
    towelMesh.rotation.y = 0.14;
    scene.add(towelMesh);

    /* Decorative dark matte stoneware spice pinch bowl in upper-right corner */
    const accentPinch = new THREE.Group();
    const pbPts = [
      new THREE.Vector2(0.00, 0.00),
      new THREE.Vector2(0.32, 0.01),
      new THREE.Vector2(0.46, 0.14),
      new THREE.Vector2(0.48, 0.28),
      new THREE.Vector2(0.43, 0.28),
      new THREE.Vector2(0.36, 0.12),
      new THREE.Vector2(0.00, 0.06),
    ];
    const pbMesh = new THREE.Mesh(
      new THREE.LatheGeometry(pbPts, 32),
      new THREE.MeshStandardMaterial({ color: 0x322d29, roughness: 0.72, metalness: 0.08 })
    );
    pbMesh.castShadow = true;
    pbMesh.receiveShadow = true;
    accentPinch.add(pbMesh);
    /* Whole black peppercorns & golden mustard seeds inside pinch bowl */
    const pepGeo = new THREE.SphereGeometry(0.065, 8, 8);
    const pepMat = new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.52 });
    for (let i = 0; i < 16; i++) {
      const a = hash(880 + i * 3.1) * TAU;
      const d = Math.sqrt(hash(910 + i * 2.3)) * 0.28;
      const pep = new THREE.Mesh(pepGeo, pepMat);
      pep.position.set(Math.cos(a) * d, 0.15 + (i % 3) * 0.03, Math.sin(a) * d);
      accentPinch.add(pep);
    }
    accentPinch.position.set(4.55, 0.0, -3.55);
    scene.add(accentPinch);

    /* ---- Dynamic Food Surface Shared Geometry (slots created lazily up to 2 vessels) ----
       1024x1024 already exceeds the ~517px on-screen vessel diameter at 1080p output. */
    FOOD_RES = QUALITY.name === 'low' ? 512 : 1024;
    foodGeoShared = makePolarDisc(96, 24, (r) =>
      0.025 * Math.pow(r, 3) + 0.03 * Math.max(0, 1 - r * r)
    );
    foodPool = [];

    /* ---- Actor Pools (2 simultaneous hands / tools) ---- */
    for (let i = 0; i < 2; i++) {
      const h = buildHand3D(linenTex); h.visible = false; scene.add(h); handPool.push(h);
      const k = buildSteelKatori(); k.visible = false; scene.add(k); katoriPool.push(k);
      const kt = buildSteelKettle(); kt.visible = false; scene.add(kt); kettlePool.push(kt);
      const sp = buildSteelSpoon(); sp.visible = false; scene.add(sp); spoonPool.push(sp);
      const st = buildWoodSpatula(woodTex.diff); st.visible = false; scene.add(st); spatulaPool.push(st);
      const wh = buildWireWhisk(); wh.visible = false; scene.add(wh); whiskPool.push(wh);
      const lm = buildLemonHalf(); lm.visible = false; scene.add(lm); lemonHandPool.push(lm);

      const sm = buildReusableStreamMesh(); sm.visible = false; scene.add(sm); streamPool.push(sm);

      const rpGeo = new THREE.RingGeometry(0.10, 0.16, 48);
      rpGeo.rotateX(-Math.PI / 2);
      const rp = new THREE.Mesh(
        rpGeo,
        new THREE.MeshBasicMaterial({ color: 0xfff8e6, transparent: true, opacity: 0.5, depthWrite: false })
      );
      rp.userData.noAO = true;
      rp.visible = false;
      scene.add(rp);
      ripplePool.push(rp);
    }

    /* ---- Instanced 3D Particles (Botanical Ingredients, Spices, Herbs, Bubbles) ---- */
    sphereInst = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.056, 1),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.56, metalness: 0.02 }),
      MAX_PARTICLES
    );
    sphereInst.castShadow = true;
    sphereInst.count = 0;
    sphereInst.frustumCulled = false;
    scene.add(sphereInst);

    /* Arched, V-creased & veined botanical leaf/petal geometry */
    flatInst = new THREE.InstancedMesh(
      buildBotanicalLeafGeometry(),
      new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.48, metalness: 0.01 }),
      MAX_PARTICLES
    );
    flatInst.castShadow = true;
    flatInst.receiveShadow = true;
    flatInst.count = 0;
    flatInst.frustumCulled = false;
    scene.add(flatInst);

    /* Faceted 3D crystalline chunks (mishri rock-sugar crystals & ginger bits) */
    const cubeGeo = new THREE.DodecahedronGeometry(0.058, 0);
    cubeInst = new THREE.InstancedMesh(
      cubeGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.36, metalness: 0.02 }),
      MAX_PARTICLES
    );
    cubeInst.castShadow = true;
    cubeInst.receiveShadow = true;
    cubeInst.count = 0;
    cubeInst.frustumCulled = false;
    scene.add(cubeInst);

    /* UV-mapped glistening diced red onion tiles + curved sliced onion crescents */
    const onionTex = createRedOnionTexture();
    const onionMat = new THREE.MeshPhysicalMaterial({
      map: onionTex.diff,
      normalMap: onionTex.normal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.0,
      clearcoat: 0.80,
      clearcoatRoughness: 0.14,
      sheen: 0.22,
      sheenColor: new THREE.Color(0xf8d8ee),
      sheenRoughness: 0.55,
    });
    onionDiceInst = new THREE.InstancedMesh(buildOnionPieceGeometry(false), onionMat, MAX_PARTICLES);
    onionDiceInst.castShadow = true;
    onionDiceInst.receiveShadow = true;
    onionDiceInst.count = 0;
    onionDiceInst.frustumCulled = false;
    scene.add(onionDiceInst);

    onionSliceInst = new THREE.InstancedMesh(buildOnionPieceGeometry(true), onionMat, 220);
    onionSliceInst.castShadow = true;
    onionSliceInst.receiveShadow = true;
    onionSliceInst.count = 0;
    onionSliceInst.frustumCulled = false;
    scene.add(onionSliceInst);

    /* Authentic 3-lobed hollow green chilli slice with radial flesh gradient, pith septa & tiny seeds */
    ringInst = new THREE.InstancedMesh(
      buildChilliSliceGeometry(),
      new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.40, metalness: 0.01 }),
      180
    );
    ringInst.castShadow = true;
    ringInst.receiveShadow = true;
    ringInst.count = 0;
    ringInst.frustumCulled = false;
    scene.add(ringInst);

    /* Pointed, 5-ridged curved seed spindle (cumin/jeera, dal, peanuts, almonds, saffron) */
    seedInst = new THREE.InstancedMesh(
      buildTaperedSeedGeometry(),
      new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.56, metalness: 0.02 }),
      MAX_PARTICLES
    );
    seedInst.castShadow = true;
    seedInst.receiveShadow = true;
    seedInst.count = 0;
    seedInst.frustumCulled = false;
    scene.add(seedInst);

    /* Sculpted 3D curved crescent cashew nut */
    const cashewCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.085, 0,  0.035),
      new THREE.Vector3(-0.045, 0, -0.038),
      new THREE.Vector3( 0.015, 0, -0.052),
      new THREE.Vector3( 0.072, 0, -0.015),
      new THREE.Vector3( 0.088, 0,  0.045),
    ]);
    const cashewGeo = new THREE.TubeGeometry(cashewCurve, 14, 0.036, 8, false);
    cashewGeo.center();
    cashewInst = new THREE.InstancedMesh(
      cashewGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.44, metalness: 0.02 }),
      160
    );
    cashewInst.castShadow = true;
    cashewInst.receiveShadow = true;
    cashewInst.count = 0;
    cashewInst.frustumCulled = false;
    scene.add(cashewInst);

    bubbleInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.055, 12, 10),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.08,
        metalness: 0.05,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.68,
      }),
      MAX_PARTICLES
    );
    bubbleInst.count = 0;
    bubbleInst.frustumCulled = false;
    scene.add(bubbleInst);

    /* ---- 3D Volumetric Steam Sprites ---- */
    for (let i = 0; i < 48; i++) {
      const spMat = new THREE.SpriteMaterial({
        map: steamTex,
        color: 0xfffaf2,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(spMat);
      sp.visible = false;
      sp.userData.noAO = true;
      scene.add(sp);
      steamSprites.push(sp);
    }

    /* ---- Post-Processing ----
       Linear HDR chain on a multisampled HalfFloat target (the composer's default
       targets are NOT multisampled, which silently disabled the renderer's MSAA):
       Render -> GTAO (contact/crevice occlusion) -> Bokeh DoF (subtle) ->
       Bloom (only true HDR highlights, threshold > 1) -> Output (ACES + sRGB) ->
       Grade (gentle warmth/contrast + vignette). */
    if (ADDONS.EffectComposer && ADDONS.RenderPass && ADDONS.OutputPass) {
      const pr = renderer.getPixelRatio();
      const rt = new THREE.WebGLRenderTarget(W * pr, H * pr, {
        type: THREE.HalfFloatType,
        samples: QUALITY.msaa,
      });
      composer = new ADDONS.EffectComposer(renderer, rt);
      composer.setPixelRatio(pr);
      composer.setSize(W, H);
      composer.addPass(new ADDONS.RenderPass(scene, camera));

      if (QUALITY.gtao && ADDONS.GTAOPass) {
        /* Run GTAO at 1x output resolution: low-frequency contact AO is bilateral-blurred
           and downsampled anyway, saving ~56-75% fragment & prepass cost vs SSAA res. */
        gtaoPass = new ADDONS.GTAOPass(scene, camera, W, H);
        gtaoPass.output = ADDONS.GTAOPass.OUTPUT.Default;
        gtaoPass.blendIntensity = 0.85;
        gtaoPass.updateGtaoMaterial({
          radius: 0.55,          // world units (~ a 5 cm crevice at this scale)
          distanceExponent: 1.6,
          thickness: 0.6,
          scale: 1.0,
          samples: 12,
          distanceFallOff: 1.0,
          screenSpaceRadius: false,
        });
        gtaoPass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
        excludeFromPrepass(gtaoPass);
        composer.addPass(gtaoPass);
      }

      if (QUALITY.dof && ADDONS.BokehPass) {
        bokehPass = new ADDONS.BokehPass(scene, camera, {
          focus: 16.4,
          aperture: 0.00032,
          maxblur: 0.007,
        });
        excludeFromPrepass(bokehPass);
        composer.addPass(bokehPass);
      }

      if (QUALITY.bloom && ADDONS.UnrealBloomPass) {
        /* High threshold (2.8) so only live gas flames bloom; utensils never glow. */
        bloomPass = new ADDONS.UnrealBloomPass(new THREE.Vector2(W * pr, H * pr), 0.04, 0.25, 2.8);
        composer.addPass(bloomPass);
      }

      composer.addPass(new ADDONS.OutputPass());

      if (QUALITY.grade && ADDONS.ShaderPass) {
        gradePass = new ADDONS.ShaderPass(GRADE_SHADER);
        composer.addPass(gradePass);
      }
    }
  }

  /** Display-referred colour grade + subtle tactile paper grain (runs after OutputPass). */
  const GRADE_SHADER = {
    uniforms: {
      tDiffuse: { value: null },
      uContrast: { value: 1.04 },
      uSaturation: { value: 1.03 },
      uWarmth: { value: 0.012 },
      uVignette: { value: 0.17 },
      uGrain: { value: 0.014 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uContrast, uSaturation, uWarmth, uVignette, uGrain;
      varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tDiffuse, vUv);
        vec3 col = c.rgb;
        /* gentle S-curve around mid-grey */
        col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, uSaturation);
        /* warm the mids slightly (tungsten kitchen feel), keep whites neutral */
        col += vec3(uWarmth, uWarmth * 0.35, -uWarmth) * (1.0 - abs(l * 2.0 - 1.0));
        /* soft optical vignette */
        vec2 d = vUv - 0.5;
        col *= 1.0 - uVignette * smoothstep(0.25, 0.75, dot(d, d) * 2.0);
        /* deterministic static paper/film micro-grain (replaces 2D full-screen pattern pass) */
        float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        col += (n - 0.5) * uGrain;
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
      }`,
  };

  /**
   * GTAO and Bokeh re-render the scene with an override material (normals /
   * depth). Steam sprites, additive flames, glow cards, ripples and contact
   * decals must not write into those buffers (they would cast AO halos and
   * confuse the focus depth), so they are hidden for those internal renders.
   */
  function excludeFromPrepass(pass) {
    const orig = pass.render.bind(pass);
    const hidden = [];
    pass.render = function (rend, writeBuffer, readBuffer, deltaTime, maskActive) {
      hidden.length = 0;
      scene.traverseVisible((o) => {
        if (o.userData && o.userData.noAO) hidden.push(o);
      });
      for (const o of hidden) o.visible = false;
      try {
        orig(rend, writeBuffer, readBuffer, deltaTime, maskActive);
      } finally {
        for (const o of hidden) o.visible = true;
      }
    };
  }

  /* ------------------------------------ helper: extract local transform --- */

  /** Compute local translation (dx, dy) and scale applied since camBegin(). */
  function getLocalTransform() {
    const c = E.ctx;
    if (!c || !c.getTransform) return { tx: 0, ty: 0, sx: 1, sy: 1 };
    const m = c.getTransform();
    if (!frame.camMatrix) {
      return { tx: m.e, ty: m.f, sx: Math.hypot(m.a, m.b) || 1, sy: Math.hypot(m.c, m.d) || 1 };
    }
    const inv = frame.camMatrix.inverse();
    const loc = inv.multiply(m);
    return {
      tx: loc.e,
      ty: loc.f,
      sx: Math.hypot(loc.a, loc.b) || 1,
      sy: Math.hypot(loc.c, loc.d) || 1,
    };
  }

  function mapPt(px, py) {
    const loc = getLocalTransform();
    const sx = loc.sx, sy = loc.sy;
    const x2d = px * sx + loc.tx;
    const y2d = py * sy + loc.ty;
    return { x: wx(x2d), z: wz(y2d), sx, sy, x2d, y2d };
  }

  /* ------------------------------------------------- frame lifecycle --- */

  function beginFrame(t) {
    frame.active = false;
    frame.t = t || 0;
    frame.camZoom = 1;
    frame.camRot = 0;
    frame.hasCard = false;
    frame.servingFactor = 0;
    frame.activeVessel = null;
    frame.panDrawn = false;
    frame.foodCount = 0;
    frame.foodGloss = 0.45;
    frame.handCount = 0;
    frame.katoriCount = 0;
    frame.kettleCount = 0;
    frame.spoonCount = 0;
    frame.spatulaCount = 0;
    frame.whiskCount = 0;
    frame.lemonHandCount = 0;
    frame.lemonWedgeCount = 0;
    frame.streamCount = 0;
    frame.sphereCount = 0;
    frame.flatCount = 0;
    frame.cubeCount = 0;
    frame.onionDiceCount = 0;
    frame.onionSliceCount = 0;
    frame.ringCount = 0;
    frame.seedCount = 0;
    frame.cashewCount = 0;
    frame.bubbleCount = 0;
    frame.steamCount = 0;
    frame.activeSpoutPos = null;
    frame.activeBowlLip = null;
    frame.activePinchPos = null;
    frame.activeBowlObj = null;
    frame.pendingStreams.length = 0;
    frame.pendingRains.length = 0;
    frame.camMatrix = null;

    if (!initialized) return;

    if (hobGroup) hobGroup.visible = false;
    flameLight.intensity = 0;
    if (kadhaiMesh) kadhaiMesh.visible = false;
    if (brassBowlMesh) brassBowlMesh.visible = false;
    if (clayBowlMesh) clayBowlMesh.visible = false;
    if (lidMesh) lidMesh.visible = false;
    if (plateMesh) plateMesh.visible = false;
    if (platedDishMesh) platedDishMesh.visible = false;
    if (tableSpoonMesh) tableSpoonMesh.visible = false;
    if (chutneyBowlMesh) chutneyBowlMesh.visible = false;
    for (const slot of foodPool) slot.mesh.visible = false;

    for (const m of lemonWedgePool) m.visible = false;
    for (const m of handPool) m.visible = false;
    for (const m of katoriPool) m.visible = false;
    for (const m of kettlePool) m.visible = false;
    for (const m of spoonPool) m.visible = false;
    for (const m of spatulaPool) m.visible = false;
    for (const m of whiskPool) m.visible = false;
    for (const m of lemonHandPool) m.visible = false;
    for (const m of streamPool) m.visible = false;
    for (const m of ripplePool) m.visible = false;
    for (const s of steamSprites) s.visible = false;
    sphereInst.count = 0;
    flatInst.count = 0;
    cubeInst.count = 0;
    onionDiceInst.count = 0;
    onionSliceInst.count = 0;
    ringInst.count = 0;
    seedInst.count = 0;
    cashewInst.count = 0;
    bubbleInst.count = 0;
  }

  function activate() {
    if (!initialized) init();
    frame.active = true;
  }

  function setCamera(zoom, rot) {
    frame.camZoom = zoom || 1;
    frame.camRot = rot || 0;
    if (E.ctx && E.ctx.getTransform) {
      frame.camMatrix = E.ctx.getTransform();
    }
  }

  function clearCamMatrix() {
    frame.camMatrix = null;
  }

  /* ------------------------------------------------- scene primitives --- */

  function onWoodTop() {
    activate();
  }

  function onTableAccents(o) {
    if (!frame.active) return;
    o = o || {};
    const slide = o.slide || 0;
    towelMesh.position.set(-4.65 - slide * 2.2, 0.045, 2.75);
  }

  /* ---- Lazy Vessel & Prop Builders (only instantiate meshes used by the episode) ---- */
  function ensureHob() {
    if (!hobGroup) {
      hobGroup = buildStoveHob(texBank.getIron(), texBank.getGlowBlue(), texBank.getGlowOrange());
      scene.add(hobGroup);
    }
    return hobGroup;
  }
  function ensureKadhai() {
    if (!kadhaiMesh) {
      kadhaiMesh = buildKadhai(texBank.getCeramic());
      scene.add(kadhaiMesh);
    }
    return kadhaiMesh;
  }
  function ensureBrassBowl() {
    if (!brassBowlMesh) {
      brassBowlMesh = buildBrassBowl(texBank.getBrass());
      scene.add(brassBowlMesh);
    }
    return brassBowlMesh;
  }
  function ensureClayBowl() {
    if (!clayBowlMesh) {
      clayBowlMesh = buildClayBowl(texBank.getClay());
      scene.add(clayBowlMesh);
    }
    return clayBowlMesh;
  }
  function ensureLid() {
    if (!lidMesh) {
      lidMesh = buildLid(texBank.getClay());
      scene.add(lidMesh);
    }
    return lidMesh;
  }
  function ensurePlate() {
    if (!plateMesh) {
      plateMesh = buildServingPlate(texBank.getCeramic());
      scene.add(plateMesh);
    }
    return plateMesh;
  }
  function ensurePlatedDish() {
    if (!platedDishMesh) {
      platedDishMesh = buildPlatedDishMesh();
      scene.add(platedDishMesh);
    }
    return platedDishMesh;
  }
  function ensureTableSpoon() {
    if (!tableSpoonMesh) {
      tableSpoonMesh = buildTableSpoon3D(texBank.woodTex.diff);
      scene.add(tableSpoonMesh);
    }
    return tableSpoonMesh;
  }
  function ensureChutneyBowl() {
    if (!chutneyBowlMesh) {
      chutneyBowlMesh = buildSteelKatori();
      chutneyBowlMesh.userData.fillMat.color.setHex(0xf3efe2);
      addContactShadow(chutneyBowlMesh, 0.34, 0.5);
      scene.add(chutneyBowlMesh);
    }
    return chutneyBowlMesh;
  }
  function ensureFoodSlot(idx) {
    while (foodPool.length <= idx) {
      const canvas = makeCanvas(FOOD_RES, FOOD_RES);
      const ctx = canvas.getContext('2d');
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      /* Food disc is viewed near 1:1 scale at ~21° tilt: skip 11-level gl.generateMipmap() every frame */
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = Math.min(4, MAX_ANISO);

      const mat = new THREE.MeshPhysicalMaterial({
        map: tex,
        color: 0xe6e0d6,
        transparent: true,
        roughness: 0.72,
        metalness: 0.0,
        clearcoat: 0.04,
        clearcoatRoughness: 0.55,
      });
      const mesh = new THREE.Mesh(foodGeoShared, mat);
      mesh.receiveShadow = true;
      mesh.visible = false;
      scene.add(mesh);
      foodPool.push({ canvas, ctx, tex, mat, mesh, lastKey: null });
    }
    return foodPool[idx];
  }

  function onBurnerTop(x, y, r, o) {
    if (!frame.active) return;
    o = o || {};
    ensureHob();
    const p = mapPt(x, y);
    const t = o.t != null ? o.t : frame.t;
    const flame = o.flame == null ? 0.85 : o.flame;

    hobGroup.visible = true;
    hobGroup.position.set(p.x, 0, p.z - 0.08);
    hobGroup.scale.setScalar(p.sx);

    const { flameGroup, flames, glowPlane, warmGlow, leds } = hobGroup.userData;
    flameGroup.visible = flame > 0.02;

    if (flame > 0.02) {
      for (const fl of flames) {
        const flick = 0.86 + 0.22 * Math.sin(t * 24 + fl.idx * 1.9);
        const s = flame * flick;
        fl.fg.scale.set(0.75 + 0.45 * s, 0.7 + 0.5 * s, 0.7 + 0.5 * s);
      }
      glowPlane.material.opacity = 0.46 * flame;
      warmGlow.material.opacity = 0.34 * flame;
      flameLight.position.set(p.x, 0.52, p.z);
      flameLight.intensity = flame * (2.6 + 0.35 * Math.sin(t * 19));
    } else {
      flameLight.intensity = 0;
    }

    const litCount = flame > 0.6 ? 4 : flame > 0.2 ? 2 : 0;
    for (let i = 0; i < leds.length; i++) {
      leds[i].material.color.setHex(i < litCount ? 0xff7a2f : 0x383c44);
      leds[i].material.emissive.setHex(i < litCount ? 0xff5a18 : 0x000000);
      leds[i].material.emissiveIntensity = i < litCount ? 1.8 : 0;
    }
  }

  function onKadhai(x, y, r) {
    if (!frame.active) return;
    ensureKadhai();
    const p = mapPt(x, y);
    const rw = r * S * p.sx;
    const onHob = Boolean(hobGroup && hobGroup.visible);
    const baseY = onHob ? 0.34 : 0.02;

    kadhaiMesh.visible = true;
    kadhaiMesh.position.set(p.x, baseY, p.z);
    kadhaiMesh.scale.set(rw, rw, rw);
    /* Contact decal only when resting on the counter (on the hob it sits on grates) */
    kadhaiMesh.userData.contact.visible = !onHob;

    frame.activeVessel = {
      type: 'kadhai',
      x: p.x,
      z: p.z,
      r: rw,
      floorY: baseY + rw * 0.16,
      rimY: baseY + rw * 0.45,
      scale: p.sx,
    };
  }

  function onBrassBowl(x, y, r) {
    if (!frame.active) return;
    ensureBrassBowl();
    const p = mapPt(x, y);
    const rw = r * S * p.sx;

    brassBowlMesh.visible = true;
    brassBowlMesh.position.set(p.x, 0.01, p.z);
    brassBowlMesh.scale.set(rw, rw, rw);

    frame.activeVessel = {
      type: 'brassBowl',
      x: p.x,
      z: p.z,
      r: rw,
      floorY: 0.01 + rw * 0.24,
      rimY: 0.01 + rw * 0.50,
      scale: p.sx,
    };
  }

  function onClayBowl(x, y, r) {
    if (!frame.active) return;
    ensureClayBowl();
    const p = mapPt(x, y);
    const rw = r * S * p.sx;

    clayBowlMesh.visible = true;
    clayBowlMesh.position.set(p.x, 0.01, p.z);
    clayBowlMesh.scale.set(rw, rw, rw);

    frame.activeVessel = {
      type: 'clayBowl',
      x: p.x,
      z: p.z,
      r: rw,
      floorY: 0.01 + rw * 0.25,
      rimY: 0.01 + rw * 0.53,
      scale: p.sx,
    };
  }

  function onLidTop(x, y, r, o) {
    if (!frame.active) return;
    ensureLid();
    o = o || {};
    const p = mapPt(x, y);
    const rw = r * S * p.sx;
    const baseY = frame.activeVessel ? frame.activeVessel.rimY - 0.02 : 1.35;
    const lift = o.lift || 0;
    const alpha = clamp(o.alpha != null ? o.alpha : (E.ctx ? E.ctx.globalAlpha : 1), 0, 1);

    const mat = lidMesh.userData.mat;
    const fill = o.fill || '';
    const isClay = (frame.activeVessel && frame.activeVessel.type === 'clayBowl') ||
      (fill && /^#[89ab][0-7]/i.test(fill));
    if (isClay) {
      if (mat.map !== lidMesh.userData.clayTex.diff) {
        mat.map = lidMesh.userData.clayTex.diff;
        mat.needsUpdate = true; // map presence changes the shader: only flag on change
      }
      mat.color.setHex(0xf4dcd0); // warm natural tint so clayTex.diff matches clayBowl exactly
      mat.metalness = 0.0;
      mat.roughness = 0.86;
      mat.normalScale.set(0.7, 0.7);
    } else {
      if (mat.map !== null) {
        mat.map = null;
        mat.needsUpdate = true;
      }
      mat.color.set(fill || '#868C94');
      mat.metalness = 0.28;
      mat.roughness = 0.72;
      mat.normalScale.set(0.08, 0.08); // matte spun metal lid: no mirror glare
    }

    const wantTrans = alpha < 0.995;
    if (mat.transparent !== wantTrans) {
      mat.transparent = wantTrans;
      mat.needsUpdate = true;
    }
    mat.opacity = alpha;

    lidMesh.visible = alpha > 0.01;
    lidMesh.position.set(p.x, baseY + lift * 2.8, p.z);
    lidMesh.scale.set(rw, rw, rw);
  }

  function onPlateTop(x, y, r) {
    if (!frame.active) return;
    ensurePlate();
    const p = mapPt(x, y);
    const rw = r * S * p.sx;

    plateMesh.visible = true;
    plateMesh.position.set(p.x, 0.01, p.z);
    plateMesh.scale.set(rw, rw, rw);
    frame.servingFactor = Math.max(frame.servingFactor, clamp(1 - Math.abs(p.x) / 6, 0, 1));

    frame.lastPlate = { x: p.x, z: p.z, r: rw, scale: p.sx };
  }

  function onPlatedDish(x, y, rad, img, o) {
    if (!frame.active || !img) return;
    ensurePlatedDish();
    o = o || {};
    const p = mapPt(x, y);
    const rw = rad * S * p.sx;

    let tex = dishTextures.get(img);
    if (!tex) {
      /* Bake circularly cropped, centered high-res CanvasTexture from the dish photo */
      const zoom = o.imgScale || 1.0;
      const off = makeCanvas(1024, 1024);
      const oc = off.getContext('2d');
      oc.clearRect(0, 0, 1024, 1024);
      oc.save();
      oc.beginPath();
      oc.arc(512, 512, 510, 0, TAU);
      oc.clip();
      const s = 512 * zoom;
      oc.drawImage(img, 512 - s, 512 - s, s * 2, s * 2);

      /* Subtle rim vignette for natural seating into ceramic plate well */
      const vg = oc.createRadialGradient(470, 465, 220, 512, 512, 512);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(0.84, 'rgba(42,22,8,0.06)');
      vg.addColorStop(1, 'rgba(32,16,6,0.34)');
      oc.fillStyle = vg;
      oc.fillRect(0, 0, 1024, 1024);
      oc.restore();

      tex = finishTex(new THREE.CanvasTexture(off), { srgb: true });
      dishTextures.set(img, tex);
    }

    if (platedDishMesh.material.map !== tex) {
      platedDishMesh.material.map = tex;
      platedDishMesh.material.needsUpdate = true;
    }
    platedDishMesh.visible = true;
    const plateFloorY = frame.lastPlate ? 0.01 + frame.lastPlate.r * 0.088 : 0.24;
    platedDishMesh.position.set(p.x, plateFloorY, p.z);
    const rwFit = rw * 1.04;
    platedDishMesh.scale.set(rwFit, rwFit * (o.dome || 1.2), rwFit);
  }

  /**
   * Capture panClip 2D drawing into a pooled 3D food-surface CanvasTexture!
   * Supports up to 2 simultaneous vessels (e.g., kadhai -> clay pot handoff)
   * and optional dirty-state caching (`o.cacheKey`) to skip redundant redraws/uploads.
   */
  function capturePanClip(cx, cy, ir, fn, o) {
    if (!frame.active) return false;

    const v = frame.activeVessel;
    if (!v || frame.foodCount >= 2) return false;

    o = o || {};
    const slot = ensureFoodSlot(frame.foodCount++);

    if (o.covered) {
      slot.mesh.visible = false;
      return true;
    }

    const key = o.cacheKey != null ? `${v.type}:${o.cacheKey}` : null;
    if (!key || slot.lastKey !== key) {
      const prevCtx = E.ctx;
      const c = slot.ctx;
      const R = FOOD_RES, HR = FOOD_RES / 2;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, R, R);

      /* Map vessel interior [cx - ir .. cx + ir] to [0 .. FOOD_RES] */
      const scale = HR / ir;
      c.save();
      c.beginPath();
      c.arc(HR, HR, HR - 2 * (R / 1024), 0, TAU);
      c.clip();
      c.translate(HR - cx * scale, HR - cy * scale);
      c.scale(scale, scale);

      E.ctx = c;
      try {
        fn();
      } finally {
        E.ctx = prevCtx;
        c.restore();
      }

      slot.tex.needsUpdate = true;
      slot.lastKey = key;
    }

    slot.mesh.visible = true;
    slot.mesh.position.set(v.x, v.floorY, v.z);
    const fr = ir * S * v.scale * 0.99;
    slot.mesh.scale.set(fr, fr, fr);
    slot.mat.clearcoat = clamp(frame.foodGloss * 0.22, 0.06, 0.20);
    frame.panDrawn = true;
    return true;
  }

  /* -------------------------------------- elevated 3D hands & tools --- */

  const _handTmpA = new THREE.Vector3();
  const _handTmpB = new THREE.Vector3();

  function placeHand(x, y, ang, s, opts) {
    if (!frame.active || frame.handCount >= handPool.length) return null;
    opts = opts || {};
    const h = handPool[frame.handCount++];
    const p = mapPt(x, y);
    const yH = opts.y != null ? opts.y : 2.35;
    const sc = (s / 104) * p.sx;
    const pose = opts.pose || 'cup';

    /* Default ergonomic pronation roll so hands never look like flat horizontal paddles */
    const defaultRoll = pose === 'kettle' ? -1.12
      : pose === 'utensil' || pose === 'grip' ? -0.78
      : pose === 'pinch' ? -0.80
      : pose === 'squeeze' ? -0.42
      : -0.56; // 'cup'
    const roll = opts.roll != null ? opts.roll : defaultRoll;
    const pitch = opts.pitch != null ? opts.pitch : -0.16;
    const yaw = opts.yaw != null ? opts.yaw : -ang;

    h.visible = true;
    /* 'YZX' order: 1) aim arm horizontally (Y), 2) tilt down toward vessel (Z), 3) roll around forearm axis (X) */
    h.rotation.order = 'YZX';
    h.rotation.set(roll, yaw, pitch);
    h.scale.setScalar(sc);
    h.position.set(p.x, yH, p.z);

    /* Multi-joint phalanx poses (mcp -> pip -> dip + 2-joint opposable thumb) */
    const fgs = h.userData.fingers;
    const cmc = h.userData.thumbCmc;
    const tip = h.userData.thumbIp;

    if (pose === 'kettle') {
      /* Tight cylindrical fist around vertical rear D-handle bar; thumb braced on top */
      for (let i = 0; i < 4; i++) {
        fgs[i].mcp.rotation.set(0, fgs[i].baseSpread * 0.2, -1.05 - i * 0.04);
        fgs[i].pip.rotation.set(0, 0, -1.28);
        fgs[i].dip.rotation.set(0, 0, -0.88);
      }
      cmc.rotation.set(0.35, -0.18, -0.14);
      tip.rotation.set(0, 0.36, -0.28);
    } else if (pose === 'utensil' || pose === 'grip') {
      /* Ergonomic chef handle grip: index guides collar, mid/ring/pinky wrap under shaft, thumb rests along top */
      const mcpCurls = [-0.62, -0.88, -0.98, -1.06];
      const pipCurls = [-0.95, -1.18, -1.24, -1.22];
      const dipCurls = [-0.62, -0.82, -0.86, -0.86];
      for (let i = 0; i < 4; i++) {
        fgs[i].mcp.rotation.set(0, fgs[i].baseSpread * 0.3, mcpCurls[i]);
        fgs[i].pip.rotation.set(0, 0, pipCurls[i]);
        fgs[i].dip.rotation.set(0, 0, dipCurls[i]);
      }
      cmc.rotation.set(0.32, 0.14, -0.22);
      tip.rotation.set(0, 0.28, -0.18);
    } else if (pose === 'pinch') {
      /* Culinary seasoning pinch: thumb & index/middle pads meet and rub open; ring/pinky cascade-curled */
      const op = clamp(opts.open != null ? opts.open : 0.35, 0, 1);
      fgs[0].mcp.rotation.set(0, 0.04, lerp(-0.50, -0.32, op));
      fgs[0].pip.rotation.set(0, 0, lerp(-0.76, -0.46, op));
      fgs[0].dip.rotation.set(0, 0, lerp(-0.48, -0.28, op));

      fgs[1].mcp.rotation.set(0, 0.02, lerp(-0.56, -0.38, op));
      fgs[1].pip.rotation.set(0, 0, lerp(-0.82, -0.52, op));
      fgs[1].dip.rotation.set(0, 0, lerp(-0.52, -0.32, op));

      fgs[2].mcp.rotation.set(0, fgs[2].baseSpread * 0.5, -0.82);
      fgs[2].pip.rotation.set(0, 0, -1.04);
      fgs[2].dip.rotation.set(0, 0, -0.72);

      fgs[3].mcp.rotation.set(0, fgs[3].baseSpread * 0.6, -0.96);
      fgs[3].pip.rotation.set(0, 0, -1.12);
      fgs[3].dip.rotation.set(0, 0, -0.78);

      cmc.rotation.set(0.28, lerp(0.16, -0.10, op), lerp(-0.34, -0.20, op));
      tip.rotation.set(0, lerp(0.38, 0.18, op), -0.20);
    } else if (pose === 'squeeze') {
      const sq = clamp(opts.squeeze || 0, 0, 1);
      for (let i = 0; i < 4; i++) {
        fgs[i].mcp.rotation.set(0, fgs[i].baseSpread * 0.85, -0.52 - sq * 0.22);
        fgs[i].pip.rotation.set(0, 0, -0.74 - sq * 0.24);
        fgs[i].dip.rotation.set(0, 0, -0.48 - sq * 0.18);
      }
      cmc.rotation.set(0.22, -0.24 + sq * 0.14, -0.36 - sq * 0.14);
      tip.rotation.set(0, 0.42 + sq * 0.16, -0.24);
    } else {
      /* 'cup': fingers curl underneath the outer katori base while thumb braces the outer rear wall */
      for (let i = 0; i < 4; i++) {
        fgs[i].mcp.rotation.set(0, fgs[i].baseSpread * 0.55, -0.56 - i * 0.05);
        fgs[i].pip.rotation.set(0, 0, -0.82 - i * 0.04);
        fgs[i].dip.rotation.set(0, 0, -0.54);
      }
      cmc.rotation.set(0.24, -0.28, -0.08);
      tip.rotation.set(0, 0.34, -0.14);
    }

    /* Optional exact world-space grip target: shifts hand so gripSocket lands right on target! */
    if (opts.gripTarget) {
      h.position.set(0, 0, 0);
      h.updateMatrixWorld(true);
      h.userData.gripSocket.getWorldPosition(_handTmpA);
      h.position.subVectors(opts.gripTarget, _handTmpA);
    }
    h.updateMatrixWorld(true);

    return { h, p, sc, yH };
  }

  function onHandBowl(wx0, wy0, ang, s, o) {
    if (!frame.active || frame.katoriCount >= katoriPool.length) return;
    o = o || {};
    const tip = o.tip || 0;
    const reach = o.reach || 1.04;
    const bx = wx0 + Math.cos(ang) * reach * s;
    const by = wy0 + Math.sin(ang) * reach * s;

    const kat = katoriPool[frame.katoriCount++];
    const bp = mapPt(bx, by);
    const katSc = (s / 104) * bp.sx * 1.12;
    const katY = 2.24 - tip * 0.16;
    kat.visible = true;
    kat.position.set(bp.x, katY, bp.z);
    /* Tilt bowl forward around local Z axis toward the vessel center */
    kat.rotation.set(0, -ang, -tip * 0.72);
    kat.scale.setScalar(katSc);
    kat.updateMatrixWorld(true);

    /* Cradle katori from its rear-lower outer wall: fingers support underneath the base while
       thumb braces the outer rear wall — leaving the open katori mouth 100% unobstructed! */
    _handTmpB.set(-0.74, 0.02, -0.06).applyMatrix4(kat.matrixWorld);
    placeHand(wx0, wy0, ang, s, {
      roll: -1.06,
      pitch: -0.05 - tip * 0.24,
      pose: 'cup',
      gripTarget: _handTmpB,
    });

    const lipWorld = new THREE.Vector3();
    kat.userData.lipTip.getWorldPosition(lipWorld);
    frame.activeBowlLip = lipWorld;
    frame.activeBowlObj = { kat, contents: o.contents, tip, seed: o.seed || 610 };

    if (o.contents) {
      kat.userData.fill.visible = true;
      kat.userData.fillMat.color.set(o.contents);
    } else {
      kat.userData.fill.visible = false;
    }
  }

  function onHandKettle(wx0, wy0, ang, s, o) {
    if (!frame.active || frame.kettleCount >= kettlePool.length) return;
    o = o || {};
    const reach = o.reach || 1.18;
    const tip = o.tip != null ? o.tip : 0.42;
    const kx = wx0 + Math.cos(ang) * reach * s;
    const ky = wy0 + Math.sin(ang) * reach * s;

    /* Place kettle first, then lock hand's closed fist directly around its rear D-handle bar! */
    const kt = kettlePool[frame.kettleCount++];
    const kp = mapPt(kx, ky);
    kt.visible = true;
    kt.position.set(kp.x, 2.02, kp.z);
    kt.rotation.set(0, -ang, -0.32 - tip * 0.22);
    kt.scale.setScalar((s / 104) * kp.sx * 1.06);
    kt.updateMatrixWorld(true);

    kt.userData.handleGrip.getWorldPosition(_handTmpB);
    placeHand(wx0, wy0, ang, s, {
      pitch: -0.22,
      pose: 'kettle',
      gripTarget: _handTmpB,
    });

    const spWorld = new THREE.Vector3();
    kt.userData.spoutTip.getWorldPosition(spWorld);
    frame.activeSpoutPos = spWorld;
  }

  /**
   * Compute minimum hand height so a straight utensil shaft from `gripSocket`
   * down to `(pTip.x, tipY, pTip.z)` cleanly clears OVER the active vessel rim
   * and side handle without clipping through the vessel wall.
   */
  function computeRimClearHandY(v, pTip, tipY, handX, handZ, baseHandY) {
    if (!v) return baseHandY;
    const vx = handX - pTip.x;
    const vz = handZ - pTip.z;
    if (vx * vx + vz * vz < 0.04) return baseHandY;

    const ox = pTip.x - v.x;
    const oz = pTip.z - v.z;
    const R = v.r * 1.03;
    const a = vx * vx + vz * vz;
    const b = 2 * (ox * vx + oz * vz);
    const c = ox * ox + oz * oz - R * R;
    const disc = b * b - 4 * a * c;
    if (disc <= 0) return baseHandY;

    const uRim = (-b + Math.sqrt(disc)) / (2 * a);
    if (uRim <= 0.05 || uRim >= 0.98) return baseHandY;

    const yRimClear = v.rimY + 0.24;
    const minGripY = tipY + (yRimClear - tipY) / Math.max(0.28, uRim);
    return clamp(Math.max(baseHandY, minGripY + 0.20), baseHandY, 3.95);
  }

  function onHandSpoon(wx0, wy0, ang, s, o) {
    if (!frame.active || frame.spoonCount >= spoonPool.length) return;
    o = o || {};
    const tip = o.tip || 0;
    const fillCol = o.contents || o.coat;
    const stirring = o.stirring || (!fillCol && tip === 0);
    const reach = o.reach || 2.15;
    const v = frame.activeVessel;
    const tipY = stirring ? (v ? v.floorY + 0.14 : 0.85) : 1.55 - tip * 0.14;

    const tipX2d = wx0 + Math.cos(ang) * reach * s;
    const tipY2d = wy0 + Math.sin(ang) * reach * s;
    const pTip = mapPt(tipX2d, tipY2d);
    const pHand = mapPt(wx0, wy0);
    const handX = lerp(pHand.x, pTip.x, 0.16);
    const handZ = lerp(pHand.z, pTip.z, 0.16);
    const baseHandY = stirring ? 1.98 : 2.26 - tip * 0.14;
    const handY = stirring ? computeRimClearHandY(v, pTip, tipY, handX, handZ, baseHandY) : baseHandY;

    const dx = pTip.x - handX;
    const dy = tipY - (handY - 0.16);
    const dz = pTip.z - handZ;
    const horiz = Math.hypot(dx, dz) || 0.01;
    const yaw = -Math.atan2(dz, dx);
    const toolPitch = Math.atan2(dy, horiz);

    const placed = placeHand(handX / S + 540, handZ / S + 540, ang, s, {
      y: handY,
      yaw,
      pitch: clamp(toolPitch * 0.58, -0.42, -0.10),
      pose: 'utensil',
    });
    if (!placed) return;

    placed.h.userData.gripSocket.getWorldPosition(_handTmpB);
    const gdx = pTip.x - _handTmpB.x;
    const gdy = tipY - _handTmpB.y;
    const gdz = pTip.z - _handTmpB.z;
    const gHoriz = Math.hypot(gdx, gdz) || 0.01;
    const gDist = Math.hypot(gHoriz, gdy);

    const sp = spoonPool[frame.spoonCount++];
    sp.visible = true;
    sp.position.copy(_handTmpB);
    sp.rotation.order = 'YXZ';
    sp.rotation.set(tip * 0.35, -Math.atan2(gdz, gdx), Math.atan2(gdy, gHoriz));
    const baseSc = (s / 104) * placed.p.sx * 1.08;
    const lenScale = clamp(gDist / (1.52 * baseSc), 0.90, 1.55);
    sp.scale.set(baseSc * lenScale, baseSc, baseSc);

    if (fillCol) {
      sp.userData.fill.visible = true;
      sp.userData.fillMat.color.set(fillCol);
    } else {
      sp.userData.fill.visible = false;
    }
  }

  function onHandSpatula(wx0, wy0, ang, s, o) {
    if (!frame.active || frame.spatulaCount >= spatulaPool.length) return;
    o = o || {};
    const reach = o.reach || 2.25;
    const v = frame.activeVessel;
    const tipY = v ? v.floorY + 0.12 : 0.78;

    const tipX2d = wx0 + Math.cos(ang) * reach * s;
    const tipY2d = wy0 + Math.sin(ang) * reach * s;
    const pTip = mapPt(tipX2d, tipY2d);
    const pHand = mapPt(wx0, wy0);
    const handX = lerp(pHand.x, pTip.x, 0.20);
    const handZ = lerp(pHand.z, pTip.z, 0.20);
    const handY = computeRimClearHandY(v, pTip, tipY, handX, handZ, 2.02);

    const dx = pTip.x - handX;
    const dy = tipY - (handY - 0.16);
    const dz = pTip.z - handZ;
    const horiz = Math.hypot(dx, dz) || 0.01;
    const yaw = -Math.atan2(dz, dx);
    const toolPitch = Math.atan2(dy, horiz);

    const placed = placeHand(handX / S + 540, handZ / S + 540, ang, s, {
      y: handY,
      yaw,
      pitch: clamp(toolPitch * 0.62, -0.58, -0.14),
      pose: 'utensil',
    });
    if (!placed) return;

    placed.h.userData.gripSocket.getWorldPosition(_handTmpB);
    const gdx = pTip.x - _handTmpB.x;
    const gdy = tipY - _handTmpB.y;
    const gdz = pTip.z - _handTmpB.z;
    const gHoriz = Math.hypot(gdx, gdz) || 0.01;
    const gDist = Math.hypot(gHoriz, gdy);

    const st = spatulaPool[frame.spatulaCount++];
    st.visible = true;
    st.position.copy(_handTmpB);
    st.rotation.order = 'YXZ';
    st.rotation.set(0.16, -Math.atan2(gdz, gdx), Math.atan2(gdy, gHoriz));
    const baseSc = (s / 104) * placed.p.sx;
    const lenScale = clamp(gDist / (1.85 * baseSc), 0.92, 1.65);
    st.scale.set(baseSc * lenScale, baseSc, baseSc);
  }

  function onHandWhisk(wx0, wy0, ang, s, o) {
    if (!frame.active || frame.whiskCount >= whiskPool.length) return;
    o = o || {};
    const reach = o.reach || 2.6;
    const v = frame.activeVessel;
    const tipY = v ? v.floorY + 0.15 : 0.85;

    /* Compute the exact orbit target point inside the vessel */
    const tipX2d = wx0 + Math.cos(ang) * reach * s;
    const tipY2d = wy0 + Math.sin(ang) * reach * s;
    const pTip = mapPt(tipX2d, tipY2d);
    const pHand = mapPt(wx0, wy0);

    const handX = lerp(pHand.x, pTip.x, 0.26);
    const handZ = lerp(pHand.z, pTip.z, 0.26);
    const handY = computeRimClearHandY(v, pTip, tipY, handX, handZ, 2.04);

    const dx = pTip.x - handX;
    const dy = tipY - (handY - 0.16);
    const dz = pTip.z - handZ;
    const horiz = Math.hypot(dx, dz) || 0.01;
    const yaw = -Math.atan2(dz, dx);
    const toolPitch = Math.atan2(dy, horiz);

    const placed = placeHand(
      handX / S + 540,
      handZ / S + 540,
      ang,
      s,
      {
        y: handY,
        yaw,
        pitch: clamp(toolPitch * 0.60, -0.45, -0.16),
        pose: 'utensil',
      }
    );
    if (!placed) return;

    /* Anchor whisk handle directly inside the closed finger/thumb gripSocket! */
    placed.h.userData.gripSocket.getWorldPosition(_handTmpB);
    const gdx = pTip.x - _handTmpB.x;
    const gdy = tipY - _handTmpB.y;
    const gdz = pTip.z - _handTmpB.z;
    const gHoriz = Math.hypot(gdx, gdz) || 0.01;
    const totalDist = Math.hypot(gHoriz, gdy);

    const wh = whiskPool[frame.whiskCount++];
    wh.visible = true;
    wh.position.copy(_handTmpB);
    wh.rotation.order = 'YXZ';
    wh.rotation.set(0, -Math.atan2(gdz, gdx), Math.atan2(gdy, gHoriz));
    const baseSc = (s / 104) * placed.p.sx;
    const lenScale = clamp(totalDist / (2.05 * baseSc), 0.90, 2.05);
    wh.scale.set(baseSc * lenScale, baseSc, baseSc);
    wh.userData.head.rotation.x = o.spin || 0;
  }

  function onHandPinch(wx0, wy0, ang, s, o) {
    if (!frame.active) return;
    o = o || {};
    const placed = placeHand(wx0, wy0, ang, s, {
      y: 2.38,
      pitch: -0.26,
      open: o.open != null ? o.open : 0.4,
      pose: 'pinch',
    });
    if (placed) {
      const pt = new THREE.Vector3();
      placed.h.userData.pinchTip.getWorldPosition(pt);
      frame.activePinchPos = pt;
    }
  }

  function onHandLemon(wx0, wy0, ang, s, o) {
    if (!frame.active || frame.lemonHandCount >= lemonHandPool.length) return;
    o = o || {};
    const squeeze = o.squeeze || 0;
    const lx = wx0 + Math.cos(ang) * 0.62 * s;
    const ly = wy0 + Math.sin(ang) * 0.62 * s;
    const lp = mapPt(lx, ly);

    const lm = lemonHandPool[frame.lemonHandCount++];
    lm.visible = true;
    lm.position.set(lp.x, 2.20, lp.z);
    lm.rotation.set(0.12, -ang, 0.06);
    const sq = 1 - squeeze * 0.15;
    lm.scale.setScalar((s / 104) * lp.sx * 0.94);
    lm.scale.z *= sq;

    _handTmpB.set(lp.x, 2.28, lp.z);
    placeHand(wx0, wy0, ang, s, {
      pitch: -0.22,
      squeeze,
      pose: 'squeeze',
      gripTarget: _handTmpB,
    });
  }

  function onLemonWedge(x, y, s, rot) {
    if (!frame.active || frame.lemonWedgeCount >= 4) return;
    while (lemonWedgePool.length <= frame.lemonWedgeCount) {
      const m = buildLemonWedge3D();
      m.visible = false;
      scene.add(m);
      lemonWedgePool.push(m);
    }
    const lw = lemonWedgePool[frame.lemonWedgeCount++];
    const p = mapPt(x, y);
    const yPlate = frame.lastPlate ? 0.01 + frame.lastPlate.r * 0.25 : 0.65;
    lw.visible = true;
    lw.position.set(p.x, yPlate, p.z);
    /* Angle wedge face upward toward camera so juicy yellow pulp & segments shine! */
    lw.rotation.set(-1.08, -(rot || 0), 0.16);
    lw.scale.setScalar((s / 44) * p.sx * 0.96);
  }

  function onTableSpoon(x, y, ang, s, o) {
    if (!frame.active) return;
    ensureTableSpoon();
    o = o || {};
    const p = mapPt(x, y);
    tableSpoonMesh.visible = true;
    /* Offset neatly outside the stoneware plate rim so full spoon is visible */
    tableSpoonMesh.position.set(p.x + 1.05, 0.06, p.z + 0.12);
    tableSpoonMesh.rotation.set(0, -(ang || 0), 0);
    tableSpoonMesh.scale.setScalar(((s || 98) / 98) * p.sx * 1.18);

    const mat = tableSpoonMesh.userData.mat;
    const wantMap = o.metal === 'brass' ? null : tableSpoonMesh.userData.woodDiff;
    if (mat.map !== wantMap) {
      mat.map = wantMap;
      mat.needsUpdate = true; // only recompile when the map slot actually changes
    }
    if (o.metal === 'brass') {
      mat.color.setHex(0xc49a45);
      mat.metalness = 0.52;
      mat.roughness = 0.58;
    } else {
      mat.color.setHex(0xc8905a);
      mat.metalness = 0.0;
      mat.roughness = 0.72;
    }
  }

  function onChutneyBowl(x, y, r) {
    if (!frame.active) return;
    ensureChutneyBowl();
    const p = mapPt(x, y);
    const rw = (r || 108) * S * p.sx;
    chutneyBowlMesh.visible = true;
    chutneyBowlMesh.position.set(p.x, 0.01, p.z);
    chutneyBowlMesh.scale.setScalar(rw * 1.9);
  }

  function onTableGarnish(x, y, appear, o) {
    if (!frame.active || appear <= 0.02) return;
    o = o || {};
    const p = mapPt(x, y);
    const kind = o.kind || 'herbs';
    if (kind === 'rose') {
      for (let i = 0; i < 6; i++) {
        if (frame.flatCount >= MAX_PARTICLES) break;
        const a = hash(410 + i * 3.7) * TAU;
        const d = (0.18 + hash(430 + i * 2.3) * 0.52) * appear;
        dummy.position.set(p.x + Math.cos(a) * d, 0.035 + (i % 2) * 0.015, p.z + Math.sin(a) * d);
        dummy.rotation.set(0.18 * (hash(i * 9) - 0.5), a + 0.4, 0.14 * (hash(i * 5) - 0.5));
        const sc = (1.15 + hash(450 + i) * 0.85) * appear;
        dummy.scale.set(sc * 1.35, 1, sc * 1.15);
        dummy.updateMatrix();
        flatInst.setMatrixAt(frame.flatCount, dummy.matrix);
        tmpColor.setHex(i % 2 ? 0xd94b66 : 0xb8324f).offsetHSL(0, 0, (hash(i * 11) - 0.5) * 0.06);
        flatInst.setColorAt(frame.flatCount, tmpColor);
        frame.flatCount++;
      }
      return;
    }

    /* 'herbs': whole curved green chilli pod + paired glossy curry leaflets beside plate */
    if (frame.cashewCount < 160) {
      dummy.position.set(p.x - 0.22 * appear, 0.065, p.z + 0.22 * appear);
      dummy.rotation.set(0.06, 0.48, 0.04);
      dummy.scale.set(3.2 * appear, 1.05 * appear, 1.15 * appear);
      dummy.updateMatrix();
      cashewInst.setMatrixAt(frame.cashewCount, dummy.matrix);
      tmpColor.setHex(0x3f8426);
      cashewInst.setColorAt(frame.cashewCount, tmpColor);
      frame.cashewCount++;
    }
    if (frame.seedCount < MAX_PARTICLES) {
      /* Chilli stem calyx */
      dummy.position.set(p.x - 0.48 * appear, 0.07, p.z + 0.34 * appear);
      dummy.rotation.set(0, 0.72, 0.18);
      dummy.scale.set(1.4 * appear, 0.55 * appear, 0.55 * appear);
      dummy.updateMatrix();
      seedInst.setMatrixAt(frame.seedCount, dummy.matrix);
      tmpColor.setHex(0x2a5818);
      seedInst.setColorAt(frame.seedCount, tmpColor);
      frame.seedCount++;
    }
    const sprig = [[-0.04, -0.10, 0.3], [0.18, -0.24, -0.5], [0.36, -0.14, 0.8], [0.24, 0.04, -0.2]];
    for (let i = 0; i < sprig.length && frame.flatCount < MAX_PARTICLES; i++) {
      const [dx, dz, rot] = sprig[i];
      dummy.position.set(p.x + (0.16 + dx) * appear, 0.04 + i * 0.008, p.z + (-0.12 + dz) * appear);
      dummy.rotation.set(0.12, rot, 0.08);
      const sc = 1.65 * appear;
      dummy.scale.set(sc * 1.4, 1, sc);
      dummy.updateMatrix();
      flatInst.setMatrixAt(frame.flatCount, dummy.matrix);
      tmpColor.setHex(i % 2 ? 0x357a24 : 0x285f1b);
      flatInst.setColorAt(frame.flatCount, tmpColor);
      frame.flatCount++;
    }
  }

  /* ------------------------------------ 3D streams, particles & steam --- */

  function pushCube(x, y, z, rx, ry, rz, sx, sy, sz, colHex) {
    if (frame.cubeCount >= MAX_PARTICLES) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    cubeInst.setMatrixAt(frame.cubeCount, dummy.matrix);
    tmpColor.setHex(colHex);
    cubeInst.setColorAt(frame.cubeCount, tmpColor);
    frame.cubeCount++;
  }

  function pushOnionDice(x, y, z, rx, ry, rz, sx, sy, sz, colHex) {
    if (frame.onionDiceCount >= MAX_PARTICLES) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    onionDiceInst.setMatrixAt(frame.onionDiceCount, dummy.matrix);
    tmpColor.setHex(colHex);
    onionDiceInst.setColorAt(frame.onionDiceCount, tmpColor);
    frame.onionDiceCount++;
  }

  function pushOnionSlice(x, y, z, rx, ry, rz, sx, sy, sz, colHex) {
    if (frame.onionSliceCount >= 220) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    onionSliceInst.setMatrixAt(frame.onionSliceCount, dummy.matrix);
    tmpColor.setHex(colHex);
    onionSliceInst.setColorAt(frame.onionSliceCount, tmpColor);
    frame.onionSliceCount++;
  }

  function pushRing(x, y, z, rx, ry, rz, sx, sy, sz, colHex) {
    if (frame.ringCount >= 180) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    ringInst.setMatrixAt(frame.ringCount, dummy.matrix);
    tmpColor.setHex(colHex);
    ringInst.setColorAt(frame.ringCount, tmpColor);
    frame.ringCount++;
  }

  function pushSeed(x, y, z, rx, ry, rz, sx, sy, sz, colHex) {
    if (frame.seedCount >= MAX_PARTICLES) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    seedInst.setMatrixAt(frame.seedCount, dummy.matrix);
    tmpColor.setHex(colHex);
    seedInst.setColorAt(frame.seedCount, tmpColor);
    frame.seedCount++;
  }

  function pushCashew(x, y, z, rx, ry, rz, sc, colHex) {
    if (frame.cashewCount >= 160) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    cashewInst.setMatrixAt(frame.cashewCount, dummy.matrix);
    tmpColor.setHex(colHex);
    cashewInst.setColorAt(frame.cashewCount, tmpColor);
    frame.cashewCount++;
  }

  function pushLeaf(x, y, z, rx, ry, rz, sx, sy, sz, colHex) {
    if (frame.flatCount >= MAX_PARTICLES) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    flatInst.setMatrixAt(frame.flatCount, dummy.matrix);
    tmpColor.setHex(colHex);
    flatInst.setColorAt(frame.flatCount, tmpColor);
    frame.flatCount++;
  }

  function pushSphere(x, y, z, sx, sy, sz, colHex) {
    if (frame.sphereCount >= MAX_PARTICLES) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    sphereInst.setMatrixAt(frame.sphereCount, dummy.matrix);
    tmpColor.setHex(colHex);
    sphereInst.setColorAt(frame.sphereCount, tmpColor);
    frame.sphereCount++;
  }

  /** Emit one 3D ingredient piece of the given kind into the matching sculpted mesh pool. */
  function emitIngredientPiece(kind, x, y, z, rx, ry, rz, sc, idx) {
    switch (kind) {
      case 'dicedOnion': {
        /* Natural bulb-layer tint variety (rich orchid-purple outer scales to paler lilac-pearl inner scales) */
        const tints = [0xffffff, 0xfbf0f8, 0xf2deee, 0xead0e6];
        const tint = tints[idx % tints.length];
        const xSc = 0.88 + (idx % 4) * 0.10;
        const zSc = 0.86 + ((idx + 2) % 4) * 0.10;
        pushOnionDice(x, y, z, rx, ry, rz, sc * xSc, sc * 0.96, sc * zSc, tint);
        break;
      }
      case 'mishri': {
        const col = idx % 2 === 0 ? 0xfcfaf4 : 0xe8edf0;
        pushCube(x, y, z, rx, ry, rz, sc * 1.05, sc * 0.92, sc * 0.98, col);
        break;
      }
      case 'chilliRing':
      case 'chilli': {
        /* Preserve vertex-colored dark green rind, emerald flesh, pale pith septa & cream seeds */
        const tint = idx % 3 === 0 ? 0xffffff : idx % 3 === 1 ? 0xf3fae9 : 0xeaf4e0;
        const taper = 0.82 + (idx % 4) * 0.10; // natural pod taper from narrow tip to mid-body
        pushRing(x, y, z, rx, ry, rz, sc * taper, sc * 0.96, sc * taper * (0.94 + (idx % 2) * 0.10), tint);
        break;
      }
      case 'cumin': {
        const col = idx % 3 === 0 ? 0x764c22 : idx % 3 === 1 ? 0x5c3a18 : 0x885a2b;
        pushSeed(x, y, z, rx, ry, rz, sc * 0.88, sc * 0.72, sc * 0.72, col);
        break;
      }
      case 'dal': {
        const col = idx % 2 === 0 ? 0xe8d084 : 0xdcb858;
        pushSeed(x, y, z, rx, ry, rz, sc * 0.76, sc * 0.92, sc * 0.92, col);
        break;
      }
      case 'peanut': {
        const col = idx % 2 === 0 ? 0xc6884e : 0xa86b38;
        pushSeed(x, y, z, rx, ry, rz, sc * 1.32, sc * 1.48, sc * 1.28, col);
        break;
      }
      case 'cashew': {
        const col = idx % 2 === 0 ? 0xf0d6a4 : 0xd9a864;
        pushCashew(x, y, z, rx, ry, rz, sc * 1.25, col);
        break;
      }
      case 'saffron': {
        const col = idx % 2 === 0 ? 0xc82214 : 0x9e160c;
        pushSeed(x, y, z, rx, ry, rz, sc * 1.55, sc * 0.28, sc * 0.28, col);
        break;
      }
      case 'dryfruits': {
        const k = idx % 3;
        if (k === 0) pushSeed(x, y, z, rx, ry, rz, sc * 1.45, sc * 0.62, sc * 1.15, 0xf2dfc0);
        else if (k === 1) pushSeed(x, y, z, rx, ry, rz, sc * 1.08, sc * 0.72, sc * 0.95, 0x6ea838);
        else pushSeed(x, y, z, rx, ry, rz, sc * 1.08, sc * 1.05, sc * 1.05, 0xb86e1c);
        break;
      }
      case 'leaf':
      case 'curryLeaf': {
        const col = idx % 2 === 0 ? 0x265e1d : 0x337326;
        pushLeaf(x, y, z, rx, ry, rz, sc * 1.75, sc * 1.15, sc * 1.22, col);
        break;
      }
      case 'coriander': {
        const col = idx % 2 === 0 ? 0x3f8527 : 0x539c34;
        pushLeaf(x, y, z, rx, ry, rz, sc * 1.12, sc * 1.05, sc * 1.18, col);
        break;
      }
      case 'tulsi': {
        const col = idx % 2 === 0 ? 0x317020 : 0x245718;
        pushLeaf(x, y, z, rx, ry, rz, sc * 1.68, sc * 1.18, sc * 1.42, col);
        break;
      }
      case 'onion': {
        const tint = idx % 2 === 0 ? 0xffffff : 0xf5e8ef;
        pushOnionSlice(x, y, z, rx, ry, rz, sc * 1.05, sc * 1.0, sc * 1.02, tint);
        break;
      }
      case 'poha': {
        const col = idx % 2 === 0 ? 0xf2e6c8 : 0xe8d5a8;
        pushLeaf(x, y, z, rx, ry, rz, sc * 1.32, sc * 0.85, sc * 1.05, col);
        break;
      }
      case 'mustard':
        pushSphere(x, y, z, sc * 0.50, sc * 0.50, sc * 0.50, 0x2b1d16);
        break;
      case 'curd':
        pushSphere(x, y, z, sc * 1.35, sc * 1.15, sc * 1.35, 0xf8f4ec);
        break;
      case 'ragi':
        pushSphere(x, y, z, sc * 0.56, sc * 0.56, sc * 0.56, 0x7b5246);
        break;
      case 'rava':
        pushSphere(x, y, z, sc * 0.50, sc * 0.50, sc * 0.50, 0xf2e0b6);
        break;
      case 'turmeric':
        pushSphere(x, y, z, sc * 0.50, sc * 0.50, sc * 0.50, 0xe8a414);
        break;
      case 'cardamom':
        pushSphere(x, y, z, sc * 0.48, sc * 0.48, sc * 0.48, 0x9c9262);
        break;
      default:
        pushSphere(x, y, z, sc * 0.48, sc * 0.48, sc * 0.48, 0xf4f2ec);
        break;
    }
  }

  /** Defer stream resolution to compositeUnder() so we snap cleanly to 3D spout/lip! */
  function onPourStream(x0, y0, x1, y1, k, o) {
    if (!frame.active || k <= 0.01) return;
    o = o || {};
    const taper = o.taper == null ? 1 : o.taper;
    if (taper <= 0.01) return;
    const p0 = mapPt(x0, y0);
    const p1 = mapPt(x1, y1);
    frame.pendingStreams.push({ p0, p1, k, o, taper });
    frame.foodGloss = Math.max(frame.foodGloss, 0.72);
  }

  /** Defer spice rain resolution to compositeUnder() so pieces tumble right over the 3D katori lip! */
  function onSpiceRain(x0, y0, x1, y1, t, k, o) {
    if (!frame.active || k <= 0.02) return;
    o = o || {};
    const p0 = mapPt(x0, y0);
    const p1 = mapPt(x1, y1);
    frame.pendingRains.push({ p0, p1, t, k, o });
  }

  function onLemonSpritz(x0, y0, x1, y1, t, k) {
    if (!frame.active || k <= 0.02) return;
    onSpiceRain(x0, y0, x1, y1, t, k, { kind: 'salt', n: 18, spread: 120, speed: 2.6, seed: 940 });
  }

  /* ---- 3D Vessel-Interior Ingredient Emitters (real 3D meshes resting on food!) ---- */

  function vesselCoord(x, y, r, ox, oy) {
    const v = frame.activeVessel;
    if (!v) return null;
    /* Map local scene (ox, oy) around vessel center (x, y) into 3D world space,
       tracking the exact curved meniscus profile of foodGeoShared! */
    const sc = S * v.scale;
    const wx = v.x + (ox - x) * sc;
    const wz = v.z + (oy - y) * sc;
    const fr = v.r * 0.86;
    const rn = clamp(Math.hypot(wx - v.x, wz - v.z) / Math.max(0.1, fr), 0, 1);
    const meniscusY = v.floorY + fr * (0.025 * rn * rn * rn + 0.03 * Math.max(0, 1 - rn * rn));
    return {
      wx,
      wz,
      wy: meniscusY + 0.008,
      sc,
    };
  }

  function emitDicedOnions(x, y, r, appear) {
    if (!frame.active || !frame.activeVessel || appear <= 0.01) return;
    /* Organic loose clusters + scattered floaters matching real chopped red-onion garnish (ambali_dish.jpg) */
    const clusters = [
      [-0.14, -0.18], [0.06, -0.08], [-0.26, 0.14], [0.22, 0.12], [-0.04, 0.24], [0.18, -0.26],
    ];
    const N = 36;
    for (let i = 0; i < N; i++) {
      const ord = i / N;
      const sc = E.backOut(clamp((appear - ord * 0.72) / 0.28, 0, 1));
      if (sc <= 0.05) continue;
      let ox, oy;
      if (i < 24) {
        const cl = clusters[i % clusters.length];
        const ja = hash(610 + i * 2.7) * TAU;
        const jd = Math.sqrt(hash(640 + i * 1.9)) * r * 0.22;
        ox = x + cl[0] * r + Math.cos(ja) * jd;
        oy = y + cl[1] * r + Math.sin(ja) * jd;
      } else {
        const a = hash(610 + i * 2.1) * TAU;
        const d = (0.28 + Math.sqrt(hash(650 + i * 1.7)) * 0.44) * r;
        ox = x + Math.cos(a) * d;
        oy = y + Math.sin(a) * d;
      }
      const pos = vesselCoord(x, y, r, ox, oy);
      if (!pos) continue;
      const sz = (0.88 + hash(690 + i) * 0.34) * sc;
      /* 38% outer violet-veined face up, 48% inner pearl-lavender purple-rimmed face up, 14% layered side angled */
      const mode = i % 8;
      const flipZ = mode < 3
        ? (hash(720 + i) - 0.5) * 0.30
        : mode < 7
          ? Math.PI + (hash(720 + i) - 0.5) * 0.30
          : (0.98 + hash(705 + i) * 0.28) * (i % 2 ? 1 : -1);
      emitIngredientPiece(
        'dicedOnion',
        pos.wx,
        pos.wy + 0.008 + (i % 4) * 0.006,
        pos.wz,
        (hash(725 + i) - 0.5) * 0.28,
        hash(730 + i) * TAU,
        flipZ,
        sz,
        i
      );
    }
  }

  function emitChilliRings(x, y, r, appear) {
    if (!frame.active || !frame.activeVessel || appear <= 0.01) return;
    const N = 13;
    for (let i = 0; i < N; i++) {
      const ord = i / N;
      const sc = E.backOut(clamp((appear - ord * 0.68) / 0.32, 0, 1));
      if (sc <= 0.05) continue;
      const a = hash(810 + i * 2.5) * TAU;
      const d = Math.sqrt(hash(840 + i * 1.8)) * r * 0.68;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      const sz = (0.96 + hash(870 + i) * 0.28) * sc;
      emitIngredientPiece(
        'chilliRing',
        pos.wx,
        pos.wy + 0.005,
        pos.wz,
        (hash(880 + i) - 0.5) * 0.18,
        hash(890 + i) * TAU,
        (hash(900 + i) - 0.5) * 0.18,
        sz,
        i
      );
    }
  }

  function emitCuminSeeds(x, y, r, appear) {
    if (!frame.active || !frame.activeVessel || appear <= 0.01) return;
    const N = 34;
    for (let i = 0; i < N; i++) {
      const ord = i / N;
      const sc = E.backOut(clamp((appear - ord * 0.72) / 0.28, 0, 1));
      if (sc <= 0.05) continue;
      const a = hash(910 + i * 2.1) * TAU;
      const d = Math.sqrt(hash(950 + i * 1.7)) * r * 0.72;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      emitIngredientPiece(
        'cumin',
        pos.wx,
        pos.wy + 0.003,
        pos.wz,
        0.10 * (hash(970 + i) - 0.5),
        hash(990 + i) * TAU,
        0.10 * (hash(980 + i) - 0.5),
        (0.88 + hash(960 + i) * 0.30) * sc,
        i
      );
    }
  }

  function emitMishri(x, y, r, appear, blend, swirl) {
    if (!frame.active || !frame.activeVessel || appear <= 0.01) return;
    const vis = 1 - (blend || 0) * 0.94;
    if (vis <= 0.04) return;
    for (let i = 0; i < 24; i++) {
      const ord = i / 24;
      const sc = E.backOut(clamp((appear - ord * 0.72) / 0.28, 0, 1)) * vis;
      if (sc <= 0.06) continue;
      const a = hash(310 + i * 2.1) * TAU + (swirl || 0) * (1.1 - i * 0.01);
      const d = Math.sqrt(hash(360 + i * 1.7)) * r * 0.74;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      emitIngredientPiece(
        'mishri',
        pos.wx,
        pos.wy + 0.016,
        pos.wz,
        hash(420 + i) * 0.8,
        hash(460 + i) * TAU + (swirl || 0),
        hash(440 + i) * 0.8,
        (0.85 + hash(410 + i) * 0.55) * sc,
        i
      );
    }
  }

  function emitSaffron(x, y, r, appear) {
    if (!frame.active || !frame.activeVessel || appear <= 0.01) return;
    for (let i = 0; i < 16; i++) {
      const ord = i / 16;
      const sc = E.backOut(clamp((appear - ord * 0.72) / 0.28, 0, 1));
      if (sc <= 0.05) continue;
      const a = hash(710 + i * 2.4) * TAU;
      const d = Math.sqrt(hash(750 + i * 1.9)) * r * 0.66;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      emitIngredientPiece(
        'saffron',
        pos.wx,
        pos.wy + 0.012,
        pos.wz,
        0.08,
        hash(790 + i) * TAU,
        0.08,
        (1.0 + hash(860 + i) * 0.45) * sc,
        i
      );
    }
  }

  function emitDryFruits(x, y, r, appear) {
    if (!frame.active || !frame.activeVessel || appear <= 0.01) return;
    for (let i = 0; i < 24; i++) {
      const ord = i / 24;
      const sc = E.backOut(clamp((appear - ord * 0.72) / 0.28, 0, 1));
      if (sc <= 0.05) continue;
      const a = hash(910 + i * 2.2) * TAU;
      const d = Math.sqrt(hash(950 + i * 1.8)) * r * 0.68;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      emitIngredientPiece(
        'dryfruits',
        pos.wx,
        pos.wy + 0.018,
        pos.wz,
        (hash(970 + i) - 0.5) * 0.35,
        hash(990 + i) * TAU,
        (hash(980 + i) - 0.5) * 0.35,
        (1.0 + hash(1030 + i) * 0.4) * sc,
        i
      );
    }
  }

  function emitTulsi(x, y, r, appear) {
    if (!frame.active || !frame.activeVessel || appear <= 0.01) return;
    const leaves = [
      [-16, 10, -2.4, 1.35],
      [18, 14, 0.5, 1.25],
      [-14, -14, -1.2, 1.30],
      [16, -12, -0.4, 1.35],
      [0, 0, -0.75, 1.48],
    ];
    for (let idx = 0; idx < leaves.length; idx++) {
      const [dx, dy, rot, sz] = leaves[idx];
      const k = E.backOut(clamp((appear - idx * 0.12) / 0.40, 0, 1));
      if (k <= 0.05) continue;
      const pos = vesselCoord(x, y, r, x + dx, y + dy);
      if (!pos) continue;
      emitIngredientPiece(
        'tulsi',
        pos.wx,
        pos.wy + 0.025 + idx * 0.005,
        pos.wz,
        0.16 * (idx % 2 ? 1 : -1),
        -rot,
        0.12,
        sz * k,
        idx
      );
    }
  }

  function emitGrains(x, y, r, o) {
    if (!frame.active || !frame.activeVessel) return;
    o = o || {};
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.02) return;
    const n = Math.min(o.n || 24, 38);
    const seed = o.seed || 300;
    const spread = o.spread || 0.72;
    const swirl = o.swirl || 0;
    const fillHex = o.fill ? new THREE.Color(o.fill).getHex() : 0x2b1d16;
    const isLight = fillHex > 0x888866;

    for (let i = 0; i < n; i++) {
      const ord = i / n;
      const sc = E.backOut(clamp((appear - ord * 0.65) / 0.35, 0, 1));
      if (sc <= 0.05) continue;
      const a = hash(seed + i * 2.3) * TAU + swirl;
      const d = Math.sqrt(hash(seed + i * 4.1)) * r * spread;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      if (isLight) {
        pushSeed(pos.wx, pos.wy + 0.008, pos.wz, 0.1, hash(seed + i * 7) * TAU, 0.1, 0.72 * sc, 0.58 * sc, 0.58 * sc, fillHex);
      } else {
        pushSphere(pos.wx, pos.wy + 0.008, pos.wz, 0.48 * sc, 0.48 * sc, 0.48 * sc, fillHex);
      }
    }
  }

  function emitChunks(x, y, r, o) {
    if (!frame.active || !frame.activeVessel) return;
    o = o || {};
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.02) return;
    const n = Math.min(o.n || 20, 32);
    const seed = o.seed || 420;
    const spread = o.spread || 0.74;
    const swirl = o.swirl || 0;
    const cook = clamp(o.cook || 0, 0, 1);
    const isOnion = !o.fill || /^#[cde][0-9a-f]/i.test(o.fill);
    tmpColor.setHex(0xffffff).lerp(new THREE.Color(0xebd094), cook * 0.75);
    const onionTintHex = tmpColor.getHex();
    const fillHex = o.fill ? new THREE.Color(o.fill).getHex() : 0xe4ccd6;

    for (let i = 0; i < n; i++) {
      const ord = i / n;
      const sc = E.backOut(clamp((appear - ord * 0.68) / 0.32, 0, 1));
      if (sc <= 0.05) continue;
      const a = hash(seed + i * 2.7) * TAU + swirl;
      const d = Math.sqrt(hash(seed + i * 5.3)) * r * spread;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      const sz = (0.88 + hash(seed + i * 8.1) * 0.42) * sc;
      if (isOnion) {
        pushOnionSlice(
          pos.wx, pos.wy + 0.012, pos.wz,
          (hash(seed + i * 9) - 0.5) * 0.45,
          hash(seed + i * 11) * TAU + swirl * 0.5,
          (i % 3 === 0 ? 0.85 : (hash(seed + i * 13) - 0.5) * 0.45),
          sz * 1.05, sz * 0.95, sz * 1.02,
          onionTintHex
        );
      } else {
        pushCube(
          pos.wx, pos.wy + 0.012, pos.wz,
          (hash(seed + i * 9) - 0.5) * 0.5,
          hash(seed + i * 11) * TAU,
          (hash(seed + i * 13) - 0.5) * 0.5,
          sz * 1.05, sz * 0.78, sz * 0.95,
          fillHex
        );
      }
    }
  }

  function emitCashews(x, y, r, o) {
    if (!frame.active || !frame.activeVessel) return;
    o = o || {};
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.02) return;
    const n = Math.min(o.n || 10, 18);
    const seed = o.seed || 510;
    const spread = o.spread || 0.68;
    const swirl = o.swirl || 0;
    const toast = o.toast || 0;
    tmpColor.setHex(0xf2dbb0).lerp(new THREE.Color(0xc48232), toast);
    const colHex = tmpColor.getHex();

    for (let i = 0; i < n; i++) {
      const ord = i / n;
      const sc = E.backOut(clamp((appear - ord * 0.65) / 0.35, 0, 1));
      if (sc <= 0.05) continue;
      const a = hash(seed + i * 2.9) * TAU + swirl;
      const d = Math.sqrt(hash(seed + i * 6.1)) * r * spread;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      pushCashew(
        pos.wx, pos.wy + 0.024, pos.wz,
        (hash(seed + i * 3) - 0.5) * 0.35,
        hash(seed + i * 7) * TAU + swirl,
        (hash(seed + i * 5) - 0.5) * 0.35,
        (1.15 + hash(seed + i * 11) * 0.35) * sc,
        colHex
      );
    }
  }

  function emitPeanuts(x, y, r, o) {
    if (!frame.active || !frame.activeVessel) return;
    o = o || {};
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.02) return;
    const n = Math.min(o.n || 16, 24);
    const seed = o.seed || 560;
    const spread = o.spread || 0.72;
    const swirl = o.swirl || 0;
    const toast = o.toast || 0;
    tmpColor.setHex(0xd49a62).lerp(new THREE.Color(0x9a5824), toast);
    const colHex = tmpColor.getHex();

    for (let i = 0; i < n; i++) {
      const ord = i / n;
      const sc = E.backOut(clamp((appear - ord * 0.65) / 0.35, 0, 1));
      if (sc <= 0.05) continue;
      const a = hash(seed + i * 3.1) * TAU + swirl;
      const d = Math.sqrt(hash(seed + i * 5.7)) * r * spread;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      pushSeed(
        pos.wx, pos.wy + 0.020, pos.wz,
        (hash(seed + i * 4) - 0.5) * 0.3,
        hash(seed + i * 8) * TAU + swirl,
        (hash(seed + i * 6) - 0.5) * 0.3,
        1.45 * sc, 1.32 * sc, 1.15 * sc,
        colHex
      );
    }
  }

  function emitFlecks(x, y, r, o) {
    if (!frame.active || !frame.activeVessel) return;
    o = o || {};
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.02) return;
    const n = Math.min(o.n || 24, 34);
    const seed = o.seed || 920;
    const spread = o.spread || 0.70;
    const swirl = o.swirl || 0;

    for (let i = 0; i < n; i++) {
      const ord = i / n;
      const sc = E.backOut(clamp((appear - ord * 0.68) / 0.32, 0, 1));
      if (sc <= 0.05) continue;
      const a = hash(seed + i * 2.5) * TAU + swirl;
      const d = Math.sqrt(hash(seed + i * 4.7)) * r * spread;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      emitIngredientPiece(
        'coriander',
        pos.wx, pos.wy + 0.022, pos.wz,
        (hash(seed + i * 9) - 0.5) * 0.42,
        hash(seed + i * 11) * TAU,
        (hash(seed + i * 13) - 0.5) * 0.42,
        (0.85 + hash(seed + i * 7) * 0.5) * sc,
        i
      );
    }
  }

  function emitCurryLeaves(x, y, r, o) {
    if (!frame.active || !frame.activeVessel) return;
    o = o || {};
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.02) return;
    const n = Math.min(o.n || 8, 14);
    const seed = o.seed || 680;
    const spread = o.spread || 0.68;
    const swirl = o.swirl || 0;

    for (let i = 0; i < n; i++) {
      const ord = i / n;
      const sc = E.backOut(clamp((appear - ord * 0.65) / 0.35, 0, 1));
      if (sc <= 0.05) continue;
      const a = hash(seed + i * 3.3) * TAU + swirl;
      const d = Math.sqrt(hash(seed + i * 6.7)) * r * spread;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      emitIngredientPiece(
        'curryLeaf',
        pos.wx, pos.wy + 0.028, pos.wz,
        (hash(seed + i * 4) - 0.5) * 0.38,
        hash(seed + i * 8) * TAU + swirl,
        (hash(seed + i * 6) - 0.5) * 0.38,
        (1.0 + hash(seed + i * 10) * 0.42) * sc,
        i
      );
    }
  }

  /** Add true 3D raised bubbles rising on top of the simmering food surface! */
  function onBubbles(x, y, r, t, o) {
    if (!frame.active || !frame.activeVessel) return;
    o = o || {};
    const v = frame.activeVessel;
    const n = Math.min(o.n || 18, 28);
    const seed = o.seed || 510;
    const radW = r * S * v.scale * 0.76;
    const col = o.color || '#FFF7E4';

    for (let i = 0; i < n; i++) {
      if (frame.bubbleCount >= MAX_PARTICLES) break;
      const life = ((t * (o.speed || 0.9) + hash(seed + i * 4.3)) % 1);
      const ang = hash(seed + i * 7.7) * TAU;
      const dist = Math.sqrt(hash(seed + i * 2.9)) * radW;
      const grow = Math.sin(life * Math.PI);
      const sc = (0.45 + hash(seed + i * 9.1) * 1.15) * grow;
      if (sc < 0.08) continue;

      dummy.position.set(
        v.x + Math.cos(ang) * dist,
        v.floorY + 0.03 + life * 0.05,
        v.z + Math.sin(ang) * dist
      );
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(sc, sc * 0.65, sc);
      dummy.updateMatrix();
      bubbleInst.setMatrixAt(frame.bubbleCount, dummy.matrix);
      tmpColor.set(col);
      bubbleInst.setColorAt(frame.bubbleCount, tmpColor);
      frame.bubbleCount++;
    }
  }

  /** Volumetric 3D rising steam sprites drifting up toward the studio camera. */
  function onSteamTop(x, y, r, t, o) {
    if (!frame.active) return;
    o = o || {};
    const p = mapPt(x, y);
    const n = Math.min(o.n || 8, 16);
    const alpha = o.alpha == null ? 0.24 : o.alpha;
    if (alpha <= 0.01) return;
    const speed = o.speed || 0.35;
    const seed = o.seed || 1200;
    const radW = r * S * p.sx;
    const baseY = frame.activeVessel ? frame.activeVessel.floorY + 0.25 : 0.65;

    for (let i = 0; i < n; i++) {
      if (frame.steamCount >= steamSprites.length) break;
      const sp = steamSprites[frame.steamCount++];
      const life = ((t * speed + hash(seed + i * 3.1)) % 1);
      const ang = hash(seed + i * 6.7) * TAU;
      const dist = Math.sqrt(hash(seed + i * 2.1)) * radW * 0.72;
      const driftX = Math.sin(t * 0.9 + i * 2.3) * 0.42 * life;
      const driftZ = -0.35 * life + Math.cos(t * 0.7 + i * 1.7) * 0.28 * life;

      sp.visible = true;
      sp.position.set(
        p.x + Math.cos(ang) * dist + driftX,
        baseY + life * 3.85,
        p.z + Math.sin(ang) * dist + driftZ
      );
      const sz = (1.15 + life * 2.45) * (0.75 + hash(seed + i * 8.3) * 0.5);
      sp.scale.set(sz, sz, 1);
      sp.material.opacity = Math.sin(life * Math.PI) * alpha * 0.78;
    }
  }

  function markIngredientCard() {
    frame.hasCard = true;
  }

  /* -------------------------------------------- render & composite --- */

  /** Render the 3D scene and composite it BEHIND the 2D HUD canvas (#stage). */
  function compositeUnder(stageCtx) {
    if (!frame.active || !initialized) return;

    const landingY = frame.activeVessel ? frame.activeVessel.floorY + 0.04 : 0.72;

    /* 1. Resolve deferred 3D pour streams snapped to exact kettle spout or katori lip! */
    for (let sIdx = 0; sIdx < frame.pendingStreams.length && frame.streamCount < streamPool.length; sIdx++) {
      const req = frame.pendingStreams[sIdx];
      const o = req.o;
      const idx = frame.streamCount++;
      const sm = streamPool[idx];
      const col = o.col || '#E8B838';
      const wPx = (o.w || 14) * req.taper;
      const r0 = clamp(wPx * S * 0.44, 0.024, 0.11);
      const r1 = r0 * 0.72;

      sm.material.color.set(col);
      const isOpaque = col.toUpperCase().startsWith('#FA') || col.toUpperCase().startsWith('#F8') || col.toUpperCase().startsWith('#F7') || col.toUpperCase().startsWith('#F5');
      sm.material.opacity = isOpaque ? 0.96 : 0.88;
      sm.material.roughness = isOpaque ? 0.18 : 0.08;

      const startPt = frame.activeSpoutPos
        ? frame.activeSpoutPos.clone()
        : frame.activeBowlLip
          ? frame.activeBowlLip.clone()
          : new THREE.Vector3(req.p0.x, 2.28, req.p0.z);

      updateStreamGeometry(
        sm,
        startPt,
        new THREE.Vector3(req.p1.x, landingY, req.p1.z),
        r0,
        r1,
        req.k,
        o.t != null ? o.t : frame.t,
        (o.wave || 1.2) * 0.008
      );
      sm.visible = true;

      if (req.k > 0.78 && idx < ripplePool.length) {
        const rp = ripplePool[idx];
        const tt = o.t != null ? o.t : frame.t;
        const phase = (tt * 2.8) % 1;
        rp.visible = true;
        rp.position.set(req.p1.x, landingY + 0.02, req.p1.z);
        const rs = 0.65 + phase * 2.2;
        rp.scale.set(rs, 1, rs);
        rp.material.color.set(col);
        rp.material.opacity = (1 - phase) * 0.50 * req.taper;
      }
    }

    /* 2. Resolve deferred 3D spice/ingredient rain snapped to exact 3D katori lip! */
    const solidKinds = new Set(['dicedOnion', 'mishri', 'cashew', 'peanut', 'mustard', 'dal', 'onion', 'poha', 'chilli', 'chilliRing', 'cumin']);
    let bowlSolidKind = null;
    for (const req of frame.pendingRains) {
      const o = req.o;
      const kind = o.kind || 'mustard';
      const n = o.n || 14;
      const spread = (o.spread || 85) * S;
      const speed = o.speed || 1.85;
      const seed = o.seed || 700;
      const endY = frame.activeVessel ? frame.activeVessel.floorY + 0.05 : 0.72;
      const origin = frame.activeBowlLip
        ? frame.activeBowlLip
        : frame.activePinchPos
          ? frame.activePinchPos
          : new THREE.Vector3(req.p0.x, 2.38, req.p0.z);

      if (frame.activeBowlObj && solidKinds.has(kind)) bowlSolidKind = kind;

      for (let i = 0; i < n; i++) {
        const u = ((req.t * speed + hash(seed + i * 3.7)) % 1);
        const sx = (hash(seed + i * 7.1) - 0.5) * spread * u;
        const sz = (hash(seed + i * 11.3) - 0.5) * spread * u;
        const px = lerp(origin.x, req.p1.x, u) + sx;
        const pz = lerp(origin.z, req.p1.z, u) + sz;
        const py = lerp(origin.y, endY, u * u);

        const fade = Math.sin(u * Math.PI) * req.k;
        if (fade < 0.05) continue;
        const sc = (0.78 + 0.42 * hash(seed + i * 5.3)) * clamp(fade * 1.35, 0.35, 1.15);
        emitIngredientPiece(
          kind,
          px, py, pz,
          req.t * 5 + i * 1.3,
          req.t * 4 + i * 2.1,
          req.t * 6 + i * 0.7,
          sc,
          i
        );
      }
    }

    /* 3. Populate real 3D heaped ingredients INSIDE the tilted steel katori! */
    if (frame.activeBowlObj && bowlSolidKind) {
      const { kat, seed } = frame.activeBowlObj;
      kat.userData.fill.visible = false; // hide flat 2D disc; show real 3D heap instead!
      for (let i = 0; i < 24; i++) {
        const a = hash(seed + 100 + i * 3.1) * TAU;
        const rad = Math.sqrt(hash(seed + 200 + i * 2.3)) * 0.34;
        const ly = 0.16 + (1 - rad / 0.36) * 0.16 + hash(seed + 300 + i) * 0.05;
        tmpVec.set(Math.cos(a) * rad, ly, Math.sin(a) * rad).applyMatrix4(kat.matrixWorld);
        emitIngredientPiece(
          bowlSolidKind,
          tmpVec.x, tmpVec.y, tmpVec.z,
          hash(seed + 400 + i) * TAU,
          hash(seed + 500 + i) * TAU,
          hash(seed + 600 + i) * TAU,
          0.78 + hash(seed + 700 + i) * 0.35,
          i
        );
      }
    }

    /* 4. Commit all instanced 3D ingredient buffers */
    const commit = (inst, count) => {
      inst.count = count;
      if (count > 0) {
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      }
    };
    commit(sphereInst, frame.sphereCount);
    commit(flatInst, frame.flatCount);
    commit(cubeInst, frame.cubeCount);
    commit(onionDiceInst, frame.onionDiceCount);
    commit(onionSliceInst, frame.onionSliceCount);
    commit(ringInst, frame.ringCount);
    commit(seedInst, frame.seedCount);
    commit(cashewInst, frame.cashewCount);
    commit(bubbleInst, frame.bubbleCount);

    /* Cinematic hero perspective camera with subtle organic breathing & serve tilt */
    const t = frame.t;
    const zoom = clamp(frame.camZoom || 1, 0.85, 1.35);
    const serve = frame.servingFactor;
    const swayX = Math.sin(t * 0.42) * 0.14;
    const swayZ = Math.cos(t * 0.33) * 0.08;

    /* Base camera: 21.5° hero tilt during active cooking, richer 24° angle on serve */
    const baseY = lerp(15.2, 14.3, serve) / zoom;
    const baseZ = lerp(6.0, 6.65, serve) / zoom;
    const targetY = lerp(0.45, 0.30, serve);
    const targetZ = -0.15;

    camera.position.set(swayX, baseY, baseZ + swayZ);
    camera.lookAt(0, targetY, targetZ);

    /* Enable optical Bokeh pass only during rack-focus intro card: during active cooking
       the dish plane sits at the focal distance (sub-pixel CoC), saving an entire 3rd scene pass. */
    if (bokehPass && bokehPass.uniforms) {
      bokehPass.enabled = Boolean(frame.hasCard);
      if (frame.hasCard) {
        const dist = camera.position.distanceTo(tmpVec.set(0, targetY, targetZ));
        bokehPass.uniforms.focus.value = dist;
        bokehPass.uniforms.aperture.value = 0.00078;
        bokehPass.uniforms.maxblur.value = 0.012;
      }
    }

    if (composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }

    /* Composite 3D WebGL frame BEHIND the already-drawn crisp 2D UI overlay!
       In 'high' quality the GL canvas is 2x: this draw is the SSAA resolve. */
    stageCtx.save();
    stageCtx.setTransform(1, 0, 0, 1, 0, 0);
    stageCtx.globalAlpha = 1;
    stageCtx.globalCompositeOperation = 'destination-over';
    stageCtx.imageSmoothingEnabled = true;
    stageCtx.imageSmoothingQuality = 'high';
    stageCtx.drawImage(glCanvas, 0, 0, stageCtx.canvas.width, stageCtx.canvas.height);
    stageCtx.restore();
  }

  /**
   * Release every GPU resource (geometries, materials, textures, render targets,
   * composer, WebGL context). Safe to call more than once; the next activate()
   * rebuilds from scratch. Use when tearing the studio page/component down.
   */
  function dispose() {
    if (!initialized) return;
    const textures = new Set();
    const collect = (m) => {
      for (const k in m) {
        const v = m[k];
        if (v && v.isTexture) textures.add(v);
      }
    };
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) { collect(m); m.dispose(); }
      if (o.isInstancedMesh) o.dispose();
    });
    for (const t of textures) {
      if (t.userData && t.userData.normal) textures.add(t.userData.normal);
      if (t.userData && t.userData.rough) textures.add(t.userData.rough);
    }
    for (const t of textures) t.dispose();
    for (const t of dishTextures.values()) t.dispose();
    dishTextures.clear();
    for (const v of sharedCache.values()) if (v && v.dispose) v.dispose();
    sharedCache.clear();
    if (envRT) envRT.dispose();
    if (composer) {
      for (const p of composer.passes) if (p.dispose) p.dispose();
      composer.dispose();
    }
    renderer.dispose();
    renderer.forceContextLoss();

    if (foodGeoShared) { foodGeoShared.dispose(); foodGeoShared = null; }
    for (const slot of foodPool) { slot.tex.dispose(); slot.mat.dispose(); }
    foodPool = [];
    texBank = null;
    counterMesh = towelMesh = hobGroup = kadhaiMesh = brassBowlMesh = null;
    clayBowlMesh = lidMesh = plateMesh = platedDishMesh = tableSpoonMesh = chutneyBowlMesh = null;
    composer = bokehPass = bloomPass = gtaoPass = gradePass = envRT = null;
    renderer = scene = camera = glCanvas = null;
    handPool = []; katoriPool = []; kettlePool = []; spoonPool = [];
    spatulaPool = []; whiskPool = []; lemonHandPool = []; streamPool = [];
    ripplePool = []; lemonWedgePool = []; steamSprites = [];
    sphereInst = flatInst = cubeInst = onionDiceInst = onionSliceInst = null;
    ringInst = seedInst = cashewInst = bubbleInst = null;
    initialized = false;
    frame.active = false;
  }

  /* Export clean API on E.K3D */
  E.K3D = {
    get active() { return frame.active; },
    beginFrame,
    activate,
    setCamera,
    clearCamMatrix,
    onWoodTop,
    onTableAccents,
    onBurnerTop,
    onKadhai,
    onBrassBowl,
    onClayBowl,
    onLidTop,
    onPlateTop,
    onPlatedDish,
    capturePanClip,
    onHandBowl,
    onHandKettle,
    onHandSpoon,
    onHandSpatula,
    onHandWhisk,
    onHandPinch,
    onHandLemon,
    onLemonWedge,
    onTableSpoon,
    onChutneyBowl,
    onTableGarnish,
    onPourStream,
    onSpiceRain,
    onLemonSpritz,
    onBubbles,
    onSteamTop,
    emitDicedOnions,
    emitChilliRings,
    emitCuminSeeds,
    emitMishri,
    emitSaffron,
    emitDryFruits,
    emitTulsi,
    emitGrains,
    emitChunks,
    emitCashews,
    emitPeanuts,
    emitFlecks,
    emitCurryLeaves,
    markIngredientCard,
    compositeUnder,
    dispose,
    /** Active quality profile ('high' | 'preview' | 'low'). */
    get quality() { return QUALITY.name; },
  };
})();

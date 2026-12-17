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

  /** Derive diffuse + photo-driven micro-normal + matte roughness maps from the DSLR rustic wood photo. */
  function buildPhotoWoodTextures(img) {
    const W = 1024, H = 1024;
    const diffC = makeCanvas(W, H);
    const d = diffC.getContext('2d', { willReadFrequently: true });
    d.drawImage(img, 0, 0, W, H);

    const src = d.getImageData(0, 0, W, H).data;
    const bumpC = makeCanvas(W, H);
    const bg = bumpC.getContext('2d');
    const bImg = bg.createImageData(W, H);
    const bd = bImg.data;

    const roughC = makeCanvas(W, H);
    const rg = roughC.getContext('2d');
    const rImg = rg.createImageData(W, H);
    const rd = rImg.data;

    for (let i = 0; i < src.length; i += 4) {
      const lum = src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114;
      /* Boost grain contrast slightly for tactile normal map */
      const h = Math.max(0, Math.min(255, Math.round((lum - 85) * 1.65 + 128)));
      bd[i] = bd[i + 1] = bd[i + 2] = h;
      bd[i + 3] = 255;
      /* Weathered matte rustic wood: rougher in dark pores (244), subtly satiny on raised grain (212) */
      const rv = Math.max(206, Math.min(248, Math.round(244 - (lum / 255) * 32)));
      rd[i] = rd[i + 1] = rd[i + 2] = rv;
      rd[i + 3] = 255;
    }
    bg.putImageData(bImg, 0, 0);
    rg.putImageData(rImg, 0, 0);

    const diff = finishTex(new THREE.CanvasTexture(diffC), { srgb: true });
    const rough = finishTex(new THREE.CanvasTexture(roughC));
    const normal = heightToNormal(bumpC, 0.85);
    diff.wrapS = diff.wrapT = THREE.ClampToEdgeWrapping;
    rough.wrapS = rough.wrapT = THREE.ClampToEdgeWrapping;
    normal.wrapS = normal.wrapT = THREE.ClampToEdgeWrapping;
    return { diff, rough, normal, isPhoto: true };
  }

  /** Artisanal wide-slab aged teak & walnut editorial kitchen table (uses DSLR photo when available). */
  function createWoodTextures() {
    const photoImg = window.E && window.E.IMG && window.E.IMG.table_wood_bg;
    if (photoImg && photoImg.complete && photoImg.naturalWidth > 0) {
      return buildPhotoWoodTextures(photoImg);
    }
    const W = 1024, H = 1024;
    const { c: diffC, g: d } = makeHiCanvas(W, H, 4096);
    const { c: bumpC, g: b } = makeHiCanvas(W, H, 4096);
    const { c: roughC, g: r } = makeHiCanvas(W, H, 4096);

    /* 4 wide handcrafted farmhouse boards (no harsh vertical butt-joints, no tiling) */
    const planks = 4;
    const ph = H / planks;

    d.fillStyle = '#5B3E28';
    d.fillRect(0, 0, W, H);
    b.fillStyle = '#848484';
    b.fillRect(0, 0, W, H);
    r.fillStyle = '#B8B8B8';
    r.fillRect(0, 0, W, H);

    const boardPalettes = [
      ['#6E4C32', '#64442C', '#563923'],
      ['#63432B', '#5A3C25', '#4E331F'],
      ['#735035', '#68472E', '#593B25'],
      ['#5E3F28', '#563923', '#4B301D'],
    ];

    for (let i = 0; i < planks; i++) {
      const y0 = i * ph;
      const pal = boardPalettes[i % boardPalettes.length];

      /* Smooth board base with subtle organic longitudinal tonal shift */
      const vg = d.createLinearGradient(0, y0, 0, y0 + ph);
      vg.addColorStop(0, pal[0]);
      vg.addColorStop(0.48, pal[1]);
      vg.addColorStop(1, pal[2]);
      d.fillStyle = vg;
      d.fillRect(0, y0, W, ph);

      /* Broad natural sapwood / heartwood warmth variation along board length */
      const hg = d.createLinearGradient(0, y0, W, y0);
      const shift = hash(i * 37 + 11);
      hg.addColorStop(0, shift > 0.5 ? 'rgba(155,112,72,0.12)' : 'rgba(32,18,8,0.12)');
      hg.addColorStop(0.42, 'rgba(130,90,54,0.06)');
      hg.addColorStop(0.75, shift > 0.5 ? 'rgba(36,20,9,0.14)' : 'rgba(150,108,68,0.10)');
      hg.addColorStop(1, 'rgba(40,22,10,0.08)');
      d.fillStyle = hg;
      d.fillRect(0, y0, W, ph);

      /* Optional organic wood knot center so grain warps naturally around it */
      const hasKnot = hash(i * 131 + 7) > 0.42;
      const kx = 160 + hash(i * 71 + 3) * (W - 320);
      const ky = y0 + ph * (0.28 + hash(i * 83 + 5) * 0.44);
      const kr = 14 + hash(i * 61 + 2) * 14;

      /* Flowing organic cathedral wood grain fibers (clipped to this board) */
      d.save(); b.save(); r.save();
      d.beginPath(); d.rect(0, y0, W, ph); d.clip();
      b.beginPath(); b.rect(0, y0, W, ph); b.clip();
      r.beginPath(); r.rect(0, y0, W, ph); r.clip();

      const catCenter = y0 + ph * (0.25 + hash(i * 59 + 1) * 0.50);
      for (let f = 0; f < 92; f++) {
        const frac = f / 92;
        const fy = y0 + frac * ph + (hash(i * 97 + f * 3.1) - 0.5) * 6;
        const dark = hash(i * 41 + f * 7.3) > 0.40;
        const amp1 = 3 + hash(i * 19 + f * 5.7) * 9;
        const amp2 = 1.5 + hash(i * 23 + f * 4.1) * 4;
        const freq1 = 0.0022 + hash(i * 11 + f) * 0.0038;
        const freq2 = 0.0075 + hash(i * 13 + f) * 0.005;
        const ph1 = hash(i * 29 + f * 2.3) * TAU;
        const ph2 = hash(i * 31 + f * 1.9) * TAU;
        const lw = 0.8 + hash(i * 53 + f) * 2.8;

        const alphaD = dark
          ? (0.06 + hash(f * 13 + i) * 0.14)
          : (0.05 + hash(f * 17 + i) * 0.09);
        d.strokeStyle = dark
          ? `rgba(34,19,9,${alphaD.toFixed(3)})`
          : `rgba(176,130,86,${alphaD.toFixed(3)})`;
        b.strokeStyle = dark ? 'rgba(66,66,66,0.28)' : 'rgba(176,176,176,0.18)';
        r.strokeStyle = dark ? 'rgba(218,218,218,0.22)' : 'rgba(148,148,148,0.18)';
        d.lineWidth = lw;
        b.lineWidth = lw * 0.9;
        r.lineWidth = lw;

        d.beginPath(); b.beginPath(); r.beginPath();
        for (let x = 0; x <= W; x += 20) {
          let yy = fy
            + Math.sin(x * freq1 + ph1) * amp1
            + Math.sin(x * freq2 + ph2) * amp2;
          /* Gentle cathedral arch deflection */
          const catDist = (yy - catCenter) / ph;
          yy += Math.sin(x * 0.003 + i * 1.7) * (1 - Math.min(1, Math.abs(catDist))) * 8;
          /* Organic grain deflection around knot */
          if (hasKnot) {
            const dxk = (x - kx) / (kr * 3.8);
            const dyk = (yy - ky) / (kr * 1.15);
            const d2 = dxk * dxk + dyk * dyk;
            if (d2 < 3.6) {
              const push = Math.exp(-d2 * 1.15) * kr * 0.85;
              yy += (yy >= ky ? 1 : -1) * push;
            }
          }
          if (x === 0) {
            d.moveTo(x, yy); b.moveTo(x, yy); r.moveTo(x, yy);
          } else {
            d.lineTo(x, yy); b.lineTo(x, yy); r.lineTo(x, yy);
          }
        }
        d.stroke(); b.stroke(); r.stroke();
      }

      /* Subtle organic wood knot with soft concentric ring halo */
      if (hasKnot) {
        const kg = d.createRadialGradient(kx, ky, 1, kx, ky, kr * 2.2);
        kg.addColorStop(0, 'rgba(34,18,8,0.34)');
        kg.addColorStop(0.45, 'rgba(48,27,13,0.16)');
        kg.addColorStop(1, 'rgba(48,27,13,0)');
        d.fillStyle = kg;
        d.beginPath();
        d.ellipse(kx, ky, kr * 2.6, kr * 0.65, 0.04, 0, TAU);
        d.fill();
      }

      d.restore(); b.restore(); r.restore();

      /* Delicate hand-planed hairline board seam (soft shadow + warm chamfer highlight) */
      if (i > 0) {
        d.fillStyle = 'rgba(26,14,6,0.38)';
        d.fillRect(0, y0 - 0.8, W, 1.8);
        d.fillStyle = 'rgba(195,152,108,0.10)';
        d.fillRect(0, y0 + 1.0, W, 1.4);

        b.fillStyle = '#383838';
        b.fillRect(0, y0 - 0.8, W, 2.0);
        b.fillStyle = '#A8A8A8';
        b.fillRect(0, y0 + 1.2, W, 1.4);

        r.fillStyle = '#E0E0E0';
        r.fillRect(0, y0 - 0.8, W, 2.2);
      }
    }

    /* Fine hand-rubbed teak open-pore streaks & patina flecks (batched into 2 paths) */
    for (const isDark of [true, false]) {
      d.strokeStyle = isDark ? 'rgba(28,15,6,0.09)' : 'rgba(198,154,108,0.05)';
      b.strokeStyle = isDark ? 'rgba(68,68,68,0.28)' : 'rgba(174,174,174,0.12)';
      d.lineWidth = b.lineWidth = 0.6;
      d.beginPath();
      b.beginPath();
      for (let i = 0; i < 6500; i++) {
        if ((hash(i * 5.3) > 0.36) !== isDark) continue;
        const px = hash(i * 1.31 + 7) * W;
        const py = hash(i * 2.17 + 3) * H;
        const len = 8 + hash(i * 3.7) * 28;
        const dy = (hash(i * 9.1) - 0.5) * 1.1;
        d.moveTo(px, py);
        d.lineTo(px + len, py + dy);
        b.moveTo(px, py);
        b.lineTo(px + len, py + dy);
      }
      d.stroke();
      b.stroke();
    }

    /* Soft matte tonal clouding across the slab (natural aged wood oil patina) */
    for (let k = 0; k < 14; k++) {
      const cx = hash(k * 41.3 + 5) * W;
      const cy = hash(k * 29.7 + 9) * H;
      const rad = 160 + hash(k * 17.1) * 240;
      const warm = k % 2 === 0;
      const pg = d.createRadialGradient(cx, cy, 10, cx, cy, rad);
      pg.addColorStop(0, warm ? 'rgba(156,112,70,0.06)' : 'rgba(30,16,7,0.07)');
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = pg;
      d.beginPath();
      d.arc(cx, cy, rad, 0, TAU);
      d.fill();
    }

    const rep = [1.0, 1.0];
    const diff = finishTex(new THREE.CanvasTexture(diffC), { srgb: true, repeat: rep });
    const rough = finishTex(new THREE.CanvasTexture(roughC), { repeat: rep });
    const normal = heightToNormal(bumpC, 1.6, rep);

    return { diff, rough, normal };
  }

  /** Configure a preloaded CC0 scanned PBR pack (diff + nor_gl + rough) with anisotropic tiling. */
  function getPbrPack(name, repeat) {
    const raw = window.__PBR_MAPS && window.__PBR_MAPS[name];
    if (!raw || !raw.diff || !raw.normal || !raw.rough) return null;
    const diff = finishTex(raw.diff.clone(), { srgb: true, repeat });
    const normal = finishTex(raw.normal.clone(), { repeat });
    const rough = finishTex(raw.rough.clone(), { repeat });
    diff.needsUpdate = true;
    normal.needsUpdate = true;
    rough.needsUpdate = true;
    return { diff, normal, rough, isScanned: true };
  }

  /**
   * Subtle, deterministic hand-thrown artisan warp for LatheGeometry vessels.
   * Uses integer angular harmonics (2, 3, 5 * theta) so the theta = +/-PI seam
   * stays 100% watertight, weighted by height so the base sits flat on the table.
   */
  function addOrganicWarp(geo, ampR, ampY, seed) {
    const pos = geo.attributes.position;
    const s1 = seed || 1.0;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r < 0.02) continue;
      const w = clamp((y - 0.06) / 0.36, 0, 1);
      if (w <= 0) continue;
      const th = Math.atan2(z, x);
      const hR = Math.sin(2 * th + s1 * 1.7) * 0.50
               + Math.cos(3 * th - s1 * 2.3) * 0.32
               + Math.sin(5 * th + s1 * 0.9) * 0.18;
      const hY = Math.cos(2 * th - s1 * 1.1) * 0.55
               + Math.sin(3 * th + s1 * 2.9) * 0.45;
      const scaleR = 1 + (hR * ampR * w) / r;
      x *= scaleR;
      z *= scaleR;
      y += hY * ampY * w;
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  /** Seasoned cast-iron micro-pitted normal + roughness maps (uses CC0 scan when available). */
  function createCastIronTexture() {
    const scanned = getPbrPack('cast_iron', [3, 2]);
    if (scanned) {
      return { userData: { normal: scanned.normal, rough: scanned.rough, diff: scanned.diff, isScanned: true } };
    }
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

  /** Hammered Indian brass dimple normal + roughness maps (blends CC0 metal roughness when available). */
  function createHammeredBrassTexture() {
    const scanned = getPbrPack('brass', [2.5, 1.5]);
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
    const rough = scanned ? scanned.rough : finishTex(new THREE.CanvasTexture(rc), { repeat: [3, 1.5] });
    return { userData: { normal, rough, scannedNormal: scanned ? scanned.normal : normal, isScanned: Boolean(scanned) } };
  }

  /** Wheel-thrown porous terracotta clay diffuse + normal + roughness textures (CC0 scan preferred). */
  function createTerracottaTextures() {
    const scanned = getPbrPack('terracotta', [3, 1.5]);
    if (scanned) return scanned;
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

  /** Artisanal warm speckled stoneware ceramic texture bundle (CC0 stoneware normal/roughness + speckles). */
  function createCeramicTexture() {
    const scanned = getPbrPack('ceramic', [2.5, 2.5]);
    const W = 512, H = 512;
    const { c, g } = makeHiCanvas(W, H, 2048);
    g.fillStyle = '#F4EFE6';
    g.fillRect(0, 0, W, H);
    /* Subtle hand-glazed concentric warmth batched into 2 fills */
    for (const warm of [true, false]) {
      g.fillStyle = warm ? 'rgba(130,104,78,0.12)' : 'rgba(92,70,50,0.17)';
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
    const diff = finishTex(new THREE.CanvasTexture(c), { srgb: true, repeat: [1, 1] });
    return {
      diff,
      normal: scanned ? scanned.normal : null,
      rough: scanned ? scanned.rough : null,
      isScanned: Boolean(scanned),
    };
  }

  /** Natural slub-woven weathered olive-sage linen kitchen napkin texture (CC0 rough_linen scan preferred). */
  function createLinenTextures() {
    const scanned = getPbrPack('linen', [3.2, 3.8]);
    if (scanned && scanned.diff.image) {
      /* Preserve authentic scanned flax slub luminance while re-dyeing cleanly to hero olive-sage (#425039) */
      const img = scanned.diff.image;
      const W = 512, H = 512;
      const c = makeCanvas(W, H);
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, W, H);
      const id = g.getImageData(0, 0, W, H);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
        /* Contrast-stretched flax thread variation centered around deep hero olive-sage */
        const k = clamp(0.68 + (lum - 0.62) * 2.1, 0.35, 1.32);
        d[i]     = Math.min(255, Math.round(44 * k));
        d[i + 1] = Math.min(255, Math.round(56 * k));
        d[i + 2] = Math.min(255, Math.round(38 * k));
      }
      g.putImageData(id, 0, 0);
      const diff = finishTex(new THREE.CanvasTexture(c), { srgb: true, repeat: [5.5, 6.5] });
      scanned.normal.repeat.set(5.5, 6.5);
      scanned.rough.repeat.set(5.5, 6.5);
      return { diff, normal: scanned.normal, rough: scanned.rough, isScanned: true };
    }
    const W = 256, H = 256;
    const { c: diffC, g: d } = makeHiCanvas(W, H, 1024);
    const { c: bumpC, g: b } = makeHiCanvas(W, H, 1024);
    d.fillStyle = '#3F4B38';
    d.fillRect(0, 0, W, H);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);

    /* Organic weathered flax warp & weft slub threads */
    for (let x = 0; x < W; x += 3) {
      const slub = hash(x * 7.3 + 2);
      const bright = slub > 0.50;
      d.fillStyle = bright
        ? `rgba(148,158,136,${0.05 + (slub - 0.5) * 0.14})`
        : `rgba(22,28,19,${0.06 + slub * 0.13})`;
      d.fillRect(x, 0, 1.4 + (slub > 0.82 ? 0.8 : 0), H);
      b.fillStyle = bright ? '#9E9E9E' : '#6A6A6A';
      b.fillRect(x, 0, 1.5, H);
    }
    for (let y = 0; y < H; y += 3) {
      const slub = hash(y * 11.7 + 9);
      const bright = slub > 0.52;
      d.fillStyle = bright
        ? `rgba(150,160,138,${0.04 + (slub - 0.5) * 0.13})`
        : `rgba(20,26,18,${0.07 + slub * 0.13})`;
      d.fillRect(0, y, W, 1.4 + (slub > 0.84 ? 0.8 : 0));
      b.fillStyle = bright ? '#A4A4A4' : '#646464';
      b.fillRect(0, y, W, 1.5);
    }
    const diff = finishTex(new THREE.CanvasTexture(diffC), { srgb: true, repeat: [3.5, 4.5] });
    const normal = heightToNormal(bumpC, 0.55, [3.5, 4.5]);
    return { diff, normal };
  }

  /**
   * 4 distinct photographic wispy curl-noise steam plume textures (deterministic domain-warped fBM):
   * delicate curling vapor ribbons with soft feathered edges (zero milky circular fog blobs).
   */
  function createWispySteamTextures() {
    const W = 256, H = 256;
    const hash2 = (ix, iy, s) => {
      const n = Math.sin(ix * 127.1 + iy * 311.7 + s * 74.7) * 43758.5453123;
      return n - Math.floor(n);
    };
    const vnoise = (x, y, s) => {
      const ix = Math.floor(x), iy = Math.floor(y);
      const fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy, s), b = hash2(ix + 1, iy, s);
      const c = hash2(ix, iy + 1, s), d = hash2(ix + 1, iy + 1, s);
      return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
    };
    const fbm = (x, y, s) =>
      0.55 * vnoise(x, y, s) +
      0.30 * vnoise(x * 2.07 + 5.2, y * 2.07 - 3.1, s + 11) +
      0.15 * vnoise(x * 4.19 - 2.4, y * 4.19 + 7.3, s + 23);

    const out = [];
    for (let vIdx = 0; vIdx < 4; vIdx++) {
      const seed = 17.3 + vIdx * 31.7;
      const c = makeCanvas(W, H), g = c.getContext('2d');
      const img = g.createImageData(W, H);
      const dst = img.data;
      for (let py = 0; py < H; py++) {
        const ny = (py / (H - 1)) * 2 - 1; // -1 (top) .. +1 (bottom)
        /* Vertical plume envelope: gentle rise from bottom, feathery wisps dissipating at top */
        const vEnv = Math.pow(clamp(1 - ny * ny, 0, 1), 1.35);
        for (let px = 0; px < W; px++) {
          const nx = (px / (W - 1)) * 2 - 1;
          /* Slight sinuous S-curve spine per plume variation */
          const spineX = Math.sin(ny * 2.4 + vIdx * 1.65) * 0.22;
          const dx = (nx - spineX) * (1.28 - ny * 0.22);
          const r2 = dx * dx + ny * ny * 0.85;
          if (r2 >= 1.0) continue;
          const radEnv = Math.pow(1 - r2, 1.85) * vEnv;

          /* Curl-like domain-warped vertical filament field */
          const sx = (nx + 1) * 2.4;
          const sy = (ny + 1) * 1.6;
          const wx = (fbm(sx, sy, seed) - 0.5) * 1.45;
          const wy = (fbm(sx + 4.3, sy - 2.9, seed + 5) - 0.5) * 1.15;
          const f = fbm(sx * 1.55 + wx, sy * 1.10 + wy, seed + 19);
          /* Ridged wispy vapor tendrils rather than uniform solid cloud */
          const tendril = 1.0 - Math.abs(f * 2.0 - 1.0);
          const wisp = Math.pow(clamp(tendril * 1.12 - 0.14, 0, 1), 1.45);
          const alpha = clamp(wisp * radEnv * 0.88, 0, 1);

          const o = (py * W + px) * 4;
          dst[o] = 255;
          dst[o + 1] = 252;
          dst[o + 2] = 246;
          dst[o + 3] = Math.round(alpha * 255);
        }
      }
      g.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      out.push(tex);
    }
    return out;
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
    const cerDiff = ceramicTex && ceramicTex.diff ? ceramicTex.diff : ceramicTex;
    const cerNorm = ceramicTex && ceramicTex.normal ? ceramicTex.normal : null;
    const cerRough = ceramicTex && ceramicTex.rough ? ceramicTex.rough : null;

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
    const bodyGeo = addOrganicWarp(new THREE.LatheGeometry(smoothProfile(pts, 180), 128), 0.004, 0.003, 2.7);
    /* Satin-matte artisanal white ceramic cookware (soft glaze, zero harsh mirror glare) */
    const bodyMat = new THREE.MeshPhysicalMaterial({
      map: cerDiff,
      normalMap: cerNorm,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: cerRough,
      color: 0xf4f0e8,
      metalness: 0.0,
      roughness: cerRough ? 0.62 : 0.56,
      clearcoat: 0.20,
      clearcoatRoughness: 0.36,
      specularIntensity: 0.26,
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
      normalMap: cerNorm,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: cerRough,
      metalness: 0.0,
      roughness: 0.84,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = 0.448;
    rim.castShadow = true;
    g.add(rim);

    /* Twin molded white ceramic side loop handles */
    const handleMat = new THREE.MeshPhysicalMaterial({
      map: cerDiff,
      normalMap: cerNorm,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: cerRough,
      color: 0xeee9df,
      metalness: 0.0,
      roughness: cerRough ? 0.64 : 0.58,
      clearcoat: 0.14,
      clearcoatRoughness: 0.42,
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
    const bodyGeo = addOrganicWarp(new THREE.LatheGeometry(smoothProfile(pts, 180), 128), 0.005, 0.004, 3.1);
    /* Warm antique matte-satin brass: rich HDRI reflections without harsh mirror hotspots */
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: 0xb99046,
      metalness: 0.72,
      roughness: 0.54,
      roughnessMap: hammerBump.userData.rough,
      normalMap: hammerBump.userData.normal,
      normalScale: new THREE.Vector2(0.85, 0.85),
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
    const bodyGeo = addOrganicWarp(new THREE.LatheGeometry(smoothProfile(pts, 180), 128), 0.007, 0.005, 1.3);
    /* Subtle kiln-fired vertical tonal variation (toasted interior/base, warm terracotta wall, weathered lip) */
    const bPos = bodyGeo.attributes.position;
    const bCol = new Float32Array(bPos.count * 3);
    for (let i = 0; i < bPos.count; i++) {
      const bx = bPos.getX(i), by = bPos.getY(i), bz = bPos.getZ(i);
      const br = Math.hypot(bx, bz);
      const hT = clamp(by / 0.54, 0, 1);
      const rimBand = Math.exp(-Math.pow((by - 0.52) / 0.06, 2));
      const innerShadow = br < 0.88 && by < 0.42 ? 0.84 : 1.0;
      const shade = lerp(0.82, 1.04, hT) * innerShadow * (1.0 - rimBand * 0.08);
      bCol[i * 3] = shade;
      bCol[i * 3 + 1] = shade * lerp(0.95, 1.0, hT);
      bCol[i * 3 + 2] = shade * lerp(0.92, 0.98, hT);
    }
    bodyGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));

    /* Unglazed terracotta: fully dielectric, matte porous clay with scanned PBR relief */
    const clayMat = new THREE.MeshPhysicalMaterial({
      color: clayTex.isScanned ? new THREE.Color(0xc45830) : new THREE.Color(0xffffff),
      vertexColors: true,
      map: clayTex.diff,
      normalMap: clayTex.normal,
      normalScale: new THREE.Vector2(clayTex.isScanned ? 1.25 : 0.8, clayTex.isScanned ? 1.25 : 0.8),
      roughnessMap: clayTex.rough || null,
      roughness: clayTex.isScanned ? 0.96 : 0.88,
      metalness: 0.0,
      sheen: 0.16,
      sheenRoughness: 0.88,
      sheenColor: new THREE.Color(0xd98b66),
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
      map: clayTex.isScanned ? clayTex.diff : null,
      normalMap: clayTex.normal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: clayTex.rough || null,
      roughness: 0.90,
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
      color: clayTex.isScanned ? 0xc86b45 : 0xb45d3e,
      map: clayTex.diff,
      normalMap: clayTex.normal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: clayTex.rough || null,
      roughness: 0.88,
      metalness: 0.02,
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
    const cerDiff = ceramicTex && ceramicTex.diff ? ceramicTex.diff : ceramicTex;
    const cerNorm = ceramicTex && ceramicTex.normal ? ceramicTex.normal : null;
    const cerRough = ceramicTex && ceramicTex.rough ? ceramicTex.rough : null;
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
    const plateGeo = addOrganicWarp(new THREE.LatheGeometry(smoothProfile(pts, 160), 160), 0.004, 0.003, 4.1);
    /* Matte satin stoneware glaze (kept matte per the series look) */
    const plateMat = new THREE.MeshPhysicalMaterial({
      map: cerDiff,
      normalMap: cerNorm,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: cerRough,
      color: 0xe0d6c6,
      roughness: cerRough ? 0.58 : 0.52,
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
      metalness: 0.62,
      roughness: 0.64,
      roughnessMap: ironBump.userData.rough || null,
      normalMap: ironBump.userData.normal,
      normalScale: new THREE.Vector2(0.65, 0.65),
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

  /** Softly draped, multi-layered crumpled slub-linen kitchen napkin resting on the wood table. */
  function buildLinenTowel(linenTex) {
    const group = new THREE.Group();
    const mat = new THREE.MeshPhysicalMaterial({
      map: linenTex.diff,
      normalMap: linenTex.normal,
      normalScale: new THREE.Vector2(linenTex.isScanned ? 1.45 : 0.85, linenTex.isScanned ? 1.45 : 0.85),
      roughnessMap: linenTex.rough || null,
      roughness: 0.97,
      metalness: 0.0,
      vertexColors: true,
      sheen: 0.34,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color(0x4b5c43),
    });

    function makeFoldLayer(w, h, d, seed, ridgeAmp) {
      const geo = new THREE.BoxGeometry(w, h, d, 56, 2, 68);
      const pos = geo.attributes.position;
      const cols = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const nx = x / (w * 0.5);
        const nz = z / (d * 0.5);
        /* Soft pillowed rounded-cloth edge drop + pinched corner taper */
        const edge = Math.max(Math.abs(nx), Math.abs(nz));
        const corner = Math.hypot(nx, nz);
        const edgeDrop = edge > 0.80 ? Math.pow((edge - 0.80) / 0.20, 2) * h * 0.74 : 0;
        /* Asymmetric diagonal drapery ridges + pinched textile creases (matches hero napkin folds) */
        const diag1 = x * 1.85 + z * 1.55 + seed;
        const diag2 = x * 3.15 - z * 2.10 + seed * 1.7;
        const ridge1 = Math.pow(0.5 + 0.5 * Math.sin(diag1), 1.35) * ridgeAmp * 1.45 - ridgeAmp * 0.55;
        const ridge2 = Math.cos(diag2) * ridgeAmp * 0.45;
        const pinch = Math.exp(-Math.pow(nx * 1.4 - nz * 0.8 + 0.2, 2) * 2.2) * Math.sin(x * 5.2 + z * 3.8 + seed) * ridgeAmp * 0.35;
        /* Organic wavy cloth silhouette (eliminates stiff rectangular border) */
        x += Math.sin(z * 1.7 + seed) * 0.085 + Math.cos(z * 3.1 - seed) * 0.032;
        z += Math.cos(x * 1.9 + seed) * 0.070 + Math.sin(x * 3.3 + seed) * 0.025;
        if (corner > 1.05) {
          const pull = (corner - 1.05) * 0.14;
          x *= 1 - pull;
          z *= 1 - pull;
        }
        const totalLift = ridge1 + ridge2 + pinch;
        if (y > 0) {
          y = y + totalLift - edgeDrop;
        } else {
          y = y + Math.max(0, totalLift * 0.22);
        }
        pos.setXYZ(i, x, y, z);
        /* Valley self-shadowing vertex tint for deep linen folds */
        const valley = clamp(0.76 + (totalLift / (ridgeAmp * 1.35 + 0.001)) * 0.28, 0.58, 1.06);
        const edgeAO = edge > 0.85 ? lerp(1.0, 0.78, (edge - 0.85) / 0.15) : 1.0;
        const cVal = valley * edgeAO;
        cols[i * 3] = cVal;
        cols[i * 3 + 1] = cVal;
        cols[i * 3 + 2] = cVal;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    }

    /* Lower folded cloth layer */
    const bottomFold = makeFoldLayer(2.55, 0.065, 3.30, 0.4, 0.052);
    bottomFold.position.set(0, 0.032, 0);
    group.add(bottomFold);

    /* Upper offset draped fold layer for authentic layered editorial napkin look */
    const topFold = makeFoldLayer(2.15, 0.065, 2.95, 2.2, 0.082);
    topFold.position.set(-0.20, 0.10, 0.16);
    topFold.rotation.y = 0.14;
    group.add(topFold);

    addContactShadow(group, 1.55, 0.36);
    return group;
  }

  /**
   * Sculpted 3D natural right hand + seamless wrist/forearm + rolled linen cuff.
   * Local coords when entering from right (yaw = -Math.PI):
   *   +X : wrist -> knuckles (toward vessel)
   *   +Y : dorsal back-of-hand (facing up)
  /**
   * Procedural realistic human skin textures (diffuse + normal + roughness)
   * with authentic warm Indian kitchen skin tone, subtle dermal pore grain,
   * capillary/melanin mottling, and fine transverse joint creases.
   */
  function createSkinTextures() {
    const W = 512, H = 512;
    const { c: diffC, g: d } = makeHiCanvas(W, H, 1024);
    const { c: bumpC, g: b } = makeHiCanvas(W, H, 1024);
    const { c: roughC, g: r } = makeHiCanvas(W, H, 1024);

    /* Base neutral-warm dermal tone (modulated further by anatomical vertex colors) */
    d.fillStyle = '#CF956C';
    d.fillRect(0, 0, W, H);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);
    r.fillStyle = '#A8A8A8';
    r.fillRect(0, 0, W, H);

    /* Soft large-scale organic subcutaneous melanin & capillary mottling */
    for (let i = 0; i < 95; i++) {
      const x = hash(i * 5.7 + 11) * W;
      const y = hash(i * 8.3 + 29) * H;
      const rad = 22 + hash(i * 3.1 + 7) * 58;
      const warm = i % 3 === 0;
      const cool = i % 3 === 1;
      const col = warm ? 'rgba(196,104,76,0.065)' : cool ? 'rgba(138,94,68,0.055)' : 'rgba(232,182,142,0.060)';
      const rg = d.createRadialGradient(x, y, 0, x, y, rad);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = rg;
      d.beginPath();
      d.arc(x, y, rad, 0, TAU);
      d.fill();
    }

    /* Fine skin micro-creases & dermal Langer lines along V (transverse across joints/wrist) */
    d.lineCap = 'round';
    b.lineCap = 'round';
    for (let i = 0; i < 64; i++) {
      const x0 = hash(i * 4.3 + 3) * W;
      const y0 = hash(i * 7.9 + 19) * H;
      const span = 28 + hash(i * 2.7 + 5) * 68;
      d.strokeStyle = 'rgba(122,68,46,0.08)';
      d.lineWidth = 0.9 + hash(i * 6.1) * 1.1;
      d.beginPath();
      d.moveTo(x0, y0);
      d.quadraticCurveTo(x0 + (hash(i * 9.1) - 0.5) * 10, y0 + span * 0.5, x0 + (hash(i * 3.3) - 0.5) * 8, y0 + span);
      d.stroke();

      b.strokeStyle = 'rgba(104,104,104,0.34)';
      b.lineWidth = 1.4;
      b.beginPath();
      b.moveTo(x0, y0);
      b.quadraticCurveTo(x0 + (hash(i * 9.1) - 0.5) * 10, y0 + span * 0.5, x0 + (hash(i * 3.3) - 0.5) * 8, y0 + span);
      b.stroke();
    }

    /* Subtle natural skin pore & micro-grain relief (batched into light/dark passes) */
    for (const dark of [true, false]) {
      d.fillStyle = dark ? 'rgba(116,66,44,0.085)' : 'rgba(242,202,168,0.065)';
      b.fillStyle = dark ? 'rgba(98,98,98,0.28)' : 'rgba(154,154,154,0.22)';
      r.fillStyle = dark ? 'rgba(196,196,196,0.22)' : 'rgba(148,148,148,0.18)';
      d.beginPath();
      b.beginPath();
      r.beginPath();
      for (let i = 0; i < 2800; i++) {
        if ((i % 2 === 0) !== dark) continue;
        const x = hash(i * 2.13 + 7) * W;
        const y = hash(i * 3.71 + 17) * H;
        const rad = 0.55 + hash(i * 6.41) * 1.15;
        d.moveTo(x + rad, y); d.arc(x, y, rad, 0, TAU);
        b.moveTo(x + rad, y); b.arc(x, y, rad, 0, TAU);
        r.moveTo(x + rad, y); r.arc(x, y, rad, 0, TAU);
      }
      d.fill();
      b.fill();
      r.fill();
    }

    const diff = finishTex(new THREE.CanvasTexture(diffC), { srgb: true, repeat: [2, 2] });
    const normal = heightToNormal(bumpC, 0.38, [2, 2]);
    const rough = finishTex(new THREE.CanvasTexture(roughC), { repeat: [2, 2] });
    return { diff, normal, rough };
  }

  /** Realistic translucent fingernail texture (cuticle rim, pale lunula, soft pink plate, natural free edge). */
  function createNailTexture() {
    const W = 128, H = 128;
    const c = makeCanvas(W, H), g = c.getContext('2d');
    /* u (left->right) runs cuticle -> tip along finger +X */
    const grad = g.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0.00, '#BA8064'); // subtle cuticle shadow rim
    grad.addColorStop(0.10, '#DFB39E'); // pale lunula transition
    grad.addColorStop(0.24, '#D69B82'); // warm natural pink nail plate
    grad.addColorStop(0.76, '#D0947B'); // distal nail bed
    grad.addColorStop(0.86, '#DEC8B6'); // subtle natural ivory free edge
    grad.addColorStop(1.00, '#E3D1C0');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    /* Soft half-moon lunula near the cuticle */
    const lun = g.createRadialGradient(W * 0.08, H * 0.5, 2, W * 0.10, H * 0.5, H * 0.34);
    lun.addColorStop(0, 'rgba(248,232,220,0.52)');
    lun.addColorStop(0.7, 'rgba(244,224,210,0.22)');
    lun.addColorStop(1, 'rgba(244,224,210,0)');
    g.fillStyle = lun;
    g.fillRect(0, 0, W * 0.45, H);

    /* Very faint longitudinal nail striations */
    g.strokeStyle = 'rgba(255,244,236,0.10)';
    g.lineWidth = 1;
    for (let y = 10; y < H - 10; y += 6) {
      g.beginPath();
      g.moveTo(W * 0.14, y);
      g.lineTo(W * 0.92, y);
      g.stroke();
    }

    return finishTex(new THREE.CanvasTexture(c), { srgb: true });
  }

  /**
   * Sculpted realistic anatomical RIGHT hand with natural dermal texture,
   * vertex-shaded knuckles/tendons/palmar warmth, curved nails & rolled linen cuff.
   * Local right-hand coordinate convention (verified by F x D = +Z ulnar):
   *   +X : forearm -> wrist -> palm -> fingertips
   *   +Y : dorsal (back of hand)
   *   -Y : palmar (palm & fleshy fingerpads)
   *   -Z : RADIAL / THUMB & INDEX side (lower / chest side when reaching left)
   *   +Z : ULNAR / PINKY side (upper / far side when reaching left)
   */
  function buildHand3D(linenTex) {
    const g = new THREE.Group();

    /* Build skin texture bundle once and register each texture individually for clean disposal */
    if (!sharedCache.has('tex:skinDiff')) {
      const st = createSkinTextures();
      sharedCache.set('tex:skinDiff', st.diff);
      sharedCache.set('tex:skinNorm', st.normal);
      sharedCache.set('tex:skinRough', st.rough);
    }
    const skinMat = shared('mat:skin', () => {
      const m = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: sharedCache.get('tex:skinDiff'),
        normalMap: sharedCache.get('tex:skinNorm'),
        normalScale: new THREE.Vector2(0.56, 0.56),
        roughnessMap: sharedCache.get('tex:skinRough'),
        roughness: 0.64,
        metalness: 0.0,
        sheen: 0.30,
        sheenColor: new THREE.Color(0xf4986e),
        sheenRoughness: 0.58,
        specularIntensity: 0.28,
      });
      m.customProgramCacheKey = () => 'skin-sss-v1';
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          /* Physically-inspired dermal Subsurface Scattering (SSS) wrap & edge translucency */
          {
            float sssNdotV = clamp(dot(normalize(geometryNormal), normalize(geometryViewDir)), 0.0, 1.0);
            float sssRim = pow(1.0 - sssNdotV, 2.3);
            vec3 sssTint = vec3(0.86, 0.25, 0.11);
            float directLum = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
            float indirectLum = dot(reflectedLight.indirectDiffuse, vec3(0.299, 0.587, 0.114));
            /* Warm crimson-terracotta edge transmission + soft shadow-terminator scatter */
            vec3 sssScatter = sssTint * diffuseColor.rgb * (
              sssRim * (0.15 * directLum + 0.14 * indirectLum + 0.032) +
              (1.0 - smoothstep(0.05, 0.45, directLum)) * 0.042 * (indirectLum + 0.18)
            );
            reflectedLight.indirectDiffuse += sssScatter;
          }`
        );
      };
      return m;
    });
    const nailDiff = shared('tex:nailDiff', () => createNailTexture());
    const nailMat = shared('mat:nail', () => new THREE.MeshPhysicalMaterial({
      map: nailDiff,
      color: 0xf6ece4,
      roughness: 0.44,
      metalness: 0.0,
      clearcoat: 0.20,
      clearcoatRoughness: 0.36,
      specularIntensity: 0.28,
    }));
    const cuffMat = shared('mat:cuff', () => new THREE.MeshPhysicalMaterial({
      color: linenTex && linenTex.isScanned ? 0xffffff : 0x3b5847,
      map: linenTex ? linenTex.diff : null,
      normalMap: linenTex ? linenTex.normal : null,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: linenTex && linenTex.rough ? linenTex.rough : null,
      roughness: 0.94,
      metalness: 0.0,
      sheen: 0.52,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0x6d8267),
    }));

    const sstep = (a, b, v) => {
      const k = clamp((v - a) / (b - a), 0, 1);
      return k * k * (3 - 2 * k);
    };

    /* True adult RIGHT hand anatomical forearm -> wrist -> trapezoidal metacarpal palm loft
       with ulnar styloid bone, dorsal extensor tendons, 4 MCP knuckle bumps, palmar hollow,
       integrated thenar (-Z) & hypothenar (+Z) muscle pads, and anatomical vertex shading! */
    const armPalmGeo = shared('geo:armPalmAnat', () => {
      const NX = 58;
      const NR = 44;
      const xMin = -2.65;
      const pos = [];
      const uvs = [];
      const cols = [];
      const idx = [];
      const knuckZ = [-0.205, -0.062, 0.078, 0.205];
      const knuckX = [0.51, 0.555, 0.51, 0.44];

      for (let ix = 0; ix <= NX; ix++) {
        const u = ix / NX;
        /* Slightly denser rings around wrist & knuckles */
        const xBase = lerp(xMin, 0.56, u);

        const armT = clamp((xBase + 2.55) / 2.25, 0, 1);         // forearm -> wrist taper
        const wristWaist = Math.exp(-Math.pow((xBase + 0.16) / 0.20, 2));
        const palmT = sstep(-0.24, 0.18, xBase);
        const knuckT = sstep(0.24, 0.50, xBase);

        let ry = lerp(0.265, 0.185, armT) - 0.016 * wristWaist;  // realistic oval adult wrist
        ry = lerp(ry, 0.145, palmT);                              // refined flattened metacarpal palm
        ry = lerp(ry, 0.118, knuckT);                             // distal knuckle ridge

        let rz = lerp(0.295, 0.228, armT) - 0.014 * wristWaist;  // slender carpal waist
        rz = lerp(rz, 0.312, palmT);                              // trapezoidal palm width
        rz = lerp(rz, 0.304, knuckT);

        for (let ir = 0; ir <= NR; ir++) {
          const v = ir / NR;
          const a = v * TAU;
          const ca = Math.cos(a); // +1 = ulnar (+Z pinky), -1 = radial (-Z thumb)
          const sa = Math.sin(a); // +1 = dorsal (+Y back), -1 = palmar (-Y palm)

          /* Curved distal knuckle arch: pinky edge (+Z) curves back earlier than middle finger! */
          const zNorm = ca;
          const xDistalEdge = 0.555 - 0.045 * Math.max(0, -zNorm) * Math.max(0, -zNorm)
            - 0.115 * Math.max(0, zNorm) * Math.max(0, zNorm);
          const x = u > 0.72
            ? lerp(xBase, Math.min(xBase, xDistalEdge), sstep(0.72, 0.94, u))
            : xBase;

          /* Smooth closed caps at sleeve end (x < -2.56) and distal knuckle edge */
          let cap = 1.0;
          if (x < -2.56) {
            const k = clamp((-2.56 - x) / 0.09, 0, 1);
            cap = Math.sqrt(Math.max(0.0004, 1 - k * k));
          } else if (x > xDistalEdge - 0.075) {
            const k = clamp((x - (xDistalEdge - 0.075)) / 0.075, 0, 1);
            cap = Math.sqrt(Math.max(0.0004, 1 - k * k));
          }

          let px = x;
          let py = (sa > 0 ? sa * 1.02 : sa * 0.94) * Math.max(0.003, ry * cap);
          let pz = ca * Math.max(0.003, rz * lerp(0.78, 1.0, cap));

          /* Transverse metacarpal arch: gentle dome on back of hand, subtle cupped palm hollow */
          const arch = (1 - ca * ca) * palmT * 0.028 * cap;
          py += arch;
          if (sa < 0) {
            /* Subtle concave center of palm between thenar and hypothenar pads */
            const hollow = Math.exp(-Math.pow((px - 0.24) / 0.16, 2) - Math.pow(ca / 0.45, 2));
            py += hollow * (-sa) * 0.026 * palmT;
          }

          /* Ulnar styloid wrist bone prominence (+Z pinky side, dorsal +Y at x = -0.20) */
          const ulnarBump = Math.exp(-Math.pow((px + 0.20) / 0.09, 2) - Math.pow((ca - 0.80) / 0.36, 2))
            * Math.max(0, sa + 0.25);
          py += ulnarBump * 0.022;
          pz += ulnarBump * 0.018;

          /* Integrated fleshy Thenar eminence (radial thumb pad: -Z, -Y) */
          const thenarW = Math.exp(-Math.pow((px - 0.16) / 0.17, 2) - Math.pow((ca + 0.62) / 0.42, 2))
            * Math.max(0, -sa + 0.22);
          py -= thenarW * 0.056;
          pz -= thenarW * 0.036;

          /* Integrated Hypothenar eminence (ulnar pinky heel pad: +Z, -Y) */
          const hypoW = Math.exp(-Math.pow((px - 0.18) / 0.20, 2) - Math.pow((ca - 0.68) / 0.38, 2))
            * Math.max(0, -sa + 0.18);
          py -= hypoW * 0.032;
          pz += hypoW * 0.018;

          /* Dorsal extensor tendons & 4 MCP knuckle eminences (+Y back of hand) */
          let knuckGlow = 0;
          let tendonGlow = 0;
          if (sa > 0.12 && px > -0.10) {
            const dorsalW = Math.pow(sa, 1.3);
            for (let k = 0; k < 4; k++) {
              const dz = pz - knuckZ[k];
              const dxK = px - (knuckX[k] - 0.04);
              /* MCP knuckle eminence */
              const kb = Math.exp(-(dxK * dxK) / 0.0052 - (dz * dz) / 0.0024) * dorsalW * cap;
              py += kb * 0.024;
              knuckGlow = Math.max(knuckGlow, kb);
              /* Subtle extensor tendon ridge from wrist to MCP knuckle */
              const tSpan = sstep(-0.08, 0.12, px) * (1 - sstep(knuckX[k] - 0.06, knuckX[k] + 0.02, px));
              const tb = Math.exp(-(dz * dz) / 0.0012) * tSpan * dorsalW;
              py += tb * 0.009;
              tendonGlow = Math.max(tendonGlow, tb);
            }
          }

          pos.push(px, py, pz);
          uvs.push(u * 2.2, v);

          /* Anatomical vertex color modulation:
             - Warm golden-olive dorsum (#f4e6dc)
             - Paler warm-peach palm underside (#ffe6d8)
             - Subtle rosy vascular blush over knuckles & ulnar wrist bone
             - Soft warm AO in wrist crease & palm hollow */
          let cr = 0.96, cg = 0.92, cb = 0.89;
          if (sa < 0) {
            const pm = (-sa) * palmT;
            cr = lerp(cr, 1.05, pm * 0.65);
            cg = lerp(cg, 0.99, pm * 0.55);
            cb = lerp(cb, 0.95, pm * 0.50);
          }
          /* Rosy knuckle & bone tint */
          const blush = clamp(knuckGlow * 0.85 + ulnarBump * 0.35, 0, 1);
          cr = lerp(cr, 1.04, blush * 0.55);
          cg = lerp(cg, 0.84, blush * 0.45);
          cb = lerp(cb, 0.80, blush * 0.42);
          /* Subtle warm dorsal tendon highlight */
          cr += tendonGlow * 0.03;
          cg += tendonGlow * 0.025;
          cb += tendonGlow * 0.02;
          /* Soft wrist flexion crease & distal web shadow */
          const wristShade = wristWaist * (sa < 0 ? 0.11 : 0.04);
          cr -= wristShade; cg -= wristShade * 1.1; cb -= wristShade * 1.15;

          cols.push(clamp(cr, 0.6, 1.1), clamp(cg, 0.6, 1.1), clamp(cb, 0.6, 1.1));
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
      gg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      gg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      gg.setIndex(idx);
      gg.computeVertexNormals();
      return gg;
    });

    /* Tailored rolled-up sage-linen shirt sleeve cuff (positive lathe y -> rotateZ(+PI/2) -> -X!) */
    const cuffGeo = shared('geo:cuffTailored', () => {
      const pts = [
        new THREE.Vector2(0.245, 0.00), // inner cuff opening snug around mid-forearm
        new THREE.Vector2(0.295, 0.03),
        new THREE.Vector2(0.322, 0.09), // folded rolled cuff lip
        new THREE.Vector2(0.326, 0.36),
        new THREE.Vector2(0.308, 0.42), // cuff seam crease
        new THREE.Vector2(0.332, 0.56), // natural sleeve drape up forearm
        new THREE.Vector2(0.375, 1.35),
        new THREE.Vector2(0.410, 2.55),
        new THREE.Vector2(0.001, 2.55),
      ];
      const gg = new THREE.LatheGeometry(smoothProfile(pts, 72), 44);
      gg.rotateZ(Math.PI / 2); // maps (r, +y) -> (-y, +r): extends along -X cleanly!
      return gg;
    });
    const cuff = new THREE.Mesh(cuffGeo, cuffMat);
    cuff.position.set(-1.38, 0.00, 0);
    cuff.scale.set(1, 0.86, 1.04);
    cuff.castShadow = true;
    cuff.receiveShadow = true;

    /* =====================================================================
       PRIMARY PATH: True 25-bone artist-sculpted SkinnedMesh human right hand
       (MIT-licensed @webxr-input-profiles/assets generic-hand/right.glb),
       reparented into a real kinematic bone hierarchy with seamless matched
       anatomical forearm & rolled forest-green linen cuff!
       ===================================================================== */
    const handGltf = window.__HAND_GLTF;
    const skelUtils = window.THREE_ADDONS && window.THREE_ADDONS.SkeletonUtils;
    if (handGltf && handGltf.scene && skelUtils && typeof skelUtils.clone === 'function') {
      const handClone = skelUtils.clone(handGltf.scene);
      handClone.updateMatrixWorld(true);

      /* Collect all 25 WebXR bones by name */
      const boneMap = {};
      let skinnedMesh = null;
      handClone.traverse((obj) => {
        if (obj.isBone || (obj.name && obj.name.indexOf('-') !== -1) || obj.name === 'wrist') {
          boneMap[obj.name] = obj;
        }
        if (obj.isSkinnedMesh) skinnedMesh = obj;
      });

      /* Reparent flat WebXR bones into a true kinematic tree while preserving exact bind poses! */
      const chains = [
        ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'],
        ['wrist', 'index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip'],
        ['wrist', 'middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip'],
        ['wrist', 'ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip'],
        ['wrist', 'pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip'],
      ];
      for (const ch of chains) {
        for (let i = 0; i < ch.length - 1; i++) {
          const pBone = boneMap[ch[i]];
          const cBone = boneMap[ch[i + 1]];
          if (pBone && cBone && cBone.parent !== pBone) {
            pBone.attach(cBone);
          }
        }
      }
      /* Snapshot each bone's exact bind-pose local quaternion */
      for (const k of Object.keys(boneMap)) {
        boneMap[k].userData.bindQuat = boneMap[k].quaternion.clone();
      }

      /* Weld a seamless continuous anatomical bare forearm directly onto the 20-vertex
         wrist loop of hand_right.glb (removing its 18 flat wrist-cap triangles, extruding
         18 smooth forearm rings bound 100% to bone 0 'wrist', and smoothing vertex normals
         across the junction — ONE watertight continuous SkinnedMesh from cuff to fingertips!) */
      if (skinnedMesh && skinnedMesh.geometry) {
        const origGeo = skinnedMesh.geometry;
        if (!origGeo.userData.forearmWelded) {
          const pa = origGeo.attributes.position;
          const na = origGeo.attributes.normal;
          const uva = origGeo.attributes.uv;
          const sia = origGeo.attributes.skinIndex;
          const swa = origGeo.attributes.skinWeight;
          const ia = origGeo.index;

          const posArr = pa.array;
          const idxArr = ia.array;
          const vCount = pa.count;

          /* Canonicalize duplicate UV-seam vertices by 3D position */
          const posMap = new Map();
          const canon = new Int32Array(vCount);
          const uniqRep = [];
          for (let i = 0; i < vCount; i++) {
            const k = Math.round(posArr[i * 3] * 1e4) + '_' + Math.round(posArr[i * 3 + 1] * 1e4) + '_' + Math.round(posArr[i * 3 + 2] * 1e4);
            if (!posMap.has(k)) { posMap.set(k, uniqRep.length); uniqRep.push(i); }
            canon[i] = posMap.get(k);
          }

          /* Slice cleanly at y > 0.052 to remove the entire VR rounded wrist bevel + end-cap,
             exposing a single clean 20-vertex parallel wrist cylinder loop! */
          const keptIdx = [];
          for (let i = 0; i < idxArr.length; i += 3) {
            const a = idxArr[i], b = idxArr[i + 1], c = idxArr[i + 2];
            const ay = posArr[a * 3 + 1], by = posArr[b * 3 + 1], cy = posArr[c * 3 + 1];
            if (ay > 0.052 && by > 0.052 && cy > 0.052) continue;
            keptIdx.push(a, b, c);
          }

          /* Extract the single continuous 20-vertex closed wrist boundary loop */
          const edgeCnt = new Map();
          const dirEdge = new Map();
          for (let i = 0; i < keptIdx.length; i += 3) {
            const t = [canon[keptIdx[i]], canon[keptIdx[i + 1]], canon[keptIdx[i + 2]]];
            for (let e = 0; e < 3; e++) {
              const u = t[e], v = t[(e + 1) % 3];
              const k = u < v ? u + '_' + v : v + '_' + u;
              edgeCnt.set(k, (edgeCnt.get(k) || 0) + 1);
              dirEdge.set(k, [u, v]);
            }
          }
          const adj = new Map();
          let startU = -1;
          for (const [k, cnt] of edgeCnt) {
            if (cnt === 1) {
              const [u, v] = dirEdge.get(k);
              adj.set(u, v);
              if (startU === -1) startU = u;
            }
          }
          const loop = [];
          if (startU !== -1) {
            let cur = startU;
            while (adj.has(cur) && loop.length < 64) {
              loop.push(cur);
              cur = adj.get(cur);
              if (cur === startU) break;
            }
          }

          /* Extrude 18 smooth organic forearm rings directly from the 20 wrist loop vertices! */
          const RINGS = 18;
          const L = loop.length;
          const extraVerts = (RINGS + 1) * (L + 1);
          const totVerts = vCount + extraVerts;

          const newPos = new Float32Array(totVerts * 3);
          const newNrm = new Float32Array(totVerts * 3);
          const newUv = new Float32Array(totVerts * 2);
          const newSi = new Uint16Array(totVerts * 4);
          const newSw = new Float32Array(totVerts * 4);
          const newCol = new Float32Array(totVerts * 3);

          newPos.set(posArr);
          newNrm.set(na.array);
          newUv.set(uva.array);
          newSi.set(sia.array);
          newSw.set(swa.array);

          /* Compute center of wrist loop in GLB space */
          let wCx = 0, wCz = 0;
          for (let j = 0; j < L; j++) {
            const ri = uniqRep[loop[j]];
            wCx += posArr[ri * 3];
            wCz += posArr[ri * 3 + 2];
          }
          if (L > 0) { wCx /= L; wCz /= L; }

          /* Target mid-forearm oval centered directly on the wrist's true centroid (wCx, wCz)
             with C1 zero-slope departure so forearm flows tangent-continuously out of the wrist! */
          const armCx = wCx, armCz = wCz;
          const armRx = 0.0255, armRz = 0.0315; // strictly inside sleeve cuff radius!
          const yEnd = 0.305;                   // stops cleanly inside rolled linen sleeve cuff!

          const extraIdx = [];
          if (L >= 8) {
            for (let r = 0; r <= RINGS; r++) {
              const t = r / RINGS;
              /* Smooth C1 S-curve: zero radial slope at wrist junction t=0 -> zero crease! */
              const swell = t * t * (3 - 2 * t);
              const levelT = t * t * (3 - 2 * t);
              for (let j = 0; j <= L; j++) {
                const uId = loop[j % L];
                const ri = uniqRep[uId];
                const x0 = posArr[ri * 3], y0 = posArr[ri * 3 + 1], z0 = posArr[ri * 3 + 2];
                const dx0 = x0 - wCx, dz0 = z0 - wCz;
                const ang = Math.atan2(dx0, dz0);
                /* Target forearm point at matching azimuth angle */
                const tx = armCx + Math.sin(ang) * armRx;
                const tz = armCz + Math.cos(ang) * armRz;
                const px = lerp(x0, tx, swell);
                const pz = lerp(z0, tz, swell);
                const yTarget = lerp(0.074, yEnd, t);
                const py = lerp(y0 + t * (yEnd - y0), yTarget, levelT);

                const vi = vCount + r * (L + 1) + j;
                newPos[vi * 3] = px;
                newPos[vi * 3 + 1] = py;
                newPos[vi * 3 + 2] = pz;
                newUv[vi * 2] = j / L;
                newUv[vi * 2 + 1] = 0.85 + t * 0.65;
                /* Copy exact skin weights of wrist loop vertex ri at r=0 so zero shear can ever occur,
                   blending smoothly to 100% bone 0 ('wrist') by ring 3! */
                if (r === 0) {
                  for (let k = 0; k < 4; k++) {
                    newSi[vi * 4 + k] = sia.array[ri * 4 + k];
                    newSw[vi * 4 + k] = swa.array[ri * 4 + k];
                  }
                } else {
                  newSi[vi * 4] = 0; newSi[vi * 4 + 1] = 0; newSi[vi * 4 + 2] = 0; newSi[vi * 4 + 3] = 0;
                  newSw[vi * 4] = 1; newSw[vi * 4 + 1] = 0; newSw[vi * 4 + 2] = 0; newSw[vi * 4 + 3] = 0;
                }
              }
            }
            const stride = L + 1;
            for (let r = 0; r < RINGS; r++) {
              for (let j = 0; j < L; j++) {
                const a = vCount + r * stride + j;
                const b = vCount + r * stride + (j + 1);
                const c = vCount + (r + 1) * stride + (j + 1);
                const d = vCount + (r + 1) * stride + j;
                /* Reverse edge (b -> a) opposes original hand boundary edge (u -> v) for outward normals! */
                extraIdx.push(b, a, d, b, d, c);
              }
            }
          }

          const allIdx = new Uint16Array(keptIdx.length + extraIdx.length);
          allIdx.set(keptIdx);
          allIdx.set(extraIdx, keptIdx.length);

          /* Paint anatomical dermal vertex colors across the unified hand + welded forearm */
          for (let i = 0; i < totVerts; i++) {
            const gx = newPos[i * 3];
            const gy = newPos[i * 3 + 1];
            const gz = newPos[i * 3 + 2];
            const palmW = clamp((0.028 - gx) / 0.036, 0, 1);
            const tipW = clamp((-0.075 - gy) / 0.048, 0, 1);
            const thTipW = clamp((-0.048 - gz) / 0.028, 0, 1) * clamp((0.01 - gy) / 0.05, 0, 1);
            const knuckW = Math.exp(-Math.pow((gy + 0.032) / 0.015, 2)) * clamp((gx - 0.030) / 0.022, 0, 1);
            const armFade = clamp((gy - 0.045) / 0.035, 0, 1);

            let cr = lerp(0.96, 1.05, palmW * 0.58 * (1 - armFade));
            let cg = lerp(0.91, 0.98, palmW * 0.48 * (1 - armFade));
            let cb = lerp(0.88, 0.94, palmW * 0.46 * (1 - armFade));

            const blush = clamp(Math.max(tipW, thTipW) * 0.52 + knuckW * 0.48, 0, 1) * (1 - armFade);
            cr = lerp(cr, 1.04, blush * 0.52);
            cg = lerp(cg, 0.83, blush * 0.42);
            cb = lerp(cb, 0.79, blush * 0.40);

            newCol[i * 3] = clamp(cr, 0.6, 1.1);
            newCol[i * 3 + 1] = clamp(cg, 0.6, 1.1);
            newCol[i * 3 + 2] = clamp(cb, 0.6, 1.1);
          }

          origGeo.setAttribute('position', new THREE.BufferAttribute(newPos, 3));
          origGeo.setAttribute('normal', new THREE.BufferAttribute(newNrm, 3));
          origGeo.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
          origGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(newSi, 4));
          origGeo.setAttribute('skinWeight', new THREE.BufferAttribute(newSw, 4));
          origGeo.setAttribute('color', new THREE.BufferAttribute(newCol, 3));
          origGeo.setIndex(new THREE.BufferAttribute(allIdx, 1));
          origGeo.computeVertexNormals();

          /* Smooth vertex normals across coincident positions (UV seam & welded wrist loop!) */
          const smoothMap = new Map();
          const nOut = origGeo.attributes.normal.array;
          for (let i = 0; i < totVerts; i++) {
            const k = Math.round(newPos[i * 3] * 1e4) + '_' + Math.round(newPos[i * 3 + 1] * 1e4) + '_' + Math.round(newPos[i * 3 + 2] * 1e4);
            let acc = smoothMap.get(k);
            if (!acc) { acc = [0, 0, 0, []]; smoothMap.set(k, acc); }
            acc[0] += nOut[i * 3]; acc[1] += nOut[i * 3 + 1]; acc[2] += nOut[i * 3 + 2];
            acc[3].push(i);
          }
          for (const acc of smoothMap.values()) {
            if (acc[3].length < 2) continue;
            const l = Math.hypot(acc[0], acc[1], acc[2]) || 1;
            const nx = acc[0] / l, ny = acc[1] / l, nz = acc[2] / l;
            for (const vi of acc[3]) {
              nOut[vi * 3] = nx; nOut[vi * 3 + 1] = ny; nOut[vi * 3 + 2] = nz;
            }
          }
          origGeo.attributes.normal.needsUpdate = true;
          origGeo.userData.forearmWelded = true;
        }
        skinnedMesh.material = skinMat;
        skinnedMesh.castShadow = true;
        skinnedMesh.receiveShadow = true;
        skinnedMesh.frustumCulled = false;
      }

      /* Align unified GLB right hand + welded forearm into kitchen hand space
         (+X fingers, +Y dorsum, -Z thumb, +Z pinky) with wrist bone right at (0, 0, 0)! */
      const GLB_SCALE = 7.4;
      handClone.rotation.set(0, 0, Math.PI / 2);
      handClone.scale.setScalar(GLB_SCALE);
      handClone.position.set(0.0558 * GLB_SCALE, -0.0391 * GLB_SCALE, -0.0092 * GLB_SCALE);
      g.add(handClone);

      /* Tailored rolled forest-green linen sleeve seated cleanly over mid-forearm */
      cuff.position.set(-1.32, -0.036, 0.014);
      cuff.scale.set(1, 0.94, 1.06);
      g.add(cuff);

      const gripSocket = new THREE.Object3D();
      gripSocket.position.set(0.55, -0.22, 0.01);
      g.add(gripSocket);

      const pinchTip = new THREE.Object3D();
      pinchTip.position.set(0.90, -0.30, -0.16);
      g.add(pinchTip);

      g.userData = {
        isSkinned: true,
        boneMap,
        skinnedMesh,
        gripSocket,
        pinchTip,
        idxTip: boneMap['index-finger-tip'] || null,
        thTip: boneMap['thumb-tip'] || null,
      };
      return g;
    }

    /* Fallback procedural hand if GLB is ever absent */
    const armPalm = new THREE.Mesh(armPalmGeo, skinMat);
    armPalm.castShadow = true;
    armPalm.receiveShadow = true;
    g.add(armPalm);
    g.add(cuff);

    /**
     * Sculpted anatomical phalanx loft along +X from 0 to len:
     * - Joint condyle swells at ends, slender natural waist mid-shaft
     * - Fleshy fingerprint pad (-Y) & recessed dorsal nail bed (+Y) on distal phalanges
     * - Vertex-colored rosy knuckle folds & warm fingertip subsurface blush
     */
    const makeAnatomicalPhalanx = (key, r0, r1, len, isDistal) => {
      const geo = shared('geo:phxAnat_' + key, () => {
        const NX = 18, NR = 22;
        const pos = [];
        const uvs = [];
        const cols = [];
        const idx = [];
        const xStart = -r0 * 0.42;
        const xEnd = isDistal ? len + r1 * 0.45 : len + r1 * 0.36;

        for (let ix = 0; ix <= NX; ix++) {
          const u = ix / NX;
          const x = lerp(xStart, xEnd, u);
          const tLen = clamp(x / len, 0, 1);

          let r = lerp(r0, r1, tLen);
          /* Subtle mid-shaft anatomical waist + knuckle condyle fullness at ends */
          if (!isDistal) {
            const midDip = Math.sin(tLen * Math.PI);
            r *= 1.0 + 0.06 * (1 - midDip) - 0.075 * midDip;
          } else {
            /* Graceful distal taper toward organic rounded fingertip */
            r *= 1.0 - 0.16 * Math.pow(tLen, 1.7);
          }

          /* Rounded organic end-caps */
          let cap = 1.0;
          if (x < 0) {
            const k = clamp(-x / (r0 * 0.44), 0, 1);
            cap = Math.sqrt(Math.max(0.0005, 1 - k * k));
          } else if (x > len) {
            const span = isDistal ? r1 * 0.45 : r1 * 0.36;
            const k = clamp((x - len) / Math.max(0.01, span), 0, 1);
            cap = Math.sqrt(Math.max(0.0005, 1 - k * k));
          }

          for (let ir = 0; ir <= NR; ir++) {
            const v = ir / NR;
            const a = v * TAU;
            const ca = Math.cos(a);
            const sa = Math.sin(a);

            let ry = r * 0.88 * cap;
            let rz = r * 0.98 * cap;

            let py = sa * ry;
            const pz = ca * rz;

            /* Subtle fleshy palmar pad fullness (-Y) and slight dorsal nail-bed flattening (+Y) */
            if (isDistal && sa < 0) {
              const pad = Math.sin(clamp(tLen, 0, 1) * Math.PI);
              py -= (-sa) * r * 0.16 * pad * cap;
            }
            if (isDistal && sa > 0.35 && tLen > 0.25) {
              /* Slight dorsal shelf so curved nail sits flush in the nail bed */
              py -= (sa - 0.35) * r * 0.14 * sstep(0.22, 0.45, tLen) * cap;
            }
            /* Subtle dorsal knuckle ridge swelling near distal joint (x ~ len) */
            if (!isDistal && sa > 0.2) {
              const jb = Math.exp(-Math.pow((tLen - 0.94) / 0.16, 2)) * sa * cap;
              py += jb * r * 0.11;
            }

            pos.push(x, py, pz);
            uvs.push(u * 0.55, v * 0.55);

            /* Anatomical finger vertex shading: rosy joints & fingertips, paler palmar pads */
            let cr = 0.96, cg = 0.91, cb = 0.88;
            if (sa < 0) {
              cr = lerp(cr, 1.04, -sa * 0.55);
              cg = lerp(cg, 0.97, -sa * 0.45);
              cb = lerp(cb, 0.94, -sa * 0.42);
            }
            const jointBlush = isDistal
              ? sstep(0.45, 0.95, tLen) * 0.55
              : (Math.exp(-Math.pow((tLen - 0.04) / 0.18, 2)) + Math.exp(-Math.pow((tLen - 0.96) / 0.18, 2))) * Math.max(0, sa) * 0.65;
            cr = lerp(cr, 1.05, jointBlush * 0.55);
            cg = lerp(cg, 0.82, jointBlush * 0.45);
            cb = lerp(cb, 0.78, jointBlush * 0.42);
            cols.push(clamp(cr, 0.6, 1.1), clamp(cg, 0.6, 1.1), clamp(cb, 0.6, 1.1));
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
        gg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        gg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
        gg.setIndex(idx);
        gg.computeVertexNormals();
        return gg;
      });
      const m = new THREE.Mesh(geo, skinMat);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };

    /** Anatomically curved oval fingernail plate hugging the dorsal fingertip contour. */
    const makeCurvedNail = (key, r, len) => {
      const geo = shared('geo:nailShell_' + key, () => {
        const NX = 10, NZ = 12;
        const pos = [];
        const uvs = [];
        const idx = [];
        const nLen = len * 0.66;
        const nHalfW = r * 0.62;
        for (let ix = 0; ix <= NX; ix++) {
          const u = ix / NX; // 0 = cuticle, 1 = free edge
          const x = len * 0.34 + u * nLen;
          /* Rounded cuticle oval at u=0 and rounded tip at u=1 */
          const widthEnv = Math.sin(Math.pow(u, 0.78) * Math.PI * 0.88 + 0.14);
          const archDrop = 0.012 * Math.sin(u * Math.PI);
          for (let iz = 0; iz <= NZ; iz++) {
            const v = iz / NZ;
            const sn = (v - 0.5) * 2; // -1..+1 across nail width
            const z = sn * nHalfW * clamp(widthEnv, 0.25, 1.0);
            /* Transverse cylindrical curve hugging the finger top */
            const y = r * 0.72 + archDrop - (sn * sn) * r * 0.24 - Math.max(0, u - 0.75) * r * 0.14;
            pos.push(x, y, z);
            uvs.push(u, v);
          }
        }
        const stride = NZ + 1;
        for (let ix = 0; ix < NX; ix++) {
          for (let iz = 0; iz < NZ; iz++) {
            const a = ix * stride + iz;
            const b = (ix + 1) * stride + iz;
            const c = (ix + 1) * stride + (iz + 1);
            const d = ix * stride + (iz + 1);
            idx.push(a, c, b, a, d, c);
          }
        }
        const gg = new THREE.BufferGeometry();
        gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        gg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        gg.setIndex(idx);
        gg.computeVertexNormals();
        return gg;
      });
      const m = new THREE.Mesh(geo, nailMat);
      m.castShadow = false;
      m.receiveShadow = true;
      return m;
    };

    /* 4 Multi-Joint Adult Right-Hand Fingers: Index at -Z (radial) -> Pinky at +Z (ulnar) */
    const fingers = [];
    const fSpecs = [
      { id: 'idx', x: 0.515, z: -0.205, len: 0.66, r: 0.068, spread:  0.05 },
      { id: 'mid', x: 0.555, z: -0.062, len: 0.73, r: 0.071, spread:  0.01 },
      { id: 'rng', x: 0.510, z:  0.078, len: 0.67, r: 0.067, spread: -0.04 },
      { id: 'pnk', x: 0.440, z:  0.205, len: 0.53, r: 0.058, spread: -0.10 },
    ];
    let idxTip = null;
    for (const fs of fSpecs) {
      const l1 = fs.len * 0.46, l2 = fs.len * 0.30, l3 = fs.len * 0.24;

      const mcp = new THREE.Group();
      mcp.position.set(fs.x, -0.008, fs.z);
      mcp.rotation.y = fs.spread;
      mcp.add(makeAnatomicalPhalanx(fs.id + '1', fs.r, fs.r * 0.90, l1, false));

      const pip = new THREE.Group();
      pip.position.set(l1, 0, 0);
      pip.add(makeAnatomicalPhalanx(fs.id + '2', fs.r * 0.89, fs.r * 0.79, l2, false));
      mcp.add(pip);

      const dip = new THREE.Group();
      dip.position.set(l2, 0, 0);
      dip.add(makeAnatomicalPhalanx(fs.id + '3', fs.r * 0.78, fs.r * 0.68, l3, true));
      dip.add(makeCurvedNail(fs.id, fs.r * 0.74, l3));

      if (fs.id === 'idx') {
        idxTip = new THREE.Object3D();
        idxTip.position.set(l3 * 0.95, -fs.r * 0.35, 0);
        dip.add(idxTip);
      }

      pip.add(dip);
      g.add(mcp);
      fingers.push({ mcp, pip, dip, baseSpread: fs.spread });
    }

    /* 2-Joint Opposable RIGHT Thumb on -Z (radial side, emerging seamlessly from Thenar pad) */
    const thumbCmc = new THREE.Group();
    thumbCmc.position.set(0.14, -0.052, -0.225);
    thumbCmc.rotation.order = 'YZX';
    const tl1 = 0.30, tl2 = 0.25;
    thumbCmc.add(makeAnatomicalPhalanx('th1', 0.086, 0.076, tl1, false));

    const thumbIp = new THREE.Group();
    thumbIp.position.set(tl1, 0, 0);
    thumbIp.rotation.order = 'YZX';
    thumbIp.add(makeAnatomicalPhalanx('th2', 0.075, 0.066, tl2, true));
    thumbIp.add(makeCurvedNail('th', 0.072, tl2));

    const thTip = new THREE.Object3D();
    thTip.position.set(tl2 * 0.92, -0.035, 0);
    thumbIp.add(thTip);

    thumbCmc.add(thumbIp);
    g.add(thumbCmc);

    /* 3D anchors inside the hand for exact handle / bowl-wall / pinch alignment */
    const gripSocket = new THREE.Object3D();
    gripSocket.position.set(0.45, -0.185, -0.01);
    g.add(gripSocket);

    const pinchTip = new THREE.Object3D();
    pinchTip.position.set(0.84, -0.28, -0.18);
    g.add(pinchTip);

    g.userData = { fingers, thumbCmc, thumbIp, gripSocket, pinchTip, idxTip, thTip };
    return g;
  }

  /** Small brushed stainless-steel prep katori (carried by handBowl). */
  /** Matte bead-blasted / satin dark seasoned iron-pewter for utensils (zero mirror glare). */
  function sharedSteel() {
    return shared('mat:steel', () => {
      const ironPbr = getPbrPack('cast_iron', [2.5, 2.5]);
      return new THREE.MeshPhysicalMaterial({
        color: 0x565c64,
        metalness: 0.44,
        roughness: 0.72,
        roughnessMap: ironPbr ? ironPbr.rough : null,
        normalMap: ironPbr ? ironPbr.normal : null,
        normalScale: new THREE.Vector2(0.55, 0.55),
        specularIntensity: 0.24,
      });
    });
  }
  /** Warm handcrafted matte walnut wood for utensil handles (whisk, spoon, spatula). */
  function sharedHandleWood() {
    return shared('mat:handleWood', () => new THREE.MeshPhysicalMaterial({
      color: 0x6b472b,
      normalMap: texBank && texBank.woodTex ? texBank.woodTex.normal : null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: texBank && texBank.woodTex ? texBank.woodTex.rough : null,
      roughness: 0.84,
      metalness: 0.0,
      specularIntensity: 0.18,
    }));
  }
  function buildSteelKatori(withHandle = true) {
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
    const woodMat = sharedHandleWood();
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(smoothProfile(pts, 120), 96), steelMat);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    g.add(bowl);

    /* Ingredient contents fill inside katori / tadka pan */
    const fillMat = new THREE.MeshStandardMaterial({
      color: 0xf0c248,
      roughness: 0.48,
      metalness: 0.0,
    });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(0.45, 64), fillMat);
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.28;
    g.add(fill);

    /* Anchor at front pouring lip (+X = 0.50, y = 0.36) */
    const lipTip = new THREE.Object3D();
    lipTip.position.set(0.50, 0.36, 0);
    g.add(lipTip);

    let handleGrip = null;
    if (withHandle) {
      /* Authentic Indian handled tadka / pouring pan holder: matte pewter collar bracket +
         turned walnut handle along -X (tilted 14° up) so the hand grips outside the vessel! */
      const handlePivot = new THREE.Group();
      handlePivot.position.set(-0.48, 0.31, 0);
      handlePivot.rotation.z = -0.24; // tilts rear handle (-X) upward +Y by ~14°

      const tangGeo = new THREE.CylinderGeometry(0.040, 0.052, 0.30, 16);
      tangGeo.rotateZ(Math.PI / 2);
      const tang = new THREE.Mesh(tangGeo, steelMat);
      tang.position.set(-0.13, 0, 0);
      tang.castShadow = true;
      handlePivot.add(tang);

      const hGeo = new THREE.CapsuleGeometry(0.058, 0.54, 10, 20);
      hGeo.rotateZ(Math.PI / 2);
      const handle = new THREE.Mesh(hGeo, woodMat);
      handle.position.set(-0.56, 0, 0);
      handle.castShadow = true;
      handlePivot.add(handle);

      handleGrip = new THREE.Object3D();
      handleGrip.position.set(-0.62, 0, 0);
      handlePivot.add(handleGrip);

      g.add(handlePivot);
    }

    g.userData = { fill, fillMat, lipTip, handleGrip };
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

    /* Turned walnut grip handle extending from -0.46 (butt peeking cleanly behind fist) through +0.86 */
    const hGeo = new THREE.CapsuleGeometry(0.056, 1.22, 10, 20);
    hGeo.rotateZ(Math.PI / 2);
    const handle = new THREE.Mesh(hGeo, woodMat);
    handle.position.set(0.20, 0, 0);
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
    /* Handle extends from -0.48 (rounded butt peeking out pinky edge) to +1.54 */
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.076, 1.98, 28), woodMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0.53, 0, 0);
    handle.castShadow = true;
    g.add(handle);
    const buttCap = new THREE.Mesh(new THREE.SphereGeometry(0.076, 18, 12), woodMat);
    buttCap.position.set(-0.46, 0, 0);
    buttCap.scale.set(0.85, 1, 1);
    buttCap.castShadow = true;
    g.add(buttCap);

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

    /* Ergonomic turned wooden handle extending from -0.46 (behind pinky heel) to +1.28 */
    const handleGeo = new THREE.CapsuleGeometry(0.078, 1.58, 12, 24);
    handleGeo.rotateZ(Math.PI / 2);
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.set(0.41, 0, 0);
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

    /* Open matte pewter citrus-ring holder + long walnut handle so the bright yellow
       lemon dome stays clearly visible while the hand grips outside the pan rim! */
    const steelMat = sharedSteel();
    const woodMat = sharedHandleWood();
    const pressRing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.040, 14, 36), steelMat);
    pressRing.rotation.x = Math.PI / 2;
    pressRing.position.y = 0.08;
    pressRing.castShadow = true;
    g.add(pressRing);

    const hPivot = new THREE.Group();
    hPivot.position.set(-0.40, 0.12, 0);
    hPivot.rotation.z = -0.18;

    const neckGeo = new THREE.CylinderGeometry(0.036, 0.044, 0.72, 14);
    neckGeo.rotateZ(Math.PI / 2);
    const neck = new THREE.Mesh(neckGeo, steelMat);
    neck.position.set(-0.34, 0, 0);
    neck.castShadow = true;
    hPivot.add(neck);

    const hGeo = new THREE.CapsuleGeometry(0.058, 0.56, 10, 20);
    hGeo.rotateZ(Math.PI / 2);
    const handle = new THREE.Mesh(hGeo, woodMat);
    handle.position.set(-0.96, 0, 0);
    handle.castShadow = true;
    hPivot.add(handle);

    const handleGrip = new THREE.Object3D();
    handleGrip.position.set(-1.02, 0, 0);
    hPivot.add(handleGrip);
    g.add(hPivot);

    g.userData = { handleGrip };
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
  let sphereInst = null;     // wrinkled black peppercorns, mustard seeds, curd dollops, fine powder
  let flatInst = null;       // macro-textured glossy veined 3D curry/tulsi leaves & petals
  let corianderInst = null;  // serrated 3-lobed ruffled fresh coriander (dhania) leaflets
  let redChilliInst = null;  // curved crinkled glossy dried red chilli (sookhi lal mirch) pod segments
  let tomatoInst = null;     // juicy translucent country tomato chunks with skin & seed gel
  let peanutInst = null;     // plump roasted split peanut halves with mottled russet skin
  let cubeInst = null;       // faceted 3D crystals (mishri rock sugar, ginger)
  let onionDiceInst = null;  // curved multi-layered red-onion bulb-scale dice (burgundy skin + ivory flesh)
  let onionSliceInst = null; // curved multi-layered onion crescent slivers
  let ringInst = null;       // 3-lobed hollow green chilli cross-sections with pith septa & teardrop seeds
  let seedInst = null;       // 5-ridged macro-textured seeds (cumin/jeera, dal, almonds, saffron)
  let cashewInst = null;     // anatomical variable-radius toasted crescent cashew nuts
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
    foodHint: null,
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
    corianderCount: 0,
    redChilliCount: 0,
    tomatoCount: 0,
    peanutCount: 0,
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
   * 256x256 macro-photographic glossy curry/botanical leaf textures (diffuse + Sobel normal + roughness):
   * pale yellow-green tapering central midrib, branching pinnate lateral veins, waxy cellular cuticle.
   */
  function createBotanicalLeafTextures() {
    const W = 256, H = 256;
    const diffC = makeCanvas(W, H), d = diffC.getContext('2d');
    const bumpC = makeCanvas(W, H), b = bumpC.getContext('2d');
    const roughC = makeCanvas(W, H), r = roughC.getContext('2d');

    /* Neutral-bright chlorophyll base (tinted per-instance by vertexColors + instanceColor) */
    const bg = d.createLinearGradient(0, 0, W, 0);
    bg.addColorStop(0.0, '#c6d8b4');
    bg.addColorStop(0.45, '#e0ecd2');
    bg.addColorStop(0.85, '#d2e2c2');
    bg.addColorStop(1.0, '#b8cca6');
    d.fillStyle = bg;
    d.fillRect(0, 0, W, H);

    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);
    r.fillStyle = '#626262'; // waxy glossy cuticle (~0.38)
    r.fillRect(0, 0, W, H);

    /* Subtle dark glossy margin & organic blistered chlorophyll mottling */
    for (let i = 0; i < 42; i++) {
      const cx = hash(i * 4.3 + 2) * W;
      const cy = hash(i * 6.7 + 9) * H;
      const rad = 10 + hash(i * 3.1) * 26;
      const dark = i % 2 === 0;
      const rg = d.createRadialGradient(cx, cy, 1, cx, cy, rad);
      rg.addColorStop(0, dark ? 'rgba(65,98,52,0.16)' : 'rgba(252,255,236,0.14)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = rg;
      d.beginPath();
      d.arc(cx, cy, rad, 0, TAU);
      d.fill();

      const brg = b.createRadialGradient(cx, cy, 1, cx, cy, rad * 0.75);
      brg.addColorStop(0, dark ? 'rgba(104,104,104,0.28)' : 'rgba(154,154,154,0.28)');
      brg.addColorStop(1, 'rgba(128,128,128,0)');
      b.fillStyle = brg;
      b.beginPath();
      b.arc(cx, cy, rad * 0.75, 0, TAU);
      b.fill();
    }

    /* Branching pinnate secondary lateral veins curving toward tip (+X = u) */
    for (let k = 0; k < 11; k++) {
      const ux = (0.09 + k * 0.078) * W;
      for (const side of [-1, 1]) {
        const y0 = H * 0.5;
        const y1 = y0 + side * H * (0.44 - Math.abs(k - 4.5) * 0.032);
        const x1 = ux + W * 0.16;
        d.strokeStyle = 'rgba(248,255,218,0.42)';
        d.lineWidth = 2.0;
        d.beginPath();
        d.moveTo(ux, y0);
        d.quadraticCurveTo(ux + W * 0.07, y0 + side * H * 0.20, x1, y1);
        d.stroke();

        b.strokeStyle = 'rgba(186,186,186,0.68)';
        b.lineWidth = 2.6;
        b.beginPath();
        b.moveTo(ux, y0);
        b.quadraticCurveTo(ux + W * 0.07, y0 + side * H * 0.20, x1, y1);
        b.stroke();

        r.strokeStyle = 'rgba(140,140,140,0.45)';
        r.lineWidth = 2.4;
        r.beginPath();
        r.moveTo(ux, y0);
        r.quadraticCurveTo(ux + W * 0.07, y0 + side * H * 0.20, x1, y1);
        r.stroke();
      }
    }

    /* Crisp tapering central midrib (u: 0 -> 1 along y = H/2) */
    for (let x = 0; x < W; x += 4) {
      const frac = x / W;
      const hw = lerp(5.2, 1.0, frac);
      d.fillStyle = 'rgba(255,255,222,0.72)';
      d.fillRect(x, H * 0.5 - hw, 4.5, hw * 2);
      b.fillStyle = 'rgba(222,222,222,0.88)';
      b.fillRect(x, H * 0.5 - hw * 1.1, 4.5, hw * 2.2);
      r.fillStyle = 'rgba(155,155,155,0.62)';
      r.fillRect(x, H * 0.5 - hw, 4.5, hw * 2);
    }

    return {
      diff: finishTex(new THREE.CanvasTexture(diffC), { srgb: true }),
      normal: heightToNormal(bumpC, 1.15),
      rough: finishTex(new THREE.CanvasTexture(roughC)),
    };
  }

  /** 256x256 fresh matte-translucent chopped coriander (dhania) texture (diffuse + normal). */
  function createCorianderTextures() {
    const W = 256, H = 256;
    const diffC = makeCanvas(W, H), d = diffC.getContext('2d');
    const bumpC = makeCanvas(W, H), b = bumpC.getContext('2d');
    d.fillStyle = '#dcecd0';
    d.fillRect(0, 0, W, H);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);

    /* Delicate radiating fan veins from stem base (x=W/2, y=H) */
    for (let i = -5; i <= 5; i++) {
      const ang = -Math.PI / 2 + i * 0.22;
      d.strokeStyle = 'rgba(246,255,224,0.48)';
      d.lineWidth = i === 0 ? 3.2 : 1.8;
      d.beginPath();
      d.moveTo(W * 0.5, H * 0.96);
      d.quadraticCurveTo(
        W * 0.5 + Math.cos(ang) * W * 0.35,
        H * 0.96 + Math.sin(ang) * H * 0.45,
        W * 0.5 + Math.cos(ang) * W * 0.65,
        H * 0.96 + Math.sin(ang) * H * 0.88
      );
      d.stroke();

      b.strokeStyle = 'rgba(182,182,182,0.65)';
      b.lineWidth = i === 0 ? 3.6 : 2.2;
      b.beginPath();
      b.moveTo(W * 0.5, H * 0.96);
      b.quadraticCurveTo(
        W * 0.5 + Math.cos(ang) * W * 0.35,
        H * 0.96 + Math.sin(ang) * H * 0.45,
        W * 0.5 + Math.cos(ang) * W * 0.65,
        H * 0.96 + Math.sin(ang) * H * 0.88
      );
      b.stroke();
    }
    return {
      diff: finishTex(new THREE.CanvasTexture(diffC), { srgb: true }),
      normal: heightToNormal(bumpC, 0.85),
    };
  }

  /**
   * 256x256 macro dried Indian red chilli (sookhi lal mirch) atlas (diffuse + crinkled normal):
   * - v [0.0..0.78] (canvas y 56..256): deep glossy crimson-maroon leathery crinkled pericarp with dark blisters
   * - v [0.78..1.0] (canvas y 0..56): open cut-end interior showing pale pith & golden chilli seeds
   */
  function createDriedRedChilliTextures() {
    const W = 256, H = 256;
    const diffC = makeCanvas(W, H), d = diffC.getContext('2d');
    const bumpC = makeCanvas(W, H), b = bumpC.getContext('2d');

    /* Outer leathery crimson pericarp */
    const pg = d.createLinearGradient(0, 56, 0, H);
    pg.addColorStop(0.0, '#8d140c');
    pg.addColorStop(0.35, '#a81e12');
    pg.addColorStop(0.70, '#7c1009');
    pg.addColorStop(1.0, '#5a0a06');
    d.fillStyle = pg;
    d.fillRect(0, 56, W, H - 56);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);

    /* Longitudinal dehydration wrinkles & glossy ribs */
    for (let y = 60; y < H; y += 5) {
      const k = hash(y * 3.1 + 7);
      const bright = y % 10 === 0;
      d.strokeStyle = bright
        ? `rgba(210,58,34,${0.26 + k * 0.20})`
        : `rgba(42,4,2,${0.32 + k * 0.24})`;
      d.lineWidth = 2.0 + k * 2.2;
      d.beginPath();
      for (let x = 0; x <= W; x += 16) {
        const yy = y + Math.sin(x * 0.055 + y * 0.12) * 3.2;
        if (x === 0) d.moveTo(x, yy); else d.lineTo(x, yy);
      }
      d.stroke();

      b.strokeStyle = bright ? 'rgba(205,205,205,0.68)' : 'rgba(54,54,54,0.70)';
      b.lineWidth = 2.6 + k * 1.8;
      b.beginPath();
      for (let x = 0; x <= W; x += 16) {
        const yy = y + Math.sin(x * 0.055 + y * 0.12) * 3.2;
        if (x === 0) b.moveTo(x, yy); else b.lineTo(x, yy);
      }
      b.stroke();
    }

    /* Subtle dark toasted ghee-fried blister spots */
    for (let i = 0; i < 18; i++) {
      const cx = hash(i * 5.7 + 11) * W;
      const cy = 70 + hash(i * 8.3 + 4) * (H - 84);
      const rad = 6 + hash(i * 2.9) * 14;
      const rg = d.createRadialGradient(cx, cy, 1, cx, cy, rad);
      rg.addColorStop(0, 'rgba(36,6,3,0.58)');
      rg.addColorStop(1, 'rgba(36,6,3,0)');
      d.fillStyle = rg;
      d.beginPath();
      d.arc(cx, cy, rad, 0, TAU);
      d.fill();
    }

    /* Cut-end interior band (y: 0..56): dark hollow cavity + golden seeds */
    d.fillStyle = '#481008';
    d.fillRect(0, 0, W, 56);
    for (let i = 0; i < 28; i++) {
      const sx = hash(i * 7.3 + 3) * W;
      const sy = 10 + hash(i * 4.1 + 9) * 36;
      const sr = 4.5 + hash(i * 2.7) * 4.0;
      d.fillStyle = i % 2 === 0 ? '#f0cf72' : '#d9ad48';
      d.beginPath();
      d.ellipse(sx, sy, sr, sr * 0.72, hash(i * 9.1) * TAU, 0, TAU);
      d.fill();
      b.fillStyle = 'rgb(195,195,195)';
      b.beginPath();
      b.arc(sx, sy, sr * 0.9, 0, TAU);
      b.fill();
    }

    return {
      diff: finishTex(new THREE.CanvasTexture(diffC), { srgb: true }),
      normal: heightToNormal(bumpC, 1.45),
    };
  }

  /**
   * 256x256 macro juicy crushed country tomato atlas (diffuse + wet normal):
   * - Left half (u: 0..0.5): glossy ruby-crimson curved outer skin
   * - Right half (u: 0.5..1.0): translucent scarlet-orange fibrous pulp + creamy-gold tomato seeds
   */
  function createTomatoTextures() {
    const W = 256, H = 256;
    const diffC = makeCanvas(W, H), d = diffC.getContext('2d');
    const bumpC = makeCanvas(W, H), b = bumpC.getContext('2d');
    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);

    /* Left half: glossy ruby-red skin */
    const sg = d.createLinearGradient(0, 0, 128, H);
    sg.addColorStop(0.0, '#e33b24');
    sg.addColorStop(0.5, '#c42414');
    sg.addColorStop(1.0, '#96150a');
    d.fillStyle = sg;
    d.fillRect(0, 0, 128, H);

    /* Right half: juicy translucent red-orange pulp + gel pockets + seeds */
    const fg = d.createRadialGradient(192, 128, 12, 192, 128, 96);
    fg.addColorStop(0.0, '#f26a3c');
    fg.addColorStop(0.55, '#d6361c');
    fg.addColorStop(1.0, '#a61b0c');
    d.fillStyle = fg;
    d.fillRect(128, 0, 128, H);

    for (let i = 0; i < 36; i++) {
      const cx = 136 + hash(i * 4.7 + 2) * 112;
      const cy = 12 + hash(i * 7.3 + 5) * 232;
      const rad = 8 + hash(i * 3.1) * 20;
      const rg = d.createRadialGradient(cx, cy, 1, cx, cy, rad);
      rg.addColorStop(0, i % 2 === 0 ? 'rgba(255,152,96,0.34)' : 'rgba(130,16,8,0.28)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = rg;
      d.beginPath();
      d.arc(cx, cy, rad, 0, TAU);
      d.fill();

      const br = b.createRadialGradient(cx, cy, 1, cx, cy, rad);
      br.addColorStop(0, i % 2 === 0 ? 'rgba(165,165,165,0.45)' : 'rgba(90,90,90,0.45)');
      br.addColorStop(1, 'rgba(128,128,128,0)');
      b.fillStyle = br;
      b.beginPath();
      b.arc(cx, cy, rad, 0, TAU);
      b.fill();
    }

    /* Tiny creamy-gold teardrop tomato seeds suspended in gel */
    for (let i = 0; i < 14; i++) {
      const sx = 148 + hash(i * 6.1 + 13) * 88;
      const sy = 26 + hash(i * 8.9 + 7) * 204;
      d.fillStyle = '#f8e2a6';
      d.beginPath();
      d.ellipse(sx, sy, 4.6, 2.8, hash(i * 3.7) * TAU, 0, TAU);
      d.fill();
      b.fillStyle = 'rgb(205,205,205)';
      b.beginPath();
      b.arc(sx, sy, 3.8, 0, TAU);
      b.fill();
    }

    return {
      diff: finishTex(new THREE.CanvasTexture(diffC), { srgb: true }),
      normal: heightToNormal(bumpC, 0.95),
    };
  }

  /** 256x256 macro roasted Indian peanut texture (mottled russet skin + toasted golden nut belly + normal). */
  function createPeanutTextures() {
    const W = 256, H = 256;
    const diffC = makeCanvas(W, H), d = diffC.getContext('2d');
    const bumpC = makeCanvas(W, H), b = bumpC.getContext('2d');

    const bg = d.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0.0, '#c88044');
    bg.addColorStop(0.45, '#e2b06c');
    bg.addColorStop(0.75, '#b86234');
    bg.addColorStop(1.0, '#8d3c1e');
    d.fillStyle = bg;
    d.fillRect(0, 0, W, H);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);

    /* Mottled russet-crimson papery skin patches & dark roasted oil-toasted blush */
    for (let i = 0; i < 32; i++) {
      const cx = hash(i * 5.3 + 4) * W;
      const cy = hash(i * 7.9 + 11) * H;
      const rad = 12 + hash(i * 3.7) * 28;
      const rg = d.createRadialGradient(cx, cy, 1, cx, cy, rad);
      const kind = i % 3;
      rg.addColorStop(0, kind === 0 ? 'rgba(138,44,24,0.48)' : kind === 1 ? 'rgba(72,26,10,0.36)' : 'rgba(248,214,152,0.32)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = rg;
      d.beginPath();
      d.arc(cx, cy, rad, 0, TAU);
      d.fill();
    }

    /* Fine longitudinal peanut striations */
    for (let y = 4; y < H; y += 6) {
      d.strokeStyle = y % 12 === 0 ? 'rgba(84,32,12,0.18)' : 'rgba(255,232,190,0.14)';
      d.lineWidth = 1.6;
      d.beginPath();
      d.moveTo(0, y);
      d.lineTo(W, y + (hash(y * 2.1) - 0.5) * 4);
      d.stroke();
      b.strokeStyle = y % 12 === 0 ? 'rgba(98,98,98,0.45)' : 'rgba(156,156,156,0.42)';
      b.lineWidth = 1.8;
      b.beginPath();
      b.moveTo(0, y);
      b.lineTo(W, y);
      b.stroke();
    }

    return {
      diff: finishTex(new THREE.CanvasTexture(diffC), { srgb: true }),
      normal: heightToNormal(bumpC, 0.85),
    };
  }

  /** 256x256 macro ghee-toasted cashew texture (creamy ivory flesh + caramelized golden outer-belly blush). */
  function createCashewTextures() {
    const W = 256, H = 256;
    const diffC = makeCanvas(W, H), d = diffC.getContext('2d');
    const bumpC = makeCanvas(W, H), b = bumpC.getContext('2d');

    const bg = d.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0.0, '#fbf1dc');
    bg.addColorStop(0.55, '#f0d8a8');
    bg.addColorStop(1.0, '#d8ac66');
    d.fillStyle = bg;
    d.fillRect(0, 0, W, H);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);

    /* Caramelized amber ghee-toast blotches along outer belly */
    for (let i = 0; i < 20; i++) {
      const cx = (0.15 + hash(i * 4.1 + 7) * 0.70) * W;
      const cy = (0.20 + hash(i * 6.3 + 2) * 0.65) * H;
      const rad = 14 + hash(i * 2.9) * 30;
      const rg = d.createRadialGradient(cx, cy, 2, cx, cy, rad);
      rg.addColorStop(0, 'rgba(176,94,22,0.44)');
      rg.addColorStop(0.6, 'rgba(196,124,42,0.18)');
      rg.addColorStop(1, 'rgba(196,124,42,0)');
      d.fillStyle = rg;
      d.beginPath();
      d.arc(cx, cy, rad, 0, TAU);
      d.fill();
    }

    /* Subtle organic cashew surface pores */
    for (let i = 0; i < 600; i++) {
      const x = hash(i * 3.1 + 1) * W, y = hash(i * 5.7 + 9) * H;
      b.fillStyle = i % 2 === 0 ? 'rgba(104,104,104,0.34)' : 'rgba(154,154,154,0.28)';
      b.fillRect(x, y, 2, 2);
    }

    return {
      diff: finishTex(new THREE.CanvasTexture(diffC), { srgb: true }),
      normal: heightToNormal(bumpC, 0.55),
    };
  }

  /** 256x256 macro longitudinal spice-seed texture (cumin/jeera ridges + split dal hull grain). */
  function createSpiceSeedTextures() {
    const W = 256, H = 256;
    const diffC = makeCanvas(W, H), d = diffC.getContext('2d');
    const bumpC = makeCanvas(W, H), b = bumpC.getContext('2d');
    d.fillStyle = '#e0d8cc';
    d.fillRect(0, 0, W, H);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);

    for (let y = 0; y < H; y += 8) {
      const hi = (y % 16 === 0);
      d.fillStyle = hi ? 'rgba(255,248,232,0.34)' : 'rgba(62,40,18,0.28)';
      d.fillRect(0, y, W, 4);
      b.fillStyle = hi ? 'rgb(190,190,190)' : 'rgb(74,74,74)';
      b.fillRect(0, y, W, 4);
    }
    return {
      diff: finishTex(new THREE.CanvasTexture(diffC), { srgb: true }),
      normal: heightToNormal(bumpC, 1.1),
    };
  }

  /** 128x128 reticulated wrinkled dried-berry normal map for black peppercorns & spluttered mustard seeds. */
  function createPepperMustardTextures() {
    const W = 128, H = 128;
    const bumpC = makeCanvas(W, H), b = bumpC.getContext('2d');
    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);
    for (let i = 0; i < 140; i++) {
      const x = hash(i * 3.7 + 2) * W;
      const y = hash(i * 5.9 + 7) * H;
      const r = 3.5 + hash(i * 2.3) * 6.5;
      const g = b.createRadialGradient(x, y, 0.5, x, y, r);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(32,32,32,0.72)' : 'rgba(215,215,215,0.68)');
      g.addColorStop(1, 'rgba(128,128,128,0)');
      b.fillStyle = g;
      b.beginPath();
      b.arc(x, y, r, 0, TAU);
      b.fill();
    }
    return { normal: heightToNormal(bumpC, 1.65) };
  }

  /**
   * 3D arched & V-creased botanical leaf blade with clean UVs, organic asymmetrical curl,
   * pale central midrib & pinnate vein shading (curry leaves, tulsi, rose petals & poha).
   */
  function buildBotanicalLeafGeometry() {
    const gb = createColoredGeoBuilder();
    const NX = 8, NZ = 6;
    const len = 0.185, wid = 0.112, thick = 0.007;

    const bladePt = (ix, iz, top) => {
      const u = ix / NX;            // 0 (stem base) -> 1 (pointed tip)
      const v = (iz / NZ) * 2 - 1;  // -1 -> +1 across width
      const env = Math.sin(Math.pow(u, 0.72) * Math.PI) * (1 - 0.16 * u);
      const x = (u - 0.48) * len;
      const z = v * (wid * 0.5) * env + 0.009 * Math.sin(u * Math.PI);
      const archY = 0.017 * Math.sin(u * Math.PI) - 0.011 * u * u;
      const vFoldY = 0.013 * Math.abs(v) * env;
      const twistY = 0.005 * v * u * env;
      const halfT = thick * (0.35 + 0.65 * (1 - Math.abs(v))) * (0.4 + 0.6 * env);
      return [x, archY + vFoldY + twistY + (top ? halfT : -halfT), z];
    };

    const bladeCol = (ix, iz) => {
      const u = ix / NX;
      const av = Math.abs((iz / NZ) * 2 - 1);
      const midrib = Math.exp(-av * av * 38) * (1 - 0.3 * u);
      const lum = clamp(0.90 + 0.18 * midrib - 0.08 * av, 0.78, 1.12);
      return new THREE.Color(lum, lum * 1.02, lum * 0.95);
    };

    for (let ix = 0; ix < NX; ix++) {
      for (let iz = 0; iz < NZ; iz++) {
        const u0 = ix / NX, u1 = (ix + 1) / NX;
        const v0 = iz / NZ, v1 = (iz + 1) / NZ;
        const c00 = bladeCol(ix, iz), c10 = bladeCol(ix + 1, iz);
        const c11 = bladeCol(ix + 1, iz + 1), c01 = bladeCol(ix, iz + 1);
        gb.quad(
          bladePt(ix, iz, true), bladePt(ix, iz + 1, true), bladePt(ix + 1, iz + 1, true), bladePt(ix + 1, iz, true),
          c00, c01, c11, c10, null, null, null, null,
          [u0, v0], [u0, v1], [u1, v1], [u1, v0]
        );
        gb.quad(
          bladePt(ix, iz, false), bladePt(ix + 1, iz, false), bladePt(ix + 1, iz + 1, false), bladePt(ix, iz + 1, false),
          c00, c10, c11, c01, null, null, null, null,
          [u0, v0], [u1, v0], [u1, v1], [u0, v1]
        );
      }
    }
    return gb.build();
  }

  /**
   * Sculpted serrated 3-lobed ruffled fresh coriander (dhania) leaflet cluster with UVs.
   */
  function buildCorianderLeafGeometry() {
    const gb = createColoredGeoBuilder();
    const white = new THREE.Color(0xffffff);
    const lobes = [
      { ang: 0,      rad: 0.082, ox: 0.000, oz: -0.022, lift: 0.012 },
      { ang: -0.95,  rad: 0.068, ox: -0.044, oz:  0.014, lift: 0.008 },
      { ang:  0.98,  rad: 0.066, ox:  0.042, oz:  0.016, lift: 0.009 },
    ];
    for (let l = 0; l < lobes.length; l++) {
      const lb = lobes[l];
      const N = 12;
      const cx = lb.ox, cz = lb.oz, cy = lb.lift;
      const cUv = [0.5, 0.85];
      for (let i = 0; i < N; i++) {
        const a0 = lb.ang - Math.PI * 0.65 + (i / N) * Math.PI * 1.3;
        const a1 = lb.ang - Math.PI * 0.65 + ((i + 1) / N) * Math.PI * 1.3;
        /* Jagged serrated coriander margin */
        const j0 = (i % 2 === 0 ? 1.0 : 0.72) * lb.rad;
        const j1 = ((i + 1) % 2 === 0 ? 1.0 : 0.72) * lb.rad;
        const ruff0 = Math.sin(i * 1.9 + l * 2.1) * 0.009;
        const ruff1 = Math.sin((i + 1) * 1.9 + l * 2.1) * 0.009;
        const p0 = [cx + Math.sin(a0) * j0, cy + ruff0 + 0.004, cz - Math.cos(a0) * j0];
        const p1 = [cx + Math.sin(a1) * j1, cy + ruff1 + 0.004, cz - Math.cos(a1) * j1];
        const uv0 = [0.5 + Math.sin(a0) * 0.44, 0.85 - Math.cos(a0) * 0.72];
        const uv1 = [0.5 + Math.sin(a1) * 0.44, 0.85 - Math.cos(a1) * 0.72];
        gb.tri([cx, cy, cz], p1, p0, white, white, white, null, null, null, cUv, uv1, uv0);
      }
    }
    return gb.build();
  }

  /**
   * Curved, gently tapered, longitudinally crinkled dried Indian red chilli (sookhi lal mirch) pod segment
   * with recessed open cut ends showing golden seeds.
   */
  function buildDriedRedChilliGeometry() {
    const gb = createColoredGeoBuilder();
    const white = new THREE.Color(0xffffff);
    const NU = 12, NV = 12;
    const len = 0.225, radBase = 0.044;

    const podPt = (u, phi, rMul) => {
      const taper = 1.0 - 0.24 * u + 0.08 * Math.sin(u * Math.PI);
      const crinkle = 1.0 + 0.14 * Math.sin(5 * phi + u * 4.5) + 0.08 * Math.cos(3 * phi - u * 6.0);
      const r = radBase * taper * crinkle * (rMul == null ? 1.0 : rMul);
      const x = (u - 0.5) * len;
      const curveZ = 0.026 * Math.sin(u * Math.PI);
      const curveY = 0.010 * Math.sin(u * Math.PI);
      return [x, curveY + r * Math.sin(phi), curveZ + r * Math.cos(phi)];
    };

    /* Outer crinkled crimson pericarp -> UV v in [0.0..0.76] */
    for (let iu = 0; iu < NU; iu++) {
      const u0 = iu / NU, u1 = (iu + 1) / NU;
      for (let iv = 0; iv < NV; iv++) {
        const v0 = iv / NV, v1 = (iv + 1) / NV;
        const ph0 = v0 * TAU, ph1 = v1 * TAU;
        gb.quad(
          podPt(u0, ph0), podPt(u1, ph0), podPt(u1, ph1), podPt(u0, ph1),
          white, white, white, white, null, null, null, null,
          [u0, v0 * 0.76], [u1, v0 * 0.76], [u1, v1 * 0.76], [u0, v1 * 0.76]
        );
      }
    }

    /* Recessed cut-end seed caps -> UV v in [0.80..0.98] */
    for (const endU of [0, 1]) {
      const cPt = podPt(endU, 0, 0);
      cPt[0] += endU === 0 ? 0.012 : -0.012;
      for (let iv = 0; iv < NV; iv++) {
        const ph0 = (iv / NV) * TAU, ph1 = ((iv + 1) / NV) * TAU;
        const p0 = podPt(endU, ph0, 0.96), p1 = podPt(endU, ph1, 0.96);
        const uA = iv / NV, uB = (iv + 1) / NV;
        if (endU === 1) {
          gb.tri(cPt, p0, p1, white, white, white, null, null, null, [0.5, 0.89], [uA, 0.98], [uB, 0.98]);
        } else {
          gb.tri(cPt, p1, p0, white, white, white, null, null, null, [0.5, 0.89], [uB, 0.98], [uA, 0.98]);
        }
      }
    }
    return gb.build();
  }

  /**
   * Sculpted juicy country tomato wedge/chunk with curved ruby skin back & fibrous seed-gel faces.
   */
  function buildTomatoChunkGeometry() {
    const gb = createColoredGeoBuilder();
    const white = new THREE.Color(0xffffff);
    const NU = 6, NV = 5;
    const W = 0.145, L = 0.115, H = 0.068;

    const pt = (u, v, top) => {
      const x = (u - 0.5) * W * (1.0 - 0.22 * Math.abs(v - 0.5));
      const z = (v - 0.5) * L * (1.0 - 0.16 * Math.pow(2 * u - 1, 2));
      const dome = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
      const y = top
        ? 0.008 + H * 0.65 * dome + 0.006 * Math.sin(u * 9 + v * 7)
        : -H * 0.35 * dome;
      return [x, y, z];
    };

    /* Top juicy pulp/seed face -> UV u:[0.52..0.98] */
    for (let iu = 0; iu < NU; iu++) {
      const u0 = iu / NU, u1 = (iu + 1) / NU;
      for (let iv = 0; iv < NV; iv++) {
        const v0 = iv / NV, v1 = (iv + 1) / NV;
        gb.quad(
          pt(u0, v0, true), pt(u0, v1, true), pt(u1, v1, true), pt(u1, v0, true),
          white, white, white, white, null, null, null, null,
          [lerp(0.52, 0.98, u0), v0], [lerp(0.52, 0.98, u0), v1], [lerp(0.52, 0.98, u1), v1], [lerp(0.52, 0.98, u1), v0]
        );
        /* Bottom curved glossy ruby skin -> UV u:[0.02..0.48] */
        gb.quad(
          pt(u0, v0, false), pt(u1, v0, false), pt(u1, v1, false), pt(u0, v1, false),
          white, white, white, white, null, null, null, null,
          [lerp(0.02, 0.48, u0), v0], [lerp(0.02, 0.48, u1), v0], [lerp(0.02, 0.48, u1), v1], [lerp(0.02, 0.48, u0), v1]
        );
      }
    }
    return gb.build();
  }

  /**
   * Sculpted plump roasted Indian split peanut half / kernel with rounded dorsal back & flat-creased belly.
   */
  function buildPeanutGeometry() {
    const gb = createColoredGeoBuilder();
    const white = new THREE.Color(0xffffff);
    const NU = 10, NV = 12;
    const len = 0.145, rx = 0.048, ry = 0.042;

    const pt = (iu, iv) => {
      const u = iu / NU;
      const phi = (iv / NV) * TAU;
      /* Subtle peanut waist indentation mid-kernel + asymmetrical plump head */
      const env = Math.sin(u * Math.PI) * (0.94 + 0.14 * Math.sin(u * TAU) - 0.08 * Math.exp(-Math.pow((u - 0.5) / 0.18, 2)));
      const cp = Math.cos(phi), sp = Math.sin(phi);
      /* Flatten lower split face slightly with a subtle cotyledon groove */
      const yMul = sp < 0 ? 0.62 : 1.05;
      const groove = sp < -0.5 ? 0.005 * (1 - Math.abs(cp)) : 0;
      const x = (u - 0.5) * len;
      return [x, sp * ry * env * yMul + groove, cp * rx * env];
    };

    for (let iu = 0; iu < NU; iu++) {
      const u0 = iu / NU, u1 = (iu + 1) / NU;
      for (let iv = 0; iv < NV; iv++) {
        const v0 = iv / NV, v1 = (iv + 1) / NV;
        gb.quad(
          pt(iu, iv), pt(iu + 1, iv), pt(iu + 1, iv + 1), pt(iu, iv + 1),
          white, white, white, white, null, null, null, null,
          [u0, v0], [u1, v0], [u1, v1], [u0, v1]
        );
      }
    }
    return gb.build();
  }

  /**
   * Anatomical variable-radius curved crescent cashew nut loft (plump head lobe, slender tail, inner crease).
   */
  function buildCashewGeometry() {
    const gb = createColoredGeoBuilder();
    const white = new THREE.Color(0xffffff);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.088, 0,  0.038),
      new THREE.Vector3(-0.048, 0, -0.036),
      new THREE.Vector3( 0.012, 0, -0.052),
      new THREE.Vector3( 0.070, 0, -0.016),
      new THREE.Vector3( 0.088, 0,  0.042),
    ]);
    const NU = 16, NV = 12;
    const frames = curve.computeFrenetFrames(NU, false);
    const pts = curve.getSpacedPoints(NU);
    const up = new THREE.Vector3(0, 1, 0);

    const ringPt = (iu, iv) => {
      const u = iu / NU;
      const phi = (iv / NV) * TAU;
      /* Plump rounded head at u~0.25, graceful taper toward tail at u~0.85, smooth closed tips */
      const endCap = Math.sin(Math.pow(u, 0.85) * Math.PI);
      const headPlump = 1.18 - 0.36 * u;
      const baseR = Math.max(0.002, 0.042 * Math.pow(endCap, 0.55) * headPlump);
      const c = pts[iu];
      const T = frames.tangents[iu];
      const side = new THREE.Vector3().crossVectors(T, up).normalize();
      const bin = new THREE.Vector3().crossVectors(side, T).normalize();
      const cp = Math.cos(phi), sp = Math.sin(phi);
      /* Subtle kidney flattening on inner concave side */
      const rad = baseR * (1.0 - 0.14 * Math.max(0, -cp));
      return [
        c.x + side.x * cp * rad + bin.x * sp * rad * 0.84,
        c.y + side.y * cp * rad + bin.y * sp * rad * 0.84,
        c.z + side.z * cp * rad + bin.z * sp * rad * 0.84,
      ];
    };

    for (let iu = 0; iu < NU; iu++) {
      const u0 = iu / NU, u1 = (iu + 1) / NU;
      for (let iv = 0; iv < NV; iv++) {
        const v0 = iv / NV, v1 = (iv + 1) / NV;
        gb.quad(
          ringPt(iu, iv), ringPt(iu + 1, iv), ringPt(iu + 1, iv + 1), ringPt(iu, iv + 1),
          white, white, white, white, null, null, null, null,
          [u0, v0], [u1, v0], [u1, v1], [u0, v1]
        );
      }
    }
    const geo = gb.build();
    geo.center();
    return geo;
  }

  /**
   * Pointed, gently curved, 5-ridged botanical seed spindle (`jeera`/cumin, dal, almonds, saffron) with UVs.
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
      const u0 = iu / NU, u1 = (iu + 1) / NU;
      for (let iv = 0; iv < NV; iv++) {
        const v0 = iv / NV, v1 = (iv + 1) / NV;
        const c0 = col(iv), c1 = col(iv + 1);
        gb.quad(
          pt(iu, iv), pt(iu + 1, iv), pt(iu + 1, iv + 1), pt(iu, iv + 1),
          c0, c0, c1, c1, null, null, null, null,
          [u0, v0], [u1, v0], [u1, v1], [u0, v1]
        );
      }
    }
    return gb.build();
  }

  function buildReusableStreamMesh() {
    const group = new THREE.Group();
    const geo = new THREE.CylinderGeometry(1, 1, 1, STREAM_RAD_SEGS, STREAM_SEGS, false);
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xf4c44e,
      roughness: 0.06,
      metalness: 0.0,
      clearcoat: 0.92,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.70,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ribbon = new THREE.Mesh(geo, mat);
    /* Never cast a solid black pipe shadow onto the food! */
    ribbon.castShadow = false;
    ribbon.receiveShadow = false;
    ribbon.frustumCulled = false;
    ribbon.userData.noAO = true;
    group.add(ribbon);

    /* Glistening 3D liquid droplets breaking off along the lower stream & splashing */
    const dropGeo = shared('geo:streamDrop', () => new THREE.SphereGeometry(1, 14, 10));
    const drops = [];
    for (let i = 0; i < 8; i++) {
      const dm = new THREE.Mesh(dropGeo, mat);
      dm.castShadow = false;
      dm.visible = false;
      dm.userData.noAO = true;
      group.add(dm);
      drops.push(dm);
    }

    group.userData = { ribbon, mat, drops, noAO: true };
    return group;
  }

  /**
   * Update a natural gravity-fed pouring liquid stream (wide flat ribbon at the lip,
   * steep parabolic free-fall, vena-contracta necking into a thin shimmering filament,
   * and animated falling liquid droplets — never a rigid horizontal pipe!).
   */
  function updateStreamGeometry(streamGroup, p0, p1, radius0, radius1, k, t, waveAmp) {
    const ribbon = streamGroup.userData.ribbon;
    const drops = streamGroup.userData.drops;
    const geo = ribbon.geometry;
    const pos = geo.attributes.position;
    const ringVerts = STREAM_RAD_SEGS + 1;

    const endNow = new THREE.Vector3();
    const curPt = new THREE.Vector3();
    const nextPt = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3();
    const binorm = new THREE.Vector3();

    /* True Newtonian gravity parabolic free-fall: gentle horizontal lip velocity (u^0.75)
       coupled with steep downward 1/2*g*t^2 drop (u^1.75) so liquid falls naturally! */
    const evalCurve = (u, out) => {
      const uh = Math.pow(u, 0.78);
      const uv = Math.pow(u, 1.72);
      out.set(
        lerp(p0.x, p1.x, uh),
        lerp(p0.y, p1.y, uv),
        lerp(p0.z, p1.z, uh)
      );
      if (waveAmp > 0) {
        const w = Math.sin(u * 16 - t * 22) * waveAmp * Math.sin(u * Math.PI);
        out.z += w;
        out.x += Math.cos(u * 13 - t * 19) * waveAmp * 0.6 * Math.sin(u * Math.PI);
      }
      return out;
    };

    /* Continuous liquid ribbon covers top ~82% of fall before breaking into droplets */
    const ribbonSpan = clamp(k, 0.02, 1) * 0.86;
    for (let j = 0; j <= STREAM_SEGS; j++) {
      const frac = j / STREAM_SEGS;
      const u = frac * ribbonSpan;
      evalCurve(u, curPt);
      evalCurve(Math.min(1, u + 0.025), nextPt);
      tangent.subVectors(nextPt, curPt).normalize();
      if (tangent.lengthSq() < 0.0001) tangent.set(0, -1, 0);

      side.crossVectors(tangent, up);
      if (side.lengthSq() < 0.001) side.set(1, 0, 0);
      side.normalize();
      binorm.crossVectors(tangent, side).normalize();

      /* Vena-contracta fluid taper: wide thin sheet at lip -> slender breaking filament */
      const pinch = Math.pow(frac, 0.58);
      const pulse = 1 + 0.14 * Math.sin(u * 24 - t * 28) * frac;
      const tailPinch = frac > 0.82 ? Math.sqrt(Math.max(0.02, 1 - (frac - 0.82) / 0.18)) : 1.0;
      const baseR = lerp(radius0, radius1, pinch) * pulse * tailPinch;
      /* Flatten into a thin pouring sheet near lip (u~0), rounding into filament below */
      const sheetWide = lerp(1.30, 1.0, Math.min(1, frac * 2.2));
      const sheetThin = lerp(0.40, 0.95, Math.min(1, frac * 2.2));

      for (let i = 0; i <= STREAM_RAD_SEGS; i++) {
        const ang = (i / STREAM_RAD_SEGS) * TAU;
        const ca = Math.cos(ang) * baseR * sheetWide;
        const sa = Math.sin(ang) * baseR * sheetThin;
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

    evalCurve(0, endNow);
    const bodyVerts = (STREAM_SEGS + 1) * ringVerts;
    for (let idx = bodyVerts; idx < pos.count; idx++) {
      pos.setXYZ(idx, endNow.x, endNow.y, endNow.z);
    }

    pos.needsUpdate = true;
    geo.computeVertexNormals();

    /* Animate glistening falling & splashing liquid droplets along the lower half of the pour */
    for (let d = 0; d < drops.length; d++) {
      const dm = drops[d];
      if (k < 0.25) { dm.visible = false; continue; }
      const phase = ((t * 3.6 + d / drops.length) % 1);
      const uDrop = lerp(0.48, 1.0, phase) * clamp(k, 0.05, 1);
      evalCurve(uDrop, curPt);
      const jitterA = hash(910 + d * 7.3) * TAU + t * 2.1;
      const spread = phase * radius0 * 1.35;
      dm.visible = true;
      dm.position.set(
        curPt.x + Math.cos(jitterA) * spread,
        curPt.y + (phase > 0.88 ? (phase - 0.88) * 0.45 : 0),
        curPt.z + Math.sin(jitterA) * spread
      );
      const dr = radius1 * (0.68 + 0.45 * hash(950 + d)) * (1 - phase * 0.28);
      dm.scale.set(dr * 0.88, dr * 1.35, dr * 0.88);
    }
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
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = 0.78;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    MAX_ANISO = renderer.capabilities.getMaxAnisotropy();

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x28190e);

    /* Real CC0 studio HDRI (Poly Haven studio_small_03) via PMREM, with procedural fallback */
    if (window.__STUDIO_HDRI) {
      const hdrTex = window.__STUDIO_HDRI;
      hdrTex.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      envRT = pmrem.fromEquirectangular(hdrTex);
      pmrem.dispose();
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.26;
      scene.environmentRotation = new THREE.Euler(0, 0.75, 0);
    } else {
      envRT = buildStudioEnvironment(renderer);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.72;
    }

    /* Cinematic hero food-photography perspective camera (~21° off vertical) */
    camera = new THREE.PerspectiveCamera(35, W / H, 0.5, 60);
    camera.position.set(0, 15.2, 6.0);
    camera.lookAt(0, 0.38, -0.15);

    /* ---- Three-point warm food studio lighting. The HDR environment carries
       authentic softbox reflections while the directional key shapes DSLR contrast. ---- */
    const hemi = new THREE.HemisphereLight(0xeef4ff, 0x4a2c16, 0.04);
    scene.add(hemi);

    keyLight = new THREE.DirectionalLight(0xfff0d8, 1.65);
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

    const rimLight = new THREE.DirectionalLight(0xffd79e, 0.38);
    rimLight.position.set(7.5, 6.8, -6.2);
    scene.add(rimLight);

    const frontFill = new THREE.DirectionalLight(0xfff4e6, 0.06);
    frontFill.position.set(2.2, 6.5, 9.0);
    scene.add(frontFill);

    /* Dynamic warm flame point light beneath the stove grate */
    flameLight = new THREE.PointLight(0xff7c2e, 0, 9.5, 1.8);
    flameLight.position.set(0, 0.42, -0.24);
    scene.add(flameLight);

    /* ---- Base Environment Textures (vessel textures are built lazily on demand) ---- */
    const woodTex = createWoodTextures();
    const linenTex = createLinenTextures();
    const steamTexList = createWispySteamTextures();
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
    const counterGeo = new THREE.PlaneGeometry(14.5, 14.5);
    counterGeo.rotateX(-Math.PI / 2);
    const counterMat = new THREE.MeshPhysicalMaterial({
      map: woodTex.diff,
      normalMap: woodTex.normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: woodTex.rough,
      roughness: 0.92,
      metalness: 0.0,
      /* Dry-weathered rustic matte walnut/teak finish matching DSLR hero photography */
      clearcoat: 0.0,
    });
    counterMesh = new THREE.Mesh(counterGeo, counterMat);
    counterMesh.userData.hasPhotoWood = Boolean(woodTex.isPhoto);
    counterMesh.receiveShadow = true;
    scene.add(counterMesh);

    towelMesh = buildLinenTowel(linenTex);
    towelMesh.position.set(-4.52, 0.0, 2.86);
    towelMesh.rotation.y = 0.36;
    scene.add(towelMesh);

    /* Handcrafted warm antique-brass serving spoon resting diagonally at lower-right (echoing hero photo) */
    const accentBrassSpoon = new THREE.Group();
    const brassPbr = getPbrPack('brass', [2, 2]);
    const absMat = new THREE.MeshPhysicalMaterial({
      color: 0xa48448,
      metalness: 0.74,
      roughness: 0.52,
      roughnessMap: brassPbr ? brassPbr.rough : null,
      normalMap: brassPbr ? brassPbr.normal : null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      clearcoat: 0.06,
      clearcoatRoughness: 0.55,
    });
    const absBowl = new THREE.Mesh(new THREE.SphereGeometry(0.46, 28, 18, 0, TAU, Math.PI * 0.56, Math.PI * 0.44), absMat);
    absBowl.scale.set(1.02, 0.42, 1.18);
    absBowl.position.set(0, 0.18, -0.78);
    absBowl.castShadow = true;
    absBowl.receiveShadow = true;
    accentBrassSpoon.add(absBowl);
    const absHandlePts = [
      new THREE.Vector3(0, 0.07, -0.34),
      new THREE.Vector3(0, 0.11, 0.25),
      new THREE.Vector3(0, 0.09, 1.05),
      new THREE.Vector3(0, 0.05, 1.72),
    ];
    const absHandle = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(absHandlePts), 20, 0.062, 10, false),
      absMat
    );
    absHandle.scale.set(1.35, 0.52, 1.0);
    absHandle.castShadow = true;
    absHandle.receiveShadow = true;
    accentBrassSpoon.add(absHandle);
    addContactShadow(accentBrassSpoon, 0.85, 0.30);
    accentBrassSpoon.position.set(4.42, 0.0, 1.78);
    accentBrassSpoon.rotation.y = 0.56;
    scene.add(accentBrassSpoon);

    /* Decorative dark matte stoneware spice pinch bowl + fresh curry leaves in upper-right corner */
    const accentPinch = new THREE.Group();
    const pbPts = [
      new THREE.Vector2(0.00, 0.00),
      new THREE.Vector2(0.36, 0.01),
      new THREE.Vector2(0.52, 0.14),
      new THREE.Vector2(0.54, 0.30),
      new THREE.Vector2(0.48, 0.30),
      new THREE.Vector2(0.40, 0.12),
      new THREE.Vector2(0.00, 0.06),
    ];
    const ironPbr = getPbrPack('cast_iron', [2.5, 2.5]);
    const pbGeo = addOrganicWarp(new THREE.LatheGeometry(pbPts, 48), 0.010, 0.006, 5.2);
    const pbMesh = new THREE.Mesh(
      pbGeo,
      new THREE.MeshStandardMaterial({
        color: 0x2c2825,
        roughness: 0.84,
        roughnessMap: ironPbr ? ironPbr.rough : null,
        normalMap: ironPbr ? ironPbr.normal : null,
        normalScale: new THREE.Vector2(0.65, 0.65),
        metalness: 0.08,
      })
    );
    pbMesh.castShadow = true;
    pbMesh.receiveShadow = true;
    accentPinch.add(pbMesh);
    addContactShadow(accentPinch, 0.62, 0.38);

    /* Mixed artisanal whole spices inside pinch bowl (black peppercorns + golden cumin/mustard) */
    const pepGeo = new THREE.SphereGeometry(0.062, 8, 8);
    const pepMat = new THREE.MeshStandardMaterial({ color: 0x241b15, roughness: 0.56 });
    const seedMat = new THREE.MeshStandardMaterial({ color: 0xb98c44, roughness: 0.65 });
    for (let i = 0; i < 18; i++) {
      const a = hash(880 + i * 3.1) * TAU;
      const d = Math.sqrt(hash(910 + i * 2.3)) * 0.32;
      const pep = new THREE.Mesh(pepGeo, i % 4 === 0 ? seedMat : pepMat);
      if (i % 4 === 0) pep.scale.set(1.3, 0.6, 0.7);
      pep.position.set(Math.cos(a) * d, 0.14 + (i % 3) * 0.03, Math.sin(a) * d);
      accentPinch.add(pep);
    }

    /* 3 fresh arched glossy veined emerald curry leaves resting beside the stoneware pinch bowl */
    const leafTex = createBotanicalLeafTextures();
    const leafGeo = buildBotanicalLeafGeometry();
    const accentLeafMat = new THREE.MeshPhysicalMaterial({
      color: 0x22561a,
      map: leafTex.diff,
      normalMap: leafTex.normal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: leafTex.rough,
      vertexColors: true,
      roughness: 0.38,
      metalness: 0.0,
      clearcoat: 0.44,
      clearcoatRoughness: 0.22,
      sheen: 0.14,
      sheenColor: new THREE.Color(0x3b6e26),
      side: THREE.DoubleSide,
    });
    const leafSpecs = [
      { x: -0.68, z: 0.36, ry: 0.55, s: 0.34 },
      { x: -0.44, z: 0.58, ry: 1.25, s: 0.30 },
      { x: -0.82, z: 0.12, ry: -0.35, s: 0.28 },
    ];
    for (const ls of leafSpecs) {
      const lf = new THREE.Mesh(leafGeo, accentLeafMat);
      lf.position.set(ls.x, 0.03, ls.z);
      lf.rotation.y = ls.ry;
      lf.scale.setScalar(ls.s);
      lf.castShadow = true;
      lf.receiveShadow = true;
      accentPinch.add(lf);
    }

    accentPinch.position.set(4.52, 0.0, -3.52);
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

    /* ---- Instanced 3D Particles (Macro-Textured Botanical Ingredients, Spices, Herbs, Bubbles) ---- */
    const pepperTex = createPepperMustardTextures();
    const sphereGeo = new THREE.IcosahedronGeometry(0.056, 2);
    const spPos = sphereGeo.attributes.position;
    for (let i = 0; i < spPos.count; i++) {
      const vx = spPos.getX(i), vy = spPos.getY(i), vz = spPos.getZ(i);
      const lump = 1.0 + 0.07 * Math.sin(vx * 75 + vy * 62) * Math.cos(vz * 68);
      spPos.setXYZ(i, vx * lump, vy * lump, vz * lump);
    }
    sphereGeo.computeVertexNormals();
    sphereInst = new THREE.InstancedMesh(
      sphereGeo,
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        normalMap: pepperTex.normal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.42,
        metalness: 0.02,
        clearcoat: 0.32,
        clearcoatRoughness: 0.28,
      }),
      MAX_PARTICLES
    );
    sphereInst.castShadow = true;
    sphereInst.receiveShadow = true;
    sphereInst.count = 0;
    sphereInst.frustumCulled = false;
    scene.add(sphereInst);

    /* Arched, V-creased & macro-veined glossy botanical leaf/petal geometry (curry, tulsi, rose, poha) */
    flatInst = new THREE.InstancedMesh(
      leafGeo,
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: leafTex.diff,
        normalMap: leafTex.normal,
        normalScale: new THREE.Vector2(0.90, 0.90),
        roughnessMap: leafTex.rough,
        vertexColors: true,
        roughness: 0.38,
        metalness: 0.0,
        clearcoat: 0.44,
        clearcoatRoughness: 0.22,
        sheen: 0.14,
        sheenColor: new THREE.Color(0x3b6e26),
        side: THREE.DoubleSide,
      }),
      MAX_PARTICLES
    );
    flatInst.castShadow = true;
    flatInst.receiveShadow = true;
    flatInst.count = 0;
    flatInst.frustumCulled = false;
    scene.add(flatInst);

    /* Sculpted serrated 3-lobed fresh chopped coriander (dhania) leaflets */
    const coriTex = createCorianderTextures();
    corianderInst = new THREE.InstancedMesh(
      buildCorianderLeafGeometry(),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: coriTex.diff,
        normalMap: coriTex.normal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.56,
        metalness: 0.0,
        clearcoat: 0.08,
        clearcoatRoughness: 0.45,
        sheen: 0.26,
        sheenColor: new THREE.Color(0x6ea844),
        side: THREE.DoubleSide,
      }),
      MAX_PARTICLES
    );
    corianderInst.castShadow = true;
    corianderInst.receiveShadow = true;
    corianderInst.count = 0;
    corianderInst.frustumCulled = false;
    scene.add(corianderInst);

    /* Curved crinkled glossy dried Indian red chilli (sookhi lal mirch) pod segments */
    const redChilliTex = createDriedRedChilliTextures();
    redChilliInst = new THREE.InstancedMesh(
      buildDriedRedChilliGeometry(),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: redChilliTex.diff,
        normalMap: redChilliTex.normal,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughness: 0.30,
        metalness: 0.0,
        clearcoat: 0.62,
        clearcoatRoughness: 0.18,
      }),
      120
    );
    redChilliInst.castShadow = true;
    redChilliInst.receiveShadow = true;
    redChilliInst.count = 0;
    redChilliInst.frustumCulled = false;
    scene.add(redChilliInst);

    /* Juicy translucent country tomato chunks with ruby skin & pale-gold seeds */
    const tomatoTex = createTomatoTextures();
    tomatoInst = new THREE.InstancedMesh(
      buildTomatoChunkGeometry(),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: tomatoTex.diff,
        normalMap: tomatoTex.normal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.18,
        metalness: 0.0,
        clearcoat: 0.76,
        clearcoatRoughness: 0.12,
      }),
      160
    );
    tomatoInst.castShadow = true;
    tomatoInst.receiveShadow = true;
    tomatoInst.count = 0;
    tomatoInst.frustumCulled = false;
    scene.add(tomatoInst);

    /* Plump roasted split Indian peanuts with mottled russet skin & toasted golden belly */
    const peanutTex = createPeanutTextures();
    peanutInst = new THREE.InstancedMesh(
      buildPeanutGeometry(),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: peanutTex.diff,
        normalMap: peanutTex.normal,
        normalScale: new THREE.Vector2(0.80, 0.80),
        roughness: 0.36,
        metalness: 0.0,
        clearcoat: 0.36,
        clearcoatRoughness: 0.24,
      }),
      180
    );
    peanutInst.castShadow = true;
    peanutInst.receiveShadow = true;
    peanutInst.count = 0;
    peanutInst.frustumCulled = false;
    scene.add(peanutInst);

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

    /* Pointed, 5-ridged macro-textured curved seed spindle (cumin/jeera, dal, almonds, saffron) */
    const seedTex = createSpiceSeedTextures();
    seedInst = new THREE.InstancedMesh(
      buildTaperedSeedGeometry(),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: seedTex.diff,
        normalMap: seedTex.normal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        vertexColors: true,
        roughness: 0.44,
        metalness: 0.01,
        clearcoat: 0.24,
        clearcoatRoughness: 0.32,
      }),
      MAX_PARTICLES
    );
    seedInst.castShadow = true;
    seedInst.receiveShadow = true;
    seedInst.count = 0;
    seedInst.frustumCulled = false;
    scene.add(seedInst);

    /* Anatomical variable-radius toasted crescent cashew nut with caramelized ghee blush */
    const cashewTex = createCashewTextures();
    cashewInst = new THREE.InstancedMesh(
      buildCashewGeometry(),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: cashewTex.diff,
        normalMap: cashewTex.normal,
        normalScale: new THREE.Vector2(0.60, 0.60),
        roughness: 0.38,
        metalness: 0.0,
        clearcoat: 0.34,
        clearcoatRoughness: 0.26,
      }),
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
        roughness: 0.04,
        metalness: 0.0,
        ior: 1.33,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      }),
      MAX_PARTICLES
    );
    bubbleInst.count = 0;
    bubbleInst.frustumCulled = false;
    scene.add(bubbleInst);

    /* ---- 3D Volumetric Photographic Wispy Steam Sprites ---- */
    for (let i = 0; i < 48; i++) {
      const spMat = new THREE.SpriteMaterial({
        map: steamTexList[i % steamTexList.length],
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
        gtaoPass.blendIntensity = 0.92;
        gtaoPass.updateGtaoMaterial({
          radius: 0.48,          // world units (~ a 4.5 cm crevice at this scale)
          distanceExponent: 1.6,
          thickness: 0.55,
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
      uContrast: { value: 1.07 },
      uSaturation: { value: 1.08 },
      uWarmth: { value: 0.012 },
      uVignette: { value: 0.22 },
      uGrain: { value: 0.012 },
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
    frame.foodHint = null;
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
    frame.corianderCount = 0;
    frame.redChilliCount = 0;
    frame.tomatoCount = 0;
    frame.peanutCount = 0;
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
    corianderInst.count = 0;
    redChilliInst.count = 0;
    tomatoInst.count = 0;
    peanutInst.count = 0;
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
    /* If the DSLR wood tabletop photo finished decoding after init() (e.g. live studio), swap it in once */
    if (counterMesh && !counterMesh.userData.hasPhotoWood) {
      const photoImg = window.E && window.E.IMG && window.E.IMG.table_wood_bg;
      if (photoImg && photoImg.complete && photoImg.naturalWidth > 0) {
        const pt = buildPhotoWoodTextures(photoImg);
        counterMesh.material.map = pt.diff;
        counterMesh.material.normalMap = pt.normal;
        counterMesh.material.roughnessMap = pt.rough;
        counterMesh.material.needsUpdate = true;
        counterMesh.userData.hasPhotoWood = true;
      }
    }
  }

  function onTableAccents(o) {
    if (!frame.active) return;
    o = o || {};
    const slide = o.slide || 0;
    towelMesh.position.set(-4.52 - slide * 2.2, 0.0, 2.86);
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
      chutneyBowlMesh = buildSteelKatori(false);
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

      const foodUniforms = {
        uTime: { value: 0 },
        uFoodRes: { value: FOOD_RES },
        uWetness: { value: 0.38 },
        uOilSheen: { value: 0.14 },
        uSimmer: { value: 0.0 },
        uSwirl: { value: 0.0 },
        uGrainRelief: { value: 0.62 },
        uMeniscus: { value: 0.35 },
        uBrothSSS: { value: 0.12 },
        uOilTint: { value: new THREE.Color(0xf4c648) },
      };

      const mat = new THREE.MeshPhysicalMaterial({
        map: tex,
        color: 0xf0eae0,
        transparent: true,
        roughness: 0.68,
        metalness: 0.0,
        clearcoat: 0.12,
        clearcoatRoughness: 0.32,
        ior: 1.46,
        specularIntensity: 0.65,
      });
      mat.userData.foodUniforms = foodUniforms;
      mat.customProgramCacheKey = () => 'food-surface-p2-v1';
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, foodUniforms);

        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            varying vec3 vFoodT;
            varying vec3 vFoodB;`
          )
          .replace(
            '#include <beginnormal_vertex>',
            `#include <beginnormal_vertex>
            vFoodT = normalize( normalMatrix * vec3( 1.0, 0.0, 0.0 ) );
            vFoodB = normalize( normalMatrix * vec3( 0.0, 0.0, -1.0 ) );`
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uTime;
            uniform float uFoodRes;
            uniform float uWetness;
            uniform float uOilSheen;
            uniform float uSimmer;
            uniform float uSwirl;
            uniform float uGrainRelief;
            uniform float uMeniscus;
            uniform float uBrothSSS;
            uniform vec3 uOilTint;
            varying vec3 vFoodT;
            varying vec3 vFoodB;

            float foodHash( vec2 p ) {
              return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453123 );
            }
            float foodNoise( vec2 p ) {
              vec2 i = floor( p );
              vec2 f = fract( p );
              vec2 u = f * f * ( 3.0 - 2.0 * f );
              return mix(
                mix( foodHash( i + vec2( 0.0, 0.0 ) ), foodHash( i + vec2( 1.0, 0.0 ) ), u.x ),
                mix( foodHash( i + vec2( 0.0, 1.0 ) ), foodHash( i + vec2( 1.0, 1.0 ) ), u.x ),
                u.y
              );
            }
            float foodFbm( vec2 p ) {
              float v = 0.0;
              float a = 0.5;
              mat2 rot = mat2( 0.80, -0.60, 0.60, 0.80 );
              for ( int i = 0; i < 3; i++ ) {
                v += a * foodNoise( p );
                p = rot * p * 2.04 + vec2( 13.7, -9.3 );
                a *= 0.5;
              }
              return v;
            }
            float foodOilField( vec2 p, float t ) {
              vec2 q = vec2(
                foodFbm( p * 2.8 + vec2( t * 0.08, -t * 0.05 ) ),
                foodFbm( p * 2.8 + vec2( 4.2, -2.7 ) + vec2( -t * 0.06, t * 0.07 ) )
              );
              return foodFbm( p * 3.6 + q * 1.45 );
            }`
          )
          .replace(
            '#include <map_fragment>',
            `#include <map_fragment>
            float foodAlpha = diffuseColor.a;
            if ( foodAlpha < 0.02 ) discard;
            float foodEdgeFade = smoothstep( 0.10, 0.72, foodAlpha );
            vec2 centeredUv = ( vMapUv - 0.5 ) * 2.0;
            float foodR = length( centeredUv );

            /* 4-tap live Sobel micro-relief from food canvas + wider alpha edge probe */
            float pxStep = 1.65 / max( 256.0, uFoodRes );
            vec4 tL = texture2D( map, vMapUv + vec2( -pxStep, 0.0 ) );
            vec4 tR = texture2D( map, vMapUv + vec2(  pxStep, 0.0 ) );
            vec4 tU = texture2D( map, vMapUv + vec2( 0.0,  pxStep ) );
            vec4 tD = texture2D( map, vMapUv + vec2( 0.0, -pxStep ) );
            vec3 lumaW = vec3( 0.299, 0.587, 0.114 );
            float lumC = dot( diffuseColor.rgb, lumaW );
            float lumL = dot( tL.rgb, lumaW );
            float lumR = dot( tR.rgb, lumaW );
            float lumU = dot( tU.rgb, lumaW );
            float lumD = dot( tD.rgb, lumaW );
            vec2 sobelGrad = vec2( lumR - lumL, lumU - lumD ) * foodEdgeFade;
            float lumAvg = 0.25 * ( lumL + lumR + lumU + lumD );
            float cavity = clamp( ( lumAvg - lumC ) * 2.2, -0.25, 0.35 ) * foodEdgeFade;

            float wideStep = 14.0 / max( 256.0, uFoodRes );
            float minAlphaWide = min(
              min( texture2D( map, vMapUv + vec2( -wideStep, 0.0 ) ).a, texture2D( map, vMapUv + vec2( wideStep, 0.0 ) ).a ),
              min( texture2D( map, vMapUv + vec2( 0.0, wideStep ) ).a, texture2D( map, vMapUv + vec2( 0.0, -wideStep ) ).a )
            );
            float alphaRim = clamp( 1.0 - minAlphaWide, 0.0, 1.0 );
            float meniscusRim = max( smoothstep( 0.76, 0.985, foodR ), smoothstep( 0.08, 0.80, alphaRim ) ) * foodEdgeFade;

            /* Domain-warped organic swirling oil/ghee sheen & rim droplet beads */
            float swAng = uSwirl * ( 1.15 - foodR * 0.35 );
            float cSw = cos( swAng ), sSw = sin( swAng );
            vec2 swirlP = mat2( cSw, -sSw, sSw, cSw ) * centeredUv;
            float oilF = foodOilField( swirlP, uTime );
            float oilFx = foodOilField( swirlP + vec2( 0.035, 0.0 ), uTime );
            float oilFy = foodOilField( swirlP + vec2( 0.0, 0.035 ), uTime );
            float oilSlick = smoothstep( 0.46, 0.68, oilF );
            float rimRing = smoothstep( 0.68, 0.86, foodR ) * ( 1.0 - smoothstep( 0.92, 1.0, foodR ) );
            float oilRimBeads = rimRing * smoothstep( 0.42, 0.66, foodNoise( swirlP * 9.5 + vec2( uTime * 0.15, -uTime * 0.12 ) ) );
            float oilMask = clamp( ( oilSlick * 0.82 + oilRimBeads * 0.65 ) * uOilSheen * foodEdgeFade, 0.0, 1.0 );
            vec2 oilGrad = vec2( oilFx - oilF, oilFy - oilF ) * 12.0;

            /* Simmering capillary convection ripples */
            vec2 simP1 = centeredUv * 6.5 + vec2( uTime * 0.55, -uTime * 0.42 );
            vec2 simP2 = centeredUv * 11.0 + vec2( -uTime * 0.78, uTime * 0.64 );
            float sim0 = foodNoise( simP1 ) + 0.5 * foodNoise( simP2 );
            float simX = foodNoise( simP1 + vec2( 0.12, 0.0 ) ) + 0.5 * foodNoise( simP2 + vec2( 0.12, 0.0 ) );
            float simY = foodNoise( simP1 + vec2( 0.0, 0.12 ) ) + 0.5 * foodNoise( simP2 + vec2( 0.0, 0.12 ) );
            vec2 simmerGrad = vec2( simX - sim0, simY - sim0 ) * ( 4.5 * uSimmer * foodEdgeFade );

            /* Inter-grain micro-cavity AO + specular ridge pop */
            diffuseColor.rgb *= ( 1.0 - max( 0.0, cavity ) * uGrainRelief * 0.42 );
            diffuseColor.rgb *= ( 1.0 + max( 0.0, -cavity ) * uGrainRelief * 0.14 );
            /* Optical meniscus edge deepening & golden oil-sheen glaze */
            diffuseColor.rgb *= ( 1.0 - meniscusRim * uMeniscus * 0.22 );
            diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * ( 0.86 + uOilTint * 0.36 ) + uOilTint * 0.07, oilMask * 0.48 );`
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
            float baseFoodRough = mix( 0.78, 0.22, clamp( uWetness, 0.0, 1.0 ) );
            roughnessFactor = clamp( mix( baseFoodRough, 0.08, oilMask * 0.85 ) - meniscusRim * uMeniscus * 0.10, 0.06, 0.88 );`
          )
          .replace(
            '#include <normal_fragment_maps>',
            `#include <normal_fragment_maps>
            vec3 fT = normalize( vFoodT );
            vec3 fB = normalize( vFoodB );
            vec2 radDir = normalize( centeredUv + vec2( 1e-4, 0.0 ) );
            vec2 nPerturb = -sobelGrad * ( uGrainRelief * 1.85 )
              + simmerGrad * ( uSimmer * 0.16 )
              + oilGrad * ( oilMask * 0.22 )
              - radDir * ( meniscusRim * uMeniscus * 0.26 );
            normal = normalize( normal + fT * nPerturb.x + fB * nPerturb.y );`
          )
          .replace(
            '#include <clearcoat_normal_fragment_maps>',
            `#include <clearcoat_normal_fragment_maps>
            #ifdef USE_CLEARCOAT
              vec2 ccPerturb = -sobelGrad * ( uGrainRelief * 0.55 )
                + simmerGrad * ( uSimmer * 0.22 )
                + oilGrad * ( oilMask * 0.28 )
                - radDir * ( meniscusRim * uMeniscus * 0.34 );
              clearcoatNormal = normalize( clearcoatNormal + fT * ccPerturb.x + fB * ccPerturb.y );
            #endif`
          )
          .replace(
            '#include <lights_physical_fragment>',
            `#include <lights_physical_fragment>
            #ifdef USE_CLEARCOAT
              material.clearcoat = clamp( ( uWetness * 0.44 + oilMask * 0.58 + meniscusRim * uMeniscus * 0.28 ) * foodEdgeFade, 0.0, 0.86 );
              material.clearcoatRoughness = clamp( mix( 0.44, 0.13, uWetness ) - oilMask * 0.06, 0.08, 0.52 );
            #endif`
          )
          .replace(
            '#include <lights_fragment_end>',
            `#include <lights_fragment_end>
            if ( uBrothSSS > 0.005 ) {
              float centerDepth = exp( -foodR * foodR * 1.45 ) * foodEdgeFade;
              float sssCloud = 0.78 + 0.22 * foodNoise( centeredUv * 4.5 + vec2( uTime * 0.12, -uTime * 0.09 ) );
              vec3 warmScatter = diffuseColor.rgb * vec3( 1.28, 0.78, 0.42 ) * centerDepth * sssCloud * uBrothSSS * 0.28;
              reflectedLight.indirectDiffuse += warmScatter;
            }`
          );
      };

      const mesh = new THREE.Mesh(foodGeoShared, mat);
      mesh.receiveShadow = true;
      mesh.visible = false;
      scene.add(mesh);
      foodPool.push({ canvas, ctx, tex, mat, mesh, lastKey: null });
    }
    return foodPool[idx];
  }

  /** Accumulate automatic food-surface hints from kitchen.js primitives during capturePanClip(). */
  function hintFoodSurface(h) {
    if (!frame.active || !h) return;
    if (!frame.foodHint) frame.foodHint = {};
    const fh = frame.foodHint;
    if (h.wetness != null) fh.wetness = Math.max(fh.wetness || 0, h.wetness);
    if (h.oilSheen != null) fh.oilSheen = Math.max(fh.oilSheen || 0, h.oilSheen);
    if (h.simmer != null) fh.simmer = Math.max(fh.simmer || 0, h.simmer);
    if (h.swirl != null) fh.swirl = h.swirl;
    if (h.grainRelief != null) fh.grainRelief = Math.max(fh.grainRelief || 0, h.grainRelief);
    if (h.meniscus != null) fh.meniscus = Math.max(fh.meniscus || 0, h.meniscus);
    if (h.brothSSS != null) fh.brothSSS = Math.max(fh.brothSSS || 0, h.brothSSS);
    if (h.oilTint) fh.oilTint = h.oilTint;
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
    frame.foodHint = {};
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

    /* Sync Phase 2 WebGL2 food/liquid/grain shader uniforms (explicit o.surface > auto hints > defaults) */
    const fu = slot.mat.userData.foodUniforms;
    if (fu) {
      const fh = frame.foodHint || {};
      const sf = o.surface || {};
      fu.uTime.value = frame.t;
      fu.uFoodRes.value = FOOD_RES;
      fu.uWetness.value = clamp(
        sf.wetness != null ? sf.wetness : (fh.wetness != null ? fh.wetness : Math.max(0.38, frame.foodGloss * 0.65)),
        0, 1
      );
      fu.uOilSheen.value = clamp(
        sf.oilSheen != null ? sf.oilSheen : (fh.oilSheen != null ? fh.oilSheen : 0.14),
        0, 1
      );
      fu.uSimmer.value = clamp(
        sf.simmer != null ? sf.simmer : (fh.simmer != null ? fh.simmer : 0.0),
        0, 1
      );
      fu.uSwirl.value = sf.swirl != null ? sf.swirl : (fh.swirl != null ? fh.swirl : 0.0);
      fu.uGrainRelief.value = clamp(
        sf.grainRelief != null ? sf.grainRelief : (fh.grainRelief != null ? fh.grainRelief : 0.62),
        0, 1
      );
      fu.uMeniscus.value = clamp(
        sf.meniscus != null ? sf.meniscus : (fh.meniscus != null ? fh.meniscus : 0.35),
        0, 1
      );
      fu.uBrothSSS.value = clamp(
        sf.brothSSS != null ? sf.brothSSS : (fh.brothSSS != null ? fh.brothSSS : 0.12),
        0, 1
      );
      const tintVal = sf.oilTint || fh.oilTint || '#f4c648';
      fu.uOilTint.value.set(tintVal);
    }
    frame.foodHint = null;
    frame.panDrawn = true;
    return true;
  }

  /* -------------------------------------- elevated 3D hands & tools --- */

  const _handTmpA = new THREE.Vector3();
  const _handTmpB = new THREE.Vector3();
  const _handTmpC = new THREE.Vector3();
  const _boneEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  const _boneQuat = new THREE.Quaternion();

  /** Apply an anatomical local-space bone rotation delta on top of the GLB bind pose. */
  function setSkinnedBone(boneMap, name, flexX, spreadY, rollZ) {
    const b = boneMap[name];
    if (!b || !b.userData.bindQuat) return;
    _boneEuler.set(flexX || 0, spreadY || 0, rollZ || 0, 'XYZ');
    _boneQuat.setFromEuler(_boneEuler);
    b.quaternion.copy(b.userData.bindQuat).multiply(_boneQuat);
  }

  /**
   * Pose all 25 bones of the MIT-licensed SkinnedMesh right hand (including real
   * metacarpal palm cupping, 3-joint finger curls, and anatomical thumb saddle opposition!).
   * WebXR bone local convention: flexX < 0 curls toward palm; spreadY fans laterally; rollZ twists.
   */
  function poseSkinnedHand(boneMap, pose, opts) {
    /* Reset wrist & metacarpals first */
    const fNames = ['index', 'middle', 'ring', 'pinky'];
    setSkinnedBone(boneMap, 'wrist', 0, 0, 0);
    for (const fn of fNames) {
      setSkinnedBone(boneMap, `${fn}-finger-metacarpal`, 0, 0, 0);
      setSkinnedBone(boneMap, `${fn}-finger-phalanx-proximal`, 0, 0, 0);
      setSkinnedBone(boneMap, `${fn}-finger-phalanx-intermediate`, 0, 0, 0);
      setSkinnedBone(boneMap, `${fn}-finger-phalanx-distal`, 0, 0, 0);
    }
    setSkinnedBone(boneMap, 'thumb-metacarpal', 0, 0, 0);
    setSkinnedBone(boneMap, 'thumb-phalanx-proximal', 0, 0, 0);
    setSkinnedBone(boneMap, 'thumb-phalanx-distal', 0, 0, 0);

    if (pose === 'kettle') {
      /* Firm hammer-fist around vertical D-handle bar; keep wrist neutral so forearm seam stays seamless */
      const mcps = [-1.18, -1.26, -1.32, -1.36];
      const pips = [-1.42, -1.48, -1.50, -1.46];
      const dips = [-0.96, -1.04, -1.06, -1.02];
      const metaCup = [0, -0.02, -0.08, -0.16];
      for (let i = 0; i < 4; i++) {
        const fn = fNames[i];
        setSkinnedBone(boneMap, `${fn}-finger-metacarpal`, metaCup[i], 0, 0);
        setSkinnedBone(boneMap, `${fn}-finger-phalanx-proximal`, mcps[i], 0, 0);
        setSkinnedBone(boneMap, `${fn}-finger-phalanx-intermediate`, pips[i], 0, 0);
        setSkinnedBone(boneMap, `${fn}-finger-phalanx-distal`, dips[i], 0, 0);
      }
      setSkinnedBone(boneMap, 'thumb-metacarpal', -0.42, 0.24, 0.18);
      setSkinnedBone(boneMap, 'thumb-phalanx-proximal', -0.48, 0.08, 0);
      setSkinnedBone(boneMap, 'thumb-phalanx-distal', -0.52, 0, 0);
    } else if (pose === 'utensil' || pose === 'grip') {
      /* Natural chef diagonal-palm grip: metacarpals cup the wooden handle, 4 fingers wrap
         snugly perpendicular around the shaft, thumb presses firmly onto upper-radial side! */
      const mcps = [-1.06, -1.22, -1.30, -1.36];
      const pips = [-1.32, -1.46, -1.50, -1.46];
      const dips = [-0.90, -1.06, -1.10, -1.04];
      const spreads = [0.06, 0.01, -0.03, -0.07];
      const metaCup = [0, -0.03, -0.10, -0.18];
      for (let i = 0; i < 4; i++) {
        const fn = fNames[i];
        setSkinnedBone(boneMap, `${fn}-finger-metacarpal`, metaCup[i], 0, 0);
        setSkinnedBone(boneMap, `${fn}-finger-phalanx-proximal`, mcps[i], spreads[i], 0);
        setSkinnedBone(boneMap, `${fn}-finger-phalanx-intermediate`, pips[i], 0, 0);
        setSkinnedBone(boneMap, `${fn}-finger-phalanx-distal`, dips[i], 0, 0);
      }
      setSkinnedBone(boneMap, 'thumb-metacarpal', -0.46, 0.22, 0.20);
      setSkinnedBone(boneMap, 'thumb-phalanx-proximal', -0.42, 0.06, 0);
      setSkinnedBone(boneMap, 'thumb-phalanx-distal', -0.48, 0, 0);
    } else if (pose === 'pinch') {
      /* Graceful culinary seasoning pinch: thumb & index/middle pads converge and rub open
         while ring & pinky tuck naturally in an organic cascade! */
      const op = clamp(opts.open != null ? opts.open : 0.35, 0, 1);

      setSkinnedBone(boneMap, 'index-finger-phalanx-proximal', lerp(-0.66, -0.40, op), -0.05, 0);
      setSkinnedBone(boneMap, 'index-finger-phalanx-intermediate', lerp(-0.90, -0.50, op), 0, 0);
      setSkinnedBone(boneMap, 'index-finger-phalanx-distal', lerp(-0.58, -0.28, op), 0, 0);

      setSkinnedBone(boneMap, 'middle-finger-phalanx-proximal', lerp(-0.74, -0.48, op), 0, 0);
      setSkinnedBone(boneMap, 'middle-finger-phalanx-intermediate', lerp(-0.96, -0.58, op), 0, 0);
      setSkinnedBone(boneMap, 'middle-finger-phalanx-distal', lerp(-0.60, -0.34, op), 0, 0);

      setSkinnedBone(boneMap, 'ring-finger-metacarpal', -0.08, 0, 0);
      setSkinnedBone(boneMap, 'ring-finger-phalanx-proximal', -0.98, -0.04, 0);
      setSkinnedBone(boneMap, 'ring-finger-phalanx-intermediate', -1.16, 0, 0);
      setSkinnedBone(boneMap, 'ring-finger-phalanx-distal', -0.78, 0, 0);

      setSkinnedBone(boneMap, 'pinky-finger-metacarpal', -0.14, 0, 0);
      setSkinnedBone(boneMap, 'pinky-finger-phalanx-proximal', -1.14, -0.08, 0);
      setSkinnedBone(boneMap, 'pinky-finger-phalanx-intermediate', -1.24, 0, 0);
      setSkinnedBone(boneMap, 'pinky-finger-phalanx-distal', -0.82, 0, 0);

      setSkinnedBone(boneMap, 'thumb-metacarpal', lerp(-0.58, -0.38, op), lerp(0.36, 0.22, op), 0.34);
      setSkinnedBone(boneMap, 'thumb-phalanx-proximal', lerp(-0.46, -0.26, op), 0.08, 0);
      setSkinnedBone(boneMap, 'thumb-phalanx-distal', lerp(-0.48, -0.24, op), 0, 0);
    } else if (pose === 'squeeze') {
      /* Firm curved citrus squeeze: cupped palm & all 5 digits press inward around yellow lemon dome */
      const sq = clamp(opts.squeeze || 0, 0, 1);
      const spreads = [0.14, 0.04, -0.05, -0.14];
      const metaCup = [0, -0.03, -0.09, -0.16];
      for (let i = 0; i < 4; i++) {
        const fn = fNames[i];
        setSkinnedBone(boneMap, `${fn}-finger-metacarpal`, metaCup[i], 0, 0);
        setSkinnedBone(boneMap, `${fn}-finger-phalanx-proximal`, -0.56 - sq * 0.24, spreads[i], 0);
        setSkinnedBone(boneMap, `${fn}-finger-phalanx-intermediate`, -0.80 - sq * 0.24, 0, 0);
        setSkinnedBone(boneMap, `${fn}-finger-phalanx-distal`, -0.54 - sq * 0.18, 0, 0);
      }
      setSkinnedBone(boneMap, 'thumb-metacarpal', -0.44 - sq * 0.16, 0.18 + sq * 0.14, 0.26);
      setSkinnedBone(boneMap, 'thumb-phalanx-proximal', -0.38 - sq * 0.16, 0.04, 0);
      setSkinnedBone(boneMap, 'thumb-phalanx-distal', -0.42 - sq * 0.16, 0, 0);
    } else {
      /* 'cup': C-clamp cradle around the outer rear wall of the katori — thumb braces outer rim
         lip while curved fingers support the exterior bowl belly cleanly with zero fingers inside! */
      const mcps = [-0.46, -0.56, -0.68, -0.80];
      const pips = [-0.64, -0.74, -0.86, -0.92];
      const dips = [-0.44, -0.50, -0.56, -0.58];
      const spreads = [0.08, 0.02, -0.04, -0.10];
      const metaCup = [0, -0.02, -0.06, -0.12];
      for (let i = 0; i < 4; i++) {
        const fn = fNames[i];
        setSkinnedBone(boneMap, `${fn}-finger-metacarpal`, metaCup[i], 0, 0);
        setSkinnedBone(boneMap, `${fn}-finger-phalanx-proximal`, mcps[i], spreads[i], 0);
        setSkinnedBone(boneMap, `${fn}-finger-phalanx-intermediate`, pips[i], 0, 0);
        setSkinnedBone(boneMap, `${fn}-finger-phalanx-distal`, dips[i], 0, 0);
      }
      setSkinnedBone(boneMap, 'thumb-metacarpal', -0.24, 0.14, 0.18);
      setSkinnedBone(boneMap, 'thumb-phalanx-proximal', -0.28, 0.06, 0);
      setSkinnedBone(boneMap, 'thumb-phalanx-distal', -0.36, 0, 0);
    }
  }

  function placeHand(x, y, ang, s, opts) {
    if (!frame.active || frame.handCount >= handPool.length) return null;
    opts = opts || {};
    const h = handPool[frame.handCount++];
    const p = mapPt(x, y);
    const yH = opts.y != null ? opts.y : 2.35;
    /* True-to-life adult hand scale relative to 28-30cm kadhai & clay bowl */
    const sc = (s / 104) * p.sx * (opts.scaleMul != null ? opts.scaleMul : (h.userData.isSkinned ? 1.18 : 1.28));
    const pose = opts.pose || 'cup';

    /* True right-hand positive forearm roll (+roll lifts radial/-Z thumb UP toward camera
       and turns ulnar/+Z pinky edge down toward table — matching natural human wrist posture!) */
    const defaultRoll = pose === 'kettle' ? 1.24
      : pose === 'utensil' || pose === 'grip' ? 0.34
      : pose === 'pinch' ? 0.36
      : pose === 'squeeze' ? 0.24
      : 0.38; // 'cup'
    const roll = opts.roll != null ? opts.roll : defaultRoll;
    const pitch = opts.pitch != null ? opts.pitch : -0.18;
    const yaw = opts.yaw != null ? opts.yaw : -ang;

    h.visible = true;
    /* 'YZX' order: 1) aim forearm horizontally (Y), 2) tilt wrist down (Z), 3) pronate/supinate (X) */
    h.rotation.order = 'YZX';
    h.rotation.set(roll, yaw, pitch);
    h.scale.setScalar(sc);
    h.position.set(p.x, yH, p.z);

    if (h.userData.isSkinned) {
      poseSkinnedHand(h.userData.boneMap, pose, opts);
    } else {
      /* Fallback procedural phalanx poses */
      const fgs = h.userData.fingers;
      const cmc = h.userData.thumbCmc;
      const tip = h.userData.thumbIp;

      if (pose === 'kettle') {
        for (let i = 0; i < 4; i++) {
          fgs[i].mcp.rotation.set(0, fgs[i].baseSpread * 0.15, -1.24 - i * 0.04);
          fgs[i].pip.rotation.set(0, 0, -1.48);
          fgs[i].dip.rotation.set(0, 0, -1.06);
        }
        cmc.rotation.set(-0.58, -0.22, -0.24);
        tip.rotation.set(0, -0.16, -0.54);
      } else if (pose === 'utensil' || pose === 'grip') {
        const mcpCurls = [-1.18, -1.28, -1.34, -1.38];
        const pipCurls = [-1.40, -1.52, -1.54, -1.50];
        const dipCurls = [-0.98, -1.12, -1.14, -1.10];
        const spreads  = [ 0.04,  0.01, -0.02, -0.05];
        for (let i = 0; i < 4; i++) {
          fgs[i].mcp.rotation.set(0, spreads[i], mcpCurls[i]);
          fgs[i].pip.rotation.set(0, 0, pipCurls[i]);
          fgs[i].dip.rotation.set(0, 0, dipCurls[i]);
        }
        cmc.rotation.set(-0.56, -0.24, -0.18);
        tip.rotation.set(0, -0.20, -0.52);
      } else if (pose === 'pinch') {
        const op = clamp(opts.open != null ? opts.open : 0.35, 0, 1);
        fgs[0].mcp.rotation.set(0, -0.06, lerp(-0.58, -0.34, op));
        fgs[0].pip.rotation.set(0, 0, lerp(-0.90, -0.48, op));
        fgs[0].dip.rotation.set(0, 0, lerp(-0.56, -0.26, op));
        fgs[1].mcp.rotation.set(0, -0.02, lerp(-0.66, -0.42, op));
        fgs[1].pip.rotation.set(0, 0, lerp(-0.94, -0.56, op));
        fgs[1].dip.rotation.set(0, 0, lerp(-0.58, -0.32, op));
        fgs[2].mcp.rotation.set(0, fgs[2].baseSpread * 0.5, -0.92);
        fgs[2].pip.rotation.set(0, 0, -1.14);
        fgs[2].dip.rotation.set(0, 0, -0.76);
        fgs[3].mcp.rotation.set(0, fgs[3].baseSpread * 0.6, -1.08);
        fgs[3].pip.rotation.set(0, 0, -1.20);
        fgs[3].dip.rotation.set(0, 0, -0.80);
        cmc.rotation.set(-0.96, lerp(-0.34, -0.14, op), lerp(-0.46, -0.28, op));
        tip.rotation.set(0, -0.14, lerp(-0.46, -0.22, op));
      } else if (pose === 'squeeze') {
        const sq = clamp(opts.squeeze || 0, 0, 1);
        for (let i = 0; i < 4; i++) {
          fgs[i].mcp.rotation.set(0, fgs[i].baseSpread * 1.15, -0.56 - sq * 0.24);
          fgs[i].pip.rotation.set(0, 0, -0.80 - sq * 0.24);
          fgs[i].dip.rotation.set(0, 0, -0.52 - sq * 0.18);
        }
        cmc.rotation.set(-0.84, 0.14 - sq * 0.18, -0.40 - sq * 0.16);
        tip.rotation.set(0, -0.18, -0.46 - sq * 0.16);
      } else {
        const mcpCurls = [-0.42, -0.52, -0.66, -0.78];
        const pipCurls = [-0.62, -0.72, -0.84, -0.90];
        const dipCurls = [-0.42, -0.48, -0.54, -0.56];
        const spreads  = [-0.08, -0.01,  0.04,  0.08];
        for (let i = 0; i < 4; i++) {
          fgs[i].mcp.rotation.set(0, spreads[i], mcpCurls[i]);
          fgs[i].pip.rotation.set(0, 0, pipCurls[i]);
          fgs[i].dip.rotation.set(0, 0, dipCurls[i]);
        }
        cmc.rotation.set(-0.64, 0.24, -0.16);
        tip.rotation.set(0, -0.24, -0.38);
      }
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

  /** Ensure any hand grip target stays safely elevated above & clear of the cooking vessel rim. */
  function ensureGripClearsVessel(v, gripPos, minMarginY) {
    if (!v) return gripPos;
    const dx = gripPos.x - v.x;
    const dz = gripPos.z - v.z;
    const dist = Math.hypot(dx, dz);
    /* Within outer rim + handle zone (1.32 * v.r), lift grip cleanly above vessel rim! */
    if (dist < v.r * 1.32) {
      const reqY = v.rimY + (minMarginY != null ? minMarginY : 0.56);
      if (gripPos.y < reqY) gripPos.y = reqY;
    }
    return gripPos;
  }

  function onHandBowl(wx0, wy0, ang, s, o) {
    if (!frame.active || frame.katoriCount >= katoriPool.length) return;
    o = o || {};
    const tip = o.tip || 0;
    /* Advance the handled pouring pan slightly inward over the vessel so liquid drops
       naturally downward while the long walnut handle keeps the hand outside the rim! */
    const reach = (o.reach || 1.04) * 1.32;
    const bx = wx0 + Math.cos(ang) * reach * s;
    const by = wy0 + Math.sin(ang) * reach * s;

    const kat = katoriPool[frame.katoriCount++];
    const bp = mapPt(bx, by);
    const katSc = (s / 104) * bp.sx * 1.08;
    const v = frame.activeVessel;
    const minBowlY = v ? v.rimY + 0.58 : 2.18;
    const katY = Math.max(minBowlY, 2.28 - tip * 0.14);
    kat.visible = true;
    kat.position.set(bp.x, katY, bp.z);
    /* Tilt handled tadka/pouring pan forward around local Z axis toward the vessel center */
    kat.rotation.set(0, -ang, -tip * 0.66);
    kat.scale.setScalar(katSc);
    kat.updateMatrixWorld(true);

    /* Hand grips the turned walnut handle well outside and above the cooking vessel rim! */
    if (kat.userData.handleGrip) {
      kat.userData.handleGrip.getWorldPosition(_handTmpB);
    } else {
      _handTmpB.set(-1.15, 0.45, 0).applyMatrix4(kat.matrixWorld);
    }
    ensureGripClearsVessel(v, _handTmpB, 0.62);
    placeHand(wx0, wy0, ang, s, {
      yaw: -ang - 0.56,
      roll: 0.36,
      pitch: -0.14 - tip * 0.28,
      pose: 'utensil',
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

    /* Place kettle first, then lock right hand's neutral hammer fist snugly around its rear D-handle bar! */
    const kt = kettlePool[frame.kettleCount++];
    const kp = mapPt(kx, ky);
    kt.visible = true;
    kt.position.set(kp.x, 2.02, kp.z);
    kt.rotation.set(0, -ang, -0.32 - tip * 0.22);
    kt.scale.setScalar((s / 104) * kp.sx * 1.06);
    kt.updateMatrixWorld(true);

    _handTmpB.set(-0.96, 0.52, 0).applyMatrix4(kt.matrixWorld);
    placeHand(wx0, wy0, ang, s, {
      yaw: -ang - 0.38,
      roll: 1.24,
      pitch: -0.16 - tip * 0.14,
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
    const handX = lerp(pHand.x, pTip.x, 0.20);
    const handZ = lerp(pHand.z, pTip.z, 0.20);
    const baseHandY = stirring ? 1.98 : 2.26 - tip * 0.14;
    const handY = stirring ? computeRimClearHandY(v, pTip, tipY, handX, handZ, baseHandY) : baseHandY;

    const dx = pTip.x - handX;
    const dy = tipY - (handY - 0.16);
    const dz = pTip.z - handZ;
    const horiz = Math.hypot(dx, dz) || 0.01;
    const toolYaw = -Math.atan2(dz, dx);
    const toolPitch = Math.atan2(dy, horiz);

    /* Natural overhand diagonal chef grip: broad dorsal hand visible from above,
       4 fingers wrapped tightly UNDER walnut shaft & thumb opposed along near edge! */
    _handTmpC.set(handX, handY - 0.16, handZ);
    const placed = placeHand(handX / S + 540, handZ / S + 540, ang, s, {
      y: handY,
      yaw: toolYaw - 0.64,
      roll: stirring ? 0.32 : 0.44 - tip * 0.36,
      pitch: clamp(toolPitch * 0.45, -0.34, -0.10),
      pose: 'utensil',
      gripTarget: _handTmpC,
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
    const handX = lerp(pHand.x, pTip.x, 0.24);
    const handZ = lerp(pHand.z, pTip.z, 0.24);
    const handY = computeRimClearHandY(v, pTip, tipY, handX, handZ, 2.02);

    const dx = pTip.x - handX;
    const dy = tipY - (handY - 0.16);
    const dz = pTip.z - handZ;
    const horiz = Math.hypot(dx, dz) || 0.01;
    const toolYaw = -Math.atan2(dz, dx);
    const toolPitch = Math.atan2(dy, horiz);

    _handTmpC.set(handX, handY - 0.16, handZ);
    const placed = placeHand(handX / S + 540, handZ / S + 540, ang, s, {
      y: handY,
      yaw: toolYaw - 0.66,
      roll: 0.34,
      pitch: clamp(toolPitch * 0.46, -0.40, -0.14),
      pose: 'utensil',
      gripTarget: _handTmpC,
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

    const handX = lerp(pHand.x, pTip.x, 0.28);
    const handZ = lerp(pHand.z, pTip.z, 0.28);
    const handY = computeRimClearHandY(v, pTip, tipY, handX, handZ, 2.04);

    const dx = pTip.x - handX;
    const dy = tipY - (handY - 0.16);
    const dz = pTip.z - handZ;
    const horiz = Math.hypot(dx, dz) || 0.01;
    const toolYaw = -Math.atan2(dz, dx);
    const toolPitch = Math.atan2(dy, horiz);

    _handTmpC.set(handX, handY - 0.16, handZ);
    const placed = placeHand(
      handX / S + 540,
      handZ / S + 540,
      ang,
      s,
      {
        y: handY,
        yaw: toolYaw - 0.66,
        roll: 0.40,
        pitch: clamp(toolPitch * 0.45, -0.38, -0.14),
        pose: 'utensil',
        gripTarget: _handTmpC,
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
    const v = frame.activeVessel;
    const pinchY = Math.max(2.60, v ? v.rimY + 1.05 : 2.60);
    const placed = placeHand(wx0, wy0, ang, s, {
      y: pinchY,
      yaw: -ang - 0.38,
      roll: 0.36,
      pitch: -0.28,
      open: o.open != null ? o.open : 0.4,
      pose: 'pinch',
    });
    if (placed) {
      /* Compute live pinch origin right between actual index and thumb fingertips! */
      const pt = new THREE.Vector3();
      if (placed.h.userData.idxTip && placed.h.userData.thTip) {
        placed.h.userData.idxTip.getWorldPosition(_handTmpA);
        placed.h.userData.thTip.getWorldPosition(_handTmpB);
        pt.addVectors(_handTmpA, _handTmpB).multiplyScalar(0.5);
      } else {
        placed.h.userData.pinchTip.getWorldPosition(pt);
      }
      frame.activePinchPos = pt;
    }
  }

  function onHandLemon(wx0, wy0, ang, s, o) {
    if (!frame.active || frame.lemonHandCount >= lemonHandPool.length) return;
    o = o || {};
    const squeeze = o.squeeze || 0;
    /* Advance handled citrus press over pan so lemon sprays into food while hand stays outside rim! */
    const lx = wx0 + Math.cos(ang) * 1.15 * s;
    const ly = wy0 + Math.sin(ang) * 1.15 * s;
    const lp = mapPt(lx, ly);
    const v = frame.activeVessel;
    const lemY = Math.max(2.24, v ? v.rimY + 0.62 : 2.24);

    const lm = lemonHandPool[frame.lemonHandCount++];
    lm.visible = true;
    lm.position.set(lp.x, lemY, lp.z);
    lm.rotation.set(0.06, -ang, -squeeze * 0.14);
    const sq = 1 - squeeze * 0.15;
    lm.scale.setScalar((s / 104) * lp.sx * 0.96);
    lm.scale.z *= sq;
    lm.updateMatrixWorld(true);

    /* Hand grips the wooden citrus-press handle cleanly outside & above the pan rim! */
    if (lm.userData.handleGrip) {
      lm.userData.handleGrip.getWorldPosition(_handTmpB);
    } else {
      _handTmpB.set(lp.x - Math.cos(ang) * 0.85, lemY + 0.25, lp.z - Math.sin(ang) * 0.85);
    }
    ensureGripClearsVessel(v, _handTmpB, 0.62);
    placeHand(wx0, wy0, ang, s, {
      yaw: -ang - 0.56,
      roll: 0.36,
      pitch: -0.18,
      pose: 'utensil',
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

  function pushCoriander(x, y, z, rx, ry, rz, sx, sy, sz, colHex) {
    if (frame.corianderCount >= MAX_PARTICLES) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    corianderInst.setMatrixAt(frame.corianderCount, dummy.matrix);
    tmpColor.setHex(colHex);
    corianderInst.setColorAt(frame.corianderCount, tmpColor);
    frame.corianderCount++;
  }

  function pushRedChilli(x, y, z, rx, ry, rz, sx, sy, sz, colHex) {
    if (frame.redChilliCount >= 120) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    redChilliInst.setMatrixAt(frame.redChilliCount, dummy.matrix);
    tmpColor.setHex(colHex);
    redChilliInst.setColorAt(frame.redChilliCount, tmpColor);
    frame.redChilliCount++;
  }

  function pushTomato(x, y, z, rx, ry, rz, sx, sy, sz, colHex) {
    if (frame.tomatoCount >= 160) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    tomatoInst.setMatrixAt(frame.tomatoCount, dummy.matrix);
    tmpColor.setHex(colHex);
    tomatoInst.setColorAt(frame.tomatoCount, tmpColor);
    frame.tomatoCount++;
  }

  function pushPeanut(x, y, z, rx, ry, rz, sx, sy, sz, colHex) {
    if (frame.peanutCount >= 180) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    peanutInst.setMatrixAt(frame.peanutCount, dummy.matrix);
    tmpColor.setHex(colHex);
    peanutInst.setColorAt(frame.peanutCount, tmpColor);
    frame.peanutCount++;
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
        const col = idx % 2 === 0 ? 0xf6ece0 : 0xdec4a6;
        pushPeanut(x, y, z, rx, ry, rz, sc * 1.15, sc * 1.12, sc * 1.15, col);
        break;
      }
      case 'cashew': {
        const col = idx % 2 === 0 ? 0xfff6e8 : 0xebd0a4;
        pushCashew(x, y, z, rx, ry, rz, sc * 1.25, col);
        break;
      }
      case 'redChilli': {
        const col = idx % 2 === 0 ? 0xffffff : 0xe8d0cc;
        pushRedChilli(x, y, z, rx, ry, rz, sc * 1.05, sc * 1.0, sc * 1.0, col);
        break;
      }
      case 'tomato': {
        const col = idx % 2 === 0 ? 0xffffff : 0xf2dcd6;
        pushTomato(x, y, z, rx, ry, rz, sc * 1.05, sc * 0.95, sc * 1.05, col);
        break;
      }
      case 'peppercorn': {
        const col = idx % 2 === 0 ? 0x26201b : 0x1b1612;
        pushSphere(x, y, z, sc * 0.72, sc * 0.68, sc * 0.72, col);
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
        const col = idx % 2 === 0 ? 0x1e4d18 : 0x296020;
        pushLeaf(x, y, z, rx, ry, rz, sc * 1.78, sc * 1.18, sc * 1.24, col);
        break;
      }
      case 'coriander': {
        const col = idx % 2 === 0 ? 0x3b8022 : 0x4f9830;
        pushCoriander(x, y, z, rx, ry, rz, sc * 1.18, sc * 1.08, sc * 1.18, col);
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

  function emitCuminSeeds(x, y, r, appearOrOpts) {
    if (!frame.active || !frame.activeVessel) return;
    const o = typeof appearOrOpts === 'object' && appearOrOpts !== null
      ? appearOrOpts
      : { appear: appearOrOpts };
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.01) return;
    const N = Math.min(o.n || 34, 48);
    const seed = o.seed || 910;
    const spread = o.spread == null ? 0.72 : o.spread;
    const swirl = o.swirl || 0;
    for (let i = 0; i < N; i++) {
      const ord = i / N;
      const sc = E.backOut(clamp((appear - ord * 0.72) / 0.28, 0, 1));
      if (sc <= 0.05) continue;
      const dr = Math.sqrt(hash(seed + 40 + i * 1.7));
      const a = hash(seed + i * 2.1) * TAU + swirl * (1.06 - dr * 0.28);
      const d = dr * r * spread;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      emitIngredientPiece(
        'cumin',
        pos.wx,
        pos.wy + 0.005,
        pos.wz,
        0.10 * (hash(seed + 60 + i) - 0.5),
        hash(seed + 80 + i) * TAU + swirl * 0.65,
        0.10 * (hash(seed + 70 + i) - 0.5),
        (0.92 + hash(seed + 50 + i) * 0.32) * sc,
        i
      );
    }
  }

  function emitRedChillies(x, y, r, o) {
    if (!frame.active || !frame.activeVessel) return;
    o = o || {};
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.01) return;
    const n = Math.min(o.n || 6, 12);
    const seed = o.seed || 5310;
    const spread = o.spread == null ? 0.68 : o.spread;
    const swirl = o.swirl || 0;
    for (let i = 0; i < n; i++) {
      const ord = i / n;
      const sc = E.backOut(clamp((appear - ord * 0.55) / 0.45, 0, 1));
      if (sc <= 0.05) continue;
      const dr = 0.22 + hash(seed + i * 2.1) * 0.52;
      const a = hash(seed + 40 + i * 1.9) * TAU + swirl * (1.08 - dr * 0.32);
      const d = dr * r * spread;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      const lenSc = (1.02 + hash(seed + 110 + i) * 0.34) * sc;
      const radSc = (0.94 + hash(seed + 140 + i) * 0.22) * sc;
      pushRedChilli(
        pos.wx, pos.wy + 0.032, pos.wz,
        (hash(seed + 170 + i) - 0.5) * 0.24,
        hash(seed + 80 + i * 3.3) * TAU + swirl * 0.7,
        (hash(seed + 200 + i) - 0.5) * 0.28,
        lenSc, radSc, radSc,
        i % 2 === 0 ? 0xffffff : 0xead4d0
      );
    }
  }

  function emitTomatoChunks(x, y, r, o) {
    if (!frame.active || !frame.activeVessel) return;
    o = o || {};
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.01) return;
    const n = Math.min(o.n || 20, 28);
    const seed = o.seed || 3100;
    const spread = o.spread == null ? 0.74 : o.spread;
    const swirl = o.swirl || 0;
    const mashSoft = clamp(o.mashSoft || 0, 0, 1);
    for (let i = 0; i < n; i++) {
      const ord = i / n;
      const sc = E.backOut(clamp((appear - ord * 0.55) / 0.45, 0, 1));
      if (sc <= 0.05) continue;
      const dr = Math.sqrt(hash(seed + i * 2.9));
      const a = hash(seed + 100 + i * 1.7) * TAU + swirl * (1.10 - dr * 0.30);
      const d = dr * r * spread;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      const sz = (0.98 + hash(seed + 300 + i) * 0.48) * sc;
      const flatY = (1.0 - mashSoft * 0.38) * sz;
      pushTomato(
        pos.wx, pos.wy + 0.010 * (1 - mashSoft * 0.5), pos.wz,
        (hash(seed + 350 + i) - 0.5) * 0.35 + (i % 5 === 0 ? Math.PI : 0),
        hash(seed + 200 + i * 3.1) * TAU + swirl * 0.60,
        (hash(seed + 400 + i) - 0.5) * 0.35,
        sz * (0.92 + (i % 3) * 0.12), flatY, sz * (0.88 + ((i + 1) % 3) * 0.12),
        i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0xf5ded8 : 0xe8cbc4
      );
    }
  }

  function emitPeppercorns(x, y, r, o) {
    if (!frame.active || !frame.activeVessel) return;
    o = o || {};
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.01) return;
    const n = Math.min(o.n || 24, 34);
    const seed = o.seed || 5100;
    const spread = o.spread == null ? 0.74 : o.spread;
    const swirl = o.swirl || 0;
    for (let i = 0; i < n; i++) {
      const ord = i / n;
      const sc = E.backOut(clamp((appear - ord * 0.58) / 0.42, 0, 1));
      if (sc <= 0.05) continue;
      const dr = Math.sqrt(hash(seed + i * 2.7));
      const a = hash(seed + 100 + i * 1.9) * TAU + swirl * (1.08 - dr * 0.30);
      const d = dr * r * spread;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      const sz = (0.72 + hash(seed + 200 + i) * 0.32) * sc;
      pushSphere(
        pos.wx, pos.wy + 0.018, pos.wz,
        sz, sz * 0.92, sz,
        i % 3 === 0 ? 0x2d251e : 0x1e1813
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
    tmpColor.setHex(0xfff4e6).lerp(new THREE.Color(0xc88856), toast * 0.72);
    const colHex = tmpColor.getHex();

    for (let i = 0; i < n; i++) {
      const ord = i / n;
      const sc = E.backOut(clamp((appear - ord * 0.65) / 0.35, 0, 1));
      if (sc <= 0.05) continue;
      const a = hash(seed + i * 3.1) * TAU + swirl;
      const d = Math.sqrt(hash(seed + i * 5.7)) * r * spread;
      const pos = vesselCoord(x, y, r, x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (!pos) continue;
      const sz = (1.05 + hash(seed + i * 9) * 0.28) * sc;
      pushPeanut(
        pos.wx, pos.wy + 0.022, pos.wz,
        (hash(seed + i * 4) - 0.5) * 0.35 + (i % 3 === 0 ? Math.PI : 0),
        hash(seed + i * 8) * TAU + swirl,
        (hash(seed + i * 6) - 0.5) * 0.35,
        sz * 1.15, sz * 1.05, sz * 1.10,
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

  /** Volumetric 3D wispy curl-noise rising steam plumes drifting atmospherically above the vessel. */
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
    const baseY = frame.activeVessel ? frame.activeVessel.floorY + 0.28 : 0.65;

    for (let i = 0; i < n; i++) {
      if (frame.steamCount >= steamSprites.length) break;
      const sp = steamSprites[frame.steamCount++];
      const life = ((t * speed + hash(seed + i * 3.1)) % 1);
      const ang = hash(seed + i * 6.7) * TAU;
      /* Wider atmospheric ring offset so wispy tendrils frame the dish rather than fogging dead-center */
      const dist = (0.18 + Math.sqrt(hash(seed + i * 2.1)) * 0.68) * radW;
      const driftX = Math.sin(t * 0.85 + i * 2.3) * 0.48 * life;
      const driftZ = -0.42 * life + Math.cos(t * 0.68 + i * 1.7) * 0.30 * life;

      sp.visible = true;
      sp.position.set(
        p.x + Math.cos(ang) * dist + driftX,
        baseY + life * 4.10,
        p.z + Math.sin(ang) * dist + driftZ
      );
      const sz = (1.18 + life * 2.40) * (0.78 + hash(seed + i * 8.3) * 0.48);
      sp.scale.set(sz * 0.88, sz * 1.38, 1);
      const spinDir = i % 2 === 0 ? 1 : -1;
      sp.material.rotation = (hash(seed + i * 5.9) - 0.5) * 0.65 + life * 0.42 * spinDir;
      sp.material.opacity = Math.pow(Math.sin(life * Math.PI), 1.35) * alpha * 0.64;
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

    /* 1. Resolve deferred 3D pour streams snapped to exact kettle spout or handled pan lip! */
    let activePourEnd = null;
    for (let sIdx = 0; sIdx < frame.pendingStreams.length && frame.streamCount < streamPool.length; sIdx++) {
      const req = frame.pendingStreams[sIdx];
      const o = req.o;
      const idx = frame.streamCount++;
      const sm = streamPool[idx];
      const smMat = sm.userData.mat;
      const col = o.col || '#E8B838';
      const wPx = (o.w || 14) * req.taper;
      const r0 = clamp(wPx * S * 0.34, 0.018, 0.072);
      const r1 = r0 * 0.28;

      smMat.color.set(col);
      const upperCol = col.toUpperCase();
      const isCreamy = upperCol.startsWith('#FF') || upperCol.startsWith('#FB') || upperCol.startsWith('#FA')
        || upperCol.startsWith('#F8') || upperCol.startsWith('#F7') || upperCol.startsWith('#F5');
      smMat.opacity = isCreamy ? 0.86 : 0.62;
      smMat.roughness = isCreamy ? 0.16 : 0.05;

      const startPt = frame.activeSpoutPos
        ? frame.activeSpoutPos.clone()
        : frame.activeBowlLip
          ? frame.activeBowlLip.clone()
          : new THREE.Vector3(req.p0.x, 2.28, req.p0.z);

      /* Natural gravity pour throw: clamp horizontal throw so liquid falls in a steep
         graceful waterfall arc off the lip rather than stretching like a sideways pipe! */
      const rawDx = req.p1.x - startPt.x;
      const rawDz = req.p1.z - startPt.z;
      const rawDist = Math.hypot(rawDx, rawDz);
      const maxThrow = 0.62;
      const throwScale = rawDist > maxThrow ? maxThrow / rawDist : 1.0;
      const endPt = new THREE.Vector3(
        startPt.x + rawDx * throwScale,
        landingY,
        startPt.z + rawDz * throwScale
      );
      activePourEnd = endPt;

      updateStreamGeometry(
        sm,
        startPt,
        endPt,
        r0,
        r1,
        req.k,
        o.t != null ? o.t : frame.t,
        (o.wave || 1.2) * 0.008
      );
      sm.visible = true;

      if (req.k > 0.72 && idx < ripplePool.length) {
        const rp = ripplePool[idx];
        const tt = o.t != null ? o.t : frame.t;
        const phase = (tt * 3.0) % 1;
        rp.visible = true;
        rp.position.set(endPt.x, landingY + 0.02, endPt.z);
        const rs = 0.45 + phase * 1.9;
        rp.scale.set(rs, 1, rs);
        rp.material.color.set(col);
        rp.material.opacity = (1 - phase) * 0.48 * req.taper;
      }
    }

    /* 2. Resolve deferred 3D spice/ingredient rain snapped to exact 3D katori lip! */
    const solidKinds = new Set(['dicedOnion', 'mishri', 'cashew', 'peanut', 'mustard', 'dal', 'onion', 'poha', 'chilli', 'chilliRing', 'cumin', 'tomato', 'redChilli', 'peppercorn']);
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
        const targetX = activePourEnd ? activePourEnd.x : req.p1.x;
        const targetZ = activePourEnd ? activePourEnd.z : req.p1.z;
        const px = lerp(origin.x, targetX, Math.pow(u, 0.82)) + sx;
        const pz = lerp(origin.z, targetZ, Math.pow(u, 0.82)) + sz;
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

    /* 3. Populate real 3D heaped ingredients INSIDE the tilted handled pouring pan! */
    if (frame.activeBowlObj && bowlSolidKind) {
      const { kat, seed } = frame.activeBowlObj;
      const hasLiquidStream = frame.pendingStreams.length > 0;
      /* Keep golden ghee/oil pool visible when pouring liquid tadka + spices together! */
      if (!hasLiquidStream) kat.userData.fill.visible = false;
      for (let i = 0; i < 24; i++) {
        const a = hash(seed + 100 + i * 3.1) * TAU;
        const rad = Math.sqrt(hash(seed + 200 + i * 2.3)) * 0.34;
        const ly = hasLiquidStream
          ? 0.285 + hash(seed + 300 + i) * 0.02
          : 0.16 + (1 - rad / 0.36) * 0.16 + hash(seed + 300 + i) * 0.05;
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
    commit(corianderInst, frame.corianderCount);
    commit(redChilliInst, frame.redChilliCount);
    commit(tomatoInst, frame.tomatoCount);
    commit(peanutInst, frame.peanutCount);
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
    sphereInst = flatInst = corianderInst = redChilliInst = tomatoInst = peanutInst = cubeInst = onionDiceInst = onionSliceInst = null;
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
    hintFoodSurface,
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
    emitRedChillies,
    emitTomatoChunks,
    emitPeppercorns,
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

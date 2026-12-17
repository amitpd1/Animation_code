/* =============================================================================
   kitchen.js — the top-down cooking kit (studio edition)
   -----------------------------------------------------------------------------
   Camera straight down on a rich teak cooking table, a sleek hob / gas burner
   grounding the pan, natural hands with rolled linen sleeves entering smoothly
   from the frame edge, physically reactive food (sizzling, browning, swirling,
   steaming, thickening), and editorial recipe UI.

   Everything here is a PURE FUNCTION OF TIME. No Math.random(): every grain,
   bubble, wisp and droplet comes from E.hash(seed + i), so any frame at time t
   is 100% deterministic.
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;
  const TAU = Math.PI * 2;
  const FONT = '"Segoe UI", system-ui, -apple-system, Arial, sans-serif';

  /* --------------------------------------------------------------- helpers */

  function hexRgb(hex) {
    const str = String(hex || '#888888').trim();
    const rgbm = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(str);
    if (rgbm) return [Number(rgbm[1]), Number(rgbm[2]), Number(rgbm[3])];
    const h = str.replace('#', '');
    const n = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
    return [
      parseInt(n.slice(0, 2), 16) || 0,
      parseInt(n.slice(2, 4), 16) || 0,
      parseInt(n.slice(4, 6), 16) || 0,
    ];
  }

  /** tint('#B5834F', 0.3) lightens toward white; -0.3 darkens toward black. */
  E.tint = function (hex, k, a) {
    const [r, g, b] = hexRgb(hex);
    const t = k >= 0 ? 255 : 0;
    const m = (v) => Math.round(v + (t - v) * Math.abs(k));
    return a == null
      ? `rgb(${m(r)},${m(g)},${m(b)})`
      : `rgba(${m(r)},${m(g)},${m(b)},${a})`;
  };

  E.rgba = function (hex, a) {
    const [r, g, b] = hexRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  };

  /** Linear blend between two hex colors. Returns #rrggbb when alpha is omitted. */
  E.mixHex = function (hexA, hexB, k, a) {
    const c = E.clamp(k, 0, 1);
    const [r1, g1, b1] = hexRgb(hexA);
    const [r2, g2, b2] = hexRgb(hexB);
    const r = Math.round(r1 + (r2 - r1) * c);
    const g = Math.round(g1 + (g2 - g1) * c);
    const b = Math.round(b1 + (b2 - b1) * c);
    if (a != null) return `rgba(${r},${g},${b},${a})`;
    const hx = (v) => v.toString(16).padStart(2, '0');
    return `#${hx(r)}${hx(g)}${hx(b)}`;
  };

  /** Fixed upper-left studio key light direction, shared by every cooking prop. */
  const LX = -0.52, LY = -0.78;

  /**
   * Deterministic scatter inside a disc.
   * Supports optional swirl (angle offset scaled by radius for organic vortex)
   * and radial/angular appearance ordering.
   * Returns [x, y, angle, order, i, distRatio].
   */
  function scatter(x, y, r, n, seed, o) {
    o = typeof o === 'number' ? { from: o } : (o || {});
    const swirl = o.swirl || 0;
    const drift = o.drift || 0;
    const radial = !!o.radial;
    const from = o.from || 0;
    const out = [];
    for (let i = 0; i < n; i++) {
      const baseA = E.hash(seed + i * 1.71) * TAU;
      const dr = Math.sqrt(E.hash(seed + 31 + i * 2.93));
      const d = dr * r;
      /* Inner food rotates slightly faster when stirred, creating natural folding. */
      const a = baseA + swirl * (1.18 - dr * 0.42);
      const radWobble = drift ? Math.sin(swirl * 3.0 + i * 1.7) * drift * r * 0.06 : 0;
      const dd = E.clamp(d + radWobble, 0, r * 0.98);
      const order = radial
        ? E.clamp(dr * 0.72 + E.hash(seed + 79 + i * 1.3) * 0.28, 0, 0.999)
        : ((((baseA - from) % TAU) + TAU) % TAU) / TAU;
      out.push([x + Math.cos(a) * dd, y + Math.sin(a) * dd, a, order, i, dr]);
    }
    return out;
  }

  /** Smooth scale-in factor for an individual piece as `appear` crosses `order`. */
  function pieceScale(appear, order, span) {
    const s = span == null ? 0.16 : span;
    if (appear <= order * (1 - s)) return 0;
    const k = E.clamp((appear - order * (1 - s)) / s, 0, 1);
    return E.backOut(k);
  }

  /** A soft contact shadow: a radial-falloff ellipse. */
  E.softShadow = function (x, y, rx, ry, a) {
    if (rx <= 0.5 || ry <= 0.5) return;
    const c = E.ctx;
    const al = a == null ? 0.40 : a;
    c.save();
    c.translate(x, y);
    c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, `rgba(28,15,5,${al})`);
    g.addColorStop(0.55, `rgba(28,15,5,${al * 0.48})`);
    g.addColorStop(1, 'rgba(28,15,5,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, rx, 0, TAU);
    c.fill();
    c.restore();
  };

  /**
   * sphere3d — small round ingredient body with lit gradient, specular dot,
   * and optional cast shadow.
   */
  E.sphere3d = function (x, y, r, o) {
    o = o || {};
    if (r <= 0.3) return;
    const c = E.ctx;
    const col = o.fill || '#5A3A1E';
    if (o.shadow) E.softShadow(x + r * 0.45, y + r * 0.75, r * 1.45, r * 1.08, 0.28);

    const g = c.createRadialGradient(
      x - r * 0.36, y - r * 0.40, r * 0.05,
      x - r * 0.04, y - r * 0.04, r * 1.08);
    g.addColorStop(0, o.hi || E.tint(col, 0.58));
    g.addColorStop(0.46, E.tint(col, 0.08));
    g.addColorStop(1, o.dk || E.tint(col, -0.46));

    c.save();
    c.beginPath();
    c.ellipse(x, y, r, (o.ry == null ? r : o.ry), o.rot || 0, 0, TAU);
    c.fillStyle = g;
    c.globalAlpha = o.alpha == null ? 1 : o.alpha;
    c.fill();
    c.restore();

    if (o.gloss !== false && r > 2.0) {
      c.save();
      c.globalAlpha = 0.72 * (o.alpha == null ? 1 : o.alpha);
      c.fillStyle = '#FFF7E6';
      c.beginPath();
      c.ellipse(x - r * 0.33, y - r * 0.38, r * 0.29, r * 0.20, -0.55, 0, TAU);
      c.fill();
      c.restore();
    }
  };

  /**
   * recipeTimeline — shared step timeline controller for cooking episodes.
   * Accepts an array of step durations `[d0, d1, ...]` and returns:
   *   { durs, starts, total, stepAt(tt), built(j, cur, t0, t1) }
   */
  E.recipeTimeline = function (stepDurs) {
    const durs = stepDurs.slice();
    const starts = [];
    let acc = 0;
    for (let i = 0; i < durs.length; i++) {
      starts.push(acc);
      acc += durs[i];
    }
    return {
      durs,
      starts,
      total: acc,
      stepAt(tt) {
        for (let k = starts.length - 1; k >= 0; k--) {
          if (tt >= starts[k]) return { k, tk: tt - starts[k], dur: durs[k] };
        }
        return { k: 0, tk: 0, dur: durs[0] };
      },
      built(j, cur, t0, t1) {
        if (j < cur.k) return 1;
        if (j > cur.k) return 0;
        return E.easeOut(E.seg(cur.tk, t0, t1));
      },
    };
  };

  /** Smooth enter/exit envelope for an animated cooking hand during [a, b]. */
  E.handEnv = function (tk, a, b, ramp) {
    const r = ramp || 0.28;
    const enter = E.easeOut(E.seg(tk, a, a + r));
    const exit = 1 - E.easeIn(E.seg(tk, b - r, b));
    return E.clamp(enter * exit, 0, 1);
  };

  /** Clip to a pan's inner circle for the duration of fn(). Optional `o`: { cacheKey, covered }. */
  E.panClip = function (x, y, r, fn, o) {
    if (E.K3D && E.K3D.active && E.K3D.capturePanClip(x, y, r, fn, o)) return;
    if (o && o.covered) return;
    const c = E.ctx;
    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.clip();
    fn();
    c.restore();
  };

  /* ================================================================ surface */

  /**
   * woodTop — rich studio teak tabletop with varied plank tones, warm beveled
   * seams, fine wood grain fibers, subtle knots, and overhead warm key lighting.
   */
  E.woodTop = function (o) {
    if (E.K3D) { E.K3D.onWoodTop(o); return; }
    o = o || {};
    const c = E.ctx;
    const W = E.W, H = E.H;
    const rows = o.rows || 8;
    const base = o.base || '#9E6E42';

    c.save();
    c.fillStyle = base;
    c.fillRect(-40, -40, W + 80, H + 80);

    const hs = [];
    let sum = 0;
    for (let i = 0; i < rows; i++) {
      const v = 0.78 + E.hash(i * 3.71 + 1) * 0.44;
      hs.push(v);
      sum += v;
    }

    let y = -40;
    for (let i = 0; i < rows; i++) {
      const h = (hs[i] / sum) * (H + 80);
      const tone = E.hash(i * 3.71 + 2.1);

      /* Plank-by-plank warm/cool teak variation (alpha = 1 so it actually renders!) */
      const plankCol = E.tint(base, (tone - 0.5) * 0.26);
      const pg = c.createLinearGradient(-40, y, W + 40, y + h);
      pg.addColorStop(0, E.tint(plankCol, 0.08));
      pg.addColorStop(0.5, plankCol);
      pg.addColorStop(1, E.tint(plankCol, -0.10));
      c.fillStyle = pg;
      c.fillRect(-40, y, W + 80, h);

      /* Subtle plank chamfer: soft warm highlight on top edge, shadow on bottom */
      c.fillStyle = 'rgba(255,232,196,0.14)';
      c.fillRect(-40, y + 1.5, W + 80, 2.2);
      c.fillStyle = 'rgba(26,12,4,0.28)';
      c.fillRect(-40, y + h - 3.5, W + 80, 3.5);

      /* Butt joints */
      for (let j = 0; j < 2; j++) {
        const jx = -40 + (W + 80) * (0.14 + E.hash(i * 11 + j * 5 + 7) * 0.72);
        c.strokeStyle = 'rgba(34,18,7,0.22)';
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(jx, y + 2);
        c.lineTo(jx + (E.hash(i * 3 + j) - 0.5) * 3, y + h - 2);
        c.stroke();
        c.strokeStyle = 'rgba(255,226,184,0.08)';
        c.beginPath();
        c.moveTo(jx + 2, y + 2);
        c.lineTo(jx + 2 + (E.hash(i * 3 + j) - 0.5) * 3, y + h - 2);
        c.stroke();
      }

      /* Fine seam between planks */
      c.strokeStyle = 'rgba(28,14,5,0.44)';
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(-40, y);
      c.lineTo(W + 40, y);
      c.stroke();

      /* Organic wood-grain bands (smooth native bezier strokes, zero boil jitter) */
      for (let g = 0; g < 11; g++) {
        const gy = y + 8 + ((g + 0.5) * (h - 16)) / 11 + (E.hash(i * 13 + g) - 0.5) * 8;
        const amp = 1.4 + E.hash(i * 5 + g) * 5.2;
        const freq = 0.9 + E.hash(i * 7 + g) * 0.9;
        const phase = i * 2.1 + g * 0.85;
        c.beginPath();
        for (let s = 0; s <= 12; s++) {
          const px = -40 + ((W + 80) * s) / 12;
          const py = gy + Math.sin(s * freq + phase) * amp;
          if (s === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.strokeStyle = (g + i) % 3 === 0
          ? `rgba(232,188,136,${0.08 + E.hash(i * 17 + g) * 0.08})`
          : `rgba(68,38,16,${0.09 + E.hash(i * 19 + g) * 0.11})`;
        c.lineWidth = 0.9 + E.hash(i * 9 + g) * 2.4;
        c.stroke();
      }

      y += h;
    }

    /* Subtle knots */
    for (let k = 0; k < 2; k++) {
      const kx = 140 + E.hash(101 + k) * (W - 280);
      const ky = 180 + E.hash(202 + k) * (H - 360);
      const kg = c.createRadialGradient(kx, ky, 2, kx, ky, 24);
      kg.addColorStop(0, 'rgba(54,28,10,0.30)');
      kg.addColorStop(0.55, 'rgba(84,48,20,0.14)');
      kg.addColorStop(1, 'rgba(84,48,20,0)');
      c.save();
      c.translate(kx, ky);
      c.scale(1.6, 0.72);
      c.fillStyle = kg;
      c.beginPath();
      c.arc(0, 0, 24, 0, TAU);
      c.fill();
      c.restore();
    }

    /* Warm directional studio key light from upper left */
    const lg = c.createLinearGradient(0, 0, W * 0.82, H);
    lg.addColorStop(0, 'rgba(255,242,210,0.22)');
    lg.addColorStop(0.45, 'rgba(255,238,200,0.03)');
    lg.addColorStop(1, 'rgba(20,9,2,0.34)');
    c.fillStyle = lg;
    c.fillRect(-40, -40, W + 80, H + 80);

    /* Studio lens vignette */
    const vg = c.createRadialGradient(
      W * 0.45, H * 0.42, Math.min(W, H) * 0.28,
      W * 0.50, H * 0.50, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.75, 'rgba(20,10,3,0.12)');
    vg.addColorStop(1, 'rgba(18,8,2,0.40)');
    c.fillStyle = vg;
    c.fillRect(-40, -40, W + 80, H + 80);

    c.restore();
  };

  /**
   * tableAccents — subtle kitchen styling props peeking at the corners of the
   * tabletop (a folded Param Kisan forest-green linen cloth & a wooden spice
   * coaster) so the cooking frame feels like a real overhead culinary studio.
   */
  E.tableAccents = function (o) {
    if (E.K3D && E.K3D.active) { E.K3D.onTableAccents(o); return; }
    o = o || {};
    const c = E.ctx;
    const slide = o.slide || 0; // 0 = present, 1 = slid away
    if (slide >= 0.99) return;
    const dx = -slide * 260;

    /* Folded woven linen kitchen towel peeking from bottom-left corner */
    c.save();
    c.translate(-68 + dx, 760);
    c.rotate(-0.24);
    E.softShadow(12, 16, 150, 96, 0.34);
    const tg = c.createLinearGradient(-120, -80, 140, 90);
    tg.addColorStop(0, '#3D7358');
    tg.addColorStop(0.55, P.forest);
    tg.addColorStop(1, '#1D3C2D');
    c.beginPath();
    c.roundRect(-120, -76, 260, 152, 14);
    c.fillStyle = tg;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = 'rgba(20,42,30,0.55)';
    c.stroke();

    /* Subtle cream woven stripe & linen thread texture */
    c.save();
    c.beginPath();
    c.roundRect(-120, -76, 260, 152, 14);
    c.clip();
    c.fillStyle = 'rgba(241,236,226,0.22)';
    c.fillRect(68, -80, 14, 160);
    c.fillRect(90, -80, 5, 160);
    c.strokeStyle = 'rgba(255,250,240,0.06)';
    c.lineWidth = 1;
    for (let x = -115; x < 140; x += 8) {
      c.beginPath();
      c.moveTo(x, -76);
      c.lineTo(x, 76);
      c.stroke();
    }
    for (let y = -72; y < 76; y += 8) {
      c.beginPath();
      c.moveTo(-120, y);
      c.lineTo(140, y);
      c.stroke();
    }
    c.restore();
    c.restore();
  };

  /**
   * hobTop — sleek matte-black ceramic induction cooktop with brushed metal
   * bezel, glass reflection, touch controls, and pulsing radiant heat coil.
   */
  E.hobTop = function (x, y, w, h, o) {
    o = o || {};
    const c = E.ctx;
    const cx = x + w / 2, cy = y + h / 2;
    const t = o.t == null ? E.T : o.t;
    const glow = o.glow == null ? 0 : o.glow;

    c.save();
    /* Soft drop shadow grounding the hob on wood */
    E.softShadow(cx + 8, cy + 16, w * 0.56, h * 0.54, 0.48);

    /* Outer brushed dark metallic bezel */
    const frameG = c.createLinearGradient(x, y, x + w, y + h);
    frameG.addColorStop(0, '#46464E');
    frameG.addColorStop(0.35, '#25252A');
    frameG.addColorStop(1, '#141418');
    c.beginPath();
    c.roundRect(x, y, w, h, 34);
    c.fillStyle = frameG;
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(12,12,15,0.9)';
    c.stroke();

    /* Inner ceramic glass plate */
    const pad = 10;
    const glassG = c.createLinearGradient(x + pad, y + pad, x + w - pad, y + h - pad);
    glassG.addColorStop(0, '#2B2B31');
    glassG.addColorStop(0.45, '#1D1D22');
    glassG.addColorStop(1, '#141418');
    c.beginPath();
    c.roundRect(x + pad, y + pad, w - pad * 2, h - pad * 2, 26);
    c.fillStyle = glassG;
    c.fill();

    /* Subtle glass diagonal specular sheen */
    c.save();
    c.beginPath();
    c.roundRect(x + pad, y + pad, w - pad * 2, h - pad * 2, 26);
    c.clip();
    const sheenG = c.createLinearGradient(x, y, x + w * 0.7, y + h * 0.7);
    sheenG.addColorStop(0, 'rgba(255,255,255,0.09)');
    sheenG.addColorStop(0.32, 'rgba(255,255,255,0.02)');
    sheenG.addColorStop(0.33, 'rgba(255,255,255,0)');
    sheenG.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sheenG;
    c.fillRect(x, y, w, h);
    c.restore();

    /* Burner zone markings */
    const br = Math.min(w, h) * 0.35;
    c.strokeStyle = 'rgba(180,185,196,0.22)';
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(cx, cy + 8, br, 0, TAU);
    c.stroke();
    c.setLineDash([12, 10]);
    c.strokeStyle = 'rgba(180,185,196,0.16)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.arc(cx, cy + 8, br * 0.76, 0, TAU);
    c.stroke();
    c.setLineDash([]);

    /* Crosshair ticks */
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      c.strokeStyle = 'rgba(190,195,205,0.24)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * (br - 10), cy + 8 + Math.sin(a) * (br - 10));
      c.lineTo(cx + Math.cos(a) * (br + 10), cy + 8 + Math.sin(a) * (br + 10));
      c.stroke();
    }

    /* Radiant warm induction glow when flame/heat is on */
    if (glow > 0.01) {
      const pulse = 0.88 + 0.12 * Math.sin(t * 5.2);
      const rg = c.createRadialGradient(cx, cy + 8, br * 0.15, cx, cy + 8, br * 1.15);
      rg.addColorStop(0, `rgba(255,112,48,${0.26 * glow * pulse})`);
      rg.addColorStop(0.65, `rgba(235,72,28,${0.18 * glow * pulse})`);
      rg.addColorStop(1, 'rgba(235,72,28,0)');
      c.fillStyle = rg;
      c.beginPath();
      c.arc(cx, cy + 8, br * 1.15, 0, TAU);
      c.fill();
    }

    /* Touch control strip along top edge */
    const sy = y + 20;
    c.fillStyle = 'rgba(14,14,18,0.72)';
    c.beginPath();
    c.roundRect(x + 26, sy, w - 52, 42, 12);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.07)';
    c.lineWidth = 1;
    c.stroke();

    /* Touch buttons & active LED */
    for (let i = 0; i < 3; i++) {
      const kx = x + 56 + i * 38;
      c.fillStyle = '#2B2B33';
      c.beginPath();
      c.arc(kx, sy + 21, 10, 0, TAU);
      c.fill();
      c.fillStyle = i === 0 && glow > 0.05 ? '#FF6B42' : '#6A6A76';
      c.beginPath();
      c.arc(kx, sy + 21, 3.2, 0, TAU);
      c.fill();
    }
    /* Digital heat level bars */
    for (let i = 0; i < 5; i++) {
      const lit = glow > 0.05 && i < Math.ceil(glow * 5);
      c.fillStyle = lit ? '#FF7D45' : '#3C3C46';
      c.beginPath();
      c.roundRect(x + w - 160 + i * 22, sy + 14, 13, 14, 3);
      c.fill();
    }
    c.restore();
  };

  /**
   * burnerTop — sleek tabletop stove base + cast-iron grate under the kadhai.
   * When `flame > 0`, a subtle warm-blue gas/induction heat aura peeks out
   * around the pan base so the viewer feels live cooking heat.
   */
  E.burnerTop = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onBurnerTop(x, y, r, o); return; }
    o = o || {};
    const c = E.ctx;
    const t = o.t == null ? E.T : o.t;
    const flame = o.flame == null ? 0.8 : o.flame;
    const w = r * 2.38, h = r * 2.24;

    c.save();
    /* Matte dark stove body centered under pan */
    E.hobTop(x - w / 2, y - h / 2 - 14, w, h, { glow: flame * 0.75, t });

    /* Subtle animated flame/heat corona peeking just beyond pan rim */
    if (flame > 0.02) {
      const flicker = 0.86 + 0.14 * Math.sin(t * 11.5);
      const fg = c.createRadialGradient(x, y, r * 0.84, x, y, r * 1.14);
      fg.addColorStop(0, `rgba(255,126,52,${0.20 * flame * flicker})`);
      fg.addColorStop(0.55, `rgba(89,169,230,${0.16 * flame * flicker})`);
      fg.addColorStop(1, 'rgba(89,169,230,0)');
      c.fillStyle = fg;
      c.beginPath();
      c.arc(x, y, r * 1.14, 0, TAU);
      c.fill();
    }

    /* 4-prong cast-iron grate tips peeking diagonally at 45° corners */
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.fillStyle = '#1E1D21';
      c.strokeStyle = 'rgba(255,255,255,0.12)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(r * 0.72, -10, r * 0.42, 20, 7);
      c.fill();
      c.stroke();
      c.restore();
    }
    c.restore();
  };

  /* ================================================================ vessels */

  /**
   * kadhai — studio-grade dark seasoned/non-stick Indian kadhai with forged
   * riveted side loop handles, metallic lip sheen, deep sloped walls, and fine
   * granite non-stick surface texture.
   */
  E.kadhai = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onKadhai(x, y, r, o); return; }
    o = o || {};
    const seed = o.seed == null ? 400 : o.seed;
    const c = E.ctx;

    /* Grounding contact shadow */
    E.softShadow(x + r * 0.06, y + r * 0.12, r * 1.24, r * 1.18, 0.56);

    /* Sculpted brushed-steel side loop handles with riveted brackets */
    for (const side of [-1, 1]) {
      c.save();
      c.translate(x + side * r, y);
      c.scale(side, 1);

      /* Handle shadow */
      E.softShadow(46, 16, 68, 30, 0.30);

      /* Outer curved loop handle */
      const hw = 108, hh = 46;
      const hg = c.createLinearGradient(0, -hh / 2, 0, hh / 2);
      hg.addColorStop(0, '#ECEFF1');
      hg.addColorStop(0.28, '#C8D0D4');
      hg.addColorStop(0.65, '#7F888E');
      hg.addColorStop(1, '#3A3E42');

      c.beginPath();
      c.roundRect(-8, -hh / 2, hw, hh, 22);
      c.fillStyle = hg;
      c.fill();
      c.lineWidth = 3.2;
      c.strokeStyle = 'rgba(20,18,16,0.82)';
      c.stroke();

      /* Cutout inside loop handle so it looks like a real steel kadhai handle! */
      c.beginPath();
      c.roundRect(18, -hh * 0.24, hw - 44, hh * 0.48, 10);
      c.fillStyle = 'rgba(24,18,14,0.68)';
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.28)';
      c.lineWidth = 1.6;
      c.stroke();

      /* Top specular glint along handle */
      c.strokeStyle = 'rgba(255,255,255,0.58)';
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(14, -hh / 2 + 6);
      c.lineTo(hw - 26, -hh / 2 + 6);
      c.stroke();

      /* Riveted mounting bracket */
      c.fillStyle = '#52565C';
      c.beginPath();
      c.roundRect(-14, -22, 24, 44, 6);
      c.fill();
      c.strokeStyle = 'rgba(20,18,16,0.7)';
      c.lineWidth = 2;
      c.stroke();
      for (const ry of [-11, 11]) {
        E.sphere3d(-2, ry, 4.5, { fill: '#BCC4C8', gloss: true });
      }
      c.restore();
    }

    /* Outer pan body with crisp metallic rolled rim */
    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    const rimG = c.createLinearGradient(x + LX * r, y + LY * r, x - LX * r, y - LY * r);
    rimG.addColorStop(0, '#6B6D74');
    rimG.addColorStop(0.28, '#3B3C42');
    rimG.addColorStop(0.72, '#1E1E22');
    rimG.addColorStop(1, '#121215');
    c.fillStyle = rimG;
    c.fill();
    c.lineWidth = 4.5;
    c.strokeStyle = '#141312';
    c.stroke();
    c.restore();

    /* Sloped inner wall + recessed cooking floor */
    c.save();
    c.beginPath();
    c.arc(x, y, r * 0.945, 0, TAU);
    c.clip();

    const wallG = c.createLinearGradient(x + LX * r, y + LY * r, x - LX * r, y - LY * r);
    wallG.addColorStop(0, '#1B1B1F');
    wallG.addColorStop(0.50, '#2B2B31');
    wallG.addColorStop(1, '#4C4D55');
    c.fillStyle = wallG;
    c.fillRect(x - r, y - r, r * 2, r * 2);

    /* Cooking floor */
    const floorR = r * 0.868;
    const surf = c.createRadialGradient(
      x + LX * r * 0.34, y + LY * r * 0.34, r * 0.08,
      x, y, floorR * 1.06);
    surf.addColorStop(0, '#44454C');
    surf.addColorStop(0.55, o.surface || '#2F3035');
    surf.addColorStop(0.88, '#202024');
    surf.addColorStop(1, '#151518');
    c.fillStyle = surf;
    c.beginPath();
    c.arc(x, y, floorR, 0, TAU);
    c.fill();

    /* Ambient occlusion ring where sloped wall meets floor */
    const ao = c.createRadialGradient(x, y, floorR * 0.78, x, y, floorR * 1.02);
    ao.addColorStop(0, 'rgba(0,0,0,0)');
    ao.addColorStop(1, 'rgba(0,0,0,0.48)');
    c.fillStyle = ao;
    c.beginPath();
    c.arc(x, y, floorR, 0, TAU);
    c.fill();

    /* Subtle machined concentric turning rings on pan base */
    c.strokeStyle = 'rgba(255,255,255,0.025)';
    c.lineWidth = 1.2;
    for (let k = 1; k <= 10; k++) {
      c.beginPath();
      c.arc(x, y, floorR * (k / 10.5), 0, TAU);
      c.stroke();
    }

    /* Fine granite non-stick micro-speckle */
    for (let i = 0; i < 110; i++) {
      const a = E.hash(seed + i * 1.37) * TAU;
      const d = Math.sqrt(E.hash(seed + 60 + i * 2.11)) * floorR * 0.94;
      const sz = 1.0 + E.hash(seed + 90 + i) * 1.9;
      c.fillStyle = E.hash(seed + 130 + i) < 0.65
        ? 'rgba(185,190,200,0.18)'
        : 'rgba(15,15,18,0.32)';
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, sz, 0, TAU);
      c.fill();
    }
    c.restore();

    /* Crisp brushed-steel rim specular sweeps */
    c.save();
    c.lineCap = 'round';
    c.beginPath();
    c.arc(x, y, r * 0.972, -2.65, -1.18);
    c.lineWidth = r * 0.024;
    c.strokeStyle = 'rgba(255,255,255,0.42)';
    c.stroke();
    c.beginPath();
    c.arc(x, y, r * 0.968, 0.45, 1.35);
    c.lineWidth = r * 0.014;
    c.strokeStyle = 'rgba(255,255,255,0.16)';
    c.stroke();
    c.beginPath();
    c.arc(x, y, r * 0.870, 0.35, 1.85);
    c.lineWidth = r * 0.015;
    c.strokeStyle = 'rgba(255,255,255,0.12)';
    c.stroke();
    c.restore();
  };

  /** tawa — a seasoned cast-iron flat griddle with a riveted wooden handle. */
  E.tawa = function (x, y, r, o) {
    o = o || {};
    const seed = o.seed == null ? 430 : o.seed;
    const c = E.ctx;
    E.softShadow(x + 6, y + 14, r * 1.12, r * 1.08, 0.42);
    c.save();
    /* Handle */
    const hg = c.createLinearGradient(x + r * 0.8, y - 14, x + r * 0.8, y + 14);
    hg.addColorStop(0, '#7A5434');
    hg.addColorStop(0.5, '#53351D');
    hg.addColorStop(1, '#311D0E');
    c.fillStyle = hg;
    c.beginPath();
    c.roundRect(x + r * 0.82, y - 14, r * 0.86, 28, 12);
    c.fill();
    c.lineWidth = 2.6;
    c.strokeStyle = '#1B1410';
    c.stroke();

    /* Cast iron body */
    const bg = c.createRadialGradient(x + LX * r * 0.3, y + LY * r * 0.3, r * 0.1, x, y, r);
    bg.addColorStop(0, '#524E4A');
    bg.addColorStop(0.7, '#34312E');
    bg.addColorStop(1, '#1E1C1A');
    c.fillStyle = bg;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = '#151412';
    c.stroke();

    c.strokeStyle = 'rgba(255,255,255,0.18)';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(x, y, r * 0.94, -2.5, -1.3);
    c.stroke();
    c.restore();
  };

  /** saucepan — brushed stainless steel saucepan with dark handle. */
  E.saucepan = function (x, y, r, o) {
    o = o || {};
    const c = E.ctx;
    E.softShadow(x + 6, y + 14, r * 1.12, r * 1.08, 0.42);
    c.save();
    c.fillStyle = '#2B2B30';
    c.beginPath();
    c.roundRect(x + r * 0.88, y - 13, r * 0.86, 26, 11);
    c.fill();
    c.strokeStyle = '#141416';
    c.lineWidth = 2.6;
    c.stroke();

    const rg = c.createLinearGradient(x - r, y - r, x + r, y + r);
    rg.addColorStop(0, '#EFF3F5');
    rg.addColorStop(0.5, '#BDC5C9');
    rg.addColorStop(1, '#717A80');
    c.fillStyle = rg;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
    c.lineWidth = 3.5;
    c.strokeStyle = '#232629';
    c.stroke();

    const ig = c.createRadialGradient(x + LX * r * 0.2, y + LY * r * 0.2, r * 0.1, x, y, r * 0.86);
    ig.addColorStop(0, o.fill || '#9AA3A8');
    ig.addColorStop(1, '#5D656B');
    c.fillStyle = ig;
    c.beginPath();
    c.arc(x, y, r * 0.86, 0, TAU);
    c.fill();
    c.restore();
  };

  /**
   * brassBowl — traditional burnished Indian brass mixing vessel (panchamrit
   * patra) with hammered golden-brass rim, tin-lined (kalai) pewter interior,
   * and a subtle hand-woven coaster ring underneath.
   */
  E.brassBowl = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onBrassBowl(x, y, r, o); return; }
    o = o || {};
    const seed = o.seed == null ? 420 : o.seed;
    const c = E.ctx;

    /* Grounded ambient + contact shadow on teak tabletop */
    E.softShadow(x + r * 0.07, y + r * 0.14, r * 1.20, r * 1.14, 0.50);
    E.softShadow(x + r * 0.02, y + r * 0.05, r * 1.04, r * 1.01, 0.34);

    /* Subtle braided natural jute/cane trivet ring peeking gently under bowl */
    if (o.trivet !== false) {
      c.save();
      const tr = r * 1.055;
      const tg = c.createLinearGradient(x + LX * tr, y + LY * tr, x - LX * tr, y - LY * tr);
      tg.addColorStop(0, '#C79B62');
      tg.addColorStop(0.5, '#9A6F3B');
      tg.addColorStop(1, '#5D3F1C');
      c.beginPath();
      c.arc(x, y, tr, 0, TAU);
      c.fillStyle = tg;
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = 'rgba(42,24,10,0.45)';
      c.stroke();

      /* Subtle woven notches around trivet perimeter */
      c.strokeStyle = 'rgba(255,232,190,0.16)';
      c.lineWidth = 1.6;
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * TAU;
        c.beginPath();
        c.moveTo(x + Math.cos(a) * (tr - 9), y + Math.sin(a) * (tr - 9));
        c.lineTo(x + Math.cos(a + 0.04) * (tr - 1), y + Math.sin(a + 0.04) * (tr - 1));
        c.stroke();
      }
      c.restore();
    }

    /* Outer rolled antique brass rim */
    c.save();
    const rimG = c.createLinearGradient(x + LX * r, y + LY * r, x - LX * r, y - LY * r);
    rimG.addColorStop(0, '#FAEAAB');
    rimG.addColorStop(0.28, '#DFB454');
    rimG.addColorStop(0.68, '#A97920');
    rimG.addColorStop(1, '#5D3E0C');
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fillStyle = rimG;
    c.fill();
    c.lineWidth = 3.2;
    c.strokeStyle = 'rgba(44,28,8,0.72)';
    c.stroke();

    /* Concentric hammered brass lip ridge */
    c.beginPath();
    c.arc(x, y, r * 0.962, 0, TAU);
    c.lineWidth = r * 0.012;
    c.strokeStyle = 'rgba(72,44,8,0.28)';
    c.stroke();
    c.restore();

    /* Sloped inner wall + tin-lined (kalai) recessed mixing floor */
    c.save();
    c.beginPath();
    c.arc(x, y, r * 0.942, 0, TAU);
    c.clip();

    const wallG = c.createLinearGradient(x + LX * r, y + LY * r, x - LX * r, y - LY * r);
    wallG.addColorStop(0, '#725016');
    wallG.addColorStop(0.45, '#AF822F');
    wallG.addColorStop(1, '#EAC878');
    c.fillStyle = wallG;
    c.fillRect(x - r, y - r, r * 2, r * 2);

    /* Subtle hand-hammered brass dimples along sloped inner wall */
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * TAU;
      const d = r * (0.895 + (i % 2) * 0.018);
      const hx = x + Math.cos(a) * d;
      const hy = y + Math.sin(a) * d;
      c.fillStyle = i % 2 === 0 ? 'rgba(255,244,200,0.16)' : 'rgba(64,40,8,0.16)';
      c.beginPath();
      c.arc(hx, hy, r * 0.022, 0, TAU);
      c.fill();
    }

    /* Kalai pewter/silvered interior floor (gives crisp contrast for dairy + ghee) */
    const floorR = r * 0.868;
    const surf = c.createRadialGradient(
      x + LX * r * 0.30, y + LY * r * 0.30, r * 0.08,
      x, y, floorR * 1.05
    );
    surf.addColorStop(0, '#B9B3A6');
    surf.addColorStop(0.55, o.surface || '#968F82');
    surf.addColorStop(0.90, '#746D61');
    surf.addColorStop(1, '#585247');
    c.fillStyle = surf;
    c.beginPath();
    c.arc(x, y, floorR, 0, TAU);
    c.fill();

    /* Ambient occlusion ring at base of curved wall */
    const ao = c.createRadialGradient(x, y, floorR * 0.76, x, y, floorR * 1.02);
    ao.addColorStop(0, 'rgba(0,0,0,0)');
    ao.addColorStop(1, 'rgba(32,20,6,0.42)');
    c.fillStyle = ao;
    c.beginPath();
    c.arc(x, y, floorR, 0, TAU);
    c.fill();

    /* Delicate concentric lathe-spun metal lines */
    c.strokeStyle = 'rgba(255,252,240,0.05)';
    c.lineWidth = 1.1;
    for (let k = 1; k <= 9; k++) {
      c.beginPath();
      c.arc(x, y, floorR * (k / 9.5), 0, TAU);
      c.stroke();
    }

    /* Fine artisan surface patina */
    for (let i = 0; i < 90; i++) {
      const a = E.hash(seed + i * 1.37) * TAU;
      const d = Math.sqrt(E.hash(seed + 60 + i * 2.11)) * floorR * 0.94;
      const sz = 1.0 + E.hash(seed + 90 + i) * 1.6;
      c.fillStyle = E.hash(seed + 130 + i) < 0.55
        ? 'rgba(245,240,228,0.14)'
        : 'rgba(54,44,32,0.16)';
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, sz, 0, TAU);
      c.fill();
    }
    c.restore();

    /* Warm metallic brass rim specular sweeps */
    c.save();
    c.lineCap = 'round';
    c.beginPath();
    c.arc(x, y, r * 0.972, -2.62, -1.16);
    c.lineWidth = r * 0.024;
    c.strokeStyle = 'rgba(255,250,225,0.68)';
    c.stroke();
    c.beginPath();
    c.arc(x, y, r * 0.968, 0.42, 1.35);
    c.lineWidth = r * 0.014;
    c.strokeStyle = 'rgba(255,244,200,0.26)';
    c.stroke();
    c.beginPath();
    c.arc(x, y, r * 0.870, 0.32, 1.85);
    c.lineWidth = r * 0.014;
    c.strokeStyle = 'rgba(255,244,210,0.20)';
    c.stroke();
    c.restore();
  };

  /**
   * clayBowl — rustic handmade Indian terracotta earthenware mixing pot
   * (madike) with warm baked-clay rim, potter's-wheel rings, and natural
   * matte clay interior for traditional fermentation.
   */
  E.clayBowl = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onClayBowl(x, y, r, o); return; }
    o = o || {};
    const seed = o.seed == null ? 440 : o.seed;
    const c = E.ctx;

    E.softShadow(x + r * 0.08, y + r * 0.15, r * 1.20, r * 1.14, 0.50);
    E.softShadow(x + r * 0.02, y + r * 0.05, r * 1.03, r * 1.01, 0.36);

    /* Outer terracotta clay lip */
    c.save();
    const rimG = c.createLinearGradient(x + LX * r, y + LY * r, x - LX * r, y - LY * r);
    rimG.addColorStop(0, '#D48C64');
    rimG.addColorStop(0.38, '#AF643E');
    rimG.addColorStop(0.76, '#844527');
    rimG.addColorStop(1, '#542A15');
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fillStyle = rimG;
    c.fill();
    c.lineWidth = 3.2;
    c.strokeStyle = 'rgba(48,22,10,0.68)';
    c.stroke();

    /* Subtle rolled clay rim groove */
    c.beginPath();
    c.arc(x, y, r * 0.962, 0, TAU);
    c.lineWidth = r * 0.012;
    c.strokeStyle = 'rgba(62,28,12,0.34)';
    c.stroke();
    c.restore();

    /* Sloped inner terracotta wall & recessed matte clay floor */
    c.save();
    c.beginPath();
    c.arc(x, y, r * 0.938, 0, TAU);
    c.clip();

    const wallG = c.createLinearGradient(x + LX * r, y + LY * r, x - LX * r, y - LY * r);
    wallG.addColorStop(0, '#6B361D');
    wallG.addColorStop(0.45, '#9A5432');
    wallG.addColorStop(1, '#CE825A');
    c.fillStyle = wallG;
    c.fillRect(x - r, y - r, r * 2, r * 2);

    const floorR = r * 0.868;
    const surf = c.createRadialGradient(
      x + LX * r * 0.30, y + LY * r * 0.30, r * 0.08,
      x, y, floorR * 1.05
    );
    surf.addColorStop(0, '#8E5338');
    surf.addColorStop(0.58, o.surface || '#744028');
    surf.addColorStop(1, '#4E2918');
    c.fillStyle = surf;
    c.beginPath();
    c.arc(x, y, floorR, 0, TAU);
    c.fill();

    /* Ambient occlusion ring at base of wall */
    const ao = c.createRadialGradient(x, y, floorR * 0.76, x, y, floorR * 1.02);
    ao.addColorStop(0, 'rgba(0,0,0,0)');
    ao.addColorStop(1, 'rgba(26,10,4,0.48)');
    c.fillStyle = ao;
    c.beginPath();
    c.arc(x, y, floorR, 0, TAU);
    c.fill();

    /* Concentric hand-thrown clay ribbing */
    c.strokeStyle = 'rgba(255,222,196,0.06)';
    c.lineWidth = 1.2;
    for (let k = 1; k <= 9; k++) {
      c.beginPath();
      c.arc(x, y, floorR * (k / 9.5), 0, TAU);
      c.stroke();
    }

    /* Fine earthy clay grog texture specks */
    for (let i = 0; i < 110; i++) {
      const a = E.hash(seed + i * 1.43) * TAU;
      const d = Math.sqrt(E.hash(seed + 70 + i * 2.13)) * floorR * 0.94;
      const sz = 0.9 + E.hash(seed + 100 + i) * 1.5;
      c.fillStyle = E.hash(seed + 140 + i) < 0.5
        ? 'rgba(232,174,138,0.16)'
        : 'rgba(42,18,8,0.24)';
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, sz, 0, TAU);
      c.fill();
    }
    c.restore();

    /* Warm sunlit rim highlight on terracotta edge */
    c.save();
    c.lineCap = 'round';
    c.beginPath();
    c.arc(x, y, r * 0.970, -2.58, -1.18);
    c.lineWidth = r * 0.020;
    c.strokeStyle = 'rgba(255,228,204,0.34)';
    c.stroke();
    c.restore();
  };

  /**
   * bowlTop — brushed stainless steel Indian katori with metallic lip sheen,
   * deep inner shading, and textured contents.
   */
  E.bowlTop = function (x, y, r, o) {
    o = o || {};
    const seed = o.seed == null ? 450 : o.seed;
    const c = E.ctx;
    E.softShadow(x + r * 0.08, y + r * 0.14, r * 1.15, r * 1.08, 0.36);

    c.save();
    /* Outer brushed steel lip */
    const lipG = c.createLinearGradient(x + LX * r, y + LY * r, x - LX * r, y - LY * r);
    lipG.addColorStop(0, '#F5F8FA');
    lipG.addColorStop(0.35, '#CDD5D9');
    lipG.addColorStop(0.75, '#8A9398');
    lipG.addColorStop(1, '#525A5F');
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fillStyle = lipG;
    c.fill();
    c.lineWidth = Math.max(2, r * 0.04);
    c.strokeStyle = 'rgba(26,28,30,0.72)';
    c.stroke();

    /* Inner metallic well */
    const ir = r * 0.86;
    const inG = c.createLinearGradient(x + LX * ir, y + LY * ir, x - LX * ir, y - LY * ir);
    inG.addColorStop(0, '#788187');
    inG.addColorStop(0.5, o.fill || '#B4BDC2');
    inG.addColorStop(1, '#E4EAEB');
    c.beginPath();
    c.arc(x, y, ir, 0, TAU);
    c.fillStyle = inG;
    c.fill();

    /* Contents inside katori (liquid sheen or granular mound) */
    if (o.contents) {
      const cr = ir * 0.88;
      c.save();
      c.beginPath();
      c.arc(x, y + r * 0.02, cr, 0, TAU);
      c.clip();

      const cg = c.createRadialGradient(
        x + LX * cr * 0.36, y + LY * cr * 0.36, cr * 0.06,
        x, y, cr * 1.04);
      cg.addColorStop(0, E.tint(o.contents, 0.30));
      cg.addColorStop(0.60, o.contents);
      cg.addColorStop(1, E.tint(o.contents, -0.32));
      c.fillStyle = cg;
      c.fillRect(x - cr, y - cr, cr * 2, cr * 2);

      if (o.texture === 'cashews') {
        for (let i = 0; i < 11; i++) {
          const a = E.hash(seed + i * 2.3) * TAU;
          const d = Math.sqrt(E.hash(seed + 45 + i * 1.9)) * cr * 0.68;
          drawCashew(
            x + Math.cos(a) * d,
            y + Math.sin(a) * d,
            Math.max(10, r * 0.34),
            a + E.hash(seed + 77 + i) * 3,
            0.05
          );
        }
      } else if (o.texture === 'grains' || o.texture === 'rava') {
        for (let i = 0; i < 42; i++) {
          const a = E.hash(seed + i * 2.1) * TAU;
          const d = Math.sqrt(E.hash(seed + 50 + i * 1.7)) * cr * 0.88;
          c.fillStyle = E.hash(seed + 90 + i) < 0.5
            ? E.tint(o.contents, 0.32, 0.72)
            : E.tint(o.contents, -0.28, 0.65);
          c.beginPath();
          c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(1.5, r * 0.032), 0, TAU);
          c.fill();
        }
      } else {
        /* Glossy liquid meniscus reflection */
        c.fillStyle = 'rgba(255,253,240,0.40)';
        c.beginPath();
        c.ellipse(x - cr * 0.26, y - cr * 0.28, cr * 0.32, cr * 0.16, -0.55, 0, TAU);
        c.fill();
      }
      c.restore();
    }

    /* Rim specular arc */
    c.strokeStyle = 'rgba(255,255,255,0.72)';
    c.lineWidth = Math.max(1.8, r * 0.045);
    c.lineCap = 'round';
    c.beginPath();
    c.arc(x, y, r * 0.93, -2.55, -1.30);
    c.stroke();
    c.restore();
  };

  /**
   * plateTop — realistic overhead artisan matte stoneware plate with warm
   * oatmeal-ceramic glaze, hand-thrown subtle ribbing, toasted clay rim edge,
   * natural iron-oxide mineral flecks, and true directional 3D rim/well lighting.
   */
  E.plateTop = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onPlateTop(x, y, r, o); return; }
    o = o || {};
    const seed = o.seed == null ? 460 : o.seed;
    const c = E.ctx;

    /* Grounded two-layer tabletop shadow: soft ambient spread + crisp contact shadow */
    E.softShadow(x + r * 0.07, y + r * 0.14, r * 1.18, r * 1.14, 0.44);
    E.softShadow(x + r * 0.02, y + r * 0.05, r * 1.03, r * 1.01, 0.36);

    c.save();

    /* Outer unglazed toasted stoneware foot/rim lip */
    const rimEdgeG = c.createLinearGradient(x + LX * r, y + LY * r, x - LX * r, y - LY * r);
    rimEdgeG.addColorStop(0, '#B89B7C');
    rimEdgeG.addColorStop(0.5, '#8A6D51');
    rimEdgeG.addColorStop(1, '#543F2C');
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fillStyle = rimEdgeG;
    c.fill();

    /* Clip inside the glazed ceramic body */
    c.beginPath();
    c.arc(x, y, r * 0.985, 0, TAU);
    c.clip();

    /* Base matte oatmeal/ivory ceramic glaze with warm directional studio lighting */
    const baseG = c.createLinearGradient(x + LX * r, y + LY * r, x - LX * r, y - LY * r);
    baseG.addColorStop(0, o.hi || '#F6F1E6');
    baseG.addColorStop(0.45, o.base || '#E9E1D2');
    baseG.addColorStop(0.82, o.mid || '#D7CCBA');
    baseG.addColorStop(1, o.dk || '#BFB29D');
    c.fillStyle = baseG;
    c.fillRect(x - r, y - r, r * 2, r * 2);

    /* Subtle raised outer rim bevel (catches key light on upper-left, soft shade lower-right) */
    const rimBevel = c.createRadialGradient(x, y, r * 0.78, x, y, r * 0.985);
    rimBevel.addColorStop(0, 'rgba(92,74,54,0)');
    rimBevel.addColorStop(0.62, 'rgba(255,252,244,0.16)');
    rimBevel.addColorStop(0.88, 'rgba(130,104,76,0.14)');
    rimBevel.addColorStop(1, 'rgba(90,68,46,0.34)');
    c.fillStyle = rimBevel;
    c.beginPath();
    c.arc(x, y, r * 0.985, 0, TAU);
    c.fill();

    /* Recessed inner well + realistic cavetto slope lighting:
       upper-left inner slope is in gentle shadow; lower-right inner slope catches bounced light */
    const wellR = r * 0.78;
    const cavettoG = c.createLinearGradient(
      x + LX * wellR, y + LY * wellR,
      x - LX * wellR, y - LY * wellR
    );
    cavettoG.addColorStop(0, 'rgba(82,66,48,0.22)');
    cavettoG.addColorStop(0.32, 'rgba(110,92,70,0.06)');
    cavettoG.addColorStop(0.68, 'rgba(255,252,245,0.08)');
    cavettoG.addColorStop(1, 'rgba(255,250,240,0.28)');
    c.fillStyle = cavettoG;
    c.beginPath();
    c.arc(x, y, wellR, 0, TAU);
    c.fill();

    /* Soft inner well depth radial falloff */
    const wellDepth = c.createRadialGradient(
      x + LX * r * 0.16, y + LY * r * 0.16, r * 0.08,
      x, y, wellR
    );
    wellDepth.addColorStop(0, 'rgba(255,253,248,0.22)');
    wellDepth.addColorStop(0.76, 'rgba(120,102,80,0.04)');
    wellDepth.addColorStop(0.95, 'rgba(72,56,40,0.18)');
    wellDepth.addColorStop(1, 'rgba(72,56,40,0)');
    c.fillStyle = wellDepth;
    c.beginPath();
    c.arc(x, y, wellR, 0, TAU);
    c.fill();

    /* Delicate hand-thrown potter's wheel concentric ribbing */
    for (let k = 1; k <= 18; k++) {
      const rr = r * (0.18 + k * 0.043);
      c.beginPath();
      c.arc(x, y, rr, 0, TAU);
      c.lineWidth = 0.9;
      c.strokeStyle = k % 2 === 0
        ? 'rgba(110,90,68,0.035)'
        : 'rgba(255,252,245,0.055)';
      c.stroke();
    }

    /* Natural kiln-fired stoneware iron-oxide micro-specks (tiny, organic, varied) */
    for (let i = 0; i < 340; i++) {
      const a = E.hash(seed + 500 + i * 1.73) * TAU;
      const d = Math.sqrt(E.hash(seed + 900 + i * 2.31)) * r * 0.965;
      const sz = r * (0.0018 + Math.pow(E.hash(seed + 1300 + i), 2.2) * 0.0048);
      const tone = E.hash(seed + 1700 + i);
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, sz, 0, TAU);
      c.fillStyle = tone < 0.72
        ? `rgba(112,86,60,${0.14 + E.hash(seed + 2100 + i) * 0.22})`
        : `rgba(68,50,34,${0.18 + E.hash(seed + 2300 + i) * 0.20})`;
      c.fill();
    }

    /* Subtle handcrafted organic glaze-wash ring just inside the toasted rim */
    c.beginPath();
    c.arc(x, y, r * 0.962, 0, TAU);
    c.lineWidth = r * 0.028;
    c.strokeStyle = 'rgba(148,116,84,0.18)';
    c.stroke();

    /* Soft matte satin ceramic sheen (diffuse, never a hard plastic arc) */
    const sheenG = c.createRadialGradient(
      x - r * 0.42, y - r * 0.46, r * 0.04,
      x - r * 0.32, y - r * 0.36, r * 0.62
    );
    sheenG.addColorStop(0, 'rgba(255,253,248,0.28)');
    sheenG.addColorStop(0.55, 'rgba(255,253,248,0.08)');
    sheenG.addColorStop(1, 'rgba(255,253,248,0)');
    c.fillStyle = sheenG;
    c.fillRect(x - r, y - r, r * 2, r * 2);

    /* Delicate upper-left edge glint along the rim lip */
    c.lineCap = 'round';
    c.beginPath();
    c.arc(x, y, r * 0.972, -2.55, -1.25);
    c.lineWidth = r * 0.010;
    c.strokeStyle = 'rgba(255,252,245,0.42)';
    c.stroke();

    /* Subtle warm inner rim shadow on lower-right lip */
    c.beginPath();
    c.arc(x, y, r * 0.976, 0.30, 1.75);
    c.lineWidth = r * 0.014;
    c.strokeStyle = 'rgba(74,54,34,0.22)';
    c.stroke();

    c.restore();
  };

  /**
   * chutneyBowl — small stainless katori filled with creamy South Indian
   * coconut chutney topped with red chilli, mustard seeds and a curry leaf.
   */
  E.chutneyBowl = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onChutneyBowl(x, y, r, o); return; }
    o = o || {};
    const c = E.ctx;
    E.bowlTop(x, y, r, { contents: '#F4F0E2', texture: 'grains', seed: 1850 });
    c.save();
    /* Creamy coconut swirl relief */
    c.strokeStyle = 'rgba(222,214,192,0.75)';
    c.lineWidth = r * 0.08;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(x, y, r * 0.36, -0.4, 2.2);
    c.stroke();

    /* Glistening golden tadka drizzle */
    c.fillStyle = 'rgba(232,182,66,0.42)';
    c.beginPath();
    c.ellipse(x + r * 0.05, y - r * 0.04, r * 0.30, r * 0.22, 0.4, 0, TAU);
    c.fill();

    /* 2 tiny glossy curry leaflets */
    E.curryLeaves(x - r * 0.06, y + r * 0.04, r * 0.28, { n: 2, size: r * 0.44, seed: 1860 });

    /* Tiny mustard seeds & dried red chilli bit */
    for (let i = 0; i < 8; i++) {
      const a = E.hash(1870 + i * 2.1) * TAU;
      const d = Math.sqrt(E.hash(1890 + i)) * r * 0.42;
      E.sphere3d(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.048, { fill: '#3B2412', gloss: true });
    }
    c.fillStyle = '#B83424';
    c.beginPath();
    c.ellipse(x + r * 0.14, y - r * 0.12, r * 0.12, r * 0.06, -0.5, 0, TAU);
    c.fill();
    c.restore();
  };

  /**
   * lidTop — domed cooking/fermentation lid.
   * Supports `{ lift, alpha, fill }` so 3D lifts vertically along +Y while 2D
   * slides/fades cleanly from above.
   */
  E.lidTop = function (x, y, r, o) {
    o = o || {};
    const alpha = o.alpha == null ? 1 : E.clamp(o.alpha, 0, 1);
    if (alpha <= 0.01) return;
    if (E.K3D && E.K3D.active) { E.K3D.onLidTop(x, y, r, o); return; }
    const c = E.ctx;
    const yy = y - (o.lift || 0) * 620;
    c.save();
    c.globalAlpha *= alpha;
    E.softShadow(x + 6, yy + 12, r * 1.06, r * 1.04, 0.28);
    const gg = c.createRadialGradient(x - r * 0.25, yy - r * 0.25, r * 0.05, x, yy, r);
    gg.addColorStop(0, 'rgba(240,248,250,0.82)');
    gg.addColorStop(0.7, 'rgba(198,214,220,0.72)');
    gg.addColorStop(1, 'rgba(145,165,174,0.85)');
    c.fillStyle = gg;
    c.beginPath();
    c.arc(x, yy, r, 0, TAU);
    c.fill();

    /* Steel rim */
    c.lineWidth = r * 0.07;
    c.strokeStyle = '#BDC6CA';
    c.stroke();
    c.lineWidth = 2.5;
    c.strokeStyle = 'rgba(30,34,38,0.65)';
    c.stroke();

    /* Curved glass reflection */
    c.fillStyle = 'rgba(255,255,255,0.36)';
    c.beginPath();
    c.ellipse(x - r * 0.26, yy - r * 0.28, r * 0.34, r * 0.16, -0.65, 0, TAU);
    c.fill();

    /* Center handle knob */
    E.softShadow(x + 4, yy + 7, r * 0.20, r * 0.18, 0.35);
    E.sphere3d(x, yy, r * 0.16, { fill: '#2B2B30', gloss: true });
    c.restore();
  };

  /**
   * tableSpoon — ceremonial brushed-brass or handcrafted teak wood serving spoon
   * resting beside a plated dish (3D-aware via E.K3D.onTableSpoon).
   */
  E.tableSpoon = function (x, y, ang, s, o) {
    o = o || {};
    if ((s || 0) <= 0.5) return;
    if (E.K3D && E.K3D.active) { E.K3D.onTableSpoon(x, y, ang, s, o); return; }
    const isBrass = o.metal === 'brass';
    const c = E.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(ang || 0);
    E.softShadow(4, 9, 0.95 * s, 0.28 * s, 0.28);

    const hg = c.createLinearGradient(0, -0.08 * s, 0, 0.08 * s);
    hg.addColorStop(0, isBrass ? '#FAEAAB' : '#DFB47E');
    hg.addColorStop(0.5, isBrass ? '#D4A848' : '#B58046');
    hg.addColorStop(1, isBrass ? '#8D6316' : '#7D5024');
    c.beginPath();
    c.moveTo(0.26 * s, -0.045 * s);
    c.lineTo(1.58 * s, -0.085 * s);
    c.arc(1.58 * s, 0, 0.085 * s, -Math.PI / 2, Math.PI / 2);
    c.lineTo(0.26 * s, 0.045 * s);
    c.closePath();
    c.fillStyle = hg;
    c.fill();
    c.lineWidth = 1.6;
    c.strokeStyle = isBrass ? 'rgba(66,42,8,0.60)' : 'rgba(62,36,14,0.62)';
    c.stroke();

    const bg = c.createLinearGradient(-0.36 * s, -0.26 * s, 0.32 * s, 0.26 * s);
    bg.addColorStop(0, isBrass ? '#FDF0BA' : '#E3BA86');
    bg.addColorStop(0.5, isBrass ? '#D4A542' : '#BA864C');
    bg.addColorStop(1, isBrass ? '#7D5612' : '#75491E');
    c.beginPath();
    c.ellipse(0, 0, 0.36 * s, 0.24 * s, 0, 0, TAU);
    c.fillStyle = bg;
    c.fill();
    c.strokeStyle = isBrass ? 'rgba(66,42,8,0.64)' : 'rgba(62,36,14,0.66)';
    c.stroke();

    c.fillStyle = isBrass ? 'rgba(255,250,224,0.45)' : 'rgba(255,240,210,0.28)';
    c.beginPath();
    c.ellipse(-0.08 * s, -0.06 * s, 0.16 * s, 0.08 * s, -0.3, 0, TAU);
    c.fill();
    c.restore();
  };

  /**
   * platedPhoto — unified 3D/2D plated hero dish renderer!
   * In 3D mode, maps `img` onto the sculpted 3D domed food mesh inside `plateTop`.
   * In 2D mode, renders grounded contact shadows, circular well clip, rim seating
   * vignette, animated specular light sweep (`o.sweep` in 0..1), and catchlight arc.
   */
  E.platedPhoto = function (px, py, rad, img, o) {
    o = o || {};
    const imgScale = o.imgScale || 1.0;
    const dome = o.dome || 1.18;

    if (img && E.K3D && E.K3D.active) {
      E.K3D.onPlatedDish(px, py, rad, img, { imgScale, dome });
      return;
    }
    if (!img) {
      if (typeof o.fallback === 'function') o.fallback();
      return;
    }

    const c = E.ctx;
    if (o.doubleShadow) {
      E.softShadow(px + 8, py + 15, rad * 1.10, rad * 1.05, 0.44);
      E.softShadow(px + 2, py + 5, rad * 1.02, rad * 1.00, 0.34);
    } else {
      E.softShadow(px + 6, py + 13, rad * 1.07, rad * 1.02, o.shadowAlpha || 0.40);
    }

    c.save();
    c.beginPath();
    c.arc(px, py, rad, 0, TAU);
    c.clip();

    const imgRad = rad * imgScale;
    const dy = (o.yOffset || 0) * rad;
    c.drawImage(img, px - imgRad, py - imgRad + dy, imgRad * 2, imgRad * 2);

    /* Seamless rim seating into ceramic well */
    const tightRim = o.tightVignette;
    const vg = tightRim
      ? c.createRadialGradient(px, py, rad * 0.92, px, py, rad)
      : c.createRadialGradient(px - rad * 0.21, py - rad * 0.25, rad * 0.38, px, py, rad);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    if (!tightRim) vg.addColorStop(0.76, 'rgba(52,28,9,0.10)');
    vg.addColorStop(1, tightRim ? 'rgba(32,18,7,0.18)' : 'rgba(28,15,4,0.48)');
    c.fillStyle = vg;
    c.fillRect(px - rad, py - rad, rad * 2, rad * 2);

    /* Warm specular studio light sweep across plated dish */
    const k = o.sweep || 0;
    if (k > 0 && k < 1) {
      const sx = px - rad * 1.6 + k * rad * 3.2;
      const sg = c.createLinearGradient(sx - rad * 0.5, py - rad, sx + rad * 0.5, py + rad);
      sg.addColorStop(0, 'rgba(255,250,235,0)');
      sg.addColorStop(0.5, 'rgba(255,250,235,0.21)');
      sg.addColorStop(1, 'rgba(255,250,235,0)');
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = sg;
      c.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      c.globalCompositeOperation = 'source-over';
    }
    c.restore();

    /* Soft porcelain / dome catchlight arc */
    c.save();
    c.beginPath();
    const arc0 = o.arcStart != null ? o.arcStart : 0;
    const arc1 = o.arcEnd != null ? o.arcEnd : TAU;
    c.arc(px, py, rad * 0.993, arc0, arc1);
    c.lineWidth = 2.5;
    c.lineCap = 'round';
    c.strokeStyle = o.catchlight || 'rgba(255,248,228,0.34)';
    c.stroke();
    c.restore();
  };

  /** boardTop — warm walnut chopping board with bevelled groove & handle hole. */
  E.boardTop = function (x, y, w, h, o) {
    o = o || {};
    const c = E.ctx;
    E.softShadow(x + w / 2 + 6, y + h / 2 + 12, w * 0.56, h * 0.56, 0.36);
    c.save();
    const bg = c.createLinearGradient(x, y, x + w, y + h);
    bg.addColorStop(0, '#D4A570');
    bg.addColorStop(0.55, '#BA8852');
    bg.addColorStop(1, '#986939');
    c.fillStyle = bg;
    c.beginPath();
    c.roundRect(x, y, w, h, 24);
    c.fill();
    c.lineWidth = 3.2;
    c.strokeStyle = 'rgba(54,32,14,0.75)';
    c.stroke();

    c.strokeStyle = 'rgba(92,58,28,0.42)';
    c.lineWidth = 2.5;
    c.beginPath();
    c.roundRect(x + 16, y + 16, w - 32, h - 32, 16);
    c.stroke();

    for (let i = 0; i < 6; i++) {
      const gy = y + 34 + i * ((h - 68) / 5);
      c.strokeStyle = 'rgba(110,70,34,0.22)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(x + 28, gy);
      c.bezierCurveTo(x + w * 0.35, gy - 4, x + w * 0.65, gy + 5, x + w - 28, gy + 2);
      c.stroke();
    }
    c.fillStyle = '#754C26';
    c.beginPath();
    c.arc(x + w - 44, y + 42, 12, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(40,22,8,0.65)';
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  };

  /** sieveTop — stainless fine-mesh strainer with cross-hatch weave. */
  E.sieveTop = function (x, y, r, o) {
    o = o || {};
    const c = E.ctx;
    E.softShadow(x + 5, y + 10, r * 1.06, r * 1.04, 0.28);
    c.save();
    c.strokeStyle = '#32363A';
    c.lineWidth = 18;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x + r * 0.9, y);
    c.lineTo(x + r * 1.58, y);
    c.stroke();
    c.strokeStyle = P.steel;
    c.lineWidth = 11;
    c.stroke();

    c.fillStyle = '#D5DCE0';
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = '#363C40';
    c.stroke();

    c.save();
    c.beginPath();
    c.arc(x, y, r * 0.86, 0, TAU);
    c.clip();
    c.fillStyle = 'rgba(180,190,196,0.55)';
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.strokeStyle = 'rgba(90,98,104,0.34)';
    c.lineWidth = 1.1;
    const step = Math.max(8, r * 0.11);
    for (let d = -r; d <= r; d += step) {
      c.beginPath();
      c.moveTo(x + d, y - r);
      c.lineTo(x + d, y + r);
      c.stroke();
      c.beginPath();
      c.moveTo(x - r, y + d);
      c.lineTo(x + r, y + d);
      c.stroke();
    }
    c.restore();
    c.restore();
  };

  /* =============================================================== contents */

  /**
   * slice — one onion crescent seen from above.
   * `cook` (0..1) transforms crisp white-pink raw onion into glossy, golden-edged
   * translucent sautéed onion!
   */
  function slice(R, o) {
    o = o || {};
    const c = E.ctx;
    const cook = E.clamp(o.cook || 0, 0, 1);
    const A = 0.90, n = 10;
    const outer = [], inner = [];
    for (let k = 0; k <= n; k++) {
      const a = -A + (2 * A * k) / n;
      const th = R * (0.14 + 0.34 * (1 - (a / A) * (a / A)));
      outer.push([Math.cos(a) * R, Math.sin(a) * R]);
      inner.push([Math.cos(a) * (R - th), Math.sin(a) * (R - th)]);
    }
    const pts = outer.concat(inner.slice().reverse());
    const topCol = E.mixHex('#FAF2E8', '#F2D296', cook);
    const midCol = E.mixHex(o.fill || P.onion, '#DFB468', cook);
    const edgeCol = E.mixHex('#DFC3BC', '#B97A32', cook);

    /* Contact shadow */
    c.save();
    c.translate(R * 0.09, R * 0.14);
    E._trace(c, pts, true, true);
    c.fillStyle = `rgba(36,22,10,${0.22 - cook * 0.05})`;
    c.fill();
    c.restore();

    /* Translucent layered flesh */
    const g = c.createLinearGradient(0, -R, 0, R);
    g.addColorStop(0, topCol);
    g.addColorStop(0.55, midCol);
    g.addColorStop(1, edgeCol);
    c.save();
    c.globalAlpha = 0.94 - cook * 0.12;
    E._trace(c, pts, true, true);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = o.lw || 1.2;
    c.strokeStyle = E.mixHex('#966A6E', '#8E561C', cook, 0.50);
    c.stroke();
    c.restore();

    /* Glint along inner curved cut face */
    c.save();
    c.beginPath();
    c.moveTo(inner[0][0], inner[0][1]);
    for (let k = 1; k < inner.length - 1; k++) {
      const p = inner[k], q = inner[k + 1];
      c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
    c.lineTo(inner[inner.length - 1][0], inner[inner.length - 1][1]);
    c.lineWidth = Math.max(1.1, R * 0.055);
    c.lineCap = 'round';
    c.strokeStyle = `rgba(255,246,226,${0.56 + cook * 0.22})`;
    c.stroke();
    c.restore();
  }

  /**
   * flake — one curled poha flake.
   * `turmeric` (0..1) smoothly dyes the pale soaked rice flake into warm,
   * golden-yellow Indian poha!
   */
  function flake(x, y, s, rot, seed, o) {
    o = o || {};
    const c = E.ctx;
    const tur = E.clamp(o.turmeric || 0, 0, 1);
    const pts = [];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU;
      const j = 0.74 + E.hash(seed + 90 + k) * 0.30;
      pts.push([Math.cos(a) * s * 0.62 * j, Math.sin(a) * s * 0.28 * j]);
    }
    const r2 = E.hash(seed + 300);
    const rawCol = r2 < 0.16 ? '#DDD0B4' : r2 < 0.45 ? '#EAE0CA' : '#F5EFE0';
    const cookedCol = r2 < 0.18 ? '#D8A22C' : r2 < 0.52 ? '#EBC043' : '#F5D665';
    const base = o.fill || E.mixHex(rawCol, cookedCol, tur);

    c.save();
    c.translate(x, y);
    c.rotate(rot);

    /* Soft shadow */
    c.save();
    c.translate(s * 0.06, s * 0.10);
    E._trace(c, pts, true, true);
    c.fillStyle = 'rgba(42,26,8,0.16)';
    c.fill();
    c.restore();

    /* Soft matte-to-glistening body */
    const g = c.createLinearGradient(0, -s * 0.28, 0, s * 0.28);
    g.addColorStop(0, E.tint(base, 0.20));
    g.addColorStop(0.5, base);
    g.addColorStop(1, E.tint(base, -0.16));
    E._trace(c, pts, true, true);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 0.7;
    c.strokeStyle = E.tint(base, -0.40, 0.28);
    c.stroke();

    /* Signature curled crease */
    c.beginPath();
    c.moveTo(-s * 0.34, s * 0.02);
    c.quadraticCurveTo(0, s * 0.08, s * 0.34, s * 0.01);
    c.strokeStyle = E.tint(base, -0.38, 0.32);
    c.lineWidth = Math.max(1.0, s * 0.05);
    c.lineCap = 'round';
    c.stroke();

    if (tur > 0.25) {
      /* Subtle warm ghee sheen on cooked golden poha */
      c.fillStyle = `rgba(255,250,224,${0.26 * tur})`;
      c.beginPath();
      c.ellipse(-s * 0.10, -s * 0.06, s * 0.16, s * 0.06, -0.2, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  /**
   * panFill — organic molten liquid pool (ghee, water) with gentle undulating
   * contour, feathered depth, shimmering reflection, and optional heat ripples.
   */
  E.panFill = function (x, y, r, o) {
    o = o || {};
    const level = o.level == null ? 1 : o.level;
    if (level <= 0.01) return;
    if (E.K3D && E.K3D.active) {
      E.K3D.hintFoodSurface({ wetness: 0.92, oilSheen: 0.45, meniscus: 0.85, brothSSS: 0.55 });
    }
    const rr = r * level;
    const c = E.ctx;
    const col = o.fill || P.ghee;
    const t = o.t == null ? E.T : o.t;
    const seed = o.seed == null ? 300 : o.seed;
    const organic = o.organic !== false;

    /* Build slightly organic pool contour so ghee/water doesn't look like a compass circle */
    const pts = [];
    const segs = 28;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * TAU;
      const wob = organic
        ? 1 + Math.sin(a * 3 + seed) * 0.032 + Math.cos(a * 5 - t * 1.4 + seed) * 0.018
        : 1;
      pts.push([x + Math.cos(a) * rr * wob, y + Math.sin(a) * rr * wob]);
    }

    const g = c.createRadialGradient(
      x + LX * rr * 0.42, y + LY * rr * 0.42, rr * 0.06,
      x, y, rr * 1.06);
    g.addColorStop(0, E.tint(col, 0.36));
    g.addColorStop(0.55, col);
    g.addColorStop(0.90, E.tint(col, -0.20));
    g.addColorStop(1, E.tint(col, -0.34, 0.85));

    c.save();
    c.globalAlpha = o.alpha == null ? 1 : o.alpha;
    E._trace(c, pts, true, true);
    c.fillStyle = g;
    c.fill();

    if (o.edge !== false) {
      /* Soft meniscus rim */
      c.lineWidth = Math.max(2.2, rr * 0.025);
      c.strokeStyle = o.edgeCol || E.tint(col, -0.38, 0.42);
      c.stroke();

      /* Soft studio reflection */
      c.save();
      E._trace(c, pts, true, true);
      c.clip();
      const gl = c.createRadialGradient(
        x + LX * rr * 0.34, y + LY * rr * 0.34, rr * 0.02,
        x + LX * rr * 0.30, y + LY * rr * 0.30, rr * 0.56);
      gl.addColorStop(0, 'rgba(255,255,248,0.28)');
      gl.addColorStop(1, 'rgba(255,255,248,0)');
      c.fillStyle = gl;
      c.fillRect(x - rr * 1.2, y - rr * 1.2, rr * 2.4, rr * 2.4);

      /* Animated heat-shimmer crescent (2D mode only; 3D foodMesh has real lighting) */
      if (o.shimmer !== false && !(E.K3D && E.K3D.active)) {
        c.strokeStyle = 'rgba(255,255,242,0.24)';
        c.lineWidth = Math.max(2, rr * 0.028);
        c.lineCap = 'round';
        c.beginPath();
        c.arc(x, y, rr * 0.72, -2.55 + Math.sin(t * 2.2) * 0.08, -1.45 + Math.sin(t * 2.2) * 0.08);
        c.stroke();
      }
      c.restore();
    }
    c.restore();
  };

  /**
   * pohaBed — lush, fluffy cooked poha base bed so the pan looks genuinely full
   * of golden turmeric poha rather than sparse dry slivers over black metal.
   */
  E.pohaBed = function (x, y, r, o) {
    o = o || {};
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.01) return;
    if (E.K3D && E.K3D.active) {
      E.K3D.hintFoodSurface({ grainRelief: 0.86, wetness: 0.34, swirl: o.swirl || 0 });
    }
    const tur = E.clamp(o.turmeric || 0, 0, 1);
    const swirl = o.swirl || 0;
    const seed = o.seed == null ? 810 : o.seed;
    const c = E.ctx;
    const rr = r * 0.88 * Math.min(1, E.easeOut(appear) * 1.05);

    c.save();
    /* Soft organic mound contour */
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU + swirl * 0.35;
      const rad = rr * (0.90 + E.hash(seed + i * 2.3) * 0.14);
      pts.push([x + Math.cos(a) * rad, y + Math.sin(a) * rad]);
    }
    E.softShadow(x + 6, y + 10, rr * 1.02, rr * 0.98, 0.34 * appear);

    const baseHi = E.mixHex('#F7F1E2', '#F4D55E', tur);
    const baseMid = E.mixHex('#E7DBC2', '#E2B134', tur);
    const baseDk = E.mixHex('#C9B896', '#B37B18', tur);
    const bg = c.createRadialGradient(x + LX * rr * 0.35, y + LY * rr * 0.35, rr * 0.08, x, y, rr * 1.04);
    bg.addColorStop(0, baseHi);
    bg.addColorStop(0.62, baseMid);
    bg.addColorStop(1, baseDk);

    c.globalAlpha = E.clamp(appear * 1.25, 0, 0.96);
    E._trace(c, pts, true, true);
    c.fillStyle = bg;
    c.fill();

    /* Fluffy billowy clumps inside the poha heap for 3D depth */
    const clumps = scatter(x, y, rr * 0.78, 34, seed + 40, { swirl, radial: true });
    for (const [cx2, cy2, a, ord, i] of clumps) {
      const sc = pieceScale(appear, ord, 0.25);
      if (sc <= 0.05) continue;
      const cr = (24 + E.hash(seed + 100 + i) * 24) * sc;
      const cg = c.createRadialGradient(cx2 - cr * 0.3, cy2 - cr * 0.3, cr * 0.1, cx2, cy2, cr);
      cg.addColorStop(0, E.tint(baseHi, 0.12, 0.65));
      cg.addColorStop(0.65, E.rgba(baseMid, 0.35));
      cg.addColorStop(1, E.rgba(baseDk, 0));
      c.fillStyle = cg;
      c.beginPath();
      c.arc(cx2, cy2, cr, 0, TAU);
      c.fill();
    }
    c.restore();
  };

  /**
   * upmaBed — billowy, moist, spoon-folded semolina upma mass with soft sculpted
   * ridges, creamy highlights, and fine toasted rava grain texture.
   */
  E.upmaBed = function (x, y, r, o) {
    o = o || {};
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.01) return;
    const swirl = o.swirl || 0;
    const glossy = E.clamp(o.glossy || 0, 0, 1);
    if (E.K3D && E.K3D.active) {
      E.K3D.hintFoodSurface({ grainRelief: 0.82, wetness: 0.36 + glossy * 0.25, oilSheen: glossy * 0.55, swirl });
    }
    const seed = o.seed == null ? 1250 : o.seed;
    const c = E.ctx;
    const rr = r * 0.86 * E.easeOut(appear);

    c.save();
    /* Soft organic pillowy contour */
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU + swirl * 0.38;
      const rad = rr * (0.91 + E.hash(seed + i * 3.1) * 0.12);
      pts.push([x + Math.cos(a) * rad, y + Math.sin(a) * rad]);
    }
    E.softShadow(x + 5, y + 10, rr * 1.03, rr * 0.99, 0.30 * appear);

    const bg = c.createRadialGradient(
      x + LX * rr * 0.34, y + LY * rr * 0.34, rr * 0.08,
      x, y, rr * 1.05);
    bg.addColorStop(0, E.mixHex('#FAF2DC', '#FCEEC8', glossy));
    bg.addColorStop(0.58, E.mixHex('#ECDAB6', '#EED399', glossy));
    bg.addColorStop(1, '#C9AE7C');
    c.globalAlpha = E.clamp(appear * 1.2, 0, 0.98);
    E._trace(c, pts, true, true);
    c.fillStyle = bg;
    c.fill();

    /* Sculpted spoon-folded creamy mounds (gives appetizing soft-cooked depth) */
    c.save();
    E._trace(c, pts, true, true);
    c.clip();
    const folds = scatter(x, y, rr * 0.72, 26, seed + 60, { swirl, radial: true });
    for (const [fx, fy, a, ord, i] of folds) {
      const sc = pieceScale(appear, ord, 0.25);
      if (sc <= 0.05) continue;
      const fr = (26 + E.hash(seed + 110 + i) * 30) * sc;
      const fg = c.createRadialGradient(fx - fr * 0.32, fy - fr * 0.32, fr * 0.08, fx, fy, fr);
      fg.addColorStop(0, `rgba(255,250,236,${0.48 + glossy * 0.18})`);
      fg.addColorStop(0.65, 'rgba(232,210,168,0.22)');
      fg.addColorStop(1, 'rgba(170,138,88,0)');
      c.fillStyle = fg;
      c.beginPath();
      c.arc(fx, fy, fr, 0, TAU);
      c.fill();
    }

    /* Subtle curved spoon-stirred ridges */
    for (let k = 0; k < 5; k++) {
      const a0 = swirl * 0.7 + k * 1.25;
      const rad = rr * (0.26 + k * 0.11);
      c.strokeStyle = 'rgba(176,144,92,0.22)';
      c.lineWidth = 7;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(x, y, rad, a0, a0 + 1.15);
      c.stroke();
      c.strokeStyle = `rgba(255,251,238,${0.32 + glossy * 0.24})`;
      c.lineWidth = 3.5;
      c.beginPath();
      c.arc(x - 2, y - 3, rad, a0, a0 + 1.15);
      c.stroke();
    }
    c.restore();
    c.restore();
  };

  /**
   * gheeDrizzle — organic melted golden ghee droplets & warm soaking sheen
   * drizzled over finished upma/poha (natural glistening patches, never a rigid ring).
   */
  E.gheeDrizzle = function (x, y, r, k, o) {
    o = o || {};
    if (k <= 0.01) return;
    if (E.K3D && E.K3D.active) {
      E.K3D.hintFoodSurface({ oilSheen: 0.75 * k, wetness: 0.58, oilTint: '#f4c848' });
    }
    const c = E.ctx;
    const seed = o.seed == null ? 1460 : o.seed;
    const nPatches = 14;

    c.save();
    /* 1. Soft warm melted-ghee soak patches that gently melt into the dish */
    for (let i = 0; i < nPatches; i++) {
      const order = i / nPatches;
      const pk = E.clamp((k - order * 0.72) / 0.28, 0, 1);
      if (pk <= 0.02) continue;

      const a = E.hash(seed + i * 2.13) * TAU;
      const d = Math.sqrt(E.hash(seed + 41 + i * 1.71)) * r * 0.74;
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d;
      const pr = r * (0.10 + E.hash(seed + 83 + i) * 0.11) * E.easeOut(pk);

      const gg = c.createRadialGradient(px, py, pr * 0.08, px, py, pr);
      gg.addColorStop(0, `rgba(244,198,64,${0.34 * pk})`);
      gg.addColorStop(0.55, `rgba(235,180,48,${0.18 * pk})`);
      gg.addColorStop(1, 'rgba(235,180,48,0)');
      c.fillStyle = gg;
      c.beginPath();
      c.ellipse(px, py, pr * 1.18, pr * 0.88, E.hash(seed + 115 + i) * Math.PI, 0, TAU);
      c.fill();
    }

    /* 2. Scattered glossy golden ghee droplets & delicate organic beads */
    const nDrops = 26;
    for (let i = 0; i < nDrops; i++) {
      const order = i / nDrops;
      const dk = E.backOut(E.clamp((k - order * 0.78) / 0.22, 0, 1));
      if (dk <= 0.04) continue;

      const a = E.hash(seed + 210 + i * 3.17) * TAU;
      const d = Math.sqrt(E.hash(seed + 250 + i * 2.41)) * r * 0.78;
      const dx = x + Math.cos(a) * d;
      const dy = y + Math.sin(a) * d;
      const rad = (2.8 + E.hash(seed + 290 + i) * 4.4) * dk;
      const rot = E.hash(seed + 330 + i) * Math.PI;
      const stretch = 1.0 + E.hash(seed + 370 + i) * 0.65;

      /* Subtle golden bead body */
      const dg = c.createRadialGradient(dx - rad * 0.3, dy - rad * 0.3, rad * 0.1, dx, dy, rad * stretch);
      dg.addColorStop(0, 'rgba(255,244,186,0.88)');
      dg.addColorStop(0.55, 'rgba(242,196,68,0.72)');
      dg.addColorStop(1, 'rgba(206,148,26,0.38)');
      c.fillStyle = dg;
      c.beginPath();
      c.ellipse(dx, dy, rad * stretch, rad * 0.86, rot, 0, TAU);
      c.fill();

      /* Tiny specular catchlight */
      if (rad > 3.2) {
        c.fillStyle = 'rgba(255,253,240,0.78)';
        c.beginPath();
        c.arc(dx - rad * 0.28, dy - rad * 0.28, rad * 0.24, 0, TAU);
        c.fill();
      }
    }
    c.restore();
  };

  /**
   * grains — mustard seeds, urad dal, chopped green chilli, ginger bits.
   * Supports smooth pop-in scaling (`appear`) and swirl motion (`swirl`).
   */
  E.grains = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) { E.K3D.emitGrains(x, y, r, o); return; }
    o = o || {};
    const n = o.n || 60;
    const size = o.size == null ? 7 : o.size;
    const seed = o.seed == null ? 600 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.005) return;
    const pts = scatter(x, y, r * (o.spread == null ? 0.84 : o.spread), n, seed, {
      from: o.from, swirl: o.swirl, drift: o.drift, radial: o.radial,
    });

    for (const [gx, gy, a, order, i] of pts) {
      const sc = pieceScale(appear, order, 0.14);
      if (sc <= 0.04) continue;
      const rr = size * (0.72 + E.hash(seed + 5 + i) * 0.56) * sc;
      E.sphere3d(gx, gy, rr, {
        fill: o.fill,
        ry: rr * (o.ry == null ? 0.88 : o.ry),
        rot: E.hash(seed + 7 + i) * Math.PI + (o.swirl || 0),
        gloss: o.gloss !== false,
        shadow: !!o.shadow,
        alpha: o.alpha,
      });
    }
  };

  /** chunks — chopped onion crescents with cooking/browning & swirl support. */
  E.chunks = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) { E.K3D.emitChunks(x, y, r, o); return; }
    o = o || {};
    const n = o.n || 26;
    const size = o.size == null ? 26 : o.size;
    const seed = o.seed == null ? 700 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.005) return;
    const pts = scatter(x, y, r * (o.spread == null ? 0.78 : o.spread), n, seed, {
      from: o.from, swirl: o.swirl, drift: o.drift, radial: o.radial,
    });

    for (const [gx, gy, a, order, i] of pts) {
      const sc = pieceScale(appear, order, 0.18);
      if (sc <= 0.04) continue;
      const rot = E.hash(seed + 11 + i) * TAU + (o.spin || 0) + (o.swirl || 0) * 1.1;
      const s = size * (0.70 + E.hash(seed + 21 + i) * 0.55) * sc;
      const c = E.ctx;
      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      slice(s * 0.5, {
        fill: o.fill, ink: o.ink, lw: o.inkW || 1.4, cook: o.cook || 0,
      });
      c.restore();
    }
  };

  /* Offscreen bitmap cache for dense particle beds (360 poha flakes, 460 rava granules)
     so static/non-stirring beats do 1 drawImage() instead of ~1,400 path/gradient draws. */
  const _scatterCache = new Map();
  function drawCachedScatter(slotId, x, y, span, stateKey, drawLocal) {
    let entry = _scatterCache.get(slotId);
    const res = 768;
    if (!entry) {
      if (_scatterCache.size >= 6) _scatterCache.delete(_scatterCache.keys().next().value);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = res;
      entry = { canvas, ctx: canvas.getContext('2d'), key: '' };
      _scatterCache.set(slotId, entry);
    }
    if (entry.key !== stateKey) {
      const oc = entry.ctx;
      oc.setTransform(1, 0, 0, 1, 0, 0);
      oc.clearRect(0, 0, res, res);
      const sc = (res * 0.5) / span;
      oc.save();
      oc.translate(res * 0.5, res * 0.5);
      oc.scale(sc, sc);
      const prev = E.ctx;
      E.ctx = oc;
      try {
        drawLocal();
      } finally {
        E.ctx = prev;
        oc.restore();
      }
      entry.key = stateKey;
    }
    E.ctx.drawImage(entry.canvas, x - span, y - span, span * 2, span * 2);
  }

  /** flakes — poha flakes with turmeric color transformation & swirl motion (cached on static beats). */
  E.flakes = function (x, y, r, o) {
    o = o || {};
    const n = o.n || 80;
    const size = o.size == null ? 22 : o.size;
    const seed = o.seed == null ? 800 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.005) return;
    const spread = o.spread == null ? 0.82 : o.spread;
    const span = r * spread + size;

    const renderFlakes = (cx, cy) => {
      const pts = scatter(cx, cy, r * spread, n, seed, {
        from: o.from, swirl: o.swirl, drift: o.drift, radial: o.radial,
      });
      for (const [gx, gy, a, order, i] of pts) {
        const sc = pieceScale(appear, order, 0.16);
        if (sc <= 0.04) continue;
        const rot = E.hash(seed + 13 + i) * TAU + (o.spin || 0) + (o.swirl || 0) * 1.2;
        const s = size * (0.74 + E.hash(seed + 27 + i) * 0.52) * sc;
        flake(gx, gy, s, rot, seed + i * 37, o);
      }
    };

    if (n >= 120) {
      const key = `${r.toFixed(1)}|${n}|${size}|${spread}|${appear.toFixed(3)}|${(o.turmeric || 0).toFixed(3)}|${(o.swirl || 0).toFixed(3)}|${o.fill || ''}`;
      drawCachedScatter(`flakes:${seed}`, x, y, span, key, () => renderFlakes(0, 0));
    } else {
      renderFlakes(x, y);
    }
  };

  /** rava — delicate coarse semolina granules (batched into 3 tone paths + cached on static beats). */
  E.rava = function (x, y, r, o) {
    o = o || {};
    const n = o.n || 380;
    const size = o.size == null ? 3.8 : o.size;
    const seed = o.seed == null ? 1200 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.005) return;
    const spread = o.spread == null ? 0.84 : o.spread;
    const span = r * spread + size * 2;

    const renderRava = (cx, cy) => {
      const pts = scatter(cx, cy, r * spread, n, seed, {
        from: o.from, swirl: o.swirl, drift: o.drift, radial: o.radial,
      });
      const c = E.ctx;
      const tones = [
        'rgba(206,174,116,0.72)',
        'rgba(238,220,184,0.82)',
        'rgba(255,248,232,0.88)',
      ];
      c.save();
      for (let tIdx = 0; tIdx < 3; tIdx++) {
        c.fillStyle = tones[tIdx];
        c.beginPath();
        for (const [gx, gy, a, order, i] of pts) {
          const tone = E.hash(seed + 37 + i);
          const bucket = tone < 0.22 ? 0 : tone < 0.58 ? 1 : 2;
          if (bucket !== tIdx) continue;
          const sc = pieceScale(appear, order, 0.16);
          if (sc <= 0.05) continue;
          const s = size * (0.65 + E.hash(seed + 23 + i) * 0.65) * sc;
          const rot = E.hash(seed + 11 + i) * Math.PI;
          c.moveTo(gx + Math.cos(rot) * s, gy + Math.sin(rot) * s);
          c.ellipse(gx, gy, s, s * 0.72, rot, 0, TAU);
        }
        c.fill();
      }
      c.restore();
    };

    if (n >= 120) {
      const key = `${r.toFixed(1)}|${n}|${size}|${spread}|${appear.toFixed(3)}|${(o.swirl || 0).toFixed(3)}`;
      drawCachedScatter(`rava:${seed}`, x, y, span, key, () => renderRava(0, 0));
    } else {
      renderRava(x, y);
    }
  };

  /**
   * drawCashew — soft-shaded plump kidney-shaped cashew nut (zero harsh black
   * outline!). `toast` (0..1) roasts it from pale ivory to golden ghee-toasted amber!
   */
  function drawCashew(x, y, s, rot, toast) {
    const c = E.ctx;
    const k = E.clamp(toast || 0, 0, 1);
    const R = s * 0.52;
    const pts = [
      [-R * 0.78, R * 0.26],
      [-R * 0.70, -R * 0.34],
      [-R * 0.12, -R * 0.64],
      [R * 0.58, -R * 0.42],
      [R * 0.84, R * 0.08],
      [R * 0.54, R * 0.46],
      [R * 0.14, R * 0.20],
      [-R * 0.24, R * 0.18],
      [-R * 0.46, R * 0.52],
    ];

    c.save();
    c.translate(x, y);
    c.rotate(rot);

    /* Contact shadow */
    c.save();
    c.translate(s * 0.06, s * 0.12);
    E._trace(c, pts, true, true);
    c.fillStyle = 'rgba(38,22,8,0.28)';
    c.fill();
    c.restore();

    /* Plump shaded nut body */
    const g = c.createLinearGradient(-R * 0.6, -R * 0.6, R * 0.6, R * 0.6);
    g.addColorStop(0, E.mixHex('#FFF8E6', '#F4D48E', k));
    g.addColorStop(0.50, E.mixHex('#F2DFB8', '#DC9E42', k));
    g.addColorStop(1, E.mixHex('#C8A26B', '#9D5D18', k));

    E._trace(c, pts, true, true);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = Math.max(1.0, s * 0.036);
    c.strokeStyle = E.mixHex('#9B7542', '#6C3B0C', k, 0.58);
    c.stroke();

    /* Roasted golden blush along the belly when toasted */
    if (k > 0.12) {
      c.save();
      E._trace(c, pts, true, true);
      c.clip();
      const bg = c.createRadialGradient(R * 0.15, -R * 0.10, R * 0.05, R * 0.10, -R * 0.05, R * 0.65);
      bg.addColorStop(0, `rgba(176,92,16,${0.46 * k})`);
      bg.addColorStop(1, 'rgba(176,92,16,0)');
      c.fillStyle = bg;
      c.fillRect(-R, -R, R * 2, R * 2);
      c.restore();
    }

    /* Glossy ghee catchlight */
    c.strokeStyle = `rgba(255,252,238,${0.62 + k * 0.18})`;
    c.lineWidth = Math.max(1.5, s * 0.09);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-R * 0.45, -R * 0.24);
    c.quadraticCurveTo(0, -R * 0.46, R * 0.44, -R * 0.20);
    c.stroke();

    c.restore();
  }

  /** cashews — halved cashews in the pan with live ghee-toasting (`toast: 0..1`). */
  E.cashews = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) { E.K3D.emitCashews(x, y, r, o); return; }
    o = o || {};
    const n = o.n || 10;
    const size = o.size == null ? 32 : o.size;
    const seed = o.seed == null ? 1400 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.005) return;
    const baseToast = o.toast == null ? 0.35 : o.toast;
    const pts = scatter(x, y, r * (o.spread == null ? 0.80 : o.spread), n, seed, {
      from: o.from, swirl: o.swirl, drift: o.drift, radial: o.radial,
    });

    for (const [gx, gy, a, order, i] of pts) {
      const sc = pieceScale(appear, order, 0.18);
      if (sc <= 0.05) continue;
      const rot = E.hash(seed + 7 + i) * TAU + (o.swirl || 0) * 1.15;
      const s = size * (0.82 + E.hash(seed + 19 + i) * 0.34) * sc;
      const perToast = E.clamp(baseToast + (E.hash(seed + 29 + i) - 0.5) * 0.32, 0, 1);
      drawCashew(gx, gy, s, rot, perToast);
    }
  };

  /** peanuts — roasted Indian peanuts for poha! Warm golden-russet split lobes. */
  E.peanuts = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) { E.K3D.emitPeanuts(x, y, r, o); return; }
    o = o || {};
    const n = o.n || 18;
    const size = o.size == null ? 24 : o.size;
    const seed = o.seed == null ? 1480 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.005) return;
    const toast = o.toast == null ? 0.5 : o.toast;
    const pts = scatter(x, y, r * (o.spread == null ? 0.78 : o.spread), n, seed, {
      from: o.from, swirl: o.swirl, drift: o.drift, radial: o.radial,
    });
    for (const [gx, gy, a, order, i] of pts) {
      const sc = pieceScale(appear, order, 0.16);
      if (sc <= 0.05) continue;
      const rot = E.hash(seed + 7 + i) * TAU + (o.swirl || 0);
      const s = size * (0.8 + E.hash(seed + 19 + i) * 0.34) * sc;
      const skin = E.hash(seed + 31 + i) < 0.45
        ? E.mixHex('#B65C3A', '#8D3D20', toast)
        : E.mixHex('#DFB26D', '#C58B3C', toast);
      E.sphere3d(gx, gy, s * 0.46, {
        ry: s * 0.31, rot, fill: skin, gloss: true, shadow: true,
      });
    }
  };

  /** flecks — fresh chopped coriander leaves with swirl & crisp leaf venation. */
  E.flecks = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) { E.K3D.emitFlecks(x, y, r, o); return; }
    o = o || {};
    const n = o.n || 16;
    const size = o.size == null ? 14 : o.size;
    const seed = o.seed == null ? 900 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.005) return;
    const pts = scatter(x, y, r * (o.spread == null ? 0.72 : o.spread), n, seed, {
      from: o.from, swirl: o.swirl, drift: o.drift, radial: o.radial,
    });
    const c = E.ctx;

    for (const [gx, gy, a, order, i] of pts) {
      const sc = pieceScale(appear, order, 0.16);
      if (sc <= 0.05) continue;
      const rot = E.hash(seed + 17 + i) * TAU + (o.swirl || 0);
      const s = size * (0.68 + E.hash(seed + 29 + i) * 0.65) * sc;
      c.save();
      c.translate(gx, gy);
      c.rotate(rot);

      for (let k = 0; k < 3; k++) {
        const la = (k / 3) * TAU + E.hash(seed + i * 7 + k) * 0.6;
        const lx = Math.cos(la) * s * 0.25;
        const ly = Math.sin(la) * s * 0.25;
        const lr = s * (0.30 + E.hash(seed + 60 + k) * 0.11);

        const lpts = [];
        for (let q = 0; q < 10; q++) {
          const aq = (q / 10) * TAU;
          const jag = q % 2 ? 0.66 : 1.0;
          lpts.push([lx + Math.cos(aq) * lr * jag, ly + Math.sin(aq) * lr * jag * 0.84]);
        }

        c.save();
        c.translate(lr * 0.12, lr * 0.18);
        E._trace(c, lpts, true, true);
        c.fillStyle = 'rgba(20,30,8,0.26)';
        c.fill();
        c.restore();

        const g = c.createLinearGradient(lx - lr, ly - lr, lx + lr, ly + lr);
        g.addColorStop(0, '#92CF5E');
        g.addColorStop(0.5, o.fill || '#559638');
        g.addColorStop(1, '#2B561E');
        E._trace(c, lpts, true, true);
        c.fillStyle = g;
        c.fill();
        c.lineWidth = 0.85;
        c.strokeStyle = 'rgba(18,40,10,0.34)';
        c.stroke();

        c.beginPath();
        c.moveTo(lx - lr * 0.52, ly);
        c.lineTo(lx + lr * 0.52, ly);
        c.strokeStyle = 'rgba(226,246,198,0.46)';
        c.lineWidth = 1.0;
        c.stroke();
      }
      c.restore();
    }
  };

  /** curryLeaves — glossy curved curry leaflets with optional sizzling oil sheen. */
  E.curryLeaves = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) { E.K3D.emitCurryLeaves(x, y, r, o); return; }
    o = o || {};
    const n = o.n || 14;
    const size = o.size == null ? 30 : o.size;
    const seed = o.seed == null ? 1000 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.005) return;
    const crisp = E.clamp(o.crisp || 0, 0, 1);
    const pts = scatter(x, y, r * (o.spread == null ? 0.72 : o.spread), n, seed, {
      from: o.from, swirl: o.swirl, drift: o.drift, radial: o.radial,
    });
    const c = E.ctx;

    for (const [gx, gy, a, order, i] of pts) {
      const sc = pieceScale(appear, order, 0.16);
      if (sc <= 0.05) continue;
      const rot = E.hash(seed + 17 + i) * TAU + (o.swirl || 0) * 1.1;
      const s = size * (0.76 + E.hash(seed + 29 + i) * 0.42) * sc;
      c.save();
      c.translate(gx, gy);
      c.rotate(rot);

      const leaf = [
        [-s * 0.52, 0], [-s * 0.30, -s * 0.17], [-s * 0.02, -s * 0.23],
        [s * 0.26, -s * 0.15], [s * 0.52, 0], [s * 0.26, s * 0.15],
        [-s * 0.02, s * 0.23], [-s * 0.30, s * 0.17],
      ].map(([lx, ly]) => [lx, ly + (lx * lx) / (s * (2.6 - crisp * 0.4))]);

      c.save();
      c.translate(s * 0.05, s * 0.10);
      E._trace(c, leaf, true, true);
      c.fillStyle = 'rgba(20,28,8,0.28)';
      c.fill();
      c.restore();

      const g = c.createLinearGradient(0, -s * 0.26, 0, s * 0.26);
      g.addColorStop(0, E.mixHex('#7EB84E', '#5E9236', crisp));
      g.addColorStop(0.46, E.mixHex(o.fill || '#3E7528', '#29541A', crisp));
      g.addColorStop(1, '#183412');
      E._trace(c, leaf, true, true);
      c.fillStyle = g;
      c.fill();
      c.lineWidth = 0.9;
      c.strokeStyle = 'rgba(14,30,8,0.42)';
      c.stroke();

      /* Pale midrib + hot-oil glossy specular */
      c.beginPath();
      c.moveTo(-s * 0.40, s * 0.01);
      c.quadraticCurveTo(0, s * 0.03, s * 0.38, s * 0.01);
      c.strokeStyle = 'rgba(202,232,164,0.46)';
      c.lineWidth = 1.1;
      c.stroke();

      c.fillStyle = `rgba(236,250,210,${0.44 + crisp * 0.24})`;
      c.beginPath();
      c.ellipse(-s * 0.15, -s * 0.09, s * 0.14, s * 0.05, -0.25, 0, TAU);
      c.fill();
      c.restore();
    }
  };

  /** Lightweight 3D-forwarding botanical ingredient helpers for new & upgraded scenes. */
  E.redChillies = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) E.K3D.emitRedChillies(x, y, r, o);
  };
  E.tomatoChunks = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) E.K3D.emitTomatoChunks(x, y, r, o);
  };
  E.peppercorns = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) E.K3D.emitPeppercorns(x, y, r, o);
  };
  E.cuminSeeds = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) E.K3D.emitCuminSeeds(x, y, r, o);
  };

  /** powder — velvety fine spice dust (turmeric, chilli, garam masala). */
  E.powder = function (x, y, r, o) {
    o = o || {};
    const n = o.n || 180;
    const size = o.size == null ? 2.6 : o.size;
    const seed = o.seed == null ? 1100 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    if (appear <= 0.005) return;
    const pts = scatter(x, y, r * (o.spread == null ? 0.84 : o.spread), n, seed, {
      from: o.from, swirl: o.swirl, radial: o.radial,
    });

    const col = o.fill || P.turmeric;
    const c = E.ctx;

    if (o.halo !== false && appear > 0.02) {
      const g = c.createRadialGradient(x, y, r * 0.04, x, y, r * 1.02);
      g.addColorStop(0, E.rgba(col, 0.38 * appear));
      g.addColorStop(0.62, E.rgba(col, 0.18 * appear));
      g.addColorStop(1, E.rgba(col, 0));
      c.save();
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
      c.restore();
    }

    c.save();
    for (const [gx, gy, a, order, i] of pts) {
      const sc = pieceScale(appear, order, 0.18);
      if (sc <= 0.05) continue;
      const rr = size * (0.55 + E.hash(seed + 7 + i) * 0.9) * sc;
      c.fillStyle = E.hash(seed + 19 + i) < 0.4
        ? E.tint(col, 0.24, o.alpha == null ? 0.88 : o.alpha)
        : E.tint(col, -0.10, o.alpha == null ? 0.85 : o.alpha);
      c.beginPath();
      c.arc(gx, gy, rr, 0, TAU);
      c.fill();
    }
    c.restore();
  };

  /** lemonWedge — juicy segmented citrus wedge with waxed rind & glistened pulp. */
  E.lemonWedge = function (x, y, s, rot) {
    if (E.K3D && E.K3D.active) { E.K3D.onLemonWedge(x, y, s, rot); return; }
    const c = E.ctx;
    const half = (r) => {
      const p = [];
      for (let k = 0; k <= 14; k++) {
        const a = -Math.PI / 2 + (Math.PI * k) / 14;
        p.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return p;
    };

    E.softShadow(x + s * 0.10, y + s * 0.20, s * 1.05, s * 0.78, 0.36);

    c.save();
    c.translate(x, y);
    c.rotate(rot || 0);

    const rindG = c.createLinearGradient(-s * 0.6, -s * 0.9, s * 0.6, s * 0.1);
    rindG.addColorStop(0, '#FAE26E');
    rindG.addColorStop(0.5, '#E6BF2B');
    rindG.addColorStop(1, '#C59516');
    E._trace(c, half(s).concat([[0, 0]]), true, true);
    c.fillStyle = rindG;
    c.fill();
    c.lineWidth = 1.8;
    c.strokeStyle = 'rgba(115,82,10,0.62)';
    c.stroke();

    E._trace(c, half(s * 0.87).concat([[0, 0]]), true, true);
    c.fillStyle = '#FFF9DC';
    c.fill();

    const pulpG = c.createRadialGradient(0, -s * 0.10, s * 0.05, 0, 0, s * 0.80);
    pulpG.addColorStop(0, '#FEF5AE');
    pulpG.addColorStop(0.68, '#F6DF6C');
    pulpG.addColorStop(1, '#E5C642');
    E._trace(c, half(s * 0.80).concat([[0, 0]]), true, true);
    c.fillStyle = pulpG;
    c.fill();

    for (let k = 1; k <= 3; k++) {
      const a = -Math.PI / 2 + (Math.PI * k) / 4;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a) * s * 0.78, Math.sin(a) * s * 0.78);
      c.strokeStyle = 'rgba(255,252,226,0.92)';
      c.lineWidth = 2.6;
      c.stroke();
    }

    for (let k = 0; k < 22; k++) {
      const a = -Math.PI / 2 + E.hash(1210 + k) * Math.PI;
      const d = s * (0.20 + Math.sqrt(E.hash(1240 + k)) * 0.54);
      c.fillStyle = `rgba(255,253,234,${0.32 + E.hash(1270 + k) * 0.25})`;
      c.beginPath();
      c.ellipse(Math.cos(a) * d, Math.sin(a) * d, s * 0.036, s * 0.025, a, 0, TAU);
      c.fill();
    }

    c.strokeStyle = 'rgba(255,255,255,0.58)';
    c.lineWidth = s * 0.06;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(0, 0, s * 0.94, -1.35, -0.72);
    c.stroke();
    c.restore();
  };

  /**
   * bubbles — realistic simmering & rolling boil bubbles!
   * Glossy translucent domes with crescent specular highlights, popping ripple
   * rings, and delicate perimeter foam pearls.
   */
  E.bubbles = function (x, y, r, t, o) {
    if (E.K3D && E.K3D.active) {
      E.K3D.onBubbles(x, y, r, t, o);
      const inten = o && o.intensity != null ? o.intensity : 1;
      E.K3D.hintFoodSurface({ simmer: 0.65 * inten, wetness: 0.78, meniscus: 0.70 });
    }
    o = o || {};
    const c = E.ctx;
    const n = o.n || 18;
    const speed = o.speed || 1.35;
    const size = o.size || 16;
    const seed = o.seed == null ? 950 : o.seed;
    const intensity = o.intensity == null ? 1 : o.intensity;
    if (intensity <= 0.02) return;
    if (E.K3D && E.K3D.active) {
      E.K3D.hintFoodSurface({ simmer: 0.70 * intensity, wetness: 0.74, meniscus: 0.65 });
    }

    c.save();
    /* Soft simmering foam collar around outer water rim */
    if (o.foam !== false) {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU + Math.sin(t * 1.3 + i) * 0.06;
        const rad = r * (0.88 + E.hash(seed + 200 + i) * 0.09);
        const br = (5 + E.hash(seed + 240 + i) * 9) * (0.85 + 0.15 * Math.sin(t * 4 + i));
        c.fillStyle = `rgba(255,255,255,${0.22 * intensity})`;
        c.beginPath();
        c.arc(x + Math.cos(a) * rad, y + Math.sin(a) * rad, br, 0, TAU);
        c.fill();
      }
    }

    /* Rolling bubbles swelling and popping */
    for (let i = 0; i < n; i++) {
      const ph = E.frac(t * (speed * (0.75 + E.hash(seed + 10 + i) * 0.5)) + i / n);
      const a = E.hash(seed + i * 3.1 + Math.floor(t * speed * 0.35 + i)) * TAU;
      const d = Math.sqrt(E.hash(seed + 20 + i * 1.7)) * r * 0.80;
      const bx = x + Math.cos(a) * d;
      const by = y + Math.sin(a) * d;
      const maxR = size * (0.55 + E.hash(seed + 40 + i) * 0.85);

      if (ph < 0.78) {
        /* Swelling glossy bubble dome */
        const k = ph / 0.78;
        const rr = maxR * (0.25 + E.easeOut(k) * 0.75);
        const bg = c.createRadialGradient(bx - rr * 0.3, by - rr * 0.3, rr * 0.05, bx, by, rr);
        bg.addColorStop(0, `rgba(255,255,255,${0.50 * intensity})`);
        bg.addColorStop(0.6, `rgba(235,248,252,${0.16 * intensity})`);
        bg.addColorStop(1, `rgba(170,204,218,${0.40 * intensity})`);
        c.fillStyle = bg;
        c.beginPath();
        c.arc(bx, by, rr, 0, TAU);
        c.fill();

        c.strokeStyle = `rgba(255,255,255,${0.62 * intensity * (1 - k * 0.25)})`;
        c.lineWidth = 1.6;
        c.stroke();

        /* Crescent specular highlight */
        c.fillStyle = `rgba(255,255,255,${0.78 * intensity})`;
        c.beginPath();
        c.ellipse(bx - rr * 0.32, by - rr * 0.32, rr * 0.26, rr * 0.14, -0.6, 0, TAU);
        c.fill();
      } else {
        /* Popping ripple ring */
        const pk = (ph - 0.78) / 0.22;
        const rr = maxR * (1.0 + pk * 0.65);
        c.strokeStyle = `rgba(255,255,255,${0.55 * (1 - pk) * intensity})`;
        c.lineWidth = 2.0 * (1 - pk * 0.5);
        c.beginPath();
        c.arc(bx, by, rr, 0, TAU);
        c.stroke();
      }
    }
    c.restore();
  };

  /** sheen — warm wet highlight arc across a finished dish or liquid (2D mode only). */
  E.sheen = function (x, y, r, o) {
    if (E.K3D && E.K3D.active) return;
    o = o || {};
    const c = E.ctx;
    const a = o.alpha == null ? 0.28 : o.alpha;
    if (a <= 0.01) return;
    c.save();
    c.strokeStyle = o.fill || `rgba(255,253,240,${a})`;
    c.lineWidth = r * 0.045;
    c.lineCap = 'round';
    c.beginPath();
    c.ellipse(x, y, r * 0.72, r * 0.52, 0, -Math.PI * 0.86, -Math.PI * 0.42);
    c.stroke();
    c.restore();
  };

  /* ============================================================ ingredients */

  /**
   * ingredient — cohesive painterly studio-lit icon for every ingredient.
   * Zero harsh black cartoon outlines; consistent soft lighting & scale.
   */
  E.ingredient = function (kind, x, y, s, o) {
    o = o || {};
    const c = E.ctx;
    const u = s / 100;

    switch (kind) {
      case 'mustard': {
        E.softShadow(x + 2 * u, y + 10 * u, 30 * u, 16 * u, 0.18);
        for (let i = 0; i < 14; i++) {
          const a = E.hash(11 + i) * TAU, d = Math.sqrt(E.hash(41 + i)) * 28 * u;
          const rr = 5.4 * u * (0.85 + E.hash(61 + i) * 0.30);
          E.sphere3d(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.84, rr, {
            fill: i % 3 === 0 ? '#3E2614' : '#6A4222', gloss: true, shadow: i % 4 === 0,
          });
        }
        break;
      }
      case 'urad': {
        E.softShadow(x + 2 * u, y + 10 * u, 30 * u, 16 * u, 0.18);
        for (let i = 0; i < 11; i++) {
          const a = E.hash(13 + i) * TAU, d = Math.sqrt(E.hash(43 + i)) * 27 * u;
          E.sphere3d(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.84, 8.6 * u, {
            fill: '#F1E2B8', ry: 6.2 * u, rot: a, gloss: true, shadow: i % 3 === 0,
          });
        }
        break;
      }
      case 'peanut': {
        for (let i = 0; i < 3; i++) {
          const px = x + (i - 1) * 20 * u, py = y + (i % 2 ? 7 : -6) * u;
          const rot = E.hash(64 + i) * 0.7 - 0.35;
          E.softShadow(px + 3 * u, py + 7 * u, 24 * u, 14 * u, 0.24);
          for (const side of [-1, 1]) {
            E.sphere3d(px + side * 7.2 * u, py + side * rot * 4.5 * u, 10.2 * u, {
              fill: i === 1 ? '#C67D42' : '#DDA662', ry: 8.2 * u, rot, gloss: true,
            });
          }
        }
        break;
      }
      case 'cashew': {
        /* Three plump, softly shaded cashews — matching in-pan style! */
        const layout = [
          [-16, -6, -0.5, 0.15],
          [16, -4, 1.2, 0.30],
          [0, 14, 2.5, 0.22],
        ];
        for (const [dx, dy, rot, toast] of layout) {
          drawCashew(x + dx * u, y + dy * u, 34 * u, rot, toast);
        }
        break;
      }
      case 'leaf': {
        /* Fresh curry leaf sprig with slender stem & paired glossy leaflets */
        c.save();
        c.translate(x, y);
        c.rotate(-0.35);
        E.softShadow(3 * u, 10 * u, 30 * u, 16 * u, 0.22);
        c.strokeStyle = '#3C6A28';
        c.lineWidth = 2.6 * u;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-26 * u, 18 * u);
        c.quadraticCurveTo(0, 0, 26 * u, -18 * u);
        c.stroke();
        const pairs = [-0.62, -0.15, 0.35];
        for (let i = 0; i < pairs.length; i++) {
          const p = pairs[i];
          const bx = p * 28 * u, by = -p * 19 * u;
          for (const side of [-1, 1]) {
            c.save();
            c.translate(bx + side * 9 * u, by + side * 8 * u);
            c.rotate(side * 0.85 - 0.25);
            const s2 = 25 * u * (1 - i * 0.1);
            const lf = [
              [-s2 * 0.5, 0], [-s2 * 0.2, -s2 * 0.22], [s2 * 0.25, -s2 * 0.16],
              [s2 * 0.5, 0], [s2 * 0.25, s2 * 0.16], [-s2 * 0.2, s2 * 0.22],
            ];
            const lg = c.createLinearGradient(0, -s2 * 0.25, 0, s2 * 0.25);
            lg.addColorStop(0, '#85BF54');
            lg.addColorStop(0.5, '#437A2A');
            lg.addColorStop(1, '#1E4216');
            E._trace(c, lf, true, true);
            c.fillStyle = lg;
            c.fill();
            c.strokeStyle = 'rgba(18,40,12,0.38)';
            c.lineWidth = 1;
            c.stroke();
            c.fillStyle = 'rgba(232,248,205,0.45)';
            c.beginPath();
            c.ellipse(-s2 * 0.12, -s2 * 0.08, s2 * 0.14, s2 * 0.05, -0.2, 0, TAU);
            c.fill();
            c.restore();
          }
        }
        c.restore();
        break;
      }
      case 'chilli': {
        /* Sleek, glossy fresh Indian green chilli (same visual language & scale!) */
        c.save();
        c.translate(x, y);
        c.rotate(o.rot == null ? -0.45 : o.rot);
        E.softShadow(4 * u, 11 * u, 30 * u, 13 * u, 0.26);

        /* Slender curved green stem */
        c.strokeStyle = '#3B6524';
        c.lineWidth = 3.2 * u;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-22 * u, -2 * u);
        c.quadraticCurveTo(-30 * u, -8 * u, -34 * u, -3 * u);
        c.stroke();

        /* Tapered curved chilli pod */
        const pod = [
          [-22 * u, -6 * u], [-6 * u, -11 * u], [14 * u, -8 * u],
          [32 * u, 4 * u], [16 * u, 9 * u], [-4 * u, 10 * u], [-22 * u, 5 * u],
        ];
        const cg = c.createLinearGradient(-10 * u, -12 * u, 10 * u, 12 * u);
        cg.addColorStop(0, '#84C34C');
        cg.addColorStop(0.45, '#4B8B2D');
        cg.addColorStop(1, '#234F16');
        E._trace(c, pod, true, true);
        c.fillStyle = cg;
        c.fill();
        c.lineWidth = 1.6 * u;
        c.strokeStyle = 'rgba(20,44,12,0.52)';
        c.stroke();

        /* Glossy specular highlight along upper curve */
        c.strokeStyle = 'rgba(235,252,208,0.62)';
        c.lineWidth = 3.0 * u;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-14 * u, -5 * u);
        c.quadraticCurveTo(2 * u, -7 * u, 18 * u, -2 * u);
        c.stroke();

        /* Calyx cap */
        c.fillStyle = '#356020';
        c.beginPath();
        c.ellipse(-21 * u, -0.5 * u, 4.5 * u, 6.2 * u, 0, 0, TAU);
        c.fill();
        c.restore();
        break;
      }
      case 'onion': {
        const R = 30 * u;
        E.softShadow(x + 3 * u, y + 9 * u, R * 1.08, R * 0.50, 0.24);
        const dome = [];
        for (let k = 0; k <= 20; k++) {
          const a = Math.PI + (Math.PI * k) / 20;
          dome.push([x + Math.cos(a) * R, y + Math.sin(a) * R * 0.92]);
        }
        c.save();
        E._trace(c, dome, true, true);
        c.clip();
        const og = c.createLinearGradient(x, y - R, x, y + 2 * u);
        og.addColorStop(0, '#FFFBF5');
        og.addColorStop(0.55, '#F5E4EC');
        og.addColorStop(1, '#E2C3D4');
        c.fillStyle = og;
        c.fillRect(x - R, y - R, R * 2, R * 2);
        c.restore();

        for (const f of [0.78, 0.60, 0.42, 0.24]) {
          c.beginPath();
          c.ellipse(x, y, R * f, R * 0.92 * f, 0, Math.PI, Math.PI * 2);
          c.lineWidth = Math.max(1.3, 1.5 * u);
          c.strokeStyle = 'rgba(170,112,142,0.46)';
          c.stroke();
        }
        c.beginPath();
        c.ellipse(x, y, R, R * 0.92, 0, Math.PI, Math.PI * 2);
        c.lineWidth = 2.6 * u;
        c.strokeStyle = 'rgba(142,76,112,0.68)';
        c.stroke();
        c.beginPath();
        c.moveTo(x - R, y);
        c.lineTo(x + R, y);
        c.strokeStyle = 'rgba(98,58,80,0.75)';
        c.lineWidth = 2.0 * u;
        c.stroke();
        break;
      }
      case 'tomato': {
        E.softShadow(x + 4 * u, y + 11 * u, 33 * u, 26 * u, 0.28);
        const g = c.createRadialGradient(x - 12 * u, y - 14 * u, 3 * u, x, y, 31 * u);
        g.addColorStop(0, '#F07A5E');
        g.addColorStop(0.52, '#CA3C29');
        g.addColorStop(1, '#821D11');
        c.save();
        c.beginPath();
        c.arc(x, y, 29 * u, 0, TAU);
        c.fillStyle = g;
        c.fill();
        c.lineWidth = 1.8 * u;
        c.strokeStyle = 'rgba(84,18,10,0.55)';
        c.stroke();
        c.fillStyle = 'rgba(255,230,218,0.58)';
        c.beginPath();
        c.ellipse(x - 11 * u, y - 12 * u, 8.5 * u, 5.2 * u, -0.55, 0, TAU);
        c.fill();
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU - 0.4;
          E.poly([
            [x, y - 7 * u],
            [x + Math.cos(a) * 16 * u, y - 7 * u + Math.sin(a) * 10 * u],
            [x + Math.cos(a + 0.5) * 10 * u, y - 7 * u + Math.sin(a + 0.5) * 8 * u],
          ], { fill: i % 2 ? '#52803A' : '#3E6528', ink: null, seed: 202 + i, smooth: true, amp: 0.3 });
        }
        c.restore();
        break;
      }
      case 'ginger': {
        /* Authentic branching knobby ginger root + fresh pale-gold cut face */
        c.save();
        c.translate(x, y);
        E.softShadow(3 * u, 11 * u, 32 * u, 18 * u, 0.26);

        const body = [
          [-28 * u, 6 * u], [-20 * u, -10 * u], [-6 * u, -6 * u],
          [0, -22 * u], [13 * u, -18 * u], [14 * u, -4 * u],
          [28 * u, 2 * u], [24 * u, 16 * u], [4 * u, 16 * u], [-16 * u, 18 * u],
        ];
        const gg = c.createLinearGradient(-24 * u, -22 * u, 24 * u, 18 * u);
        gg.addColorStop(0, '#E8C58E');
        gg.addColorStop(0.55, '#C7975A');
        gg.addColorStop(1, '#8F6431');
        E._trace(c, body, true, true);
        c.fillStyle = gg;
        c.fill();
        c.lineWidth = 1.6 * u;
        c.strokeStyle = 'rgba(104,68,28,0.55)';
        c.stroke();

        /* Papery ginger rings */
        c.strokeStyle = 'rgba(122,82,36,0.42)';
        c.lineWidth = 1.5 * u;
        for (const [rx, ry, rw] of [[-12, 2, 10], [4, 4, 11], [6, -10, 7]]) {
          c.beginPath();
          c.arc(rx * u, ry * u, rw * u, -0.7, 0.7);
          c.stroke();
        }
        /* Fresh sliced pale-yellow end cap on right knob */
        c.fillStyle = '#F7E7B4';
        c.beginPath();
        c.ellipse(24 * u, 8 * u, 5.5 * u, 7.5 * u, 0.2, 0, TAU);
        c.fill();
        c.strokeStyle = 'rgba(156,118,58,0.5)';
        c.lineWidth = 1.2 * u;
        c.stroke();
        c.restore();
        break;
      }
      case 'garlic': {
        /* Plump multi-clove garlic bulb with warm papery ivory-blush shading */
        c.save();
        c.translate(x, y);
        E.softShadow(3 * u, 13 * u, 28 * u, 16 * u, 0.26);
        /* Dry top neck */
        c.fillStyle = '#C9B99A';
        c.beginPath();
        c.roundRect(-4 * u, -32 * u, 8 * u, 16 * u, 3 * u);
        c.fill();

        /* Three overlapping rounded cloves */
        const cloves = [
          [-12 * u, 2 * u, 13 * u, 18 * u, 0.22, '#EFE6D8', '#C6B49D'],
          [12 * u, 2 * u, 13 * u, 18 * u, -0.22, '#F4ECE0', '#C4B199'],
          [0, 4 * u, 14 * u, 20 * u, 0, '#FFFDF7', '#D6C6B2'],
        ];
        for (const [cx2, cy2, rx, ry, rot, c0, c1] of cloves) {
          c.save();
          c.translate(cx2, cy2);
          c.rotate(rot);
          const cg = c.createRadialGradient(-rx * 0.3, -ry * 0.3, rx * 0.1, 0, 0, ry * 1.1);
          cg.addColorStop(0, c0);
          cg.addColorStop(0.65, '#ECE2D4');
          cg.addColorStop(1, c1);
          c.fillStyle = cg;
          c.beginPath();
          c.ellipse(0, 0, rx, ry, 0, 0, TAU);
          c.fill();
          c.strokeStyle = 'rgba(148,126,104,0.45)';
          c.lineWidth = 1.3 * u;
          c.stroke();
          c.restore();
        }
        /* Subtle lavender blush & root base */
        c.strokeStyle = 'rgba(168,122,138,0.28)';
        c.lineWidth = 2 * u;
        c.beginPath();
        c.moveTo(-4 * u, -14 * u);
        c.quadraticCurveTo(-8 * u, 4 * u, -4 * u, 18 * u);
        c.stroke();
        c.restore();
        break;
      }
      case 'coriander': {
        /* Lush organic cluster of feathery cilantro leaves on curving stems */
        c.save();
        c.translate(x, y);
        E.softShadow(3 * u, 12 * u, 28 * u, 16 * u, 0.22);
        const stems = [
          [[-2, 26], [-8, 6], [-18, -8]],
          [[0, 26], [2, 2], [0, -18]],
          [[2, 26], [10, 8], [20, -6]],
        ];
        c.strokeStyle = '#3F6F28';
        c.lineWidth = 2.4 * u;
        c.lineCap = 'round';
        for (const st of stems) {
          c.beginPath();
          c.moveTo(st[0][0] * u, st[0][1] * u);
          c.quadraticCurveTo(st[1][0] * u, st[1][1] * u, st[2][0] * u, st[2][1] * u);
          c.stroke();
        }
        const leaves = [
          [-18, -8, 16, -0.4], [-4, -18, 18, 0.1], [16, -8, 16, 0.5],
          [-12, 6, 13, -0.8], [12, 6, 13, 0.7], [2, -4, 15, -0.1],
        ];
        for (let i = 0; i < leaves.length; i++) {
          const [lx, ly, lr, rot] = leaves[i];
          c.save();
          c.translate(lx * u, ly * u);
          c.rotate(rot);
          const lpts = [];
          for (let q = 0; q < 10; q++) {
            const aq = (q / 10) * TAU;
            const jag = q % 2 ? 0.62 : 1.0;
            lpts.push([Math.cos(aq) * lr * u * jag, Math.sin(aq) * lr * u * 0.85 * jag]);
          }
          const lg = c.createLinearGradient(-lr * u, -lr * u, lr * u, lr * u);
          lg.addColorStop(0, '#96D462');
          lg.addColorStop(0.55, '#549636');
          lg.addColorStop(1, '#28521B');
          E._trace(c, lpts, true, true);
          c.fillStyle = lg;
          c.fill();
          c.strokeStyle = 'rgba(20,44,12,0.34)';
          c.lineWidth = 0.9 * u;
          c.stroke();
          c.restore();
        }
        c.restore();
        break;
      }
      case 'lemon': {
        c.save();
        c.translate(x, y);
        c.rotate(o.rot || -0.3);
        const LR = 30 * u;
        E.softShadow(LR * 0.10, LR * 0.18, LR * 1.06, LR * 0.96, 0.28);
        const rg = c.createRadialGradient(-LR * 0.34, -LR * 0.38, LR * 0.1, 0, 0, LR);
        rg.addColorStop(0, '#FCE87E');
        rg.addColorStop(0.68, '#E7C32D');
        rg.addColorStop(1, '#C29416');
        c.beginPath();
        c.arc(0, 0, LR, 0, TAU);
        c.fillStyle = rg;
        c.fill();
        c.strokeStyle = 'rgba(116,84,12,0.55)';
        c.lineWidth = 1.8 * u;
        c.stroke();

        c.fillStyle = '#FFF9DE';
        c.beginPath();
        c.arc(0, 0, LR * 0.85, 0, TAU);
        c.fill();

        const pg = c.createRadialGradient(-LR * 0.16, -LR * 0.18, LR * 0.04, 0, 0, LR * 0.76);
        pg.addColorStop(0, '#FEF8BA');
        pg.addColorStop(0.7, '#F7E172');
        pg.addColorStop(1, '#E5C642');
        c.fillStyle = pg;
        c.beginPath();
        c.arc(0, 0, LR * 0.76, 0, TAU);
        c.fill();

        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + 0.2;
          c.strokeStyle = '#FFFCE2';
          c.lineWidth = 2.0 * u;
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(Math.cos(a) * LR * 0.75, Math.sin(a) * LR * 0.75);
          c.stroke();
        }
        c.strokeStyle = 'rgba(255,255,255,0.6)';
        c.lineWidth = LR * 0.07;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(0, 0, LR * 0.93, -1.35, -0.68);
        c.stroke();
        c.restore();
        break;
      }
      case 'turmeric': {
        /* Vibrant saffron-gold velvet spice mound with fine scattered dust */
        E.softShadow(x + 2 * u, y + 11 * u, 32 * u, 16 * u, 0.22);
        c.save();
        const halo = c.createRadialGradient(x, y + 2 * u, 8 * u, x, y + 2 * u, 36 * u);
        halo.addColorStop(0, 'rgba(228,154,22,0.36)');
        halo.addColorStop(1, 'rgba(228,154,22,0)');
        c.fillStyle = halo;
        c.beginPath();
        c.arc(x, y + 2 * u, 36 * u, 0, TAU);
        c.fill();

        /* Soft conical mound silhouette */
        const mpts = [
          [x - 28 * u, y + 10 * u], [x - 16 * u, y - 6 * u], [x - 3 * u, y - 19 * u],
          [x + 12 * u, y - 10 * u], [x + 28 * u, y + 8 * u], [x + 14 * u, y + 19 * u],
          [x - 14 * u, y + 19 * u],
        ];
        const tg = c.createRadialGradient(x - 6 * u, y - 10 * u, 3 * u, x, y + 4 * u, 32 * u);
        tg.addColorStop(0, '#F9C938');
        tg.addColorStop(0.55, '#E49B1B');
        tg.addColorStop(1, '#AE6809');
        E._trace(c, mpts, true, true);
        c.fillStyle = tg;
        c.fill();

        /* Fine velvety spice dust specks */
        for (let i = 0; i < 60; i++) {
          const a = E.hash(250 + i * 2.1) * TAU;
          const d = Math.sqrt(E.hash(310 + i * 1.7)) * 33 * u;
          c.fillStyle = E.hash(370 + i) < 0.5 ? 'rgba(255,216,86,0.75)' : 'rgba(182,108,10,0.62)';
          c.beginPath();
          c.arc(x + Math.cos(a) * d, y + 4 * u + Math.sin(a) * d * 0.62, (1.1 + E.hash(410 + i) * 1.6) * u, 0, TAU);
          c.fill();
        }
        c.restore();
        break;
      }
      case 'salt': {
        /* Crisp sea-salt mound in a dark slate pinch accent so white crystals pop */
        E.softShadow(x + 2 * u, y + 11 * u, 28 * u, 14 * u, 0.24);
        c.save();
        /* Subtle dark stoneware base ring to frame bright white salt crystals */
        c.fillStyle = 'rgba(130,118,104,0.28)';
        c.beginPath();
        c.ellipse(x, y + 5 * u, 29 * u, 19 * u, 0, 0, TAU);
        c.fill();

        const mg = c.createRadialGradient(x - 7 * u, y - 8 * u, 3 * u, x, y + 1 * u, 28 * u);
        mg.addColorStop(0, '#FFFFFF');
        mg.addColorStop(0.55, '#F2EFE7');
        mg.addColorStop(1, '#CBC4B6');
        c.beginPath();
        c.ellipse(x, y + 2 * u, 26 * u, 17 * u, 0, 0, TAU);
        c.fillStyle = mg;
        c.fill();
        c.strokeStyle = 'rgba(132,122,108,0.45)';
        c.lineWidth = 1.2 * u;
        c.stroke();

        for (let i = 0; i < 30; i++) {
          const a = E.hash(260 + i) * TAU;
          const d = Math.sqrt(E.hash(290 + i)) * 22 * u;
          const cs = 2.9 * u * (0.7 + E.hash(310 + i) * 0.6);
          const cx2 = x + Math.cos(a) * d;
          const cy2 = y + 1 * u + Math.sin(a) * d * 0.68;
          c.fillStyle = i % 3 === 0 ? '#FFFFFF' : '#E6E1D5';
          c.strokeStyle = 'rgba(128,118,104,0.45)';
          c.lineWidth = 0.7 * u;
          c.fillRect(cx2 - cs / 2, cy2 - cs / 2, cs, cs);
          c.strokeRect(cx2 - cs / 2, cy2 - cs / 2, cs, cs);
        }
        c.restore();
        break;
      }
      case 'sugar': {
        for (let i = 0; i < 6; i++) {
          const a = E.hash(320 + i) * TAU, d = Math.sqrt(E.hash(350 + i)) * 20 * u;
          const w = 6.2 * u, hh = 3.3 * u;
          c.save();
          c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
          E.poly([[-w, 0], [0, hh], [0, hh * 3], [-w, hh * 2]], {
            fill: '#DCD6C8', ink: 'rgba(110,104,96,0.45)', lw: 0.8, seed: 400 + i, smooth: false, amp: 0.15,
          });
          E.poly([[0, hh], [w, 0], [w, hh * 2], [0, hh * 3]], {
            fill: '#F2EDE2', ink: 'rgba(110,104,96,0.45)', lw: 0.8, seed: 402 + i, smooth: false, amp: 0.15,
          });
          E.poly([[0, -hh], [w, 0], [0, hh], [-w, 0]], {
            fill: '#FFFFFF', ink: 'rgba(110,104,96,0.45)', lw: 0.8, seed: 404 + i, smooth: false, amp: 0.15,
          });
          c.restore();
        }
        break;
      }
      case 'ghee': {
        E.softShadow(x + 3 * u, y + 12 * u, 30 * u, 16 * u, 0.26);
        const blob = E.roundedPoly([
          [x - 26 * u, y + 6 * u], [x - 10 * u, y - 16 * u], [x + 14 * u, y - 14 * u],
          [x + 26 * u, y + 4 * u], [x + 8 * u, y + 20 * u], [x - 14 * u, y + 18 * u],
        ], 10 * u, 6);
        c.save();
        E._trace(c, blob, true, true);
        const gg = c.createRadialGradient(x - 8 * u, y - 6 * u, 3 * u, x, y + 2 * u, 30 * u);
        gg.addColorStop(0, '#FFF1B6');
        gg.addColorStop(0.55, P.ghee);
        gg.addColorStop(1, '#CE9B2B');
        c.fillStyle = gg;
        c.fill();
        c.lineWidth = 1.6 * u;
        c.strokeStyle = 'rgba(146,102,22,0.52)';
        c.stroke();
        c.fillStyle = 'rgba(255,253,234,0.78)';
        c.beginPath();
        c.ellipse(x - 8 * u, y - 5 * u, 9 * u, 4.5 * u, -0.35, 0, TAU);
        c.fill();
        c.restore();
        break;
      }
      case 'rava': {
        E.softShadow(x + 2 * u, y + 10 * u, 30 * u, 14 * u, 0.18);
        c.save();
        const rg = c.createRadialGradient(x - 8 * u, y - 10 * u, 4 * u, x, y, 32 * u);
        rg.addColorStop(0, '#FCF6E6');
        rg.addColorStop(0.62, '#F0E0C0');
        rg.addColorStop(1, '#D5BC8B');
        c.beginPath();
        c.ellipse(x, y + 3 * u, 30 * u, 20 * u, 0, 0, TAU);
        c.fillStyle = rg;
        c.fill();
        for (let i = 0; i < 48; i++) {
          const a = E.hash(1240 + i) * TAU;
          const d = Math.sqrt(E.hash(1280 + i)) * 27 * u;
          const gs = (1.8 + E.hash(1320 + i) * 2.0) * u;
          c.fillStyle = E.hash(1400 + i) < 0.3 ? 'rgba(196,162,102,0.75)' : 'rgba(255,248,232,0.88)';
          c.beginPath();
          c.arc(x + Math.cos(a) * d, y + 3 * u + Math.sin(a) * d * 0.68, gs, 0, TAU);
          c.fill();
        }
        c.restore();
        break;
      }
      case 'poha': {
        E.softShadow(x + 2 * u, y + 10 * u, 30 * u, 16 * u, 0.18);
        for (let i = 0; i < 11; i++) {
          const a = (i / 11) * TAU + 0.35;
          const d = (i % 2 ? 22 : 11) * u;
          flake(
            x + Math.cos(a) * d, y + Math.sin(a) * d * 0.88,
            21 * u * (0.85 + E.hash(430 + i) * 0.3),
            a + E.hash(450 + i) * 0.6, 420 + i * 11, { turmeric: 0 }
          );
        }
        break;
      }
      case 'milk': {
        /* Fresh pure milk in a mini glass tumbler / ceramic pitcher rim + splash drops */
        E.softShadow(x + 3 * u, y + 12 * u, 28 * u, 16 * u, 0.20);
        c.save();
        /* Soft icy-slate glass rim framing pure white creamy milk */
        c.fillStyle = '#BDD0D8';
        c.beginPath();
        c.arc(x, y + 2 * u, 27 * u, 0, TAU);
        c.fill();
        c.strokeStyle = 'rgba(92,126,142,0.52)';
        c.lineWidth = 1.6 * u;
        c.stroke();

        const mg = c.createRadialGradient(x - 7 * u, y - 6 * u, 3 * u, x, y + 2 * u, 24 * u);
        mg.addColorStop(0, '#FFFFFF');
        mg.addColorStop(0.72, '#F7F5EE');
        mg.addColorStop(1, '#E4E6E2');
        c.fillStyle = mg;
        c.beginPath();
        c.arc(x, y + 2 * u, 23.5 * u, 0, TAU);
        c.fill();

        /* Crisp glass lip specular arc + milk surface sheen */
        c.strokeStyle = 'rgba(255,255,255,0.95)';
        c.lineWidth = 2.4 * u;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(x, y + 2 * u, 17 * u, -2.55, -0.85);
        c.stroke();

        /* Fresh milk splash droplets rising softly around glass */
        for (const [dx, dy, dr] of [[-24, -18, 4.2], [23, -15, 3.6], [26, 12, 3.2]]) {
          c.fillStyle = '#FFFFFF';
          c.beginPath();
          c.arc(x + dx * u, y + dy * u, dr * u, 0, TAU);
          c.fill();
          c.strokeStyle = 'rgba(130,158,170,0.48)';
          c.lineWidth = 1.0 * u;
          c.stroke();
        }
        c.restore();
        break;
      }
      case 'curd': {
        /* Whipped velvety thick dahi (yogurt) mound on dark slate coaster ring */
        E.softShadow(x + 3 * u, y + 12 * u, 30 * u, 15 * u, 0.24);
        c.save();
        c.fillStyle = 'rgba(128,112,92,0.30)';
        c.beginPath();
        c.ellipse(x, y + 6 * u, 30 * u, 19 * u, 0, 0, TAU);
        c.fill();

        const mound = [
          [x - 27 * u, y + 6 * u], [x - 20 * u, y - 10 * u], [x - 4 * u, y - 20 * u],
          [x + 14 * u, y - 14 * u], [x + 27 * u, y + 4 * u], [x + 16 * u, y + 18 * u],
          [x - 16 * u, y + 18 * u],
        ];
        const cg = c.createRadialGradient(x - 6 * u, y - 10 * u, 4 * u, x, y + 2 * u, 30 * u);
        cg.addColorStop(0, '#FFFFFF');
        cg.addColorStop(0.58, '#F6F1E5');
        cg.addColorStop(1, '#DDD3BF');
        E._trace(c, mound, true, true);
        c.fillStyle = cg;
        c.fill();
        c.strokeStyle = 'rgba(156,142,118,0.42)';
        c.lineWidth = 1.3 * u;
        c.stroke();

        /* Glossy whipped swirl ridge across curd peak */
        c.strokeStyle = 'rgba(198,184,158,0.45)';
        c.lineWidth = 2.0 * u;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(x - 14 * u, y + 4 * u);
        c.quadraticCurveTo(x - 2 * u, y - 12 * u, x + 13 * u, y - 2 * u);
        c.stroke();
        c.strokeStyle = 'rgba(255,255,255,0.88)';
        c.lineWidth = 2.4 * u;
        c.beginPath();
        c.moveTo(x - 12 * u, y - 6 * u);
        c.quadraticCurveTo(x, y - 15 * u, x + 10 * u, y - 7 * u);
        c.stroke();
        c.restore();
        break;
      }
      case 'honey': {
        /* Rich golden-amber translucent honey pool + warm amber honey droplet */
        E.softShadow(x + 3 * u, y + 12 * u, 30 * u, 16 * u, 0.28);
        c.save();
        const halo = c.createRadialGradient(x, y + 4 * u, 6 * u, x, y + 4 * u, 32 * u);
        halo.addColorStop(0, 'rgba(244,166,32,0.34)');
        halo.addColorStop(1, 'rgba(244,166,32,0)');
        c.fillStyle = halo;
        c.beginPath();
        c.arc(x, y + 4 * u, 32 * u, 0, TAU);
        c.fill();

        const hpool = E.roundedPoly([
          [x - 27 * u, y + 8 * u], [x - 14 * u, y - 10 * u], [x + 12 * u, y - 12 * u],
          [x + 27 * u, y + 5 * u], [x + 12 * u, y + 21 * u], [x - 15 * u, y + 20 * u],
        ], 10 * u, 6);
        const hg = c.createRadialGradient(x - 6 * u, y, 3 * u, x, y + 5 * u, 30 * u);
        hg.addColorStop(0, '#FFD466');
        hg.addColorStop(0.50, '#E88F16');
        hg.addColorStop(1, '#9E4D04');
        E._trace(c, hpool, true, true);
        c.fillStyle = hg;
        c.fill();
        c.strokeStyle = 'rgba(122,56,4,0.48)';
        c.lineWidth = 1.4 * u;
        c.stroke();

        /* Translucent amber drop curving into the pool */
        c.beginPath();
        c.moveTo(x + 4 * u, y - 28 * u);
        c.bezierCurveTo(x + 15 * u, y - 14 * u, x + 14 * u, y - 2 * u, x + 2 * u, y + 2 * u);
        c.bezierCurveTo(x - 10 * u, y - 2 * u, x - 9 * u, y - 14 * u, x + 4 * u, y - 28 * u);
        const dg = c.createRadialGradient(x, y - 12 * u, 2 * u, x + 2 * u, y - 8 * u, 16 * u);
        dg.addColorStop(0, '#FFE48C');
        dg.addColorStop(0.55, '#EC961A');
        dg.addColorStop(1, '#A65206');
        c.fillStyle = dg;
        c.fill();

        c.fillStyle = 'rgba(255,250,224,0.78)';
        c.beginPath();
        c.ellipse(x - 9 * u, y + 4 * u, 7.5 * u, 3.8 * u, -0.4, 0, TAU);
        c.fill();
        c.restore();
        break;
      }
      case 'mishri': {
        /* Faceted translucent rock-sugar crystals (mishri) */
        E.softShadow(x + 2 * u, y + 12 * u, 30 * u, 15 * u, 0.22);
        c.save();
        const crystals = [
          [-15, 4, 14, 11, -0.3, '#FFFFFF', '#DFD7C8'],
          [13, 6, 13, 10, 0.4, '#FCFBF8', '#D6CEBE'],
          [-2, -9, 13, 11, 0.15, '#FFFFFF', '#E5DEC9'],
          [1, 12, 11, 8, -0.1, '#F7F4EC', '#CEC4B0'],
          [-19, -8, 9, 7, 0.6, '#FFFFFF', '#DCD4C4'],
        ];
        for (const [cx2, cy2, w, h, rot, c0, c1] of crystals) {
          c.save();
          c.translate(x + cx2 * u, y + cy2 * u);
          c.rotate(rot);
          const poly = [
            [-w * u, -h * 0.3 * u], [-w * 0.3 * u, -h * u], [w * 0.7 * u, -h * 0.8 * u],
            [w * u, h * 0.2 * u], [w * 0.3 * u, h * u], [-w * 0.8 * u, h * 0.7 * u],
          ];
          const cg = c.createLinearGradient(-w * u, -h * u, w * u, h * u);
          cg.addColorStop(0, c0);
          cg.addColorStop(0.6, '#EDE8DC');
          cg.addColorStop(1, c1);
          E._trace(c, poly, true, false);
          c.fillStyle = cg;
          c.fill();
          c.strokeStyle = 'rgba(136,124,104,0.48)';
          c.lineWidth = 1.2 * u;
          c.stroke();
          /* Internal crystalline facet gleam */
          c.strokeStyle = 'rgba(255,255,255,0.85)';
          c.lineWidth = 1.1 * u;
          c.beginPath();
          c.moveTo(-w * 0.3 * u, -h * 0.9 * u);
          c.lineTo(0, 0);
          c.lineTo(w * 0.85 * u, h * 0.15 * u);
          c.stroke();
          c.restore();
        }
        c.restore();
        break;
      }
      case 'cardamom': {
        /* Whole ribbed green cardamom pods (elaichi) + aromatic ground seeds */
        E.softShadow(x + 3 * u, y + 12 * u, 30 * u, 16 * u, 0.24);
        c.save();
        const pods = [[-13, -6, -0.55, 1.0], [10, 6, 0.42, 0.92]];
        for (const [px, py, rot, sc] of pods) {
          c.save();
          c.translate(x + px * u, y + py * u);
          c.rotate(rot);
          const pw = 18 * u * sc, ph = 10.5 * u * sc;
          const pg = c.createLinearGradient(-pw, -ph, pw, ph);
          pg.addColorStop(0, '#B6CE78');
          pg.addColorStop(0.45, '#7BA044');
          pg.addColorStop(1, '#4A6922');
          c.beginPath();
          c.ellipse(0, 0, pw, ph, 0, 0, TAU);
          c.fillStyle = pg;
          c.fill();
          c.strokeStyle = 'rgba(48,68,20,0.52)';
          c.lineWidth = 1.3 * u;
          c.stroke();
          /* Ribbed longitudinal ridges */
          c.strokeStyle = 'rgba(222,238,168,0.48)';
          c.lineWidth = 1.0 * u;
          for (const ry of [-0.36, 0, 0.36]) {
            c.beginPath();
            c.moveTo(-pw * 0.78, ph * ry * 0.5);
            c.quadraticCurveTo(0, ph * ry * 1.15, pw * 0.78, ph * ry * 0.5);
            c.stroke();
          }
          c.restore();
        }
        /* Crushed dark cardamom seeds beside pods */
        for (let i = 0; i < 9; i++) {
          const a = E.hash(620 + i * 2.1) * TAU;
          const d = Math.sqrt(E.hash(640 + i)) * 11 * u;
          E.sphere3d(x + 14 * u + Math.cos(a) * d, y - 12 * u + Math.sin(a) * d * 0.75, 2.5 * u, {
            fill: '#3A2718', gloss: true,
          });
        }
        c.restore();
        break;
      }
      case 'saffron': {
        /* Crimson-scarlet kesar threads over a delicate golden-saffron halo */
        E.softShadow(x + 2 * u, y + 11 * u, 28 * u, 14 * u, 0.16);
        c.save();
        const halo = c.createRadialGradient(x, y, 4 * u, x, y, 30 * u);
        halo.addColorStop(0, 'rgba(242,174,34,0.34)');
        halo.addColorStop(1, 'rgba(242,174,34,0)');
        c.fillStyle = halo;
        c.beginPath();
        c.arc(x, y, 30 * u, 0, TAU);
        c.fill();

        const threads = [
          [-22, 6, -4, -12, 20, -14],
          [-18, -10, 2, -2, 24, 6],
          [-14, 16, 4, 2, 22, -4],
          [-24, -2, -2, 10, 18, 16],
          [-8, -18, 6, -4, 16, 12],
          [-16, 10, 0, -8, 25, -18],
        ];
        for (let i = 0; i < threads.length; i++) {
          const [x0, y0, cx2, cy2, x1, y1] = threads[i];
          c.beginPath();
          c.moveTo(x + x0 * u, y + y0 * u);
          c.quadraticCurveTo(x + cx2 * u, y + cy2 * u, x + x1 * u, y + y1 * u);
          c.strokeStyle = i % 2 ? '#CE2616' : '#A4180C';
          c.lineWidth = 2.6 * u;
          c.lineCap = 'round';
          c.stroke();
          /* Bright scarlet-orange flared stigma tip */
          c.fillStyle = '#E8431B';
          c.beginPath();
          c.arc(x + x1 * u, y + y1 * u, 2.2 * u, 0, TAU);
          c.fill();
        }
        c.restore();
        break;
      }
      case 'almonds': {
        /* Sliced ivory almonds, bright green pistachio slivers & plump golden raisin */
        E.softShadow(x + 3 * u, y + 12 * u, 30 * u, 16 * u, 0.24);
        c.save();
        /* Two plump almond slivers */
        for (const [ax, ay, rot] of [[-12, -4, -0.45], [14, 7, 0.65]]) {
          c.save();
          c.translate(x + ax * u, y + ay * u);
          c.rotate(rot);
          const ag = c.createLinearGradient(-15 * u, -8 * u, 15 * u, 8 * u);
          ag.addColorStop(0, '#FFF8E6');
          ag.addColorStop(0.65, '#F2DCBA');
          ag.addColorStop(1, '#BA7B3E');
          c.beginPath();
          c.moveTo(-17 * u, 0);
          c.quadraticCurveTo(-2 * u, -12 * u, 17 * u, 0);
          c.quadraticCurveTo(-2 * u, 12 * u, -17 * u, 0);
          c.closePath();
          c.fillStyle = ag;
          c.fill();
          c.strokeStyle = 'rgba(132,76,28,0.58)';
          c.lineWidth = 1.6 * u;
          c.stroke();
          c.restore();
        }
        /* Vibrant green pistachio slivers */
        for (const [px, py, rot] of [[11, -13, -0.3], [-14, 14, 0.4]]) {
          c.save();
          c.translate(x + px * u, y + py * u);
          c.rotate(rot);
          const pg = c.createLinearGradient(-10 * u, -5 * u, 10 * u, 5 * u);
          pg.addColorStop(0, '#BCE67E');
          pg.addColorStop(0.55, '#6EAD36');
          pg.addColorStop(1, '#3C6B1B');
          c.beginPath();
          c.ellipse(0, 0, 10.5 * u, 5.5 * u, 0, 0, TAU);
          c.fillStyle = pg;
          c.fill();
          c.restore();
        }
        /* Plump golden-amber raisin */
        E.sphere3d(x - 1 * u, y + 12 * u, 8.2 * u, {
          fill: '#C4751E', ry: 6.0 * u, rot: -0.25, gloss: true,
        });
        c.restore();
        break;
      }
      case 'tulsi': {
        /* Sacred Tulsi (holy basil) sprig: paired serrated leaves + central manjari bud */
        c.save();
        c.translate(x, y);
        c.rotate(-0.28);
        E.softShadow(3 * u, 11 * u, 28 * u, 16 * u, 0.22);
        c.strokeStyle = '#5D3C4E'; // authentic purple-green tulsi stem
        c.lineWidth = 2.6 * u;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-22 * u, 18 * u);
        c.quadraticCurveTo(0, 0, 22 * u, -20 * u);
        c.stroke();

        const leaves = [
          [-10, 6, -0.85, 22],
          [-6, 12, 0.55, 22],
          [4, -8, -0.75, 21],
          [10, 0, 0.65, 21],
          [20, -18, -0.15, 19],
        ];
        for (const [lx, ly, rot, ls] of leaves) {
          c.save();
          c.translate(lx * u, ly * u);
          c.rotate(rot);
          const s2 = ls * u;
          const lpts = [
            [-s2 * 0.45, 0], [-s2 * 0.22, -s2 * 0.26], [0, -s2 * 0.30],
            [s2 * 0.24, -s2 * 0.22], [s2 * 0.48, 0],
            [s2 * 0.24, s2 * 0.22], [0, s2 * 0.30], [-s2 * 0.22, s2 * 0.26],
          ];
          const lg = c.createLinearGradient(-s2 * 0.4, -s2 * 0.3, s2 * 0.4, s2 * 0.3);
          lg.addColorStop(0, '#88CA58');
          lg.addColorStop(0.55, '#46842C');
          lg.addColorStop(1, '#234C18');
          E._trace(c, lpts, true, true);
          c.fillStyle = lg;
          c.fill();
          c.strokeStyle = 'rgba(20,46,12,0.42)';
          c.lineWidth = 1.0 * u;
          c.stroke();
          /* Delicate midrib vein */
          c.strokeStyle = 'rgba(218,244,186,0.48)';
          c.lineWidth = 1.0 * u;
          c.beginPath();
          c.moveTo(-s2 * 0.32, 0);
          c.lineTo(s2 * 0.36, 0);
          c.stroke();
          c.restore();
        }
        c.restore();
        break;
      }
      case 'ragi': {
        /* Earthy cocoa-plum finger millet (ragi) flour mound */
        E.softShadow(x + 2 * u, y + 11 * u, 30 * u, 15 * u, 0.22);
        c.save();
        const mpts = [
          [x - 28 * u, y + 10 * u], [x - 16 * u, y - 6 * u], [x - 2 * u, y - 18 * u],
          [x + 14 * u, y - 9 * u], [x + 28 * u, y + 8 * u], [x + 14 * u, y + 19 * u],
          [x - 15 * u, y + 19 * u],
        ];
        const rg = c.createRadialGradient(x - 6 * u, y - 10 * u, 3 * u, x, y + 4 * u, 30 * u);
        rg.addColorStop(0, '#AF887A');
        rg.addColorStop(0.55, '#865F54');
        rg.addColorStop(1, '#583A31');
        E._trace(c, mpts, true, true);
        c.fillStyle = rg;
        c.fill();
        for (let i = 0; i < 46; i++) {
          const a = E.hash(210 + i * 2.1) * TAU;
          const d = Math.sqrt(E.hash(260 + i)) * 28 * u;
          c.fillStyle = i % 2 ? 'rgba(218,190,178,0.45)' : 'rgba(62,36,28,0.45)';
          c.beginPath();
          c.arc(x + Math.cos(a) * d, y + 4 * u + Math.sin(a) * d * 0.62, (1.1 + E.hash(310 + i) * 1.4) * u, 0, TAU);
          c.fill();
        }
        c.restore();
        break;
      }
      case 'cumin': {
        /* Aromatic roasted cumin (jeera) seeds */
        E.softShadow(x + 2 * u, y + 10 * u, 28 * u, 14 * u, 0.20);
        c.save();
        for (let i = 0; i < 14; i++) {
          const a = E.hash(710 + i * 2.3) * TAU;
          const d = Math.sqrt(E.hash(740 + i)) * 24 * u;
          const rot = E.hash(770 + i) * Math.PI;
          c.save();
          c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.72);
          c.rotate(rot);
          c.fillStyle = i % 2 ? '#8F6232' : '#6B441E';
          c.beginPath();
          c.ellipse(0, 0, 6.2 * u, 2.3 * u, 0, 0, TAU);
          c.fill();
          c.restore();
        }
        c.restore();
        break;
      }
      case 'water': {
        E.softShadow(x + 2 * u, y + 16 * u, 20 * u, 8 * u, 0.22);
        c.save();
        c.beginPath();
        c.moveTo(x, y - 26 * u);
        c.bezierCurveTo(x + 19 * u, y - 4 * u, x + 21 * u, y + 20 * u, x, y + 23 * u);
        c.bezierCurveTo(x - 21 * u, y + 20 * u, x - 19 * u, y - 4 * u, x, y - 26 * u);
        c.closePath();
        const dg = c.createRadialGradient(x - 6 * u, y - 6 * u, 2 * u, x, y + 4 * u, 28 * u);
        dg.addColorStop(0, 'rgba(255,255,255,0.95)');
        dg.addColorStop(0.45, '#B6DCED');
        dg.addColorStop(1, '#6CA9C6');
        c.fillStyle = dg;
        c.fill();
        c.lineWidth = 1.6 * u;
        c.strokeStyle = 'rgba(64,116,144,0.58)';
        c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.85)';
        c.beginPath();
        c.ellipse(x - 6 * u, y + 4 * u, 4.2 * u, 6.2 * u, -0.35, 0, TAU);
        c.fill();
        c.restore();
        break;
      }
      default:
        E.circle(x, y, 22 * u, { fill: P.muted, ink: P.ink, lw: 2, seed: 499, amp: 0.8 });
    }
  };

  /* ================================================================ utensils */

  /** spoonTop — sculpted brushed-steel cooking spoon with tapered neck & concave bowl. */
  E.spoonTop = function (x, y, ang, len, s, o) {
    o = o || {};
    const c = E.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(ang);

    /* Grounding shadow onto pan/food */
    E.softShadow(0.08 * s, 0.14 * s, 0.56 * s, 0.36 * s, 0.28);

    /* Tapered brushed-steel handle */
    const hg = c.createLinearGradient(0, -0.09 * s, 0, 0.09 * s);
    hg.addColorStop(0, '#F2F6F8');
    hg.addColorStop(0.45, '#C4CDD1');
    hg.addColorStop(1, '#798287');
    c.beginPath();
    c.moveTo(0.28 * s, -0.055 * s);
    c.lineTo(len, -0.095 * s);
    c.arc(len, 0, 0.095 * s, -Math.PI / 2, Math.PI / 2);
    c.lineTo(0.28 * s, 0.055 * s);
    c.closePath();
    c.fillStyle = hg;
    c.fill();
    c.lineWidth = Math.max(1.8, 0.022 * s);
    c.strokeStyle = 'rgba(36,40,44,0.72)';
    c.stroke();

    /* Spoon bowl */
    const bg = c.createLinearGradient(-0.42 * s, -0.30 * s, 0.38 * s, 0.30 * s);
    bg.addColorStop(0, '#FAFDFE');
    bg.addColorStop(0.48, o.fill || '#CBD3D7');
    bg.addColorStop(1, '#7C868B');
    c.beginPath();
    c.ellipse(0, 0, 0.42 * s, 0.29 * s, 0, 0, TAU);
    c.fillStyle = bg;
    c.fill();
    c.lineWidth = Math.max(2.0, 0.028 * s);
    c.strokeStyle = 'rgba(34,38,42,0.76)';
    c.stroke();

    /* Concave inner reflection */
    const wg = c.createRadialGradient(0.08 * s, 0.06 * s, 0.04 * s, 0, 0, 0.34 * s);
    wg.addColorStop(0, 'rgba(92,102,108,0.34)');
    wg.addColorStop(0.75, 'rgba(255,255,255,0.22)');
    wg.addColorStop(1, 'rgba(255,255,255,0.52)');
    c.fillStyle = wg;
    c.beginPath();
    c.ellipse(0, 0, 0.33 * s, 0.21 * s, 0, 0, TAU);
    c.fill();

    /* Optional golden ghee/spice residue on spoon tip */
    if (o.coat) {
      c.fillStyle = E.rgba(o.coat, 0.55);
      c.beginPath();
      c.ellipse(-0.14 * s, 0, 0.24 * s, 0.17 * s, 0, 0, TAU);
      c.fill();
    }
    c.restore();
  };

  /**
   * woodSpatula — warm teak wooden cooking spatula / turner with bevelled edge,
   * natural wood grain, and optional oil-darkened tip.
   */
  E.woodSpatula = function (x, y, ang, len, s, o) {
    o = o || {};
    const c = E.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(ang);

    E.softShadow(0.10 * s, 0.16 * s, 0.72 * s, 0.42 * s, 0.28);

    const wg = c.createLinearGradient(-0.5 * s, -0.35 * s, 0.5 * s, 0.35 * s);
    wg.addColorStop(0, '#DFB47E');
    wg.addColorStop(0.5, '#BE8B52');
    wg.addColorStop(1, '#8D5D2E');

    /* Sculpted spatula silhouette: wide paddle tapering cleanly to handle */
    c.beginPath();
    c.moveTo(-0.62 * s, -0.24 * s);
    c.quadraticCurveTo(-0.70 * s, 0, -0.62 * s, 0.24 * s);
    c.quadraticCurveTo(-0.15 * s, 0.30 * s, 0.26 * s, 0.11 * s);
    c.lineTo(len, 0.08 * s);
    c.arc(len, 0, 0.08 * s, Math.PI / 2, -Math.PI / 2, true);
    c.lineTo(0.26 * s, -0.11 * s);
    c.quadraticCurveTo(-0.15 * s, -0.30 * s, -0.62 * s, -0.24 * s);
    c.closePath();
    c.fillStyle = wg;
    c.fill();
    c.lineWidth = Math.max(1.8, 0.025 * s);
    c.strokeStyle = 'rgba(62,36,14,0.72)';
    c.stroke();

    /* Wood grain fibers & bevel highlight */
    c.save();
    c.clip();
    c.strokeStyle = 'rgba(102,60,24,0.24)';
    c.lineWidth = 1.6;
    for (const gy of [-0.14, -0.04, 0.06, 0.15]) {
      c.beginPath();
      c.moveTo(-0.66 * s, gy * s);
      c.quadraticCurveTo(0.1 * s, (gy + 0.03) * s, len, gy * 0.4 * s);
      c.stroke();
    }
    /* Lit bevel along front edge */
    c.fillStyle = 'rgba(255,238,208,0.28)';
    c.fillRect(-0.68 * s, -0.28 * s, 0.16 * s, 0.56 * s);

    if (o.coat) {
      c.fillStyle = E.rgba(o.coat, 0.45);
      c.fillRect(-0.70 * s, -0.30 * s, 0.34 * s, 0.60 * s);
    }
    c.restore();
    c.restore();
  };

  /** spatulaTop — matte silicone/steel flat spatula. */
  E.spatulaTop = function (x, y, ang, len, s, o) {
    o = o || {};
    const c = E.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    E.softShadow(0.08 * s, 0.14 * s, 0.60 * s, 0.36 * s, 0.24);
    c.fillStyle = o.handle || '#2D2D32';
    c.beginPath();
    c.roundRect(0.2 * s, -0.075 * s, len - 0.2 * s, 0.15 * s, 0.07 * s);
    c.fill();
    c.strokeStyle = '#141418';
    c.lineWidth = 2;
    c.stroke();

    const bg = c.createLinearGradient(-0.6 * s, -0.3 * s, 0.4 * s, 0.3 * s);
    bg.addColorStop(0, '#62626B');
    bg.addColorStop(0.5, o.fill || '#44444B');
    bg.addColorStop(1, '#29292E');
    c.fillStyle = bg;
    c.beginPath();
    c.roundRect(-0.62 * s, -0.30 * s, 1.02 * s, 0.60 * s, 0.14 * s);
    c.fill();
    c.strokeStyle = '#18181C';
    c.lineWidth = 2.4;
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.16)';
    c.beginPath();
    c.roundRect(-0.52 * s, -0.20 * s, 0.78 * s, 0.14 * s, 0.06 * s);
    c.fill();
    c.restore();
  };

  /** ladleTop — deep brushed-steel serving ladle. */
  E.ladleTop = function (x, y, ang, len, s, o) {
    o = o || {};
    const c = E.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    E.softShadow(0.08 * s, 0.14 * s, 0.50 * s, 0.46 * s, 0.26);
    c.fillStyle = P.steel;
    c.beginPath();
    c.roundRect(0.2 * s, -0.06 * s, len - 0.2 * s, 0.12 * s, 0.06 * s);
    c.fill();
    c.strokeStyle = '#2A2E32';
    c.lineWidth = 2;
    c.stroke();

    const lg = c.createRadialGradient(-0.14 * s, -0.14 * s, 0.04 * s, 0, 0, 0.44 * s);
    lg.addColorStop(0, '#F4F7F9');
    lg.addColorStop(0.55, '#BAC3C8');
    lg.addColorStop(1, '#6E777C');
    c.fillStyle = lg;
    c.beginPath();
    c.arc(0, 0, 0.43 * s, 0, TAU);
    c.fill();
    c.lineWidth = 2.6;
    c.strokeStyle = '#282C30';
    c.stroke();

    const ig = c.createRadialGradient(0.1 * s, 0.1 * s, 0.05 * s, 0, 0, 0.32 * s);
    ig.addColorStop(0, '#788187');
    ig.addColorStop(1, o.fill || '#AEB7BC');
    c.fillStyle = ig;
    c.beginPath();
    c.arc(0, 0, 0.31 * s, 0, TAU);
    c.fill();
    c.restore();
  };

  /**
   * kettleTop — studio stainless pouring kettle with tapered spout, hinged lid
   * with dark knob, and ergonomic rear handle (so a hand can actually grip it!).
   */
  E.kettleTop = function (x, y, ang, s, o) {
    o = o || {};
    const c = E.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(ang);

    E.softShadow(0.08 * s, 0.18 * s, 0.76 * s, 0.68 * s, 0.38);

    /* Rear ergonomic matte-black handle (toward -x, opposite the spout) */
    c.fillStyle = '#26262B';
    c.beginPath();
    c.roundRect(-1.18 * s, -0.14 * s, 0.72 * s, 0.28 * s, 0.12 * s);
    c.fill();
    c.strokeStyle = '#121215';
    c.lineWidth = 2.4;
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.16)';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(-1.08 * s, -0.06 * s);
    c.lineTo(-0.56 * s, -0.06 * s);
    c.stroke();

    /* Tapered brushed-steel pouring spout (toward +x) */
    const spG = c.createLinearGradient(0.3 * s, -0.16 * s, 0.3 * s, 0.16 * s);
    spG.addColorStop(0, '#F4F8FA');
    spG.addColorStop(0.5, '#BDC6CA');
    spG.addColorStop(1, '#6C747A');
    c.beginPath();
    c.moveTo(0.36 * s, -0.15 * s);
    c.quadraticCurveTo(0.75 * s, -0.11 * s, 1.08 * s, -0.06 * s);
    c.lineTo(1.08 * s, 0.06 * s);
    c.quadraticCurveTo(0.75 * s, 0.11 * s, 0.36 * s, 0.15 * s);
    c.closePath();
    c.fillStyle = spG;
    c.fill();
    c.lineWidth = 2.4;
    c.strokeStyle = '#25292D';
    c.stroke();

    /* Cylindrical brushed-steel kettle body */
    const bg = c.createRadialGradient(-0.22 * s, -0.22 * s, 0.06 * s, 0, 0, 0.64 * s);
    bg.addColorStop(0, '#F8FBFC');
    bg.addColorStop(0.45, '#CED6DA');
    bg.addColorStop(0.85, '#8A9398');
    bg.addColorStop(1, '#586065');
    c.beginPath();
    c.arc(0, 0, 0.58 * s, 0, TAU);
    c.fillStyle = bg;
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = '#23272A';
    c.stroke();

    /* Inset hinged lid */
    c.beginPath();
    c.arc(0, 0, 0.42 * s, 0, TAU);
    c.strokeStyle = 'rgba(35,40,44,0.48)';
    c.lineWidth = 2.2;
    c.stroke();

    /* Metallic lid specular highlight */
    c.fillStyle = 'rgba(255,255,255,0.42)';
    c.beginPath();
    c.ellipse(-0.16 * s, -0.16 * s, 0.22 * s, 0.11 * s, -0.65, 0, TAU);
    c.fill();

    /* Dark lid knob */
    E.softShadow(0.03 * s, 0.05 * s, 0.15 * s, 0.14 * s, 0.34);
    E.sphere3d(0, 0, 0.13 * s, { fill: '#2B2B30', gloss: true });
    c.restore();
  };

  /* ================================================================== hands */

  /**
   * handTop — anatomical, painterly top-down hand with sculpted forearm/wrist,
   * Param Kisan rolled linen sleeve cuff, softly shaded skin (no harsh cartoon
   * outlines), and natural pose-aware curved fingers:
   *   pose: 'open' | 'grip' | 'cup' | 'pinch' | 'squeeze'
   */
  E.handTop = function (x, y, s, o) {
    o = o || {};
    const c = E.ctx;
    const skin = o.skin || '#D99E74';
    const skinHi = E.tint(skin, 0.32);
    const skinMid = skin;
    const skinWarm = E.mixHex(skin, '#C47B52', 0.45);
    const skinDk = o.skinDk || '#A3653E';
    const edgeInk = o.ink || 'rgba(84,46,24,0.28)';
    const creaseCol = 'rgba(116,62,34,0.24)';
    const pose = o.pose || 'open';
    const sleeveCol = o.sleeve === false ? null : (o.sleeve || P.forest);

    c.save();
    c.translate(x, y);
    if (o.rot) c.rotate(o.rot);
    if (o.flip) c.scale(-1, 1);

    /* Soft ambient drop shadow cast onto table/pan */
    E.softShadow(0.16 * s, 0.24 * s, 0.78 * s, 1.25 * s, 0.26);

    /* ---- Sculpted Anatomical Forearm & Wrist ---- */
    const armG = c.createLinearGradient(-0.27 * s, 0.2 * s, 0.27 * s, 0.2 * s);
    armG.addColorStop(0, skinHi);
    armG.addColorStop(0.28, skinMid);
    armG.addColorStop(0.72, skinWarm);
    armG.addColorStop(1, skinDk);

    c.beginPath();
    c.moveTo(-0.185 * s, -0.04 * s);
    c.bezierCurveTo(-0.17 * s, 0.14 * s, -0.225 * s, 0.44 * s, -0.265 * s, 0.85 * s);
    c.lineTo(-0.29 * s, 1.55 * s);
    c.lineTo(0.29 * s, 1.55 * s);
    c.lineTo(0.265 * s, 0.85 * s);
    c.bezierCurveTo(0.225 * s, 0.44 * s, 0.175 * s, 0.14 * s, 0.185 * s, -0.04 * s);
    c.closePath();
    c.fillStyle = armG;
    c.fill();
    c.lineWidth = Math.max(1.1, 0.012 * s);
    c.strokeStyle = edgeInk;
    c.stroke();

    /* Subtle wrist bone (ulnar) highlight & tendon shading */
    c.fillStyle = 'rgba(255,238,220,0.18)';
    c.beginPath();
    c.ellipse(-0.07 * s, 0.18 * s, 0.08 * s, 0.22 * s, 0.06, 0, TAU);
    c.fill();

    /* ---- Rolled Param Kisan Linen Sleeve Cuff ---- */
    if (sleeveCol) {
      const cuffY = 0.60 * s;
      const sleeveLen = (o.sleeveLen == null ? 4.8 : o.sleeveLen) * s;

      /* Cast shadow of cuff onto forearm skin (grounds sleeve in 3D) */
      const shG = c.createLinearGradient(0, cuffY - 0.12 * s, 0, cuffY + 0.04 * s);
      shG.addColorStop(0, 'rgba(58,28,12,0)');
      shG.addColorStop(1, 'rgba(58,28,12,0.34)');
      c.fillStyle = shG;
      c.beginPath();
      c.ellipse(0, cuffY - 0.01 * s, 0.28 * s, 0.09 * s, 0, 0, TAU);
      c.fill();

      /* Main tapered sleeve */
      const sg = c.createLinearGradient(-0.34 * s, cuffY, 0.34 * s, cuffY);
      sg.addColorStop(0, E.tint(sleeveCol, 0.24));
      sg.addColorStop(0.32, E.tint(sleeveCol, 0.06));
      sg.addColorStop(0.70, sleeveCol);
      sg.addColorStop(1, E.tint(sleeveCol, -0.36));

      c.beginPath();
      c.moveTo(-0.30 * s, cuffY + 0.04 * s);
      c.bezierCurveTo(-0.32 * s, cuffY + 0.45 * s, -0.35 * s, cuffY + 1.2 * s, -0.37 * s, cuffY + sleeveLen);
      c.lineTo(0.37 * s, cuffY + sleeveLen);
      c.bezierCurveTo(0.35 * s, cuffY + 1.2 * s, 0.32 * s, cuffY + 0.45 * s, 0.30 * s, cuffY + 0.04 * s);
      c.closePath();
      c.fillStyle = sg;
      c.fill();
      c.lineWidth = Math.max(1.2, 0.013 * s);
      c.strokeStyle = 'rgba(18,34,24,0.42)';
      c.stroke();

      /* Subtle woven fabric crease shadows */
      c.strokeStyle = 'rgba(16,32,22,0.22)';
      c.lineWidth = Math.max(1.1, 0.012 * s);
      c.beginPath();
      c.moveTo(-0.18 * s, cuffY + 0.28 * s);
      c.quadraticCurveTo(0.02 * s, cuffY + 0.38 * s, 0.24 * s, cuffY + 0.32 * s);
      c.moveTo(-0.22 * s, cuffY + 0.62 * s);
      c.quadraticCurveTo(0.04 * s, cuffY + 0.56 * s, 0.26 * s, cuffY + 0.68 * s);
      c.stroke();

      /* Soft rolled cuff band with subtle highlight and cream stitch */
      const cg = c.createLinearGradient(-0.33 * s, cuffY, 0.33 * s, cuffY);
      cg.addColorStop(0, E.tint(sleeveCol, 0.30));
      cg.addColorStop(0.45, E.tint(sleeveCol, 0.12));
      cg.addColorStop(1, E.tint(sleeveCol, -0.28));
      c.beginPath();
      c.roundRect(-0.325 * s, cuffY - 0.02 * s, 0.65 * s, 0.21 * s, 0.08 * s);
      c.fillStyle = cg;
      c.fill();
      c.strokeStyle = 'rgba(18,34,24,0.36)';
      c.lineWidth = Math.max(1.1, 0.012 * s);
      c.stroke();

      /* Delicate cream top-stitching */
      c.strokeStyle = 'rgba(241,236,226,0.32)';
      c.lineWidth = 1.3;
      c.setLineDash([4, 3]);
      c.beginPath();
      c.moveTo(-0.27 * s, cuffY + 0.13 * s);
      c.lineTo(0.27 * s, cuffY + 0.13 * s);
      c.stroke();
      c.setLineDash([]);
    }

    /* ---- Helper: Tapered, Gently Curved Anatomical Finger ---- */
    const drawCurvedFinger = (x0, y0, cx, cy, x1, y1, wBase, wTip, opts) => {
      opts = opts || {};
      const steps = 10;
      const left = [], right = [];
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const iu = 1 - u;
        const px = iu * iu * x0 + 2 * iu * u * cx + u * u * x1;
        const py = iu * iu * y0 + 2 * iu * u * cy + u * u * y1;
        const tx = 2 * iu * (cx - x0) + 2 * u * (x1 - cx);
        const ty = 2 * iu * (cy - y0) + 2 * u * (y1 - cy);
        const tl = Math.hypot(tx, ty) || 1;
        const nx = -ty / tl, ny = tx / tl;
        /* Subtle anatomical taper with soft knuckle bulge near u=0.45 */
        const bulge = Math.sin(u * Math.PI) * 0.04 * wBase;
        const hw = (E.lerp(wBase, wTip, Math.pow(u, 0.85)) + bulge) * 0.5;
        left.push([px + nx * hw, py + ny * hw]);
        right.push([px - nx * hw, py - ny * hw]);
      }

      const tipTx = x1 - cx, tipTy = y1 - cy;
      const tipAng = Math.atan2(tipTy, tipTx);
      const baseAng = Math.atan2(cy - y0, cx - x0);
      const nxMid = -Math.sin(tipAng), nyMid = Math.cos(tipAng);
      const midX = 0.25 * x0 + 0.5 * cx + 0.25 * x1;
      const midY = 0.25 * y0 + 0.5 * cy + 0.25 * y1;

      c.save();
      /* Subtle contact shadow under finger */
      if (opts.shadow !== false) {
        c.beginPath();
        c.moveTo(x0 + 0.02 * s, y0 + 0.03 * s);
        c.quadraticCurveTo(cx + 0.02 * s, cy + 0.03 * s, x1 + 0.02 * s, y1 + 0.03 * s);
        c.strokeStyle = 'rgba(54,26,10,0.18)';
        c.lineWidth = wBase * 1.05;
        c.lineCap = 'round';
        c.stroke();
      }

      /* Closed tapered silhouette with rounded fingertip */
      c.beginPath();
      c.moveTo(left[0][0], left[0][1]);
      for (let i = 1; i <= steps; i++) c.lineTo(left[i][0], left[i][1]);
      c.arc(x1, y1, wTip * 0.5, tipAng + Math.PI / 2, tipAng - Math.PI / 2, true);
      for (let i = steps; i >= 0; i--) c.lineTo(right[i][0], right[i][1]);
      c.arc(x0, y0, wBase * 0.5, baseAng - Math.PI / 2, baseAng + Math.PI / 2, true);
      c.closePath();

      /* Cylindrical cross-lighting gradient */
      const fg = c.createLinearGradient(
        midX - nxMid * wBase * 0.55, midY - nyMid * wBase * 0.55,
        midX + nxMid * wBase * 0.55, midY + nyMid * wBase * 0.55
      );
      fg.addColorStop(0, skinHi);
      fg.addColorStop(0.38, skinMid);
      fg.addColorStop(0.78, skinWarm);
      fg.addColorStop(1, skinDk);
      c.fillStyle = fg;
      c.fill();

      /* Soft edge definition along finger sides & tip (never harsh across base!) */
      c.beginPath();
      c.moveTo(left[1][0], left[1][1]);
      for (let i = 2; i <= steps; i++) c.lineTo(left[i][0], left[i][1]);
      c.arc(x1, y1, wTip * 0.5, tipAng + Math.PI / 2, tipAng - Math.PI / 2, true);
      for (let i = steps; i >= 1; i--) c.lineTo(right[i][0], right[i][1]);
      c.lineWidth = Math.max(1.0, 0.011 * s);
      c.strokeStyle = edgeInk;
      c.stroke();

      /* Subtle joint crease */
      if (opts.crease !== false) {
        const jx = 0.25 * x0 + 0.5 * cx + 0.25 * x1;
        const jy = 0.25 * y0 + 0.5 * cy + 0.25 * y1;
        const cw = E.lerp(wBase, wTip, 0.5) * 0.28;
        c.strokeStyle = creaseCol;
        c.lineWidth = Math.max(0.9, 0.010 * s);
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(jx - nxMid * cw, jy - nyMid * cw);
        c.lineTo(jx + nxMid * cw, jy + nyMid * cw);
        c.stroke();
      }

      /* Delicate, softly shaded natural fingernail */
      if (opts.nail) {
        c.save();
        c.translate(x1 - Math.cos(tipAng) * wTip * 0.10, y1 - Math.sin(tipAng) * wTip * 0.10);
        c.rotate(tipAng);
        const ng = c.createLinearGradient(-wTip * 0.3, 0, wTip * 0.3, 0);
        ng.addColorStop(0, 'rgba(246,214,196,0.42)');
        ng.addColorStop(0.65, 'rgba(254,238,226,0.58)');
        ng.addColorStop(1, 'rgba(255,248,242,0.72)');
        c.fillStyle = ng;
        c.beginPath();
        c.ellipse(0, 0, wTip * 0.30, wTip * 0.27, 0, 0, TAU);
        c.fill();
        c.restore();
      }
      c.restore();
    };

    /* ---- Sculpted Back-of-Hand / Dorsum + Seamless Thumb Base ---- */
    const drawPalmDorsum = () => {
      const pg = c.createLinearGradient(-0.30 * s, -0.48 * s, 0.28 * s, 0.08 * s);
      pg.addColorStop(0, skinHi);
      pg.addColorStop(0.36, skinMid);
      pg.addColorStop(0.76, skinWarm);
      pg.addColorStop(1, skinDk);

      c.beginPath();
      c.moveTo(-0.185 * s, 0.02 * s);
      /* Radial (thumb) side sweeps smoothly out */
      c.bezierCurveTo(-0.27 * s, -0.08 * s, -0.31 * s, -0.26 * s, -0.265 * s, -0.45 * s);
      /* Knuckle arch across MCP joints */
      c.bezierCurveTo(-0.16 * s, -0.53 * s, 0.08 * s, -0.53 * s, 0.245 * s, -0.42 * s);
      /* Ulnar (pinky) side curves softly back to wrist */
      c.bezierCurveTo(0.285 * s, -0.28 * s, 0.26 * s, -0.09 * s, 0.185 * s, 0.02 * s);
      c.closePath();
      c.fillStyle = pg;
      c.fill();

      /* Soft directional highlight on back of hand */
      const hg = c.createRadialGradient(-0.08 * s, -0.26 * s, 0.02 * s, -0.04 * s, -0.22 * s, 0.28 * s);
      hg.addColorStop(0, 'rgba(255,242,226,0.26)');
      hg.addColorStop(1, 'rgba(255,242,226,0)');
      c.fillStyle = hg;
      c.fill();

      /* Subtle side contour stroke (leaves knuckle transition seamless!) */
      c.beginPath();
      c.moveTo(-0.185 * s, 0.02 * s);
      c.bezierCurveTo(-0.27 * s, -0.08 * s, -0.31 * s, -0.26 * s, -0.265 * s, -0.45 * s);
      c.moveTo(0.245 * s, -0.42 * s);
      c.bezierCurveTo(0.285 * s, -0.28 * s, 0.26 * s, -0.09 * s, 0.185 * s, 0.02 * s);
      c.lineWidth = Math.max(1.1, 0.012 * s);
      c.strokeStyle = edgeInk;
      c.stroke();

      /* Soft metacarpal / knuckle ridge shading */
      for (let i = 0; i < 4; i++) {
        const kx = (-0.185 + i * 0.125) * s;
        const ky = (-0.43 - (i === 1 || i === 2 ? 0.028 : 0)) * s;
        const kg = c.createRadialGradient(kx - 0.01 * s, ky - 0.01 * s, 0.005 * s, kx, ky, 0.055 * s);
        kg.addColorStop(0, 'rgba(255,242,226,0.28)');
        kg.addColorStop(1, 'rgba(255,242,226,0)');
        c.fillStyle = kg;
        c.beginPath();
        c.arc(kx, ky, 0.055 * s, 0, TAU);
        c.fill();
      }
    };

    /* ---- Pose-Aware Finger & Thumb Arrangement ---- */
    if (pose === 'grip') {
      /* Curled fingers gripping handle snugly, drawn behind dorsal knuckle ridge */
      const fGrip = [
        [-0.19, -0.43, -0.20, -0.56, -0.19, -0.66, 0.135, 0.118],
        [-0.065, -0.46, -0.07, -0.60, -0.065, -0.71, 0.140, 0.122],
        [0.065, -0.45, 0.07, -0.58, 0.065, -0.69, 0.136, 0.118],
        [0.185, -0.40, 0.19, -0.52, 0.185, -0.62, 0.122, 0.105],
      ];
      for (const [x0, y0, cx, cy, x1, y1, wb, wt] of fGrip) {
        drawCurvedFinger(x0 * s, y0 * s, cx * s, cy * s, x1 * s, y1 * s, wb * s, wt * s, { nail: false });
      }
      drawPalmDorsum();
      /* Thumb wrapping naturally along radial side of handle */
      drawCurvedFinger(-0.23 * s, -0.18 * s, -0.33 * s, -0.38 * s, -0.25 * s, -0.59 * s, 0.152 * s, 0.120 * s, {
        nail: true, shadow: false,
      });
    } else if (pose === 'cup') {
      /* Fingers curving snugly around the metallic rim of the katori */
      drawCurvedFinger(-0.18 * s, -0.42 * s, -0.25 * s, -0.56 * s, -0.22 * s, -0.68 * s, 0.128 * s, 0.098 * s, { nail: true });
      drawCurvedFinger(-0.06 * s, -0.45 * s, -0.07 * s, -0.59 * s, -0.05 * s, -0.70 * s, 0.132 * s, 0.102 * s, { nail: true });
      drawCurvedFinger(0.06 * s, -0.44 * s, 0.09 * s, -0.58 * s, 0.08 * s, -0.68 * s, 0.128 * s, 0.098 * s, { nail: true });
      drawCurvedFinger(0.17 * s, -0.39 * s, 0.24 * s, -0.51 * s, 0.22 * s, -0.61 * s, 0.116 * s, 0.090 * s, { nail: false });
      drawPalmDorsum();
      /* Thumb bracing cleanly along the lower-side rim, blended seamlessly into palm */
      drawCurvedFinger(-0.22 * s, -0.15 * s, -0.34 * s, -0.32 * s, -0.31 * s, -0.52 * s, 0.144 * s, 0.112 * s, {
        nail: true, shadow: false,
      });
      /* Soft thenar web blend so thumb emerges organically from palm */
      const tw = c.createRadialGradient(-0.21 * s, -0.17 * s, 0.01 * s, -0.21 * s, -0.17 * s, 0.11 * s);
      tw.addColorStop(0, skinMid);
      tw.addColorStop(0.65, E.rgba(skinMid, 0.65));
      tw.addColorStop(1, E.rgba(skinMid, 0));
      c.fillStyle = tw;
      c.beginPath();
      c.arc(-0.21 * s, -0.17 * s, 0.11 * s, 0, TAU);
      c.fill();
    } else if (pose === 'pinch') {
      /* Graceful culinary pinch: index & thumb curving inward toward each other; ring/pinky curled back */
      const open = o.open || 0;
      drawCurvedFinger(0.18 * s, -0.38 * s, 0.23 * s, -0.49 * s, 0.19 * s, -0.57 * s, 0.118 * s, 0.096 * s, { nail: false });
      drawCurvedFinger(0.07 * s, -0.43 * s, 0.11 * s, -0.56 * s, 0.08 * s, -0.66 * s, 0.130 * s, 0.104 * s, { nail: false });
      drawCurvedFinger(-0.05 * s, -0.45 * s, -0.04 * s, -0.63 * s, (-0.06 + open * 0.05) * s, -0.79 * s, 0.136 * s, 0.106 * s, { nail: true });
      drawCurvedFinger(-0.18 * s, -0.42 * s, -0.20 * s, -0.62 * s, (-0.15 - open * 0.07) * s, -0.82 * s, 0.132 * s, 0.102 * s, { nail: true });
      drawPalmDorsum();
      /* Opposing thumb curving inward to pinch */
      drawCurvedFinger(-0.23 * s, -0.18 * s, -0.33 * s, -0.44 * s, (-0.20 + open * 0.06) * s, -0.74 * s, 0.146 * s, 0.112 * s, {
        nail: true, shadow: false,
      });
    } else if (pose === 'squeeze') {
      /* Fingers arching tightly around the lemon dome */
      const sq = o.squeeze || 0;
      const pull = sq * 0.10;
      drawCurvedFinger(-0.20 * s, -0.42 * s, (-0.31 + pull * 0.5) * s, -0.60 * s, (-0.26 + pull) * s, (-0.79 + pull) * s, 0.134 * s, 0.104 * s, { nail: true });
      drawCurvedFinger(-0.065 * s, -0.46 * s, -0.08 * s, -0.65 * s, (-0.06 + pull * 0.3) * s, (-0.84 + pull) * s, 0.140 * s, 0.108 * s, { nail: true });
      drawCurvedFinger(0.07 * s, -0.45 * s, 0.10 * s, -0.63 * s, (0.09 - pull * 0.3) * s, (-0.81 + pull) * s, 0.136 * s, 0.106 * s, { nail: true });
      drawCurvedFinger(0.19 * s, -0.39 * s, (0.29 - pull * 0.5) * s, -0.55 * s, (0.25 - pull) * s, (-0.70 + pull) * s, 0.122 * s, 0.096 * s, { nail: true });
      drawPalmDorsum();
      drawCurvedFinger(-0.24 * s, -0.18 * s, -0.36 * s, -0.40 * s, (-0.30 + sq * 0.09) * s, (-0.64 + sq * 0.04) * s, 0.150 * s, 0.116 * s, {
        nail: true, shadow: false,
      });
    } else {
      /* Relaxed natural open hand */
      drawCurvedFinger(-0.20 * s, -0.43 * s, -0.23 * s, -0.64 * s, -0.24 * s, -0.84 * s, 0.132 * s, 0.100 * s, { nail: true });
      drawCurvedFinger(-0.065 * s, -0.46 * s, -0.07 * s, -0.70 * s, -0.07 * s, -0.92 * s, 0.138 * s, 0.104 * s, { nail: true });
      drawCurvedFinger(0.07 * s, -0.45 * s, 0.08 * s, -0.68 * s, 0.09 * s, -0.88 * s, 0.134 * s, 0.102 * s, { nail: true });
      drawCurvedFinger(0.195 * s, -0.40 * s, 0.23 * s, -0.59 * s, 0.25 * s, -0.76 * s, 0.120 * s, 0.092 * s, { nail: true });
      drawPalmDorsum();
      drawCurvedFinger(-0.24 * s, -0.18 * s, -0.37 * s, -0.38 * s, -0.38 * s, -0.60 * s, 0.148 * s, 0.114 * s, {
        nail: true, shadow: false,
      });
    }

    c.restore();
  };

  /** handSpoon — hand gripping a brushed-steel spoon, blade stirring inside the pan. */
  E.handSpoon = function (x, y, ang, s, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onHandSpoon(x, y, ang, s, o); return; }
    o = o || {};
    const reach = o.reach == null ? 2.15 : o.reach;
    const bx = x + Math.cos(ang) * reach * s;
    const by = y + Math.sin(ang) * reach * s;
    E.spoonTop(bx, by, ang + Math.PI, reach * s - 0.35 * s, s, o);
    E.handTop(x, y, s, { rot: ang + Math.PI / 2, skin: o.skin, pose: 'grip', sleeve: o.sleeve, sleeveLen: o.sleeveLen });
  };

  /** handSpatula — hand gripping a warm wooden cooking spatula deep in the pan. */
  E.handSpatula = function (x, y, ang, s, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onHandSpatula(x, y, ang, s, o); return; }
    o = o || {};
    const reach = o.reach == null ? 2.25 : o.reach;
    const bx = x + Math.cos(ang) * reach * s;
    const by = y + Math.sin(ang) * reach * s;
    E.woodSpatula(bx, by, ang + Math.PI, reach * s - 0.30 * s, s, o);
    E.handTop(x, y, s, { rot: ang + Math.PI / 2, skin: o.skin, pose: 'grip', sleeve: o.sleeve, sleeveLen: o.sleeveLen });
  };

  /** handWhisk — hand gripping a steel wire balloon whisk (3D-aware via E.K3D.onHandWhisk). */
  E.handWhisk = function (wx, wy, ang, s, o) {
    o = o || {};
    const reach = o.reach == null ? 2.6 : o.reach;
    const spin = o.spin || 0;
    if (E.K3D && E.K3D.active) {
      E.K3D.onHandWhisk(wx, wy, ang, s, { reach, spin });
      return;
    }
    const c = E.ctx;
    const len = reach * s;
    const tipX = wx + Math.cos(ang) * len;
    const tipY = wy + Math.sin(ang) * len;

    c.save();
    c.translate(tipX, tipY);
    c.rotate(ang + Math.PI);
    E.softShadow(0.08 * s, 0.14 * s, 0.55 * s, 0.38 * s, 0.22);

    for (let i = 0; i < 4; i++) {
      const spread = (i - 1.5) * 0.14 + Math.sin(spin * 2 + i) * 0.03;
      c.save();
      c.scale(1, 0.65 + Math.abs(spread));
      c.strokeStyle = i % 2 === 0 ? '#D4DCE0' : '#9AA4AA';
      c.lineWidth = 2.4;
      c.beginPath();
      c.ellipse(0.08 * s, spread * 0.22 * s, 0.42 * s, 0.20 * s, spread * 0.4, 0, TAU);
      c.stroke();
      c.restore();
    }

    const hg = c.createLinearGradient(0, -0.09 * s, 0, 0.09 * s);
    hg.addColorStop(0, '#F0F4F6');
    hg.addColorStop(0.5, '#BDC7CB');
    hg.addColorStop(1, '#757E84');
    c.fillStyle = hg;
    c.beginPath();
    c.roundRect(0.42 * s, -0.085 * s, Math.max(0.4 * s, len - 0.68 * s), 0.17 * s, 0.08 * s);
    c.fill();
    c.strokeStyle = 'rgba(34,38,42,0.72)';
    c.lineWidth = 2;
    c.stroke();
    c.restore();

    E.handTop(wx, wy, s, { rot: ang + Math.PI / 2, skin: o.skin, pose: 'grip', sleeve: o.sleeve });
  };

  /** handBowl — hand cupping a stainless steel katori tipped toward the pan. */
  E.handBowl = function (x, y, ang, s, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onHandBowl(x, y, ang, s, o); return; }
    o = o || {};
    const reach = o.reach == null ? 1.05 : o.reach;
    const tip = o.tip || 0; // 0..1 forward tilt compression
    const bx = x + Math.cos(ang) * reach * s;
    const by = y + Math.sin(ang) * reach * s;
    const r = (o.r == null ? 0.64 : o.r) * s;

    const c = E.ctx;
    c.save();
    c.translate(bx, by);
    c.rotate(ang);
    /* Perspective foreshortening when tipped forward to pour! */
    c.scale(1 - tip * 0.20, 1);
    c.rotate(-ang);
    E.bowlTop(0, 0, r, {
      fill: o.bowlFill, contents: o.contents, texture: o.texture, seed: o.seed || 760,
    });
    c.restore();

    E.handTop(x, y, s, { rot: ang + Math.PI / 2, skin: o.skin, pose: 'cup', sleeve: o.sleeve, sleeveLen: o.sleeveLen });
  };

  /** handKettle — hand gripping the rear handle of a steel pouring kettle. */
  E.handKettle = function (x, y, ang, s, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onHandKettle(x, y, ang, s, o); return; }
    o = o || {};
    const reach = o.reach == null ? 1.18 : o.reach;
    const kx = x + Math.cos(ang) * reach * s;
    const ky = y + Math.sin(ang) * reach * s;
    E.kettleTop(kx, ky, ang, s * (o.kettleScale || 1.05), o);
    E.handTop(x, y, s, { rot: ang + Math.PI / 2, skin: o.skin, pose: 'grip', sleeve: o.sleeve });
  };

  /** handPinch — thumb and fingers pinching & sprinkling herbs/spices/seeds. */
  E.handPinch = function (x, y, ang, s, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onHandPinch(x, y, ang, s, o); return; }
    o = o || {};
    const px = x + Math.cos(ang) * 0.92 * s;
    const py = y + Math.sin(ang) * 0.92 * s;
    if (o.contents) {
      E.circle(px, py, 0.14 * s, {
        fill: o.contents, ink: null, seed: 770, amp: 0.6,
      });
    }
    E.handTop(x, y, s, {
      rot: ang + Math.PI / 2, skin: o.skin, pose: 'pinch', open: o.open || 0, sleeve: o.sleeve,
    });
  };

  /**
   * handLemon — hand actively squeezing a juicy lemon half over the pan!
   * `o.squeeze` (0..1) physically compresses the lemon & curls the fingers.
   */
  E.handLemon = function (x, y, ang, s, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onHandLemon(x, y, ang, s, o); return; }
    o = o || {};
    const sq = E.clamp(o.squeeze || 0, 0, 1);
    const lx = x + Math.cos(ang) * (1.06 - sq * 0.08) * s;
    const ly = y + Math.sin(ang) * (1.06 - sq * 0.08) * s;
    const c = E.ctx;

    c.save();
    c.translate(lx, ly);
    c.rotate(ang + Math.PI / 2);
    /* Squash slightly along squeeze axis */
    c.scale(1 - sq * 0.16, 1 + sq * 0.08);

    const LR = 0.56 * s;
    E.softShadow(LR * 0.12, LR * 0.22, LR * 1.05, LR * 0.92, 0.34);

    /* Yellow lemon dome (squeezed cut-face down / slightly tilted so rind gleams!) */
    const rg = c.createRadialGradient(-LR * 0.30, -LR * 0.34, LR * 0.08, 0, 0, LR);
    rg.addColorStop(0, '#FFF199');
    rg.addColorStop(0.55, '#EAC52E');
    rg.addColorStop(1, '#BE8F14');
    c.beginPath();
    c.arc(0, 0, LR, 0, TAU);
    c.fillStyle = rg;
    c.fill();
    c.lineWidth = 2.0;
    c.strokeStyle = 'rgba(116,84,12,0.58)';
    c.stroke();

    /* Subtle dimpled citrus peel pores */
    for (let i = 0; i < 24; i++) {
      const a = E.hash(790 + i * 2.1) * TAU;
      const d = Math.sqrt(E.hash(820 + i)) * LR * 0.78;
      c.fillStyle = 'rgba(164,122,12,0.22)';
      c.beginPath();
      c.arc(Math.cos(a) * d, Math.sin(a) * d, LR * 0.032, 0, TAU);
      c.fill();
    }

    /* Lemon tip nub + glossy specular highlight */
    c.fillStyle = '#DFB624';
    c.beginPath();
    c.arc(0, 0, LR * 0.14, 0, TAU);
    c.fill();
    c.fillStyle = 'rgba(255,255,235,0.52)';
    c.beginPath();
    c.ellipse(-LR * 0.28, -LR * 0.32, LR * 0.28, LR * 0.14, -0.6, 0, TAU);
    c.fill();
    c.restore();

    /* Fingers gripping & compressing the lemon */
    E.handTop(x, y, s, {
      rot: ang + Math.PI / 2, skin: o.skin, pose: 'squeeze', squeeze: sq, sleeve: o.sleeve,
    });
  };

  /* ================================================================ effects */

  /**
   * steamTop — lush, soft radial-gradient steam wisps rising and curling
   * toward the camera (zero hard-edged circles!).
   */
  E.steamTop = function (x, y, r, t, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onSteamTop(x, y, r, t, o); return; }
    o = o || {};
    const c = E.ctx;
    const n = o.n || 10;
    const seed = o.seed == null ? 850 : o.seed;
    const speed = o.speed || 0.38;
    const maxAlpha = o.alpha == null ? 0.32 : o.alpha;
    if (maxAlpha <= 0.005) return;

    c.save();
    for (let i = 0; i < n; i++) {
      const ph = E.frac(t * (speed * (0.85 + E.hash(seed + i) * 0.35)) + i / n);
      const a = E.hash(seed + i * 2.7) * TAU;
      const d = Math.sqrt(E.hash(seed + 40 + i * 1.3)) * r * 0.62;
      const sx = x + Math.cos(a) * d + Math.sin(ph * 4.5 + i * 1.7) * r * 0.14;
      const sy = y + Math.sin(a) * d - ph * r * 0.36;
      const rr = r * (0.14 + ph * 0.34);
      /* Fade in smoothly then dissolve out */
      const env = Math.sin(ph * Math.PI);
      const al = env * maxAlpha;

      const sg = c.createRadialGradient(sx, sy, rr * 0.05, sx, sy, rr);
      sg.addColorStop(0, `rgba(255,253,248,${al})`);
      sg.addColorStop(0.50, `rgba(252,250,244,${al * 0.48})`);
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = sg;
      c.beginPath();
      c.arc(sx, sy, rr, 0, TAU);
      c.fill();
    }
    c.restore();
  };

  /**
   * sizzle — vibrant hot-oil tempering sizzle! Tiny fizzy white-gold oil bubbles
   * + expanding shimmer rings + energetic popping mustard seeds.
   */
  E.sizzle = function (x, y, r, t, o) {
    o = o || {};
    const c = E.ctx;
    const n = o.n || 18;
    const seed = o.seed == null ? 865 : o.seed;
    const intensity = o.intensity == null ? 1 : o.intensity;
    if (intensity <= 0.02) return;
    if (E.K3D && E.K3D.active) {
      E.K3D.hintFoodSurface({ simmer: 0.70 * intensity, wetness: 0.74, meniscus: 0.65 });
    }

    c.save();
    for (let i = 0; i < n; i++) {
      const ph = E.frac(t * (1.8 + E.hash(seed + i) * 1.4) + i / n);
      const a = E.hash(seed + i * 3.7) * TAU;
      const d = Math.sqrt(E.hash(seed + 40 + i * 1.9)) * r * 0.82;
      const sx = x + Math.cos(a) * d;
      const sy = y + Math.sin(a) * d;

      /* Shimmering fizz ring in hot ghee */
      const rr = (3.5 + ph * 11) * (0.7 + E.hash(seed + 80 + i) * 0.6);
      c.strokeStyle = `rgba(255,244,196,${(1 - ph) * 0.56 * intensity})`;
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(sx, sy, rr, 0, TAU);
      c.stroke();

      /* Tiny sparkling oil micro-pearl */
      if (ph < 0.55) {
        c.fillStyle = `rgba(255,252,232,${(1 - ph / 0.55) * 0.72 * intensity})`;
        c.beginPath();
        c.arc(sx + Math.cos(a) * 4, sy + Math.sin(a) * 4, 2.2, 0, TAU);
        c.fill();
      }
    }
    c.restore();
  };

  /**
   * splutter — mustard seeds & oil droplets popping lively in hot ghee, with
   * bright pop rings and cast shadow showing real hop height!
   */
  E.splutter = function (x, y, r, t, o) {
    o = o || {};
    const c = E.ctx;
    const n = o.n || 9;
    const seed = o.seed == null ? 870 : o.seed;
    const speed = o.speed || 1.9;
    const sz = o.size || 4.2;

    c.save();
    for (let i = 0; i < n; i++) {
      const ph = E.frac(t * speed + i / n);
      const cycle = Math.floor(t * speed + i / n);
      const a = E.hash(seed + i * 4.1 + cycle * 1.7) * TAU;
      const d = Math.sqrt(E.hash(seed + 30 + i * 2.3 + cycle * 2.9)) * r * 0.75;
      const hop = Math.sin(ph * Math.PI) * r * 0.18;
      const driftX = (E.hash(seed + 90 + i + cycle) - 0.5) * 26 * ph;
      const bx = x + Math.cos(a) * d + driftX;
      const by = y + Math.sin(a) * d;

      /* Expanding hot-oil pop ring on surface */
      if (ph < 0.5) {
        const rk = ph / 0.5;
        c.strokeStyle = `rgba(255,242,188,${(1 - rk) * 0.58})`;
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(x + Math.cos(a) * d, by, 4 + rk * 16, 0, TAU);
        c.stroke();
      }

      /* Shadow on pan below hopping seed */
      c.fillStyle = `rgba(28,16,6,${0.22 * (1 - ph * 0.5)})`;
      c.beginPath();
      c.ellipse(bx + 2, by + 3, sz * 0.9, sz * 0.45, 0, 0, TAU);
      c.fill();

      /* Hopping seed */
      E.sphere3d(bx, by - hop, sz * (1 + hop / (r * 0.6)), {
        fill: o.fill || '#5A3818', gloss: true,
      });
    }
    c.restore();
  };

  /**
   * pourStream — organic, tapered translucent liquid pour ribbon (wider at the
   * pouring lip, smoothly narrowing as gravity accelerates it into the pan,
   * with shimmering specular streaks and soft concentric ripples — never a rigid pipe).
   */
  E.pourStream = function (x0, y0, x1, y1, k, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onPourStream(x0, y0, x1, y1, k, o); return; }
    o = o || {};
    if (k <= 0.01) return;
    const c = E.ctx;
    const t = o.t == null ? E.T : o.t;
    const w = o.w || 12;
    const col = o.col || P.ghee;
    const taper = o.taper == null ? 1 : E.clamp(o.taper, 0, 1);
    if (taper <= 0.02) return;

    const steps = 18;
    const pts = [];
    const droopAmp = o.droop == null ? 8 : o.droop;
    for (let i = 0; i <= steps; i++) {
      const f = (i / steps) * k;
      const sway = Math.sin(f * 11 - t * 15) * (o.wave || 2.0) * f;
      const droop = Math.sin(f * Math.PI) * droopAmp;
      pts.push([
        E.lerp(x0, x1, f) + sway,
        E.lerp(y0, y1, f) + droop,
        f,
      ]);
    }

    /* Build tapered liquid ribbon polygon: wide meniscus at lip, graceful
       narrowing down the fall, gentle organic fluid ripple along edges */
    const left = [], right = [];
    for (let i = 0; i <= steps; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(steps, i + 1)];
      const tx = next[0] - prev[0];
      const ty = next[1] - prev[1];
      const tl = Math.hypot(tx, ty) || 1;
      const nx = -ty / tl, ny = tx / tl;
      const u = i / steps;
      const ripple = 1 + 0.09 * Math.sin(u * 15 - t * 20);
      /* Wide at lip (0.85*w), narrows to slender stream (0.34*w), soft flare right at puddle */
      const flare = (k > 0.75 && u > 0.85) ? (u - 0.85) * 2.2 * (k - 0.75) : 0;
      const halfW = w * (0.76 * (1 - 0.56 * Math.pow(u, 0.72)) + flare) * taper * ripple * 0.55;
      left.push([p[0] + nx * halfW, p[1] + ny * halfW]);
      right.push([p[0] - nx * halfW, p[1] - ny * halfW]);
    }

    c.save();

    /* Soft, translucent cast shadow on pan surface */
    c.beginPath();
    c.moveTo(left[0][0] + 4, left[0][1] + 9);
    for (let i = 1; i <= steps; i++) c.lineTo(left[i][0] + 4, left[i][1] + 9);
    for (let i = steps; i >= 0; i--) c.lineTo(right[i][0] + 4, right[i][1] + 9);
    c.closePath();
    c.fillStyle = 'rgba(28,16,6,0.14)';
    c.fill();

    /* Main translucent tapered liquid body (no dark cartoon outline!) */
    c.beginPath();
    c.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i <= steps; i++) c.lineTo(left[i][0], left[i][1]);
    for (let i = steps; i >= 0; i--) c.lineTo(right[i][0], right[i][1]);
    c.closePath();

    const bodyG = c.createLinearGradient(x0, y0, x1, y1);
    bodyG.addColorStop(0, E.tint(col, 0.14, 0.90));
    bodyG.addColorStop(0.50, E.rgba(col, 0.82));
    bodyG.addColorStop(1, E.tint(col, 0.22, 0.76));
    c.fillStyle = bodyG;
    c.fill();

    /* Luminous translucent core along centerline */
    c.lineCap = 'round';
    c.lineJoin = 'round';
    E._trace(c, pts.map((p) => [p[0], p[1] - 0.5]), false, true);
    c.strokeStyle = E.tint(col, 0.45, 0.55);
    c.lineWidth = Math.max(1.2, w * 0.24 * taper);
    c.stroke();

    /* Animated shimmering specular streaks flowing down the liquid */
    for (let i = 0; i < 3; i++) {
      const ph = E.frac(t * 2.8 + i * 0.33);
      const u0 = ph * 0.78;
      const u1 = Math.min(1, u0 + 0.18);
      if (u0 >= k) continue;
      const i0 = Math.min(steps, Math.floor((u0 / k) * steps));
      const i1 = Math.min(steps, Math.ceil((Math.min(u1, k) / k) * steps));
      if (i1 <= i0) continue;
      c.beginPath();
      for (let j = i0; j <= i1; j++) {
        const px = pts[j][0] - 0.8;
        const py = pts[j][1] - w * 0.10 * (1 - j / steps * 0.5);
        if (j === i0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.strokeStyle = `rgba(255,254,242,${0.72 * Math.sin(ph * Math.PI) * taper})`;
      c.lineWidth = Math.max(1.2, w * 0.14 * taper);
      c.stroke();
    }

    /* Soft glossy landing collar & concentric splash ripples where liquid hits pan */
    const head = pts[pts.length - 1];
    if (k > 0.68) {
      const hitA = E.seg(k, 0.68, 0.92) * taper;
      const poolG = c.createRadialGradient(head[0], head[1], 1, head[0], head[1], w * 1.15);
      poolG.addColorStop(0, E.tint(col, 0.40, 0.65 * hitA));
      poolG.addColorStop(0.55, E.rgba(col, 0.32 * hitA));
      poolG.addColorStop(1, E.rgba(col, 0));
      c.fillStyle = poolG;
      c.beginPath();
      c.arc(head[0], head[1], w * 1.15, 0, TAU);
      c.fill();

      for (let rIdx = 0; rIdx < 2; rIdx++) {
        const rp = E.frac(t * 2.3 + rIdx * 0.5);
        const rad = w * (0.55 + rp * 2.4);
        c.strokeStyle = E.tint(col, 0.42, (1 - rp) * 0.58 * hitA);
        c.lineWidth = 2.0 * (1 - rp * 0.5);
        c.beginPath();
        c.arc(head[0], head[1], rad, 0, TAU);
        c.stroke();
      }
      /* Tiny glossy micro-droplets */
      for (let i = 0; i < 4; i++) {
        const sp = E.frac(t * 3.0 + i * 0.27);
        const ang = i * 1.65 + Math.floor(t * 3.0) * 0.9;
        const dist = w * (0.65 + sp * 1.7);
        c.fillStyle = E.tint(col, 0.22, (1 - sp) * 0.82 * hitA);
        c.beginPath();
        c.arc(
          head[0] + Math.cos(ang) * dist,
          head[1] + Math.sin(ang) * dist - Math.sin(sp * Math.PI) * 8,
          w * 0.18 * (1 - sp * 0.45), 0, TAU
        );
        c.fill();
      }
    }
    c.restore();
  };

  /**
   * lemonSpritz — sparkling citrus juice droplets & fine spray bursting from
   * the squeezed lemon into the pan!
   */
  E.lemonSpritz = function (x0, y0, x1, y1, t, k, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onLemonSpritz(x0, y0, x1, y1, t, k, o); return; }
    o = o || {};
    if (k <= 0.02) return;
    const c = E.ctx;
    const n = o.n || 16;
    c.save();
    for (let i = 0; i < n; i++) {
      const ph = E.frac(t * 2.8 + i / n);
      const spread = (E.hash(920 + i) - 0.5) * 90;
      const spreadY = (E.hash(960 + i) - 0.5) * 75;
      const f = E.easeOut(ph);
      const px = E.lerp(x0, x1 + spread, f);
      const py = E.lerp(y0, y1 + spreadY, f) - Math.sin(ph * Math.PI) * 28;
      const al = Math.sin(ph * Math.PI) * 0.88 * k;
      const rr = (2.4 + E.hash(990 + i) * 3.0) * (1 - ph * 0.35);

      c.fillStyle = `rgba(255,244,148,${al})`;
      c.beginPath();
      c.ellipse(px, py, rr * 1.45, rr * 0.82, Math.atan2(y1 - y0 + spreadY, x1 - x0 + spread), 0, TAU);
      c.fill();
      c.fillStyle = `rgba(255,255,242,${al * 0.85})`;
      c.beginPath();
      c.arc(px - rr * 0.3, py - rr * 0.2, rr * 0.35, 0, TAU);
      c.fill();
    }
    c.restore();
  };

  /**
   * spiceRain — animated falling particle cascade from a hand/bowl at (x0, y0)
   * into the pan at (x1, y1). Works for mustard, rava, turmeric, poha, onion,
   * and fluttering coriander!
   */
  E.spiceRain = function (x0, y0, x1, y1, t, k, o) {
    if (E.K3D && E.K3D.active) { E.K3D.onSpiceRain(x0, y0, x1, y1, t, k, o); return; }
    o = o || {};
    if (k <= 0.02) return;
    const c = E.ctx;
    const kind = o.kind || 'rava';
    const n = o.n || 28;
    const seed = o.seed || 1500;
    const speed = o.speed || 2.2;

    c.save();
    for (let i = 0; i < n; i++) {
      const ph = E.frac(t * speed + i / n);
      const f = Math.pow(ph, 1.35);
      const sx = (E.hash(seed + i * 2.1) - 0.5) * (o.spread || 85) * f;
      const sy = (E.hash(seed + 40 + i * 1.7) - 0.5) * (o.spread || 85) * f;
      const px = E.lerp(x0, x1 + sx, f);
      const py = E.lerp(y0, y1 + sy, f) - Math.sin(ph * Math.PI) * (o.arc || 18);
      const al = Math.sin(ph * Math.PI) * k;
      if (al <= 0.04) continue;

      c.save();
      c.globalAlpha = E.clamp(al * 1.25, 0, 1);
      if (kind === 'turmeric') {
        c.fillStyle = i % 2 ? '#F6C230' : '#DE9316';
        c.beginPath();
        c.arc(px, py, 2.5 + E.hash(seed + 80 + i) * 2.5, 0, TAU);
        c.fill();
      } else if (kind === 'coriander') {
        c.translate(px, py);
        c.rotate(ph * 5 + i);
        c.fillStyle = i % 2 ? '#6DB344' : '#4A892B';
        c.beginPath();
        c.ellipse(0, 0, 8, 5, 0, 0, TAU);
        c.fill();
      } else if (kind === 'poha') {
        flake(px, py, 16 + E.hash(seed + 90 + i) * 8, ph * 4 + i, seed + i * 11, { turmeric: 0 });
      } else if (kind === 'onion') {
        c.translate(px, py);
        c.rotate(ph * 4 + i);
        slice(13 + E.hash(seed + 90 + i) * 6, { cook: 0 });
      } else if (kind === 'mustard') {
        E.sphere3d(px, py, 3.6 + E.hash(seed + 80 + i) * 1.6, { fill: '#4A3018', gloss: true });
      } else if (kind === 'urad') {
        c.translate(px, py);
        c.rotate(ph * 5 + i);
        const sz = 3.2 + E.hash(seed + 80 + i) * 1.5;
        c.fillStyle = i % 2 ? '#F4E5B8' : '#E5CE94';
        c.beginPath();
        c.ellipse(0, 0, sz * 1.15, sz * 0.82, 0, 0, TAU);
        c.fill();
      } else if (kind === 'cashew') {
        drawCashew(px, py, 24 + E.hash(seed + 90 + i) * 8, ph * 4.5 + i * 1.3, 0.05);
      } else if (kind === 'curryLeaf') {
        c.translate(px, py);
        c.rotate(ph * 4.5 + i * 1.7);
        const ls = 14 + E.hash(seed + 90 + i) * 6;
        c.fillStyle = i % 2 ? '#3F862C' : '#2E6A1E';
        c.beginPath();
        c.moveTo(-ls * 0.65, 0);
        c.quadraticCurveTo(0, -ls * 0.48, ls * 0.72, 0);
        c.quadraticCurveTo(0, ls * 0.48, -ls * 0.65, 0);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(182,226,132,0.55)';
        c.lineWidth = 1.1;
        c.beginPath();
        c.moveTo(-ls * 0.5, 0);
        c.lineTo(ls * 0.55, 0);
        c.stroke();
      } else if (kind === 'curd') {
        const sz = 7 + E.hash(seed + 80 + i) * 6;
        c.fillStyle = i % 2 ? '#FFFFFF' : '#F4EFE2';
        c.beginPath();
        c.ellipse(px, py, sz * 1.15, sz * 0.85, ph * 3 + i, 0, TAU);
        c.fill();
      } else if (kind === 'mishri') {
        const sz = 4.2 + E.hash(seed + 80 + i) * 3.0;
        c.translate(px, py);
        c.rotate(ph * 5 + i);
        c.fillStyle = i % 2 ? 'rgba(255,255,255,0.92)' : 'rgba(235,228,214,0.88)';
        c.strokeStyle = 'rgba(148,136,116,0.45)';
        c.lineWidth = 0.8;
        c.beginPath();
        c.moveTo(-sz, -sz * 0.4);
        c.lineTo(0, -sz * 0.9);
        c.lineTo(sz, 0);
        c.lineTo(sz * 0.2, sz * 0.85);
        c.lineTo(-sz * 0.8, sz * 0.5);
        c.closePath();
        c.fill();
        c.stroke();
      } else if (kind === 'cardamom') {
        const sz = 2.0 + E.hash(seed + 80 + i) * 2.2;
        c.fillStyle = i % 4 === 0 ? '#4B321C' : i % 2 ? '#B2AA88' : '#8A8C64';
        c.beginPath();
        c.arc(px, py, sz, 0, TAU);
        c.fill();
      } else if (kind === 'saffron') {
        c.translate(px, py);
        c.rotate(ph * 4 + i * 1.2);
        c.strokeStyle = i % 2 ? '#D92B18' : '#B21A0E';
        c.lineWidth = 2.6;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-10, -2);
        c.quadraticCurveTo(0, 4, 11, -1);
        c.stroke();
      } else if (kind === 'dryfruits') {
        c.translate(px, py);
        c.rotate(ph * 4.5 + i * 1.4);
        const mod = i % 3;
        if (mod === 0) {
          c.fillStyle = '#F6E8C8';
          c.strokeStyle = 'rgba(154,96,38,0.48)';
          c.lineWidth = 1.0;
          c.beginPath();
          c.ellipse(0, 0, 11, 5.5, 0, 0, TAU);
          c.fill();
          c.stroke();
        } else if (mod === 1) {
          c.fillStyle = '#75B842';
          c.beginPath();
          c.ellipse(0, 0, 7.5, 4.2, 0, 0, TAU);
          c.fill();
        } else {
          c.fillStyle = '#C97B22';
          c.beginPath();
          c.ellipse(0, 0, 7.2, 5.2, 0, 0, TAU);
          c.fill();
        }
      } else if (kind === 'tulsi') {
        c.translate(px, py);
        c.rotate(ph * 3.8 + i * 1.5);
        const ls = 15 + E.hash(seed + 90 + i) * 5;
        c.fillStyle = i % 2 ? '#4D9234' : '#367122';
        c.beginPath();
        c.ellipse(0, 0, ls * 0.65, ls * 0.42, 0, 0, TAU);
        c.fill();
        c.strokeStyle = 'rgba(218,244,186,0.52)';
        c.lineWidth = 1.1;
        c.beginPath();
        c.moveTo(-ls * 0.45, 0);
        c.lineTo(ls * 0.45, 0);
        c.stroke();
      } else if (kind === 'ragi') {
        const sz = 2.2 + E.hash(seed + 80 + i) * 2.4;
        c.fillStyle = i % 3 === 0 ? '#A57F72' : i % 2 ? '#845C50' : '#654238';
        c.beginPath();
        c.arc(px, py, sz, 0, TAU);
        c.fill();
      } else if (kind === 'dicedOnion') {
        const sz = 4.2 + E.hash(seed + 80 + i) * 3.0;
        c.translate(px, py);
        c.rotate(ph * 4 + i);
        c.fillStyle = i % 2 ? '#F6EAF0' : '#BE6A8B';
        c.beginPath();
        c.roundRect(-sz * 0.7, -sz * 0.6, sz * 1.4, sz * 1.2, 2);
        c.fill();
      } else if (kind === 'chilliRing') {
        c.translate(px, py);
        c.rotate(ph * 4 + i);
        c.strokeStyle = '#3F8624';
        c.lineWidth = 3.2;
        c.beginPath();
        c.arc(0, 0, 6.2, 0, TAU);
        c.stroke();
        c.fillStyle = '#DDF0B8';
        c.beginPath();
        c.arc(0, 0, 3.4, 0, TAU);
        c.fill();
      } else if (kind === 'cumin') {
        c.translate(px, py);
        c.rotate(ph * 5 + i);
        c.fillStyle = i % 2 ? '#8B5E2E' : '#5E3B18';
        c.beginPath();
        c.ellipse(0, 0, 6.2, 2.2, 0, 0, TAU);
        c.fill();
      } else {
        /* rava semolina granules */
        const s = 2.6 + E.hash(seed + 80 + i) * 2.4;
        c.fillStyle = E.hash(seed + 110 + i) < 0.3 ? '#DCC08A' : '#F8EFDA';
        c.beginPath();
        c.ellipse(px, py, s, s * 0.72, ph * 6 + i, 0, TAU);
        c.fill();
      }
      c.restore();
    }
    c.restore();
  };

  /**
   * heroServeFrame — renders a full-frame photorealistic DSLR hero dish image
   * (plate + dish + props + table included in one cohesive photograph) for the
   * intro hook, final serve reveal, and Instagram carousel cover/serve slides.
   * Smoothly crossfades over the 3D cooking scene via `o.alpha` and applies a
   * subtle cinematic Ken Burns push-in via `o.zoom`.
   */
  E.heroServeFrame = function (img, o) {
    o = o || {};
    const alpha = o.alpha == null ? 1 : E.clamp(o.alpha, 0, 1);
    if (!img || alpha <= 0.005) return false;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return false;

    const c = E.ctx;
    const W = E.W, H = E.H;
    const zoom = o.zoom == null ? 1 : o.zoom;
    const panX = o.panX || 0;
    const panY = o.panY || 0;
    const cover = Math.max(W / iw, H / ih) * zoom;
    const dw = iw * cover;
    const dh = ih * cover;

    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = alpha;
    c.globalCompositeOperation = 'source-over';
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, (W - dw) / 2 + panX, (H - dh) / 2 + panY, dw, dh);

    if (o.vignette !== false) {
      const vg = c.createRadialGradient(W * 0.5, H * 0.48, W * 0.34, W * 0.5, H * 0.5, W * 0.74);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(18,10,4,${o.vignetteAlpha != null ? o.vignetteAlpha : 0.22})`);
      c.fillStyle = vg;
      c.fillRect(0, 0, W, H);
    }
    c.restore();
    return true;
  };

  /* ===================================================================== UI */

  /**
   * cookingHeader — refined editorial brand badge (top-left) + centered dish
   * title with subtle warm shadow and golden hairline accent.
   */
  E.cookingHeader = function (o) {
    if (E.suppressHud) return;
    o = o || {};
    const c = E.ctx;

    /* Refined floating Param Kisan brand badge (top-left) */
    const img = E.IMG && E.IMG.param_logo;
    if (img && o.logo !== false) {
      const h = 84, w = h * (img.naturalWidth / img.naturalHeight);
      const x = 36, y = 34;
      c.save();
      c.shadowColor = 'rgba(20,10,3,0.32)';
      c.shadowBlur = 14;
      c.shadowOffsetY = 4;
      c.fillStyle = 'rgba(250,247,239,0.95)';
      c.beginPath();
      c.roundRect(x - 10, y - 8, w + 20, h + 16, 16);
      c.fill();
      c.shadowColor = 'transparent';
      c.strokeStyle = 'rgba(47,93,70,0.22)';
      c.lineWidth = 2;
      c.stroke();
      c.drawImage(img, x, y, w, h);
      c.restore();
    }

    /* Editorial dish title */
    if (o.title && (o.titleAlpha == null || o.titleAlpha > 0.01)) {
      const a = o.titleAlpha == null ? 1 : o.titleAlpha;
      const dy = (1 - E.easeOut(a)) * 12;
      c.save();
      c.globalAlpha = a;
      c.textAlign = 'center';
      c.textBaseline = 'middle';

      const cx = E.W / 2 + 24;
      const cy = 78 + dy;

      /* Subtle translucent cream title pill for crystal-clear legibility on dark teak */
      c.font = `900 ${o.titleSize || 58}px ${FONT}`;
      const tw = c.measureText(o.title).width;
      const pw = tw + 64;
      const ph = 74;

      c.shadowColor = 'rgba(20,10,3,0.30)';
      c.shadowBlur = 18;
      c.shadowOffsetY = 5;
      c.fillStyle = o.celebrate ? P.forest : 'rgba(250,247,239,0.94)';
      c.beginPath();
      c.roundRect(cx - pw / 2, cy - ph / 2, pw, ph, ph / 2);
      c.fill();
      c.shadowColor = 'transparent';

      c.strokeStyle = o.celebrate ? 'rgba(224,190,116,0.75)' : 'rgba(201,162,74,0.55)';
      c.lineWidth = 2.5;
      c.stroke();

      c.fillStyle = o.celebrate ? '#FAF6EB' : P.ink;
      c.fillText(o.title, cx, cy + 2);
      c.restore();
    }
  };

  /**
   * ingredientCard — unified, editorial animated recipe-card intro for cooking
   * videos: dish title, prep metadata, staggered spring-in illustrated icons.
   */
  E.ingredientCard = function (t, o) {
    if (E.K3D && E.K3D.active) E.K3D.markIngredientCard();
    o = o || {};
    const c = E.ctx;
    const dur = o.duration || 2.8;
    const fadeIn = E.easeOut(E.seg(t, 0.15, 0.55));
    const fadeOut = 1 - E.easeIn(E.seg(t, dur - 0.42, dur));
    const card = fadeIn * fadeOut;
    if (card <= 0.01) return;

    const scale = 0.96 + 0.04 * fadeIn + (1 - fadeOut) * 0.04;
    const list = o.list || [];
    const cols = o.cols || 3;
    const rows = Math.ceil(list.length / cols);

    c.save();
    c.globalAlpha = card;
    c.translate(E.W / 2, E.H / 2 + 24);
    c.scale(scale, scale);
    c.translate(-E.W / 2, -(E.H / 2 + 24));

    const cw = 920;
    const ch = rows <= 3 ? 720 : 840;
    const cx = (E.W - cw) / 2;
    const cy = (E.H - ch) / 2 + 34;

    /* Elevated warm-parchment card */
    c.shadowColor = 'rgba(18,9,2,0.42)';
    c.shadowBlur = 32;
    c.shadowOffsetY = 12;
    c.fillStyle = 'rgba(250,247,239,0.97)';
    c.beginPath();
    c.roundRect(cx, cy, cw, ch, 34);
    c.fill();
    c.shadowColor = 'transparent';

    c.strokeStyle = 'rgba(201,162,74,0.45)';
    c.lineWidth = 3;
    c.stroke();

    /* Subtle forest-green top accent ribbon */
    c.fillStyle = P.forest;
    c.beginPath();
    c.roundRect(cx + cw / 2 - 110, cy + 28, 220, 34, 17);
    c.fill();
    c.fillStyle = '#FAF6EB';
    c.font = `800 18px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(o.badge || 'INGREDIENTS', cx + cw / 2, cy + 46);

    c.font = `800 44px ${FONT}`;
    c.fillStyle = P.ink;
    c.fillText(o.heading || 'WHAT YOU NEED', cx + cw / 2, cy + 98);

    c.font = `600 23px ${FONT}`;
    c.fillStyle = '#8C6330';
    c.fillText(o.sub || 'Serves 2 · 10 mins', cx + cw / 2, cy + 136);

    /* Subtle hairline divider */
    c.strokeStyle = 'rgba(201,162,74,0.34)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(cx + 70, cy + 164);
    c.lineTo(cx + cw - 70, cy + 164);
    c.stroke();

    /* Grid of illustrated ingredients */
    const gridTop = cy + 236;
    const rowH = rows <= 3 ? 168 : 162;
    const colW = (cw - 120) / cols;

    list.forEach(([kind, name, qty], i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const ix = cx + 60 + colW * (col + 0.5);
      const iy = gridTop + row * rowH;
      const pop = E.backOut(E.seg(t, 0.30 + i * 0.045, 0.62 + i * 0.045));
      if (pop <= 0.02) return;

      c.save();
      c.globalAlpha = card * E.clamp(pop, 0, 1);

      /* Soft circular spotlight pad behind each ingredient */
      c.fillStyle = 'rgba(235,227,210,0.48)';
      c.beginPath();
      c.arc(ix, iy - 4, 48 * Math.min(1, pop), 0, TAU);
      c.fill();

      E.ingredient(kind, ix, iy - 4, 92 * Math.max(0.2, pop));

      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `800 22px ${FONT}`;
      c.fillStyle = P.ink;
      c.fillText(name, ix, iy + 64);

      c.font = `600 20px ${FONT}`;
      c.fillStyle = '#8C6330';
      c.fillText(qty, ix, iy + 88);
      c.restore();
    });

    c.restore();
  };

  /**
   * stepBar — elevated floating parchment step dock with Param Kisan green
   * badge, smooth progress bar fill, and clean typographic hierarchy.
   */
  E.stepBar = function (o) {
    if (E.suppressHud) return;
    o = o || {};
    const c = E.ctx;
    const y = o.y == null ? 920 : o.y;
    const h = o.h || 116;
    const a = o.alpha == null ? 1 : o.alpha;
    if (a <= 0.001) return;

    const padX = 36;
    const w = E.W - padX * 2;
    const prog = o.progress == null
      ? (o.n && o.total ? o.n / o.total : 0)
      : E.clamp(o.progress, 0, 1);

    c.save();
    c.globalAlpha = a;

    /* Floating card with soft warm drop shadow */
    c.shadowColor = 'rgba(18,9,2,0.34)';
    c.shadowBlur = 22;
    c.shadowOffsetY = 8;
    c.fillStyle = o.fill || 'rgba(250,247,239,0.95)';
    c.beginPath();
    c.roundRect(padX, y, w, h, 24);
    c.fill();
    c.shadowColor = 'transparent';

    c.strokeStyle = 'rgba(201,162,74,0.42)';
    c.lineWidth = 2;
    c.stroke();

    /* Smooth animated progress bar along bottom inside edge */
    c.save();
    c.beginPath();
    c.roundRect(padX, y, w, h, 24);
    c.clip();
    c.fillStyle = 'rgba(47,93,70,0.14)';
    c.fillRect(padX, y + h - 8, w, 8);
    c.fillStyle = P.forest;
    c.fillRect(padX, y + h - 8, w * prog, 8);
    c.restore();

    const midY = y + (h - 6) / 2;

    /* Step number pill badge */
    let textX = padX + 26;
    if (o.n && o.total) {
      const badgeW = 86;
      const badgeH = 44;
      c.fillStyle = P.forest;
      c.beginPath();
      c.roundRect(textX, midY - badgeH / 2, badgeW, badgeH, 22);
      c.fill();
      c.fillStyle = '#FAF6EB';
      c.font = `800 22px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(`${o.n} / ${o.total}`, textX + badgeW / 2, midY + 1);
      textX += badgeW + 24;
    }

    /* Bold step verb */
    const size = o.size || 46;
    c.font = `800 ${size}px ${FONT}`;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillStyle = o.ink || P.ink;
    const label = String(o.label || '').toUpperCase();
    c.fillText(label, textX, midY + 1);
    const lw = c.measureText(label).width;

    /* Warm golden-brown ingredient amount */
    if (o.amount) {
      c.fillStyle = 'rgba(201,162,74,0.65)';
      c.beginPath();
      c.arc(textX + lw + 20, midY + 1, 4.5, 0, TAU);
      c.fill();

      c.font = `700 ${Math.round(size * 0.72)}px ${FONT}`;
      c.fillStyle = o.amountCol || '#8F622B';
      c.fillText(o.amount, textX + lw + 38, midY + 2);
    }

    /* Step progress dots on the right */
    if (o.n && o.total) {
      const dotR = 5.5;
      const gap = 18;
      const startX = padX + w - 28 - (o.total - 1) * gap;
      for (let i = 0; i < o.total; i++) {
        c.fillStyle = i < o.n ? P.forest : 'rgba(47,93,70,0.22)';
        c.beginPath();
        c.arc(startX + i * gap, midY, i === o.n - 1 ? dotR * 1.25 : dotR, 0, TAU);
        c.fill();
      }
    }

    c.restore();
  };

  /**
   * timerCard — crisp floating simmer/cook timer pill card.
   */
  E.timerCard = function (k, o) {
    if (E.suppressHud) return;
    o = o || {};
    if (k <= 0.01) return;
    const c = E.ctx;
    const cx = o.x == null ? E.W / 2 : o.x;
    const cy = o.y == null ? 900 : o.y;
    const w = (o.w || 520) * k;
    const h = (o.h || 240) * k;

    c.save();
    c.translate(cx, cy);
    c.rotate(o.rot || 0);

    c.shadowColor = 'rgba(20,10,3,0.38)';
    c.shadowBlur = 28;
    c.shadowOffsetY = 12;
    c.fillStyle = '#FAF7EF';
    c.beginPath();
    c.roundRect(-w / 2, -h / 2, w, h, 28);
    c.fill();
    c.shadowColor = 'transparent';

    c.strokeStyle = 'rgba(201,162,74,0.52)';
    c.lineWidth = 3;
    c.stroke();

    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = P.forest;
    c.font = `900 ${Math.round(48 * k)}px ${FONT}`;
    c.fillText(String(o.big || 'SIMMER').toUpperCase(), 0, -24 * k);
    c.fillStyle = '#8F622B';
    c.font = `700 ${Math.round(32 * k)}px ${FONT}`;
    c.fillText(String(o.small || '5 MINUTES').toUpperCase(), 0, 34 * k);
    c.restore();
  };
})();

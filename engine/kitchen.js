/* =============================================================================
   kitchen.js — the top-down cooking kit
   -----------------------------------------------------------------------------
   A recipe video is not a side-view character shot. The camera looks straight
   down at a pan on a wooden table, hands come in from the edge, and a step label
   sits under it. That grammar is the whole reference genre, and it needs its own
   vocabulary: vessels, contents, ingredients, hands, utensils, effects, labels.

   Everything here is a PURE FUNCTION OF TIME, like the rest of the engine. No
   Math.random(): every scattered grain comes from E.hash(seed + i), so a frame at
   t = 7.2 is identical whether it is drawn first or last.

   Coordinates are the stage's: 1080 x 1920, y down.

     E.woodTop()                      the table
     E.hobTop(x, y, w, h)             the induction hob under the pan
     E.kadhai(x, y, r)                the black non-stick pan
     E.grains(x, y, r, { n, appear })  anything that pours and scatters
     E.handSpoon(x, y, ang, s)        a hand with a spoon, blade in the pan
     E.stepBar({ label, amount })     the label strip at the bottom
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;
  const TAU = Math.PI * 2;

  /* --------------------------------------------------------------- helpers */

  /** Deterministic scatter inside a disc. Returns [x, y, angle, order]. */
  function scatter(x, y, r, n, seed, from) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = E.hash(seed + i * 1.71) * TAU;
      const d = Math.sqrt(E.hash(seed + 31 + i * 2.93)) * r;
      /* order: how far round the disc this piece sits from the pour point, so
         an ingredient can be shown arriving as a sweep instead of a fade. */
      const order = (((a - (from || 0)) % TAU) + TAU) % TAU / TAU;
      out.push([x + Math.cos(a) * d, y + Math.sin(a) * d, a, order, i]);
    }
    return out;
  }

  /* ------------------------------------------------------------- tonal kit
     Everything in a cooking shot is lit from the upper left. These helpers
     turn a flat colour into something with a lit side and a shadow side. */

  function hexRgb(hex) {
    const h = hex.replace('#', '');
    const n = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
    return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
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

  /** The light direction, shared by every piece of food. */
  const LX = -0.52, LY = -0.78;

  /** A soft contact shadow: a radial falloff squashed into an ellipse. */
  E.softShadow = function (x, y, rx, ry, a) {
    const c = E.ctx;
    const al = a == null ? 0.40 : a;
    c.save();
    c.translate(x, y);
    c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, rx * 0.10, 0, 0, rx);
    g.addColorStop(0, `rgba(40,23,9,${al})`);
    g.addColorStop(0.60, `rgba(40,23,9,${al * 0.50})`);
    g.addColorStop(1, 'rgba(40,23,9,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, rx, 0, TAU);
    c.fill();
    c.restore();
  };

  /**
   * sphere3d — a small round ingredient body (a mustard seed, a turmeric
   * grain). Gradient body, a specular dot, and an optional cast shadow.
   */
  E.sphere3d = function (x, y, r, o) {
    o = o || {};
    const c = E.ctx;
    const col = o.fill || '#5A3A1E';
    if (o.shadow) E.softShadow(x + r * 0.5, y + r * 0.8, r * 1.5, r * 1.1, 0.30);

    const g = c.createRadialGradient(
      x - r * 0.38, y - r * 0.42, r * 0.06,
      x - r * 0.05, y - r * 0.05, r * 1.06);
    g.addColorStop(0, o.hi || E.tint(col, 0.60));
    g.addColorStop(0.45, E.tint(col, 0.10));
    g.addColorStop(1, o.dk || E.tint(col, -0.45));

    c.save();
    c.beginPath();
    c.ellipse(x, y, r, (o.ry == null ? r : o.ry), o.rot || 0, 0, TAU);
    c.fillStyle = g;
    c.globalAlpha = o.alpha == null ? 1 : o.alpha;
    c.fill();
    c.restore();

    if (o.gloss !== false && r > 2.2) {
      c.save();
      c.globalAlpha = 0.75 * (o.alpha == null ? 1 : o.alpha);
      c.fillStyle = '#FFF6E2';
      c.beginPath();
      c.ellipse(x - r * 0.34, y - r * 0.40, r * 0.30, r * 0.22, -0.6, 0, TAU);
      c.fill();
      c.restore();
    }
  };

  /** Clip to a pan's inner circle for the duration of fn(). */
  E.panClip = function (x, y, r, fn) {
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
   * woodTop — the table the whole genre is shot on. Horizontal planks, a seam
   * every row, long grain streaks, two knots. Cheap: ~60 strokes, no fill loops.
   */
  E.woodTop = function (o) {
    o = o || {};
    const c = E.ctx;
    const W = E.W, H = E.H;
    const rows = o.rows || 9;

    c.save();
    c.fillStyle = o.base || P.wood;
    c.fillRect(-40, -40, W + 80, H + 80);

    /* planks of uneven width, so the rows do not read as a ruled grid */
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
      const tone = E.hash(i * 3.71);

      /* each plank has its own colour: some warmer, some greyer */
      c.fillStyle = E.tint(o.base || P.wood, (tone - 0.5) * 0.34, 0);
      c.fillRect(-40, y, W + 80, h);

      /* a lit top edge and a shadowed bottom edge give each plank a bevel */
      c.fillStyle = 'rgba(255,226,180,0.16)';
      c.fillRect(-40, y + 2, W + 80, 2);
      c.fillStyle = 'rgba(30,16,6,0.26)';
      c.fillRect(-40, y + h - 4, W + 80, 4);

      /* butt joints: a plank is cut into lengths, so seams stop short */
      for (let j = 0; j < 2; j++) {
        const jx = -40 + (W + 80) * (0.18 + E.hash(i * 11 + j * 5 + 7) * 0.7);
        c.strokeStyle = 'rgba(48,28,12,0.20)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(jx, y + 2);
        c.lineTo(jx + (E.hash(i * 3 + j) - 0.5) * 6, y + h - 2);
        c.stroke();
      }

      /* seam between planks */
      c.strokeStyle = 'rgba(40,22,10,0.42)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-40, y);
      c.lineTo(W + 40, y);
      c.stroke();

      /* grain: long, slightly wandering lines, dark and light mixed */
      for (let g = 0; g < 8; g++) {
        const gy = y + 10 + ((g + 0.5) * (h - 20)) / 8 + E.hash(i * 13 + g) * 6;
        const amp = 1.5 + E.hash(i * 5 + g) * 4;
        const pts = [];
        for (let s = 0; s <= 9; s++) {
          const px = -40 + ((W + 80) * s) / 9;
          pts.push([px, gy + Math.sin(s * 1.3 + i * 2 + g * 0.7) * amp]);
        }
        E.stroke(pts, {
          color: (g + i) % 3 === 0 ? '#D8AC7C' : '#6E4520',
          w: 1 + E.hash(i * 9 + g) * 2.2,
          seed: i * 40 + g,
          amp: 0.8,
          alpha: 0.10 + E.hash(i * 17 + g) * 0.12,
          smooth: true,
        });
      }

      y += h;
    }

    /* knots */
    for (let k = 0; k < 2; k++) {
      const kx = 120 + E.hash(101 + k) * (W - 240);
      const ky = 180 + E.hash(202 + k) * (H - 360);
      E.circle(kx, ky, 17, {
        ry: 9, fill: '#7A5028', ink: null, alpha: 0.22, seed: 110 + k, amp: 1.4,
      });
      E.circle(kx, ky, 30, {
        ry: 16, fill: null, ink: '#7A5028', lw: 2, alpha: 0.16, seed: 112 + k, amp: 1.4,
      });
    }

    /* the room light falls from the upper left; the corners fall off */
    const lg = c.createLinearGradient(0, 0, W * 0.75, H);
    lg.addColorStop(0, 'rgba(255,238,200,0.20)');
    lg.addColorStop(0.45, 'rgba(255,238,200,0.03)');
    lg.addColorStop(1, 'rgba(28,14,5,0.30)');
    c.fillStyle = lg;
    c.fillRect(-40, -40, W + 80, H + 80);

    const vg = c.createRadialGradient(
      W * 0.42, H * 0.36, Math.min(W, H) * 0.30,
      W * 0.50, H * 0.52, Math.max(W, H) * 0.80);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(22,11,3,0.34)');
    c.fillStyle = vg;
    c.fillRect(-40, -40, W + 80, H + 80);

    c.restore();
  };

  /** hobTop — the dark induction plate the pan sits on. */
  E.hobTop = function (x, y, w, h, o) {
    o = o || {};
    const c = E.ctx;
    const cx = x + w / 2, cy = y + h / 2;

    E.rr(x, y, w, h, 34, { fill: '#232226', ink: P.ink, lw: 6, seed: 71 });

    /* the burner zone */
    E.circle(cx, cy, Math.min(w, h) * 0.33, {
      fill: '#1C1B1F', ink: '#33323A', lw: 5, seed: 72, amp: 1.0,
    });
    E.circle(cx, cy, Math.min(w, h) * 0.330, {
      fill: null, ink: '#3D3C45', lw: 2, alpha: 0.7, seed: 73, amp: 0.8,
    });

    /* control strip along the far edge */
    const sy = y + 16;
    E.rr(x + 18, sy, w - 36, 54, 14, { fill: '#2C2B31', ink: '#151418', lw: 3, seed: 74 });
    for (let i = 0; i < 3; i++) {
      const kx = x + 52 + i * 42;
      E.circle(kx, sy + 27, 11, {
        fill: '#3A3941', ink: '#121116', lw: 2, seed: 75 + i, amp: 0.4,
      });
      E.circle(kx, sy + 24, 3, { fill: '#66666F', ink: null, seed: 79 + i, amp: 0.3 });
    }
    /* a couple of printed dashes, so the strip reads as a control panel */
    for (let i = 0; i < 4; i++) {
      E.stroke([[x + w - 190 + i * 26, sy + 22], [x + w - 178 + i * 26, sy + 33]], {
        color: '#4B4A54', w: 3, seed: 84 + i, alpha: 0.8,
      });
    }
    if (o.glow) {
      /* a faint warm ring while the flame is on */
      E.circle(cx, cy, Math.min(w, h) * 0.30, {
        fill: null, ink: P.flame, lw: 6, alpha: 0.10 * o.glow, seed: 88, amp: 1.0,
      });
    }
  };

  /* ================================================================ vessels */

  /**
   * kadhai — the black non-stick pan seen from above. (x, y) is the centre of
   * the rim, r the outside radius. Handles stick out left and right.
   */
  E.kadhai = function (x, y, r, o) {
    o = o || {};
    const seed = o.seed == null ? 400 : o.seed;
    const c = E.ctx;

    /* contact shadow: soft, and pushed away from the light */
    E.softShadow(x + r * 0.07, y + r * 0.14, r * 1.24, r * 1.18, 0.52);

    /* handles first, so the body covers their inner ends */
    for (const side of [-1, 1]) {
      const hx = x + side * (r + 52);
      const hw = 128, hh = 46;
      E.softShadow(hx + 4, y + 18, hw * 0.62, 26, 0.26);
      E.rr(hx - hw / 2, y - hh / 2, hw, hh, 22, {
        fill: o.handle || P.steel, ink: P.ink, lw: 5, seed: seed + 2 + side, amp: 0.6,
      });
      c.save();
      E._trace(c, E.rrPts(hx - hw / 2 + 4, y - hh / 2 + 4, hw - 8, hh - 8, 18), true, true);
      c.clip();
      const hg = c.createLinearGradient(0, y - hh / 2, 0, y + hh / 2);
      hg.addColorStop(0, 'rgba(255,255,255,0.62)');
      hg.addColorStop(0.42, 'rgba(255,255,255,0.06)');
      hg.addColorStop(1, 'rgba(18,12,6,0.36)');
      c.fillStyle = hg;
      c.fillRect(hx - hw, y - hh, hw * 2, hh * 2);
      c.restore();
    }

    /* body, then the lit lip, then the cooking surface */
    E.circle(x, y, r, { fill: P.pan, ink: P.ink, lw: 9, seed: seed + 6, amp: 1.0 });

    c.save();
    c.beginPath();
    c.arc(x, y, r * 0.985, 0, TAU);
    c.clip();
    const lip = c.createLinearGradient(x + LX * r, y + LY * r, x - LX * r, y - LY * r);
    lip.addColorStop(0, 'rgba(255,255,255,0.34)');
    lip.addColorStop(0.42, 'rgba(255,255,255,0.06)');
    lip.addColorStop(1, 'rgba(0,0,0,0.44)');
    c.fillStyle = lip;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();

    c.save();
    c.beginPath();
    c.arc(x, y, r * 0.868, 0, TAU);
    c.clip();
    const surf = c.createRadialGradient(
      x + LX * r * 0.40, y + LY * r * 0.40, r * 0.10,
      x, y, r * 0.95);
    surf.addColorStop(0, E.tint('#4A4A52', 0.12));
    surf.addColorStop(0.55, o.surface || P.panIn);
    surf.addColorStop(1, '#212125');
    c.fillStyle = surf;
    c.fillRect(x - r, y - r, r * 2, r * 2);

    /* the wall, between the surface and the lip */
    const wall = c.createLinearGradient(x + LX * r, y + LY * r, x - LX * r, y - LY * r);
    wall.addColorStop(0, 'rgba(0,0,0,0.28)');
    wall.addColorStop(0.5, 'rgba(0,0,0,0.52)');
    wall.addColorStop(1, 'rgba(0,0,0,0.72)');
    c.strokeStyle = wall;
    c.lineWidth = r * 0.10;
    c.beginPath();
    c.arc(x, y, r * 0.905, 0, TAU);
    c.stroke();
    c.restore();

    /* specular sweeps on the lip and the far wall */
    c.save();
    c.lineCap = 'round';
    c.beginPath();
    c.arc(x, y, r * 0.972, -2.62, -1.30);
    c.lineWidth = r * 0.030;
    c.strokeStyle = 'rgba(255,255,255,0.22)';
    c.stroke();
    c.beginPath();
    c.arc(x, y, r * 0.858, 0.62, 1.55);
    c.lineWidth = r * 0.018;
    c.strokeStyle = 'rgba(255,255,255,0.10)';
    c.stroke();
    c.restore();

    /* non-stick speckle */
    for (let i = 0; i < 46; i++) {
      const a = E.hash(seed + i * 1.37) * TAU;
      const d = Math.sqrt(E.hash(seed + 60 + i * 2.11)) * r * 0.82;
      E.circle(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.6 + E.hash(seed + 90 + i) * 2.4, {
        fill: '#55555C', ink: null, alpha: 0.38, seed: seed + 100 + i, amp: 0.3,
      });
    }
  };

  /** tawa — a flat iron plate with one long handle. */
  E.tawa = function (x, y, r, o) {
    o = o || {};
    const seed = o.seed == null ? 430 : o.seed;
    E.circle(x + 5, y + 12, r * 1.02, {
      fill: 'rgba(40,24,10,0.26)', ink: null, seed: seed, amp: 1.0,
    });
    E.stroke([[x + r * 0.9, y], [x + r * 1.5, y]], {
      color: P.ink, w: 26, seed: seed + 1, amp: 0.6,
    });
    E.stroke([[x + r * 0.9, y], [x + r * 1.5, y]], {
      color: '#4A4038', w: 16, seed: seed + 1, amp: 0.6,
    });
    E.circle(x, y, r, { fill: '#3A3632', ink: P.ink, lw: 8, seed: seed + 2, amp: 1.0 });
    E.circle(x, y, r * 0.88, { fill: '#4B4642', ink: null, seed: seed + 3, amp: 1.0 });
  };

  /** saucepan — a deep pan with a single side handle. */
  E.saucepan = function (x, y, r, o) {
    o = o || {};
    const seed = o.seed == null ? 440 : o.seed;
    E.circle(x + 5, y + 12, r * 1.01, {
      fill: 'rgba(40,24,10,0.28)', ink: null, seed, amp: 1.0,
    });
    E.stroke([[x + r * 0.92, y], [x + r * 1.62, y]], {
      color: P.ink, w: 30, seed: seed + 1, amp: 0.6,
    });
    E.stroke([[x + r * 0.92, y], [x + r * 1.62, y]], {
      color: P.steel, w: 20, seed: seed + 1, amp: 0.6,
    });
    E.circle(x, y, r, { fill: P.steel, ink: P.ink, lw: 8, seed: seed + 2, amp: 1.0 });
    E.circle(x, y, r * 0.84, { fill: '#B4BCC0', ink: null, seed: seed + 3, amp: 1.0 });
    E.circle(x, y, r * 0.84, {
      fill: o.fill || P.panIn, ink: null, seed: seed + 4, alpha: o.fill ? 1 : 0.55, amp: 1.0,
    });
  };

  /** bowlTop — a steel bowl, optionally holding something. (x,y) = centre. */
  E.bowlTop = function (x, y, r, o) {
    o = o || {};
    const seed = o.seed == null ? 450 : o.seed;
    E.circle(x + 4, y + 10, r * 1.02, {
      fill: 'rgba(40,24,10,0.24)', ink: null, seed, amp: 0.9,
    });
    E.circle(x, y, r, { fill: P.steel, ink: P.ink, lw: 6, seed: seed + 1, amp: 0.9 });
    E.circle(x, y, r * 0.84, {
      fill: o.fill || '#AEB6BA', ink: null, seed: seed + 2, amp: 0.8,
    });
    E.stroke(
      E.arcPts(x, y, r * 0.84, r * 0.84, Math.PI * 0.15, Math.PI * 0.85, 12),
      { color: P.ink, w: 4, alpha: 0.18, seed: seed + 3, smooth: true }
    );
    if (o.contents) {
      E.circle(x, y + r * 0.03, r * 0.66, {
        fill: o.contents, ink: null, seed: seed + 4, amp: 1.0,
      });
    }
  };

  /** plateTop — a porcelain serving plate, lit, with a shallow well. */
  E.plateTop = function (x, y, r, o) {
    o = o || {};
    const seed = o.seed == null ? 460 : o.seed;
    const c = E.ctx;

    E.softShadow(x + r * 0.05, y + r * 0.11, r * 1.20, r * 1.14, 0.44);

    E.circle(x, y, r, { fill: '#1F5560', ink: P.ink, lw: 7, seed: seed + 1, amp: 0.9 });

    c.save();
    c.beginPath();
    c.arc(x, y, r * 0.985, 0, TAU);
    c.clip();

    /* teal glaze: lit at the upper left, deeper toward the far rim */
    const g = c.createLinearGradient(x + LX * r, y + LY * r, x - LX * r, y - LY * r);
    g.addColorStop(0, '#62A7AF');
    g.addColorStop(0.45, '#2D6F7A');
    g.addColorStop(1, '#15404A');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);

    /* potter's-wheel rings, very faint */
    c.lineWidth = 1.2;
    for (let k = 1; k <= 14; k++) {
      c.beginPath();
      c.arc(x, y, r * (0.16 + k * 0.052), 0, TAU);
      c.strokeStyle = 'rgba(255,255,255,0.035)';
      c.stroke();
    }

    /* glaze speckle: pale and dark flecks, fixed by seed so every frame matches */
    for (let i = 0; i < 560; i++) {
      const a = E.hash(seed + 500 + i * 1.7) * TAU;
      const d = Math.sqrt(E.hash(seed + 900 + i * 2.3)) * r * 0.98;
      const sz = r * (0.004 + E.hash(seed + 1300 + i) * 0.009);
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, sz, 0, TAU);
      c.fillStyle = E.hash(seed + 1700 + i) < 0.5 ? 'rgba(226,244,240,0.26)' : 'rgba(6,28,34,0.30)';
      c.fill();
    }

    /* the well: a deeper dish inside the rim, shaded on its far wall */
    const w = c.createRadialGradient(
      x + LX * r * 0.20, y + LY * r * 0.20, r * 0.10,
      x, y, r * 0.76);
    w.addColorStop(0, 'rgba(120,190,192,0.22)');
    w.addColorStop(0.70, 'rgba(10,40,46,0.10)');
    w.addColorStop(1, 'rgba(4,22,26,0.50)');
    c.fillStyle = w;
    c.beginPath();
    c.arc(x, y, r * 0.76, 0, TAU);
    c.fill();

    /* the lip of the well catches the light on its upper edge */
    c.lineCap = 'round';
    c.beginPath();
    c.arc(x, y, r * 0.745, -2.55, -0.70);
    c.lineWidth = r * 0.022;
    c.strokeStyle = 'rgba(214,240,236,0.45)';
    c.stroke();

    /* a glazed highlight on the rim, and a shadowed bevel on the far edge */
    c.beginPath();
    c.arc(x, y, r * 0.92, -2.45, -1.50);
    c.lineWidth = r * 0.05;
    c.strokeStyle = 'rgba(255,255,255,0.45)';
    c.stroke();
    c.beginPath();
    c.arc(x, y, r * 0.955, 0.25, 1.85);
    c.lineWidth = r * 0.05;
    c.strokeStyle = 'rgba(2,18,22,0.40)';
    c.stroke();
    c.restore();

    E.circle(x, y, r * 0.70, {
      fill: null, ink: P.ink, lw: 2, alpha: 0.14, seed: seed + 2, amp: 0.8,
    });
  };

  /** lidTop — a glass lid with a steel rim and a knob. */
  E.lidTop = function (x, y, r, o) {
    o = o || {};
    const seed = o.seed == null ? 470 : o.seed;
    E.circle(x + 4, y + 10, r * 1.01, {
      fill: 'rgba(40,24,10,0.20)', ink: null, seed, amp: 0.8,
    });
    E.circle(x, y, r, { fill: '#DCE6E8', ink: P.ink, lw: 6, seed: seed + 1, amp: 0.8, alpha: 0.92 });
    E.circle(x - r * 0.16, y - r * 0.20, r * 0.42, {
      fill: '#FFFFFF', ink: null, alpha: 0.35, seed: seed + 2, amp: 0.8,
    });
    E.circle(x, y, r * 0.93, {
      fill: null, ink: P.steelDk, lw: 5, alpha: 0.75, seed: seed + 3, amp: 0.6,
    });
    E.circle(x, y, r * 0.16, { fill: '#3A3A3E', ink: P.ink, lw: 3, seed: seed + 4, amp: 0.5 });
    E.circle(x - r * 0.05, y - r * 0.05, r * 0.06, {
      fill: '#6E6E76', ink: null, seed: seed + 5, amp: 0.3,
    });
  };

  /** boardTop — a wooden chopping board. */
  E.boardTop = function (x, y, w, h, o) {
    o = o || {};
    const seed = o.seed == null ? 480 : o.seed;
    E.rr(x + 5, y + 10, w, h, 26, {
      fill: 'rgba(40,24,10,0.22)', ink: null, seed, amp: 0.8,
    });
    E.rr(x, y, w, h, 26, { fill: '#C89A66', ink: P.ink, lw: 7, seed: seed + 1, amp: 0.9 });
    E.rr(x + 16, y + 16, w - 32, h - 32, 18, {
      fill: null, ink: '#8A5F33', lw: 3, alpha: 0.45, seed: seed + 2, amp: 0.7,
    });
    /* grain */
    for (let i = 0; i < 6; i++) {
      const gy = y + 34 + i * ((h - 68) / 6);
      E.stroke([[x + 30, gy], [x + w - 30, gy + 4]], {
        color: '#A9764A', w: 2, seed: seed + 10 + i, alpha: 0.35, smooth: true,
      });
    }
    /* hanging hole */
    E.circle(x + w - 48, y + 42, 12, {
      fill: '#8A5F33', ink: P.ink, lw: 3, seed: seed + 20, amp: 0.4,
    });
  };

  /** sieveTop — a mesh sieve with a handle. */
  E.sieveTop = function (x, y, r, o) {
    o = o || {};
    const seed = o.seed == null ? 490 : o.seed;
    E.stroke([[x + r * 0.9, y], [x + r * 1.6, y]], {
      color: P.ink, w: 22, seed: seed, amp: 0.5,
    });
    E.stroke([[x + r * 0.9, y], [x + r * 1.6, y]], {
      color: P.steel, w: 13, seed: seed, amp: 0.5,
    });
    E.circle(x, y, r, { fill: '#D7DEE0', ink: P.ink, lw: 6, seed: seed + 1, amp: 0.8 });
    E.circle(x, y, r * 0.86, { fill: '#C2CACE', ink: null, seed: seed + 2, amp: 0.8 });
    for (let i = 0; i < 44; i++) {
      const a = E.hash(seed + i * 2.3) * TAU;
      const d = Math.sqrt(E.hash(seed + 70 + i)) * r * 0.80;
      E.circle(x + Math.cos(a) * d, y + Math.sin(a) * d, 2.2, {
        fill: '#8E979B', ink: null, alpha: 0.55, seed: seed + 80 + i, amp: 0.2,
      });
    }
  };

  /* =============================================================== contents */

  /**
   * slice — one onion ring seen from above: a crescent that is thick in the
   * middle and thin at the tips, with a lit body, a translucent cut edge and
   * a shadow on the pan.
   */
  function slice(R, o) {
    o = o || {};
    const c = E.ctx;
    const A = 0.90, n = 12;
    const outer = [], inner = [];
    for (let k = 0; k <= n; k++) {
      const a = -A + (2 * A * k) / n;
      const th = R * (0.14 + 0.34 * (1 - (a / A) * (a / A)));
      outer.push([Math.cos(a) * R, Math.sin(a) * R]);
      inner.push([Math.cos(a) * (R - th), Math.sin(a) * (R - th)]);
    }
    const pts = outer.concat(inner.slice().reverse());
    const base = o.fill || P.onion;

    /* the slice rests on the pan: a tight shadow, offset away from the light */
    c.save();
    c.translate(R * 0.10, R * 0.16);
    E._trace(c, pts, true, true);
    c.fillStyle = 'rgba(40,26,14,0.22)';
    c.fill();
    c.restore();

    /* body: translucent flesh, warm at the lit edge, pink where it was cut */
    const g = c.createLinearGradient(0, -R, 0, R);
    g.addColorStop(0, '#F7EAD8');
    g.addColorStop(0.55, base);
    g.addColorStop(1, '#E3C9BC');
    c.save();
    c.globalAlpha = 0.95;
    E._trace(c, pts, true, true);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = o.lw || 1.3;
    c.strokeStyle = o.ink || 'rgba(150,106,110,0.50)';
    c.stroke();
    c.restore();

    /* the concave cut edge: a soft, warm glint, not a white rim */
    c.save();
    c.beginPath();
    c.moveTo(inner[0][0], inner[0][1]);
    for (let k = 1; k < inner.length - 1; k++) {
      const p = inner[k], q = inner[k + 1];
      c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
    c.lineTo(inner[inner.length - 1][0], inner[inner.length - 1][1]);
    c.lineWidth = Math.max(1.2, R * 0.05);
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(255,240,222,0.55)';
    c.stroke();
    c.restore();
  }

  /**
   * flake — one poha flake: a thin, irregular, slightly cupped shard of
   * flattened rice. Matte, off-white, with a torn edge and a faint crease.
   */
  function flake(x, y, s, rot, seed, o) {
    o = o || {};
    const c = E.ctx;
    const pts = [];
    for (let k = 0; k < 13; k++) {
      const a = (k / 13) * TAU;
      const j = 0.72 + E.hash(seed + 90 + k) * 0.32;
      pts.push([Math.cos(a) * s * 0.62 * j, Math.sin(a) * s * 0.22 * j]);
    }
    /* a few flakes are toasted a shade deeper than the rest */
    const r2 = E.hash(seed + 300);
    const base = o.fill || (r2 < 0.14 ? '#D9BE87' : r2 < 0.40 ? '#E5D2A9' : '#EFE3C6');

    c.save();
    c.translate(x, y);
    c.rotate(rot);

    /* contact shadow on the pan */
    c.save();
    c.translate(s * 0.07, s * 0.12);
    E._trace(c, pts, true, true);
    c.fillStyle = 'rgba(46,30,14,0.13)';
    c.fill();
    c.restore();

    /* body: flat and matte, only a slight roll to it */
    const g = c.createLinearGradient(0, -s * 0.24, 0, s * 0.24);
    g.addColorStop(0, E.tint(base, 0.12));
    g.addColorStop(0.5, base);
    g.addColorStop(1, E.tint(base, -0.10));
    c.save();
    c.globalAlpha = 0.96;
    E._trace(c, pts, true, true);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 0.8;
    c.strokeStyle = o.ink || E.tint(base, -0.45, 0.32);
    c.stroke();
    c.restore();

    /* the crease every poha flake carries: shade below, a hint of light above */
    E.stroke([[-s * 0.34, s * 0.02], [0, s * 0.06], [s * 0.34, s * 0.01]], {
      color: o.crease || E.tint(base, -0.40, 0.34), w: Math.max(1.1, s * 0.05),
      seed: seed + 70, alpha: 0.8, smooth: true, amp: 0.3,
    });
    E.stroke([[-s * 0.30, -s * 0.06], [0, -s * 0.03], [s * 0.30, -s * 0.06]], {
      color: 'rgba(255,250,232,0.30)', w: Math.max(0.9, s * 0.04),
      seed: seed + 80, alpha: 0.7, smooth: true, amp: 0.25,
    });

    c.restore();
  }

  /**
   * panFill — the pooled base: ghee, water, poha, anything that fills the pan.
   * level 0..1 is the radius fraction. Call inside E.panClip().
   */
  E.panFill = function (x, y, r, o) {
    o = o || {};
    const level = o.level == null ? 1 : o.level;
    if (level <= 0.01) return;
    const rr = r * level;
    const c = E.ctx;
    const col = o.fill || P.ghee;

    /* the pool: brighter where the light lands, deeper at the rim */
    const g = c.createRadialGradient(
      x + LX * rr * 0.42, y + LY * rr * 0.42, rr * 0.06,
      x, y, rr * 1.02);
    g.addColorStop(0, E.tint(col, 0.34));
    g.addColorStop(0.55, col);
    g.addColorStop(1, E.tint(col, -0.26));

    c.save();
    c.globalAlpha = o.alpha == null ? 1 : o.alpha;
    c.beginPath();
    c.arc(x, y, rr, 0, TAU);
    c.fillStyle = g;
    c.fill();
    c.restore();

    if (o.edge !== false) {
      /* meniscus: a darker ring where the liquid climbs the pan */
      c.save();
      c.beginPath();
      c.arc(x, y, rr * 0.985, 0, TAU);
      c.lineWidth = Math.max(3, rr * 0.035);
      c.strokeStyle = o.edgeCol || E.tint(col, -0.40, 0.55);
      c.stroke();
      c.restore();

      /* one broad, quiet reflection: the fat is not a flat disc */
      c.save();
      const gl = c.createRadialGradient(
        x + LX * rr * 0.30, y + LY * rr * 0.30, rr * 0.02,
        x + LX * rr * 0.30, y + LY * rr * 0.30, rr * 0.52);
      gl.addColorStop(0, 'rgba(255,255,255,0.18)');
      gl.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gl;
      c.beginPath();
      c.arc(x, y, rr, 0, TAU);
      c.fill();
      c.restore();

      /* the liquid is deeper toward the wall */
      c.save();
      const rs = c.createRadialGradient(x, y, rr * 0.52, x, y, rr);
      rs.addColorStop(0, 'rgba(0,0,0,0)');
      rs.addColorStop(0.80, E.tint(col, -0.26, 0.10));
      rs.addColorStop(1, E.tint(col, -0.36, 0.34));
      c.fillStyle = rs;
      c.beginPath();
      c.arc(x, y, rr, 0, TAU);
      c.fill();
      c.restore();
    }
  };

  /**
   * grains — anything you pour: mustard, urad dal, salt, sugar, poha crumbs.
   * { n, fill, size, appear, spin, seed, from, rim }
   * appear 0..1 sweeps the pieces in order from `from` round the pan.
   */
  E.grains = function (x, y, r, o) {
    o = o || {};
    const n = o.n || 60;
    const size = o.size == null ? 7 : o.size;
    const seed = o.seed == null ? 600 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    const pts = scatter(x, y, r * (o.spread == null ? 0.84 : o.spread), n, seed, o.from);

    for (const [gx, gy, a, order, i] of pts) {
      if (order > appear) continue;
      const rr = size * (0.7 + E.hash(seed + 5 + i) * 0.6);
      E.sphere3d(gx, gy, rr, {
        fill: o.fill,
        ry: rr * (o.ry == null ? 0.88 : o.ry),
        rot: E.hash(seed + 7 + i) * Math.PI,
        gloss: o.gloss !== false,
        shadow: false,
        alpha: o.alpha,
      });
    }
  };

  /**
   * chunks — chopped onion: curved slices, so a pile reads as onion, not confetti.
   */
  E.chunks = function (x, y, r, o) {
    o = o || {};
    const n = o.n || 26;
    const size = o.size == null ? 26 : o.size;
    const seed = o.seed == null ? 700 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    const pts = scatter(x, y, r * (o.spread == null ? 0.78 : o.spread), n, seed, o.from);

    for (const [gx, gy, a, order, i] of pts) {
      if (order > appear) continue;
      const rot = E.hash(seed + 11 + i) * TAU + (o.spin || 0);
      const s = size * (0.7 + E.hash(seed + 21 + i) * 0.55);
      const c = E.ctx;
      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      slice(s * 0.5, {
        fill: o.fill, ink: o.ink || 'rgba(120,84,110,0.35)', lw: o.inkW || 1.6,
        seed: seed + 40 + i, smooth: true, amp: 0.5,
      });
      c.restore();
    }
  };

  /** flakes — poha: ragged, flattened rice flakes, pale with a crease. */
  E.flakes = function (x, y, r, o) {
    o = o || {};
    const n = o.n || 80;
    const size = o.size == null ? 22 : o.size;
    const seed = o.seed == null ? 800 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    const pts = scatter(x, y, r * (o.spread == null ? 0.82 : o.spread), n, seed, o.from);

    for (const [gx, gy, a, order, i] of pts) {
      if (order > appear) continue;
      const rot = E.hash(seed + 13 + i) * TAU + (o.spin || 0);
      const s = size * (0.75 + E.hash(seed + 27 + i) * 0.5);
      flake(gx, gy, s, rot, seed + i * 37, o);
    }
  };

  /**
   * rava — coarse semolina. Irregular, warm ivory granules, a few toasted.
   * Uncooked it is a heap; on the pan it is the body of an upma.
   */
  E.rava = function (x, y, r, o) {
    o = o || {};
    const n = o.n || 400;
    const size = o.size == null ? 4.2 : o.size;
    const seed = o.seed == null ? 1200 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    const pts = scatter(x, y, r * (o.spread == null ? 0.84 : o.spread), n, seed, o.from);
    const c = E.ctx;

    for (const [gx, gy, a, order, i] of pts) {
      if (order > appear) continue;
      const rot = E.hash(seed + 11 + i) * TAU;
      const s = size * (0.70 + E.hash(seed + 23 + i) * 0.60);
      const tone = E.hash(seed + 37 + i);
      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      E.poly([
        [-s, -s * 0.55], [s * 0.75, -s * 0.80], [s, s * 0.45], [-s * 0.60, s * 0.80],
      ], {
        fill: tone < 0.20 ? '#DBBE88' : tone < 0.58 ? '#EFE0C2' : '#F8EFDB',
        ink: 'rgba(140,112,74,0.28)', lw: 0.6,
        seed: seed + 41 + i, smooth: false, amp: 0.25,
      });
      c.restore();
    }
  };

  /**
   * cashews — halved cashews in the pan, pale and glossy, some turned golden
   * by the ghee. { n, size, appear, seed, spread, from }
   */
  E.cashews = function (x, y, r, o) {
    o = o || {};
    const n = o.n || 10;
    const size = o.size == null ? 30 : o.size;
    const seed = o.seed == null ? 1400 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    const pts = scatter(x, y, r * (o.spread == null ? 0.80 : o.spread), n, seed, o.from);
    const c = E.ctx;

    for (const [gx, gy, a, order, i] of pts) {
      if (order > appear) continue;
      const rot = E.hash(seed + 7 + i) * TAU;
      const s = size * (0.80 + E.hash(seed + 19 + i) * 0.35);
      const toasted = E.hash(seed + 29 + i);
      const body = toasted < 0.30 ? '#D9A24F' : toasted < 0.62 ? '#EAC68C' : '#F6E3BE';
      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      const R = s * 0.5;
      const path = [
        [-R * 0.78, R * 0.34], [-R * 0.44, -R * 0.34], [R * 0.06, -R * 0.44], [R * 0.72, R * 0.14],
      ];
      E.stroke(path, { color: P.ink, w: s * 0.42, seed: seed + i, smooth: true, amp: 0.4 });
      E.stroke(path, { color: body, w: s * 0.32, seed: seed + i, smooth: true, amp: 0.4 });
      E.stroke(path.map((p) => [p[0] - s * 0.03, p[1] - s * 0.06]), {
        color: 'rgba(255,250,232,0.65)', w: s * 0.13, seed: seed + 3 + i, smooth: true, amp: 0.3,
      });
      c.restore();
    }
  };

  /** flecks — coriander: bunches of small, bright, three-lobed leaves. */
  E.flecks = function (x, y, r, o) {
    o = o || {};
    const n = o.n || 16;
    const size = o.size == null ? 12 : o.size;
    const seed = o.seed == null ? 900 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    const pts = scatter(x, y, r * (o.spread == null ? 0.72 : o.spread), n, seed, o.from);
    const c = E.ctx;

    for (const [gx, gy, a, order, i] of pts) {
      if (order > appear) continue;
      const rot = E.hash(seed + 17 + i) * TAU;
      const s = size * (0.65 + E.hash(seed + 29 + i) * 0.7);
      c.save();
      c.translate(gx, gy);
      c.rotate(rot);

      for (let k = 0; k < 3; k++) {
        const la = (k / 3) * TAU + E.hash(seed + i * 7 + k) * 0.6;
        const lx = Math.cos(la) * s * 0.26;
        const ly = Math.sin(la) * s * 0.26;
        const lr = s * (0.30 + E.hash(seed + 60 + k) * 0.10);

        /* a serrated coriander leaflet */
        const pts = [];
        for (let q = 0; q < 10; q++) {
          const aq = (q / 10) * TAU;
          const jag = q % 2 ? 0.70 : 1.0;
          pts.push([lx + Math.cos(aq) * lr * jag, ly + Math.sin(aq) * lr * jag * 0.82]);
        }

        c.save();
        c.translate(lr * 0.12, lr * 0.18);
        E._trace(c, pts, true, true);
        c.fillStyle = 'rgba(24,34,10,0.28)';
        c.fill();
        c.restore();

        const g = c.createLinearGradient(lx - lr, ly - lr, lx + lr, ly + lr);
        g.addColorStop(0, '#86C356');
        g.addColorStop(0.5, o.fill || '#55923A');
        g.addColorStop(1, '#2C5520');
        E._trace(c, pts, true, true);
        c.fillStyle = g;
        c.fill();
        c.lineWidth = 1;
        c.strokeStyle = 'rgba(18,40,10,0.35)';
        c.stroke();

        E.stroke([[lx - lr * 0.55, ly], [lx + lr * 0.55, ly]], {
          color: 'rgba(226,244,198,0.50)', w: 1.2, seed: seed + i + k, alpha: 0.85,
        });
      }
      c.restore();
    }
  };

  /** curryLeaves — curry leaf: small glossy oval leaflets, dark green, pale midrib. */
  E.curryLeaves = function (x, y, r, o) {
    o = o || {};
    const n = o.n || 14;
    const size = o.size == null ? 30 : o.size;
    const seed = o.seed == null ? 1000 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    const pts = scatter(x, y, r * (o.spread == null ? 0.72 : o.spread), n, seed, o.from);
    const c = E.ctx;

    for (const [gx, gy, a, order, i] of pts) {
      if (order > appear) continue;
      const rot = E.hash(seed + 17 + i) * TAU;
      const s = size * (0.75 + E.hash(seed + 29 + i) * 0.4);
      c.save();
      c.translate(gx, gy);
      c.rotate(rot);

      /* a single glossy leaflet: narrow, pointed at both ends, curved slightly */
      const leaf = [
        [-s * 0.52, 0], [-s * 0.30, -s * 0.17], [-s * 0.02, -s * 0.23],
        [s * 0.26, -s * 0.15], [s * 0.52, 0], [s * 0.26, s * 0.15],
        [-s * 0.02, s * 0.23], [-s * 0.30, s * 0.17],
      ].map(([lx, ly]) => [lx, ly + (lx * lx) / (s * 2.6)]);

      c.save();
      c.translate(s * 0.05, s * 0.10);
      E._trace(c, leaf, true, true);
      c.fillStyle = 'rgba(26,34,10,0.26)';
      c.fill();
      c.restore();

      const g = c.createLinearGradient(0, -s * 0.26, 0, s * 0.26);
      g.addColorStop(0, '#79B24C');
      g.addColorStop(0.46, o.fill || '#41762A');
      g.addColorStop(1, '#1E3F17');
      E._trace(c, leaf, true, true);
      c.fillStyle = g;
      c.fill();
      c.lineWidth = 1;
      c.strokeStyle = 'rgba(14,30,8,0.40)';
      c.stroke();

      /* the midrib, dim, and one small specular near the shoulder */
      E.stroke([[-s * 0.40, s * 0.01], [0, s * 0.03], [s * 0.38, s * 0.01]], {
        color: 'rgba(198,226,158,0.40)', w: 1.1, seed: seed + 70 + i, alpha: 0.8,
        smooth: true, amp: 0.25,
      });
      c.save();
      c.globalAlpha = 0.45;
      c.fillStyle = '#E8F7CE';
      c.beginPath();
      c.ellipse(-s * 0.16, -s * 0.10, s * 0.13, s * 0.05, -0.25, 0, TAU);
      c.fill();
      c.restore();
      c.restore();
    }
  };

  /** powder — turmeric, chilli, flour: a dense dust of tiny grains, no outline. */
  E.powder = function (x, y, r, o) {
    o = o || {};
    const n = o.n || 220;
    const size = o.size == null ? 3 : o.size;
    const seed = o.seed == null ? 1100 : o.seed;
    const appear = o.appear == null ? 1 : o.appear;
    const pts = scatter(x, y, r * (o.spread == null ? 0.84 : o.spread), n, seed, o.from);

    const col = o.fill || P.turmeric;
    const c = E.ctx;

    /* a soft halo, so a powder reads as a heap and not as loose dots */
    if (o.halo !== false && appear > 0.02) {
      const g = c.createRadialGradient(x, y, r * 0.06, x, y, r * 1.0);
      g.addColorStop(0, E.rgba(col, 0.34 * appear));
      g.addColorStop(0.65, E.rgba(col, 0.16 * appear));
      g.addColorStop(1, E.rgba(col, 0));
      c.save();
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
      c.restore();
    }

    for (const [gx, gy, a, order, i] of pts) {
      if (order > appear) continue;
      const rr = size * (0.6 + E.hash(seed + 7 + i) * 0.9);
      E.sphere3d(gx, gy, rr, {
        fill: col, alpha: o.alpha == null ? 0.9 : o.alpha,
        gloss: false, shadow: false,
      });
    }
  };

  /**
   * lemonWedge — a lemon half cut into wedges: a thick, waxed rind, a pale
   * pith, and glistening segments divided by thin membranes.
   */
  E.lemonWedge = function (x, y, s, rot) {
    const c = E.ctx;
    const half = (r) => {
      const p = [];
      for (let k = 0; k <= 14; k++) {
        const a = -Math.PI / 2 + (Math.PI * k) / 14;
        p.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return p;
    };

    E.softShadow(x + s * 0.10, y + s * 0.22, s * 1.05, s * 0.80, 0.34);

    c.save();
    c.translate(x, y);
    c.rotate(rot || 0);

    /* rind: the outer skin, lit along its curve */
    const rindG = c.createLinearGradient(-s * 0.6, -s * 0.9, s * 0.6, s * 0.1);
    rindG.addColorStop(0, '#F7DE6A');
    rindG.addColorStop(0.5, '#E5BE2C');
    rindG.addColorStop(1, '#C99919');
    E._trace(c, half(s).concat([[0, 0]]), true, true);
    c.fillStyle = rindG;
    c.fill();
    c.lineWidth = 2.2;
    c.strokeStyle = 'rgba(120,86,10,0.75)';
    c.stroke();

    /* pith */
    E._trace(c, half(s * 0.87).concat([[0, 0]]), true, true);
    c.fillStyle = '#FFF8D8';
    c.fill();

    /* flesh */
    const pulpG = c.createRadialGradient(0, -s * 0.10, s * 0.05, 0, 0, s * 0.80);
    pulpG.addColorStop(0, '#FDF3A8');
    pulpG.addColorStop(0.7, '#F7E173');
    pulpG.addColorStop(1, '#E8CB4C');
    E._trace(c, half(s * 0.80).concat([[0, 0]]), true, true);
    c.fillStyle = pulpG;
    c.fill();

    /* membranes between the segments */
    for (let k = 1; k <= 3; k++) {
      const a = -Math.PI / 2 + (Math.PI * k) / 4;
      E.stroke([[0, 0], [Math.cos(a) * s * 0.78, Math.sin(a) * s * 0.78]], {
        color: '#FFFBDF', w: 3.2, seed: 1202 + k, alpha: 0.95,
      });
    }

    /* vesicles: fine dots of pulp that catch the light */
    for (let k = 0; k < 26; k++) {
      const a = -Math.PI / 2 + E.hash(1210 + k) * Math.PI;
      const d = s * (0.20 + Math.sqrt(E.hash(1240 + k)) * 0.56);
      c.save();
      c.globalAlpha = 0.30 + E.hash(1270 + k) * 0.25;
      c.fillStyle = '#FFFCE8';
      c.beginPath();
      c.ellipse(Math.cos(a) * d, Math.sin(a) * d, s * 0.035, s * 0.028, 0, 0, TAU);
      c.fill();
      c.restore();
    }

    /* a specular band along the upper rind */
    E.stroke([
      [Math.cos(-1.35) * s * 0.93, Math.sin(-1.35) * s * 0.93],
      [Math.cos(-1.05) * s * 0.95, Math.sin(-1.05) * s * 0.95],
      [Math.cos(-0.72) * s * 0.95, Math.sin(-0.72) * s * 0.95],
    ], {
      color: 'rgba(255,255,255,0.55)', w: s * 0.06, seed: 1280, smooth: true, amp: 0.4,
    });

    c.restore();
  };

  /** bubbles — a simmer. Rings that swell and pop, deterministic in t. */
  E.bubbles = function (x, y, r, t, o) {
    o = o || {};
    const n = o.n || 9;
    const speed = o.speed || 1.15;
    const size = o.size || 16;
    const seed = o.seed == null ? 950 : o.seed;
    for (let i = 0; i < n; i++) {
      const ph = E.frac(t * speed + i / n);
      const a = E.hash(seed + i * 3.1) * TAU;
      const d = Math.sqrt(E.hash(seed + 20 + i * 1.7)) * r * 0.74;
      const rr = size * (0.25 + ph * 0.9);
      E.circle(x + Math.cos(a) * d, y + Math.sin(a) * d, rr, {
        fill: null, ink: o.fill || 'rgba(255,255,255,0.55)', lw: 3,
        alpha: (1 - ph) * 0.8, seed: seed + 50 + i, amp: 0.5,
      });
    }
  };

  /** sheen — the wet highlight across a liquid or a finished dish. */
  E.sheen = function (x, y, r, o) {
    o = o || {};
    const a = o.alpha == null ? 0.28 : o.alpha;
    E.stroke(E.arcPts(x, y, r * 0.72, r * 0.52, -Math.PI * 0.86, -Math.PI * 0.42, 12), {
      color: o.fill || 'rgba(255,255,255,0.85)', w: r * 0.05, seed: 990, smooth: true, alpha: a,
    });
  };

  /* ============================================================ ingredients */

  /**
   * ingredient — one icon per ingredient, for bowls, hands and the asset sheet.
   * s is the icon's overall size; (x, y) is its centre.
   */
  E.ingredient = function (kind, x, y, s, o) {
    o = o || {};
    const c = E.ctx;
    const u = s / 100;

    switch (kind) {
      case 'mustard': {
        /* small round seeds with a hard, oily shell */
        for (let i = 0; i < 11; i++) {
          const a = E.hash(11 + i) * TAU, d = Math.sqrt(E.hash(41 + i)) * 30 * u;
          const rr = 5.2 * u * (0.86 + E.hash(61 + i) * 0.28);
          E.sphere3d(x + Math.cos(a) * d, y + Math.sin(a) * d, rr, {
            fill: '#8A5C2E', gloss: true, shadow: i % 4 === 0,
          });
        }
        break;
      }
      case 'urad': {
        /* split urad dal: a cream half-disc, lit across its dome */
        for (let i = 0; i < 9; i++) {
          const a = E.hash(13 + i) * TAU, d = Math.sqrt(E.hash(43 + i)) * 28 * u;
          E.sphere3d(x + Math.cos(a) * d, y + Math.sin(a) * d, 9 * u, {
            fill: '#EFDCA8', ry: 6.4 * u, rot: a, gloss: true, shadow: i % 3 === 0,
          });
        }
        break;
      }
      case 'peanut': {
        /* two lobes in one shell, with a papery ridge between them */
        for (let i = 0; i < 3; i++) {
          const px = x + (i - 1) * 21 * u, py = y + (i % 2 ? 8 : -6) * u;
          const rot = E.hash(64 + i) * 0.8 - 0.4;
          E.softShadow(px + 3 * u, py + 7 * u, 26 * u, 15 * u, 0.26);
          for (const side of [-1, 1]) {
            E.sphere3d(px + side * 7.5 * u, py + side * rot * 5 * u, 10.5 * u, {
              fill: '#D9A25F', ry: 8.5 * u, rot, gloss: true,
            });
          }
          E.stroke([[px - 4 * u, py - 8 * u], [px, py + 1 * u], [px + 5 * u, py + 8 * u]], {
            color: 'rgba(150,96,36,0.55)', w: 1.4, seed: 66 + i, smooth: true, amp: 0.4,
          });
          E.stroke([[px - 10 * u, py - 6 * u], [px - 6 * u, py + 2 * u]], {
            color: 'rgba(255,238,204,0.45)', w: 1.4, seed: 67 + i,
          });
        }
        break;
      }
      case 'cashew': {
        /* a cashew: a thick, pale comma with a hard outline and a lit back */
        for (let i = 0; i < 3; i++) {
          const a = E.hash(70 + i) * TAU, d = 19 * u;
          c.save();
          c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
          c.rotate(a + 0.7);
          const R = 14 * u;
          const path = [
            [-R * 0.78, R * 0.34], [-R * 0.44, -R * 0.34], [R * 0.06, -R * 0.44], [R * 0.72, R * 0.14],
          ];
          E.stroke(path, { color: P.ink, w: 12.5 * u, seed: 72 + i, smooth: true, amp: 0.4 });
          E.stroke(path, { color: '#DFBC85', w: 9.5 * u, seed: 72 + i, smooth: true, amp: 0.4 });
          E.stroke(path.map((p) => [p[0] - 0.8 * u, p[1] - 1.8 * u]), {
            color: '#FBF0D6', w: 4.6 * u, seed: 73 + i, smooth: true, amp: 0.3,
          });
          E.stroke(path.map((p) => [p[0] + 0.4 * u, p[1] + 2.4 * u]), {
            color: 'rgba(168,116,52,0.55)', w: 2.6 * u, seed: 75 + i, smooth: true, amp: 0.3,
          });
          c.restore();
        }
        break;
      }
      case 'leaf': {
        E.curryLeaves(x, y, 24 * u, { n: 9, size: 30 * u, seed: 80 });
        break;
      }
      case 'chilli': {
        E.propChilli(x, y, s * 0.95, { col: '#5C8A3A', seed: 90, rot: o.rot || 0 });
        break;
      }
      case 'onion': {
        /* an onion cut in half: the rings read instantly from above */
        const R = 30 * u;
        E.softShadow(x + 3 * u, y + 9 * u, R * 1.08, R * 0.52, 0.26);
        const dome = [];
        for (let k = 0; k <= 20; k++) {
          const a = Math.PI + (Math.PI * k) / 20;
          dome.push([x + Math.cos(a) * R, y + Math.sin(a) * R * 0.92]);
        }
        c.save();
        E._trace(c, dome, true, true);
        c.clip();
        const og = c.createLinearGradient(x, y - R, x, y + 2 * u);
        og.addColorStop(0, '#FFFBF4');
        og.addColorStop(0.55, '#F4E7EC');
        og.addColorStop(1, '#E7D2DC');
        c.fillStyle = og;
        c.fillRect(x - R, y - R, R * 2, R * 2);
        c.restore();

        /* the layers */
        for (const f of [0.78, 0.60, 0.42, 0.24]) {
          c.save();
          c.beginPath();
          c.ellipse(x, y, R * f, R * 0.92 * f, 0, Math.PI, Math.PI * 2);
          c.lineWidth = Math.max(1.4, 1.5 * u);
          c.strokeStyle = 'rgba(176,124,150,0.42)';
          c.stroke();
          c.restore();
        }
        /* the papery skin along the outer curve */
        c.save();
        c.beginPath();
        c.ellipse(x, y, R, R * 0.92, 0, Math.PI, Math.PI * 2);
        c.lineWidth = 2.6 * u;
        c.strokeStyle = 'rgba(150,92,120,0.60)';
        c.stroke();
        c.restore();
        /* flat, cut edge and a wet highlight */
        E.stroke([[x - R, y], [x + R, y]], {
          color: 'rgba(96,60,78,0.85)', w: 2.2 * u, seed: 103,
        });
        E.stroke([
          [x - R * 0.78, y - R * 0.50], [x - R * 0.30, y - R * 0.82], [x + R * 0.30, y - R * 0.80],
        ], {
          color: 'rgba(255,255,255,0.75)', w: 3.4 * u, seed: 104, smooth: true, amp: 0.3,
        });
        break;
      }
      case 'tomato': {
        E.softShadow(x + 4 * u, y + 11 * u, 33 * u, 27 * u, 0.30);
        const g = c.createRadialGradient(x - 12 * u, y - 14 * u, 3 * u, x, y, 32 * u);
        g.addColorStop(0, '#EC7459');
        g.addColorStop(0.52, '#C93D2B');
        g.addColorStop(1, '#8A2013');
        E.circle(x, y, 30 * u, { fill: null, ink: P.ink, lw: 2.4, seed: 200, amp: 0.9 });
        c.save();
        c.beginPath();
        c.arc(x, y, 29 * u, 0, TAU);
        c.clip();
        c.fillStyle = g;
        c.fillRect(x - 32 * u, y - 32 * u, 64 * u, 64 * u);
        E.circle(x - 11 * u, y - 13 * u, 9 * u, {
          ry: 6 * u, fill: 'rgba(255,226,214,0.55)', ink: null, seed: 201, amp: 0.5,
        });
        c.restore();
        /* the calyx: five sepals and the stem scar */
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU - 0.4;
          E.poly([
            [x, y - 8 * u],
            [x + Math.cos(a) * 17 * u, y - 8 * u + Math.sin(a) * 11 * u],
            [x + Math.cos(a + 0.5) * 11 * u, y - 8 * u + Math.sin(a + 0.5) * 9 * u],
          ], { fill: i % 2 ? '#4F7A38' : '#3E6329', ink: null, seed: 202 + i, smooth: true, amp: 0.4 });
        }
        break;
      }
      case 'ginger': {
        E.softShadow(x + 4 * u, y + 9 * u, 32 * u, 20 * u, 0.28);
        const knob = E.roundedPoly([
          [x - 26 * u, y + 4 * u], [x - 18 * u, y - 16 * u], [x + 2 * u, y - 22 * u],
          [x + 20 * u, y - 10 * u], [x + 26 * u, y + 8 * u], [x + 6 * u, y + 20 * u],
          [x - 14 * u, y + 18 * u],
        ], 8 * u, 5);
        E.poly(knob, { fill: null, ink: P.ink, lw: 2.2, seed: 210, smooth: true, amp: 0.9 });
        c.save();
        E._trace(c, E.roughen(knob, 210, 0.9), true, true);
        c.clip();
        const gg = c.createLinearGradient(x - 24 * u, y - 22 * u, x + 22 * u, y + 20 * u);
        gg.addColorStop(0, '#E4C089');
        gg.addColorStop(0.5, '#C89A5E');
        gg.addColorStop(1, '#9A7139');
        c.fillStyle = gg;
        c.fillRect(x - 34 * u, y - 30 * u, 70 * u, 60 * u);
        /* fibre lines along the rhizome */
        for (let i = 0; i < 3; i++) {
          E.stroke([
            [x - 20 * u, y - 6 * u + i * 7 * u],
            [x - 4 * u, y - 1 * u + i * 7 * u],
            [x + 14 * u, y - 5 * u + i * 6 * u],
          ], {
            color: 'rgba(120,84,38,0.35)', w: 1.8, seed: 211 + i, smooth: true, amp: 0.4,
          });
        }
        E.stroke([[x - 24 * u, y - 14 * u], [x - 8 * u, y - 19 * u], [x + 8 * u, y - 14 * u]], {
          color: 'rgba(255,240,210,0.45)', w: 5 * u, seed: 215, smooth: true, amp: 0.4,
        });
        c.restore();
        break;
      }
      case 'garlic': {
        E.softShadow(x + 3 * u, y + 12 * u, 28 * u, 20 * u, 0.30);
        /* a bulb: round shoulders, a flat base, a short dry stem on top */
        const bulb = [
          [x - 4 * u, y - 30 * u], [x + 6 * u, y - 30 * u],
          [x + 14 * u, y - 18 * u], [x + 20 * u, y + 2 * u],
          [x + 13 * u, y + 17 * u], [x, y + 21 * u],
          [x - 13 * u, y + 17 * u], [x - 20 * u, y + 2 * u],
          [x - 14 * u, y - 18 * u],
        ];
        E.poly(bulb, { fill: null, ink: P.ink, lw: 2.2, seed: 220, smooth: true, amp: 0.7 });
        c.save();
        E._trace(c, E.roughen(bulb, 220, 0.7), true, true);
        c.clip();
        const wg = c.createLinearGradient(x - 20 * u, y - 26 * u, x + 18 * u, y + 20 * u);
        wg.addColorStop(0, '#FFFDF6');
        wg.addColorStop(0.5, '#F3ECDB');
        wg.addColorStop(1, '#CBBEA1');
        c.fillStyle = wg;
        c.fillRect(x - 26 * u, y - 34 * u, 52 * u, 60 * u);
        /* the clove seams: they bow outward, so each clove looks rounded */
        for (const dx of [-0.72, -0.24, 0.24, 0.72]) {
          const ex = x + dx * 15 * u;
          E.stroke([
            [x + dx * 4 * u, y - 24 * u],
            [x + dx * 13 * u, y - 4 * u],
            [ex, y + 16 * u],
          ], {
            color: 'rgba(138,124,96,0.45)', w: 1.7, seed: 221 + dx * 10, smooth: true, amp: 0.5,
          });
          E.stroke([
            [x + dx * 7 * u, y - 12 * u],
            [x + dx * 14.5 * u, y + 4 * u],
            [ex - 1.5 * u, y + 14 * u],
          ], {
            color: 'rgba(255,255,255,0.60)', w: 2 * u, seed: 231 + dx * 10, alpha: 0.85,
          });
        }
        /* the papery base */
        E.stroke([[x - 12 * u, y + 16 * u], [x, y + 20 * u], [x + 12 * u, y + 16 * u]], {
          color: 'rgba(168,152,120,0.50)', w: 2, seed: 226, alpha: 0.9, smooth: true, amp: 0.4,
        });
        c.restore();
        /* dry stem */
        E.stroke([[x + 1 * u, y - 29 * u], [x + 3 * u, y - 37 * u]], {
          color: '#9C8A66', w: 3 * u, seed: 227,
        });
        break;
      }
      case 'coriander': {
        /* a sprig: one stem, leaflets in pairs, serrated edges */
        const sx = x - 2 * u, sy = y + 24 * u;
        E.stroke([[sx, sy], [sx, y + 2 * u]], { color: '#3E6329', w: 3, seed: 230 });
        for (let i = 0; i < 6; i++) {
          const side = i % 2 ? 1 : -1;
          const along = 0.15 + (i / 6) * 0.72;
          const bx = sx + side * 3 * u;
          const by = E.lerp(sy, y - 2 * u, along);
          const a = -Math.PI / 2 + side * (0.42 + (i / 6) * 0.52);
          const len = 20 * u * (1 - along * 0.35);
          E.stroke([[bx, by], [bx + Math.cos(a) * len * 0.55, by + Math.sin(a) * len * 0.55]], {
            color: '#3E6329', w: 1.8, seed: 231 + i,
          });
          const lx = bx + Math.cos(a) * len * 0.72;
          const ly = by + Math.sin(a) * len * 0.72;
          const lr = len * 0.52;
          const leafPts = [];
          for (let q = 0; q < 10; q++) {
            const aq = (q / 10) * TAU;
            const jag = q % 2 ? 0.66 : 1.0;
            leafPts.push([lx + Math.cos(aq) * lr * jag, ly + Math.sin(aq) * lr * 0.84 * jag]);
          }
          const lg = c.createLinearGradient(lx - lr, ly - lr, lx + lr, ly + lr);
          lg.addColorStop(0, '#8CC45C');
          lg.addColorStop(0.5, P.leaf);
          lg.addColorStop(1, '#2C5520');
          E._trace(c, leafPts, true, true);
          c.fillStyle = lg;
          c.fill();
          c.lineWidth = 0.9;
          c.strokeStyle = 'rgba(18,40,10,0.35)';
          c.stroke();
          E.stroke([[lx - lr * 0.5, ly], [lx + lr * 0.5, ly]], {
            color: 'rgba(226,244,198,0.50)', w: 1, seed: 240 + i, alpha: 0.85,
          });
        }
        break;
      }
      case 'lemon': {
        /* a lemon half, cut face up: waxed rind, pith, segmented pulp */
        c.save();
        c.translate(x, y);
        c.rotate(o.rot || -0.3);
        const LR = 30 * u;
        c.save();
        c.globalAlpha = 0.30;
        c.fillStyle = 'rgba(30,20,6,0.6)';
        c.beginPath();
        c.ellipse(LR * 0.12, LR * 0.16, LR * 1.02, LR * 0.96, 0, 0, TAU);
        c.fill();
        c.restore();
        const rg = c.createRadialGradient(-LR * 0.34, -LR * 0.38, LR * 0.1, 0, 0, LR);
        rg.addColorStop(0, '#FBE67E');
        rg.addColorStop(0.68, '#E7C42F');
        rg.addColorStop(1, '#C79A18');
        E.circle(0, 0, LR, { fill: null, ink: P.ink, lw: 2.4, seed: 240, amp: 0.8 });
        c.save();
        c.beginPath();
        c.arc(0, 0, LR - 1.2 * u, 0, TAU);
        c.clip();
        c.fillStyle = rg;
        c.fillRect(-LR, -LR, LR * 2, LR * 2);
        c.restore();
        E.circle(0, 0, LR * 0.85, { fill: '#FFF9DC', ink: null, seed: 241, amp: 0.6 });
        const pg = c.createRadialGradient(-LR * 0.16, -LR * 0.18, LR * 0.04, 0, 0, LR * 0.76);
        pg.addColorStop(0, '#FEF7B8');
        pg.addColorStop(0.7, '#F8E379');
        pg.addColorStop(1, '#E7CA4C');
        E.circle(0, 0, LR * 0.76, { fill: null, ink: null, seed: 242, amp: 0.4 });
        c.save();
        c.beginPath();
        c.arc(0, 0, LR * 0.76, 0, TAU);
        c.clip();
        c.fillStyle = pg;
        c.fillRect(-LR, -LR, LR * 2, LR * 2);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + 0.2;
          E.stroke([[0, 0], [Math.cos(a) * LR * 0.74, Math.sin(a) * LR * 0.74]], {
            color: '#FFFBDF', w: 2, seed: 243 + i, alpha: 0.95,
          });
        }
        for (let i = 0; i < 10; i++) {
          const a = E.hash(260 + i) * TAU;
          const d = Math.sqrt(E.hash(270 + i)) * LR * 0.66;
          c.save();
          c.globalAlpha = 0.35;
          c.fillStyle = '#FFFDF0';
          c.beginPath();
          c.ellipse(Math.cos(a) * d, Math.sin(a) * d, LR * 0.045, LR * 0.035, 0, 0, TAU);
          c.fill();
          c.restore();
        }
        c.restore();
        /* the waxed rind catches one band of light */
        E.stroke([
          [Math.cos(-1.35) * LR * 0.93, Math.sin(-1.35) * LR * 0.93],
          [Math.cos(-1.02) * LR * 0.96, Math.sin(-1.02) * LR * 0.96],
          [Math.cos(-0.70) * LR * 0.96, Math.sin(-0.70) * LR * 0.96],
        ], {
          color: 'rgba(255,255,255,0.55)', w: LR * 0.07, seed: 244, smooth: true, amp: 0.4,
        });
        c.restore();
        break;
      }
      case 'turmeric': {
        E.powder(x, y, 30 * u, { n: 160, size: 2.4 * u, seed: 250 });
        break;
      }
      case 'salt': {
        /* a small heap of fine grains: a mound, then crystal facets on top */
        E.softShadow(x + 1 * u, y + 10 * u, 27 * u, 13 * u, 0.18);
        c.save();
        const mg = c.createRadialGradient(x - 7 * u, y - 8 * u, 3 * u, x, y, 28 * u);
        mg.addColorStop(0, '#FFFFFF');
        mg.addColorStop(0.6, '#F4F2EB');
        mg.addColorStop(1, '#DDD8CC');
        c.beginPath();
        c.ellipse(x, y + 1 * u, 26 * u, 19 * u, 0, 0, TAU);
        c.fillStyle = mg;
        c.fill();
        c.restore();
        /* facets: each grain catches the light on its upper face */
        for (let i = 0; i < 26; i++) {
          const a = E.hash(260 + i) * TAU;
          const d = Math.sqrt(E.hash(290 + i)) * 23 * u;
          const cx2 = x + Math.cos(a) * d, cy2 = y + Math.sin(a) * d * 0.74;
          const cs = 2.9 * u * (0.7 + E.hash(310 + i) * 0.6);
          const rot2 = E.hash(330 + i) * TAU;
          c.save();
          c.translate(cx2, cy2);
          c.rotate(rot2);
          E.poly([[-cs, -cs * 0.7], [cs * 0.8, -cs], [cs, cs * 0.5], [cs * 0.1, cs], [-cs * 0.8, cs * 0.4]], {
            fill: '#F2F0E9', ink: 'rgba(120,112,98,0.45)', lw: 0.8, seed: 300 + i, smooth: false, amp: 0.22,
          });
          E.poly([[-cs, -cs * 0.7], [cs * 0.8, -cs], [cs * 0.2, -cs * 0.15], [-cs * 0.6, 0]], {
            fill: '#FFFFFF', ink: null, seed: 320 + i, smooth: false, amp: 0.15,
          });
          c.restore();
        }
        /* a few bright specular specks, the tell of salt */
        for (let i = 0; i < 6; i++) {
          const a = E.hash(360 + i) * TAU, d = Math.sqrt(E.hash(380 + i)) * 18 * u;
          c.save();
          c.globalAlpha = 0.9;
          c.fillStyle = '#FFFFFF';
          c.beginPath();
          c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, 1.5 * u, 0, TAU);
          c.fill();
          c.restore();
        }
        break;
      }
      case 'sugar': {
        /* sugar cubes, drawn as a solid with a top face and two sides */
        for (let i = 0; i < 7; i++) {
          const a = E.hash(320 + i) * TAU, d = Math.sqrt(E.hash(350 + i)) * 22 * u;
          const w = 6.4 * u, hh = 3.4 * u;
          c.save();
          c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
          c.save();
          c.globalAlpha = 0.22;
          c.fillStyle = 'rgba(36,26,12,0.8)';
          c.beginPath();
          c.ellipse(w * 0.5, hh * 2.2, w * 1.25, hh * 0.9, 0, 0, TAU);
          c.fill();
          c.restore();
          /* the two vertical sides */
          E.poly([[-w, 0], [0, hh], [0, hh * 3], [-w, hh * 2]], {
            fill: '#DCD6C8', ink: 'rgba(90,84,76,0.6)', lw: 0.9, seed: 400 + i, smooth: false, amp: 0.2,
          });
          E.poly([[0, hh], [w, 0], [w, hh * 2], [0, hh * 3]], {
            fill: '#F2EDE2', ink: 'rgba(90,84,76,0.6)', lw: 0.9, seed: 402 + i, smooth: false, amp: 0.2,
          });
          /* the top catches the light */
          E.poly([[0, -hh], [w, 0], [0, hh], [-w, 0]], {
            fill: '#FFFFFF', ink: 'rgba(90,84,76,0.6)', lw: 0.9, seed: 404 + i, smooth: false, amp: 0.2,
          });
          c.restore();
        }
        break;
      }
      case 'ghee': {
        /* a soft dollop, glossy on top and sitting in its own shadow */
        E.softShadow(x + 3 * u, y + 12 * u, 31 * u, 16 * u, 0.28);
        const blob = E.roundedPoly([
          [x - 26 * u, y + 6 * u], [x - 10 * u, y - 16 * u], [x + 14 * u, y - 14 * u],
          [x + 26 * u, y + 4 * u], [x + 8 * u, y + 20 * u], [x - 14 * u, y + 18 * u],
        ], 10 * u, 6);
        E.poly(blob, { fill: null, ink: P.ink, lw: 2.2, seed: 410, smooth: true, amp: 0.8 });
        c.save();
        E._trace(c, E.roughen(blob, 410, 0.8), true, true);
        c.clip();
        const gg = c.createLinearGradient(x - 22 * u, y - 18 * u, x + 20 * u, y + 18 * u);
        gg.addColorStop(0, '#FCE9A8');
        gg.addColorStop(0.5, P.ghee);
        gg.addColorStop(1, '#D8A93A');
        c.fillStyle = gg;
        c.fillRect(x - 34 * u, y - 26 * u, 70 * u, 52 * u);
        E.circle(x - 8 * u, y - 5 * u, 9 * u, {
          ry: 5 * u, fill: 'rgba(255,252,226,0.75)', ink: null, seed: 411, amp: 0.5,
        });
        c.restore();
        break;
      }
      case 'rava': {
        /* a spooned heap of coarse semolina */
        E.softShadow(x + 2 * u, y + 10 * u, 30 * u, 14 * u, 0.18);
        c.save();
        const rg = c.createRadialGradient(x - 8 * u, y - 10 * u, 4 * u, x, y, 32 * u);
        rg.addColorStop(0, '#FCF5E4');
        rg.addColorStop(0.62, '#F0E0C2');
        rg.addColorStop(1, '#D9C295');
        c.beginPath();
        c.ellipse(x, y + 3 * u, 30 * u, 20 * u, 0, 0, TAU);
        c.fillStyle = rg;
        c.fill();
        c.restore();
        /* granules, each catching the light on its top facet */
        for (let i = 0; i < 34; i++) {
          const a = E.hash(1240 + i) * TAU;
          const d = Math.sqrt(E.hash(1280 + i)) * 27 * u;
          const gx = x + Math.cos(a) * d, gy = y + Math.sin(a) * d * 0.72;
          const gs = 4.2 * u * (0.7 + E.hash(1320 + i) * 0.7);
          const rot = E.hash(1360 + i) * TAU;
          c.save();
          c.translate(gx, gy);
          c.rotate(rot);
          E.poly([
            [-gs, -gs * 0.5], [gs * 0.7, -gs * 0.8], [gs, gs * 0.4], [-gs * 0.6, gs * 0.8],
          ], {
            fill: E.hash(1400 + i) < 0.25 ? '#DCC08A' : '#F6EBD3',
            ink: 'rgba(140,112,74,0.35)', lw: 0.9,
            seed: 1420 + i, smooth: false, amp: 0.2,
          });
          c.restore();
        }
        break;
      }
      case 'poha': {
        /* nine flakes on a ring, so every one is legible */
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU + 0.35;
          const d = (i % 2 ? 24 : 12) * u;
          flake(
            x + Math.cos(a) * d, y + Math.sin(a) * d * 0.92,
            20 * u * (0.85 + E.hash(430 + i) * 0.3),
            a + E.hash(450 + i) * 0.6, 420 + i * 11
          );
        }
        break;
      }
      case 'water': {
        /* a droplet: darker at the rim, bright in the belly, one sharp glint */
        E.softShadow(x + 2 * u, y + 16 * u, 20 * u, 8 * u, 0.22);
        const drop = E.roundedPoly([
          [x, y - 26 * u], [x + 18 * u, y + 2 * u], [x + 12 * u, y + 18 * u],
          [x, y + 24 * u], [x - 12 * u, y + 18 * u], [x - 18 * u, y + 2 * u],
        ], 8 * u, 6);
        E.poly(drop, { fill: null, ink: P.ink, lw: 2.2, seed: 490, smooth: true, amp: 0.6 });
        c.save();
        E._trace(c, E.roughen(drop, 490, 0.6), true, true);
        c.clip();
        const dg = c.createRadialGradient(x - 7 * u, y - 8 * u, 2 * u, x, y + 4 * u, 30 * u);
        dg.addColorStop(0, 'rgba(255,255,255,0.92)');
        dg.addColorStop(0.45, E.tint(P.water, 0.35));
        dg.addColorStop(1, E.tint(P.water, -0.16));
        c.fillStyle = dg;
        c.fillRect(x - 22 * u, y - 30 * u, 44 * u, 58 * u);
        c.restore();
        E.circle(x - 6 * u, y + 4 * u, 4.6 * u, {
          fill: '#FFFFFF', ink: null, alpha: 0.8, seed: 491, amp: 0.3,
        });
        break;
      }
      default:
        E.circle(x, y, 22 * u, { fill: P.muted, ink: P.ink, lw: 2, seed: 499, amp: 0.8 });
    }
  };

  /* ================================================================ utensils */

  /** spoonTop — a spoon with the bowl at (x,y), handle toward angle `ang`. */
  E.spoonTop = function (x, y, ang, len, s, o) {
    o = o || {};
    const c = E.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(ang);

    /* the spoon casts a shadow onto the food below it */
    E.softShadow(0.06 * s, 0.11 * s, 0.50 * s, 0.38 * s, 0.26);

    /* handle: a steel shaft with a lit edge */
    E.stroke([[0, 0], [len, 0]], { color: P.ink, w: 0.20 * s, seed: 600, amp: 0.5 });
    E.stroke([[0, 0], [len, 0]], { color: P.steel, w: 0.13 * s, seed: 600, amp: 0.5 });
    E.stroke([[-0.01 * s, -0.035 * s], [len, -0.035 * s]], {
      color: 'rgba(255,255,255,0.55)', w: 0.035 * s, seed: 603, amp: 0.3,
    });

    /* bowl */
    E.circle(0, 0, 0.40 * s, {
      ry: 0.30 * s, fill: P.steel, ink: P.ink, lw: 0.055 * s, seed: 601, amp: 0.5,
    });
    c.save();
    c.beginPath();
    c.ellipse(0, 0, 0.365 * s, 0.265 * s, 0, 0, TAU);
    c.clip();
    const g = c.createLinearGradient(-0.3 * s, -0.25 * s, 0.3 * s, 0.25 * s);
    g.addColorStop(0, '#F6F9FA');
    g.addColorStop(0.45, o.fill || '#CFD6D9');
    g.addColorStop(1, '#8B9498');
    c.fillStyle = g;
    c.fillRect(-0.5 * s, -0.4 * s, 1.0 * s, 0.8 * s);
    c.restore();
    /* the shallow well in the middle */
    E.circle(-0.04 * s, -0.03 * s, 0.24 * s, {
      ry: 0.15 * s, fill: 'rgba(255,255,255,0.34)', ink: null, seed: 602, amp: 0.4,
    });
    c.restore();
  };

  /** spatulaTop — flat blade at (x,y), handle toward `ang`. */
  E.spatulaTop = function (x, y, ang, len, s, o) {
    o = o || {};
    const c = E.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    E.stroke([[0.2 * s, 0], [len, 0]], { color: P.ink, w: 0.20 * s, seed: 610, amp: 0.5 });
    E.stroke([[0.2 * s, 0], [len, 0]], { color: o.handle || P.ink, w: 0.13 * s, seed: 610, amp: 0.5 });
    E.poly(E.rrPts(-0.62 * s, -0.30 * s, 1.05 * s, 0.60 * s, 0.16 * s), {
      fill: o.fill || '#4A4A50', ink: P.ink, lw: 0.05 * s, seed: 611, smooth: true, amp: 0.6,
    });
    E.poly(E.rrPts(-0.52 * s, -0.20 * s, 0.80 * s, 0.16 * s, 0.07 * s), {
      fill: 'rgba(255,255,255,0.16)', ink: null, seed: 612, smooth: true, amp: 0.4,
    });
    c.restore();
  };

  /** ladleTop — a deep round ladle at (x,y), handle toward `ang`. */
  E.ladleTop = function (x, y, ang, len, s, o) {
    o = o || {};
    const c = E.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    E.stroke([[0.2 * s, 0], [len, 0]], { color: P.ink, w: 0.18 * s, seed: 620, amp: 0.5 });
    E.stroke([[0.2 * s, 0], [len, 0]], { color: P.steel, w: 0.11 * s, seed: 620, amp: 0.5 });
    E.circle(0, 0, 0.42 * s, {
      fill: P.steel, ink: P.ink, lw: 0.06 * s, seed: 621, amp: 0.6,
    });
    E.circle(0, 0, 0.30 * s, {
      fill: o.fill || '#9AA3A7', ink: null, seed: 622, amp: 0.5,
    });
    c.restore();
  };

  /** kettleTop — a small steel kettle, spout toward `ang`. */
  E.kettleTop = function (x, y, ang, s, o) {
    o = o || {};
    const c = E.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    E.stroke([[0.3 * s, 0], [1.05 * s, -0.18 * s]], {
      color: P.ink, w: 0.20 * s, seed: 630, amp: 0.5,
    });
    E.stroke([[0.3 * s, 0], [1.05 * s, -0.18 * s]], {
      color: P.steel, w: 0.12 * s, seed: 630, amp: 0.5,
    });
    E.circle(0, 0, 0.52 * s, { fill: P.steel, ink: P.ink, lw: 0.06 * s, seed: 631, amp: 0.7 });
    E.circle(0, 0, 0.40 * s, { fill: '#B9C1C5', ink: null, seed: 632, amp: 0.6 });
    E.circle(-0.12 * s, -0.08 * s, 0.16 * s, {
      fill: 'rgba(255,255,255,0.5)', ink: null, seed: 633, amp: 0.4,
    });
    c.restore();
  };

  /* ================================================================== hands */

  /**
   * handTop — a hand from above, wrist at (x, y), fingers toward -y before
   * rotation. o.rot turns the whole hand (radians). o.flip mirrors it.
   */
  E.handTop = function (x, y, s, o) {
    o = o || {};
    const c = E.ctx;
    const skin = o.skin || P.skin;
    const skinDk = o.skinDk || P.skinDk;
    const ink = o.ink || P.ink;
    const lw = o.lw == null ? 3 : o.lw;

    c.save();
    c.translate(x, y);
    if (o.rot) c.rotate(o.rot);
    if (o.flip) c.scale(-1, 1);

    /* the hand hovers over the pan: its shadow falls down and to the right */
    E.softShadow(0.16 * s, 0.24 * s, 0.98 * s, 1.32 * s, 0.34);

    /* forearm, running off the edge of frame */
    E.stroke([[0, 1.35 * s], [0, 0.10 * s]], {
      color: ink, w: 0.50 * s, seed: 700, amp: 0.6,
    });
    E.stroke([[0, 1.35 * s], [0, 0.10 * s]], {
      color: skin, w: 0.41 * s, seed: 700, amp: 0.6,
    });
    /* lit strip on one side of the arm, shadow on the other */
    E.stroke([[-0.11 * s, 1.30 * s], [-0.11 * s, 0.16 * s]], {
      color: E.tint(skin, 0.50, 0.55), w: 0.10 * s, seed: 701, amp: 0.5,
    });
    E.stroke([[0.12 * s, 1.30 * s], [0.12 * s, 0.18 * s]], {
      color: skinDk, w: 0.09 * s, seed: 702, amp: 0.5, alpha: 0.50,
    });

    /* fingers first, so the palm covers their roots */
    const f = [
      [-0.215, 0.40, 0.150],
      [-0.072, 0.46, 0.152],
      [0.072, 0.44, 0.150],
      [0.212, 0.36, 0.140],
    ];
    for (let i = 0; i < f.length; i++) {
      const [fx, len, w] = f[i];
      const tipX = fx * s * (1 + 0.06 * (i - 1.5));
      const tipY = -0.50 * s - len * s;
      E.stroke([[fx * s, -0.50 * s], [tipX, tipY]], {
        color: ink, w: w * s + 5, seed: 710 + i, amp: 0.5,
      });
      E.stroke([[fx * s, -0.50 * s], [tipX, tipY]], {
        color: skin, w: w * s, seed: 710 + i, amp: 0.5,
      });
      /* the lit edge of the finger */
      E.stroke([
        [fx * s - w * s * 0.24, -0.52 * s],
        [tipX - w * s * 0.24, tipY + w * s * 0.45],
      ], {
        color: E.tint(skin, 0.58, 0.55), w: w * s * 0.30, seed: 713 + i, amp: 0.4,
      });
      /* a nail at the tip */
      c.save();
      c.globalAlpha = 0.42;
      c.fillStyle = E.tint(skin, 0.78);
      c.beginPath();
      c.ellipse(tipX, tipY + w * s * 0.46, w * s * 0.34, w * s * 0.26, 0, 0, TAU);
      c.fill();
      c.restore();
    }

    /* palm */
    const palm = E.rrPts(-0.31 * s, -0.56 * s, 0.62 * s, 0.62 * s, 0.20 * s);
    E.poly(palm, { fill: skin, ink, lw, seed: 720, smooth: true, amp: 0.6 });

    /* the palm is rounded, so light rolls across it */
    c.save();
    E._trace(c, E.roughen(palm, 720, 0.3), true, true);
    c.clip();
    const pg = c.createLinearGradient(-0.30 * s, -0.60 * s, 0.28 * s, 0.06 * s);
    pg.addColorStop(0, 'rgba(255,255,255,0.32)');
    pg.addColorStop(0.48, 'rgba(255,255,255,0.03)');
    pg.addColorStop(1, 'rgba(118,58,18,0.28)');
    c.fillStyle = pg;
    c.fillRect(-0.42 * s, -0.72 * s, 0.90 * s, 0.92 * s);
    /* knuckle creases */
    for (let i = 0; i < 3; i++) {
      E.stroke([
        [-0.20 * s + i * 0.16 * s, -0.46 * s],
        [-0.17 * s + i * 0.16 * s, -0.34 * s],
      ], {
        color: E.tint(skin, -0.50, 0.26), w: Math.max(1.5, 0.012 * s),
        seed: 725 + i, alpha: 0.8,
      });
    }
    c.restore();

    /* thumb, folded across */
    const thumb = [[-0.28 * s, -0.30 * s], [-0.40 * s, -0.60 * s], [-0.34 * s, -0.78 * s]];
    E.stroke(thumb, { color: ink, w: 0.17 * s + 5, seed: 730, smooth: true, amp: 0.5 });
    E.stroke(thumb, { color: skin, w: 0.17 * s, seed: 730, smooth: true, amp: 0.5 });
    E.stroke([
      [-0.31 * s, -0.36 * s], [-0.42 * s, -0.62 * s], [-0.37 * s, -0.76 * s],
    ], {
      color: E.tint(skin, 0.55, 0.45), w: 0.055 * s, seed: 731, smooth: true, amp: 0.4,
    });

    c.restore();
  };

  /**
   * handSpoon — the most used pose in a recipe: a hand holding a spoon, the
   * blade down in the pan. (x,y) is the wrist; `ang` is the direction the arm
   * arrives from, pointing at the pan.
   */
  E.handSpoon = function (x, y, ang, s, o) {
    o = o || {};
    const reach = o.reach == null ? 1.85 : o.reach;
    const bx = x + Math.cos(ang) * reach * s;
    const by = y + Math.sin(ang) * reach * s;
    E.spoonTop(bx, by, ang + Math.PI, reach * s - 0.55 * s, s, o);
    E.handTop(x, y, s, { rot: ang + Math.PI / 2, skin: o.skin });
  };

  /** handBowl — a bowl at the fist, tipped toward the pan. */
  E.handBowl = function (x, y, ang, s, o) {
    o = o || {};
    const reach = o.reach == null ? 1.15 : o.reach;
    const bx = x + Math.cos(ang) * reach * s;
    const by = y + Math.sin(ang) * reach * s;
    const r = (o.r == null ? 0.62 : o.r) * s;

    E.bowlTop(bx, by, r, { fill: o.bowlFill, seed: 760 });
    if (o.contents) {
      E.circle(bx, by + r * 0.04, r * 0.62, {
        fill: o.contents, ink: null, seed: 761, amp: 1.0,
      });
      /* a heap, so the bowl reads as full */
      E.circle(bx - r * 0.14, by - r * 0.10, r * 0.32, {
        fill: o.contents, ink: null, alpha: 0.9, seed: 762, amp: 1.0,
      });
    }
    E.handTop(x, y, s, { rot: ang + Math.PI / 2, skin: o.skin });
  };

  /** handPinch — thumb and finger, dropping a pinch of something. */
  E.handPinch = function (x, y, ang, s, o) {
    o = o || {};
    const px = x + Math.cos(ang) * 1.55 * s;
    const py = y + Math.sin(ang) * 1.55 * s;
    E.handTop(x, y, s, { rot: ang + Math.PI / 2, skin: o.skin });
    if (o.contents) {
      E.circle(px, py, 0.13 * s, {
        fill: o.contents, ink: null, seed: 770, amp: 0.7,
      });
    }
  };

  /** handLemon — a lemon half at the fist, squeezed over the pan. */
  E.handLemon = function (x, y, ang, s, o) {
    o = o || {};
    const lx = x + Math.cos(ang) * 1.25 * s;
    const ly = y + Math.sin(ang) * 1.25 * s;
    const c = E.ctx;
    c.save();
    c.translate(lx, ly);
    c.rotate(ang + Math.PI / 2);
    /* a lemon half, cut face up: rind, pith, segments, juice */
    const LR = 0.62 * s;
    c.save();
    c.globalAlpha = 0.35;
    c.fillStyle = 'rgba(30,20,6,0.6)';
    c.beginPath();
    c.ellipse(LR * 0.12, LR * 0.16, LR * 1.02, LR * 0.96, 0, 0, TAU);
    c.fill();
    c.restore();

    const rindG = c.createRadialGradient(-LR * 0.3, -LR * 0.35, LR * 0.1, 0, 0, LR);
    rindG.addColorStop(0, '#F7DF70');
    rindG.addColorStop(0.7, '#E6C22E');
    rindG.addColorStop(1, '#C79A18');
    const ring = (rr) => {
      const p = [];
      for (let k = 0; k < 26; k++) {
        const a = (k / 26) * TAU;
        p.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      return p;
    };
    E._trace(c, ring(LR), true, true);
    c.fillStyle = rindG;
    c.fill();
    c.lineWidth = 2.6;
    c.strokeStyle = 'rgba(110,80,10,0.8)';
    c.stroke();

    E.circle(0, 0, LR * 0.86, { fill: '#FFF8D8', ink: null, seed: 781, amp: 0.4 });

    const pulpG = c.createRadialGradient(0, 0, LR * 0.05, 0, 0, LR * 0.78);
    pulpG.addColorStop(0, '#FDF4AC');
    pulpG.addColorStop(0.75, '#F7E176');
    pulpG.addColorStop(1, '#E9CC4A');
    c.save();
    E._trace(c, ring(LR * 0.78), true, true);
    c.fillStyle = pulpG;
    c.fill();
    c.restore();

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.2;
      E.stroke([[0, 0], [Math.cos(a) * LR * 0.76, Math.sin(a) * LR * 0.76]], {
        color: '#FFFCE4', w: 2.2, seed: 783 + i, alpha: 0.9,
      });
    }
    for (let i = 0; i < 12; i++) {
      const a = E.hash(790 + i) * TAU;
      const d = Math.sqrt(E.hash(810 + i)) * LR * 0.68;
      c.save();
      c.globalAlpha = 0.4;
      c.fillStyle = '#FFFDF0';
      c.beginPath();
      c.ellipse(Math.cos(a) * d, Math.sin(a) * d, LR * 0.045, LR * 0.035, 0, 0, TAU);
      c.fill();
      c.restore();
    }
    E.stroke([[-LR * 0.5, -LR * 0.55], [-LR * 0.2, -LR * 0.72], [LR * 0.1, -LR * 0.74]], {
      color: 'rgba(255,255,255,0.5)', w: LR * 0.08, seed: 830, smooth: true, amp: 0.3,
    });
    c.restore();
    E.handTop(x, y, s, { rot: ang + Math.PI / 2, skin: o.skin });
  };

  /* ================================================================ effects */

  /**
   * steamTop — steam seen from above: soft puffs that swell and fade as they
   * rise toward the camera. Cheap, deterministic, no blur filter.
   */
  E.steamTop = function (x, y, r, t, o) {
    o = o || {};
    const n = o.n || 7;
    const seed = o.seed == null ? 850 : o.seed;
    for (let i = 0; i < n; i++) {
      const ph = E.frac(t * (o.speed || 0.42) + i / n);
      const a = E.hash(seed + i * 2.7) * TAU;
      const d = Math.sqrt(E.hash(seed + 40 + i * 1.3)) * r * 0.7;
      const rr = r * (0.10 + ph * 0.26);
      E.circle(x + Math.cos(a) * d + Math.sin(ph * 5 + i) * 8, y + Math.sin(a) * d - ph * r * 0.12, rr, {
        fill: o.fill || 'rgba(255,255,255,0.55)',
        ink: null,
        alpha: (1 - ph) * (o.alpha == null ? 0.34 : o.alpha),
        seed: seed + 60 + i,
        amp: 1.0,
      });
    }
  };

  /**
   * splutter — seeds jumping in hot fat. ph drives a little hop; the piece is
   * only drawn while it is in the air, so it reads as a pop, not a jiggle.
   */
  E.splutter = function (x, y, r, t, o) {
    o = o || {};
    const n = o.n || 7;
    const seed = o.seed == null ? 870 : o.seed;
    for (let i = 0; i < n; i++) {
      const ph = E.frac(t * (o.speed || 1.6) + i / n);
      const a = E.hash(seed + i * 4.1) * TAU;
      const d = Math.sqrt(E.hash(seed + 30 + i * 2.3)) * r * 0.7;
      const hop = Math.sin(ph * Math.PI) * r * 0.16;
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d - hop;
      E.circle(px, py, (o.size || 5) * (1 - ph * 0.3), {
        fill: o.fill || '#7A4E28', ink: null, alpha: 1 - ph * 0.6,
        seed: seed + 50 + i, amp: 0.3,
      });
      E.circle(px + 1, py + hop * 0.10 + 3, (o.size || 5) * 0.9, {
        ry: 1.6, fill: 'rgba(0,0,0,0.16)', ink: null, alpha: 1 - ph, seed: seed + 70 + i, amp: 0.2,
      });
    }
  };

  /** pourStream — a thin stream from a source to the pan, with droplets. */
  E.pourStream = function (x0, y0, x1, y1, k, o) {
    o = o || {};
    if (k <= 0.01) return;
    const steps = 7;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const f = (i / steps) * k;
      pts.push([
        E.lerp(x0, x1, f) + Math.sin(f * 9) * (o.wave || 4),
        E.lerp(y0, y1, f),
      ]);
    }
    E.stroke(pts, {
      color: o.ink || 'rgba(120,84,16,0.55)', w: (o.w || 10) + 5, seed: 890, smooth: true, amp: 0.5,
    });
    E.stroke(pts, {
      color: o.col || P.ghee, w: o.w || 10, seed: 890, smooth: true, amp: 0.5,
    });
    /* a wet highlight down the middle of the stream, so it reads against the fat */
    E.stroke(pts.map((p) => [p[0], p[1] - (o.w || 10) * 0.18]), {
      color: 'rgba(255,252,226,0.70)', w: (o.w || 10) * 0.30, seed: 893, smooth: true, amp: 0.3,
    });

    /* where it lands: a splash ring and a couple of droplets */
    const head = pts[pts.length - 1];
    if (k > 0.75) {
      const sp = (k - 0.75) / 0.25;
      E.circle(head[0], head[1], (o.w || 10) * (0.5 + sp * 1.6), {
        fill: null, ink: E.tint(o.col || P.ghee, -0.25, 0.55), lw: 2.5,
        seed: 894, amp: 0.6, alpha: 1 - sp * 0.5,
      });
    }
    for (let i = 0; i < 2; i++) {
      E.circle(head[0] + (i - 0.5) * 10, head[1] + 8 + i * 6, (o.w || 10) * 0.30, {
        fill: o.col || P.ghee, ink: 'rgba(120,84,16,0.35)', lw: 1,
        alpha: 0.95, seed: 891 + i, amp: 0.4,
      });
    }
  };

  /* ===================================================================== UI */

  /**
   * stepBar — the label strip under the pan: a cream band, a bold step name,
   * an amount in brown, and the step counter on the right.
   * { label, amount, n, total, y, h, alpha, size }
   */
  E.stepBar = function (o) {
    o = o || {};
    const c = E.ctx;
    const y = o.y == null ? 1330 : o.y;
    const h = o.h || 128;
    const a = o.alpha == null ? 1 : o.alpha;
    if (a <= 0.001) return;

    c.save();
    c.globalAlpha = a;

    /* band + hairline */
    c.fillStyle = o.fill || 'rgba(247,243,233,0.90)';
    c.fillRect(0, y, E.W, h);
    c.fillStyle = 'rgba(27,25,21,0.85)';
    c.fillRect(0, y, E.W, 3);
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.fillRect(0, y + h - 3, E.W, 3);

    const size = o.size || 54;
    const base = y + h / 2 + 2;

    c.font = `800 ${size}px "Segoe UI", system-ui, -apple-system, Arial, sans-serif`;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillStyle = o.ink || P.ink;
    const label = String(o.label || '').toUpperCase();
    c.fillText(label, 44, base);
    const w = c.measureText(label).width;

    if (o.amount) {
      c.font = `700 ${Math.round(size * 0.78)}px "Segoe UI", system-ui, -apple-system, Arial, sans-serif`;
      c.fillStyle = o.amountCol || '#94662F';
      c.fillText(o.amount, 44 + w + 20, base + 2);
    }

    if (o.n && o.total) {
      c.font = `800 ${Math.round(size * 0.62)}px "Segoe UI", system-ui, -apple-system, Arial, sans-serif`;
      c.textAlign = 'right';
      c.fillStyle = 'rgba(27,25,21,0.55)';
      c.fillText(`${o.n}/${o.total}`, E.W - 40, base);
    }
    c.restore();
  };

  /**
   * timerCard — the "SIMMER / 5 MINUTES" card that interrupts a recipe.
   * k is the pop-in scale (use E.backOut(E.seg(...))).
   */
  E.timerCard = function (k, o) {
    o = o || {};
    if (k <= 0.01) return;
    const c = E.ctx;
    const cx = o.x == null ? E.W / 2 : o.x;
    const cy = o.y == null ? 900 : o.y;
    const w = (o.w || 560) * k;
    const h = (o.h || 300) * k;

    c.save();
    c.translate(cx, cy);
    c.rotate(o.rot || 0);

    c.shadowColor = 'rgba(30,20,10,0.35)';
    c.shadowBlur = 26;
    c.shadowOffsetY = 10;
    E.rr(-w / 2, -h / 2, w, h, 26, { fill: '#FFFFFF', ink: null, seed: 950 });
    c.shadowColor = 'transparent';

    E.rr(-w / 2, -h / 2, w, h, 26, {
      fill: null, ink: 'rgba(27,25,21,0.18)', lw: 3, seed: 951,
    });

    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = P.ink;
    c.font = `800 ${Math.round(52 * k)}px "Segoe UI", system-ui, -apple-system, Arial, sans-serif`;
    c.fillText(String(o.big || 'SIMMER').toUpperCase(), 0, -h * 0.10);
    c.fillStyle = '#94662F';
    c.font = `700 ${Math.round(44 * k)}px "Segoe UI", system-ui, -apple-system, Arial, sans-serif`;
    c.fillText(String(o.small || '5 MINUTES').toUpperCase(), 0, h * 0.20);
    c.restore();
  };
})();

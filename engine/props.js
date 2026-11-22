/* =============================================================================
   props.js — reusable set pieces
   -----------------------------------------------------------------------------
   Properties are drawn as flat shapes with an ink outline, then wobbled by the
   boil. Keep every prop simple enough to read at thumbnail size.
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;

  /* ---------------------------------------------------------- brand mark */
  /* The logo triangle: wide at the top, rounded point down. One shape, reused
     on chests, labels and the end card, so the brand is always the same wedge. */
  E.brandMark = function (x, y, s, colour, inkW) {
    const pts = E.roundedPoly([
      [x - s * 0.95, y - s * 0.70],
      [x + s * 0.95, y - s * 0.70],
      [x, y + s],
    ], s * 0.20, 5);
    E.poly(pts, { fill: colour || P.gold, ink: colour ? null : P.ink, lw: inkW || s * 0.16, seed: 61, smooth: false });
  };

  /* --------------------------------------------------------------- table */
  E.propTable = function (x, y, w, h) {
    E.poly(E.rrPts(x, y, w, h * 0.16, 10), { fill: P.jaggery, ink: P.ink, lw: 5, seed: 62, smooth: true });
    E.rect(x + w * 0.12, y + h * 0.16, w * 0.06, h * 0.84, { fill: P.jaggery, ink: P.ink, lw: 4, seed: 63 });
    E.rect(x + w * 0.82, y + h * 0.16, w * 0.06, h * 0.84, { fill: P.jaggery, ink: P.ink, lw: 4, seed: 64 });
  };

  /* ----------------------------------------------------------------- pot */
  E.propPot = function (x, y, s, t, o) {
    o = o || {};
    const rimW = s * 1.15;
    const body = [
      [x - rimW, y],
      [x - rimW * 0.92, y + s * 0.55],
      [x - rimW * 0.55, y + s * 1.0],
      [x, y + s * 1.12],
      [x + rimW * 0.55, y + s * 1.0],
      [x + rimW * 0.92, y + s * 0.55],
      [x + rimW, y],
    ];
    E.poly(body, { fill: o.col || P.iron, ink: P.ink, lw: 6, seed: 65, smooth: true, amp: 1.6 });

    // rim + contents
    E.poly(E.arcPts(x, y, rimW, s * 0.22, 0, Math.PI * 2, 22), {
      fill: o.liquid || P.turmeric, ink: P.ink, lw: 6, seed: 66, amp: 1.4,
    });

    // handles
    E.stroke([[x - rimW, y + s * 0.06], [x - rimW * 1.32, y + s * 0.1], [x - rimW * 1.3, y + s * 0.34]],
      { color: P.ink, w: 9, seed: 67 });
    E.stroke([[x + rimW, y + s * 0.06], [x + rimW * 1.32, y + s * 0.1], [x + rimW * 1.3, y + s * 0.34]],
      { color: P.ink, w: 9, seed: 68 });

    E.steam(x - s * 0.35, y - s * 0.18, s * 0.55, t, { n: 3, speed: 0.5, alpha: 0.38 });
  };

  /* --------------------------------------------------------------- brick */
  E.propCube = function (x, y, s, o) {
    o = o || {};
    const pts = E.rrPts(x - s / 2, y - s / 2, s, s, s * 0.2);
    E.poly(pts, { fill: o.col || P.jaggery, ink: P.ink, lw: s * 0.09, seed: o.seed || 70, smooth: true });
    // grain strokes
    E.stroke([[x - s * 0.22, y - s * 0.05], [x + s * 0.1, y + s * 0.02]],
      { color: P.ink, w: s * 0.05, seed: 71, alpha: 0.35 });
    E.stroke([[x - s * 0.1, y + s * 0.26], [x + s * 0.24, y + s * 0.14]],
      { color: P.ink, w: s * 0.05, seed: 72, alpha: 0.3 });

    if (o.face !== false) {
      E.circle(x - s * 0.17, y - s * 0.1, s * 0.045, { fill: P.ink, ink: null, seed: 73, amp: 0.3 });
      E.circle(x + s * 0.17, y - s * 0.1, s * 0.045, { fill: P.ink, ink: null, seed: 74, amp: 0.3 });
      E.stroke(E.arcPts(x, y + s * 0.02, s * 0.1, s * 0.07, Math.PI * 0.15, Math.PI * 0.85, 8),
        { color: P.ink, w: s * 0.035, seed: 75 });
    }
  };

  /* ---------------------------------------------------------------- jar */
  E.propJar = function (x, y, s, fill) {
    const w = s * 0.9;
    E.poly(E.rrPts(x - w / 2, y - s * 0.05, w, s, s * 0.16),
      { fill: fill || P.turmeric, ink: P.ink, lw: 5, seed: 80, smooth: true });
    E.poly(E.rrPts(x - w * 0.36, y - s * 0.28, w * 0.72, s * 0.26, s * 0.06),
      { fill: P.muted, ink: P.ink, lw: 5, seed: 81, smooth: true });
    E.poly(E.rrPts(x - w * 0.5, y + s * 0.62, w, s * 0.2, s * 0.05),
      { fill: P.cream, ink: P.ink, lw: 4, seed: 82, smooth: true });
  };

  /* -------------------------------------------------------------- pouch */
  E.propPouch = function (x, y, s, o) {
    o = o || {};
    const w = s * 1.15;
    const h = s * 1.45;
    const top = y - h;

    E.poly(E.rrPts(x - w / 2, top, w, h, s * 0.1), {
      fill: o.col || '#D9C7A3', ink: P.ink, lw: 6, seed: 90, smooth: true,
    });
    // top seal
    E.rect(x - w / 2, top, w, s * 0.18, { fill: P.gold, ink: P.ink, lw: 4, seed: 91 });
    // label
    E.poly(E.rrPts(x - w * 0.4, top + s * 0.34, w * 0.8, s * 0.72, s * 0.06), {
      fill: o.label || P.forest, ink: null, seed: 92, smooth: true,
    });
    E.brandMark(x, top + s * (o.sub ? 0.58 : 0.62), s * 0.16, P.gold, 0);
    E.kicker(o.text || 'PARAM KISAN', {
      x, y: top + s * (o.sub ? 0.79 : 0.86), size: s * 0.12, fill: P.cream, spacing: 1,
    });
    if (o.sub) {
      E.kicker(o.sub, {
        x, y: top + s * 0.975, size: s * 0.075, fill: P.cream, spacing: 2,
      });
    }
  };

  /* ---------------------------------------------------------- sugar sack */
  E.propSugar = function (x, y, s) {
    const w = s * 1.15;
    const h = s * 1.15;
    const top = y - h;

    /* sack: pinched at the neck, wider at the base */
    E.poly([
      [x - w * 0.18, top + s * 0.20],
      [x + w * 0.18, top + s * 0.20],
      [x + w * 0.50, top + h * 0.58],
      [x + w * 0.46, y],
      [x - w * 0.46, y],
      [x - w * 0.50, top + h * 0.58],
    ], { fill: '#FCFCFA', ink: P.ink, lw: 6, seed: 95, smooth: true, amp: 1.0 });

    /* cinch */
    E.stroke([[x - w * 0.23, top + s * 0.22], [x + w * 0.23, top + s * 0.22]],
      { color: P.muted, w: s * 0.07, seed: 96 });

    /* heaped granules spilling over the mouth of the sack */
    E.poly(E.arcPts(x, top + s * 0.24, w * 0.30, s * 0.22, Math.PI, Math.PI * 2, 12),
      { fill: '#FFFFFF', ink: P.ink, lw: 4, seed: 97, smooth: true });

    /* a couple of stray granules */
    for (let i = 0; i < 3; i++) {
      const t = i / 3;
      E.circle(x - w * 0.24 + t * w * 0.1, top + s * (0.06 - t * 0.10), s * 0.035,
        { fill: '#FFFFFF', ink: P.ink, lw: 2, seed: 101 + i, amp: 0.4 });
    }
  };

  /* ------------------------------------------------------------ kundi */
  /* The stone grinding bowl. (x, y) is the centre of the rim. The powder heap
     is deliberately tall: it is the colour of the story, and it has to read at
     thumbnail size. */
  E.propKundi = function (x, y, s, o) {
    o = o || {};
    const r = s * 0.5;
    const h = s * 0.36;
    const seed = o.seed == null ? 470 : o.seed;
    const powder = o.powder || P.brick;

    E.poly([
      [x - r, y],
      [x - r * 0.93, y + h * 0.44],
      [x - r * 0.64, y + h * 0.86],
      [x, y + h],
      [x + r * 0.64, y + h * 0.86],
      [x + r * 0.93, y + h * 0.44],
      [x + r, y],
    ], { fill: o.stone || '#6E675C', ink: P.ink, lw: 6, seed, smooth: true, amp: 1.2 });

    /* two chisel marks: it should read as stone, not plastic */
    E.stroke([[x - r * 0.62, y + h * 0.30], [x - r * 0.40, y + h * 0.38]],
      { color: P.ink, w: 3, seed: seed + 1, alpha: 0.20 });
    E.stroke([[x + r * 0.24, y + h * 0.66], [x + r * 0.48, y + h * 0.60]],
      { color: P.ink, w: 3, seed: seed + 2, alpha: 0.16 });

    /* rim, then the powder inside it */
    E.circle(x, y, r, {
      ry: s * 0.17, fill: o.rim || '#847C6E', ink: P.ink, lw: 6, seed: seed + 3, amp: 1.1,
    });
    E.circle(x, y + s * 0.015, r * 0.80, {
      ry: s * 0.130, fill: powder, ink: null, seed: seed + 4, amp: 0.8,
    });

    if (o.heap !== false) {
      const lift = o.lift == null ? 1 : o.lift;
      const mound = E.roundedPoly([
        [x - r * 0.74, y + s * 0.035],
        [x - r * 0.48, y - s * 0.13 * lift],
        [x - r * 0.20, y - s * 0.27 * lift],
        [x + r * 0.12, y - s * 0.31 * lift],
        [x + r * 0.46, y - s * 0.20 * lift],
        [x + r * 0.74, y + s * 0.035],
      ], 0.10 * s, 6);
      E.poly(mound, { fill: powder, ink: null, seed: seed + 5, smooth: true, amp: 1.1 });

      /* a soft top-light, so the heap is a heap and not a puddle */
      E.circle(x - r * 0.10, y - s * 0.20 * lift, r * 0.36, {
        ry: s * 0.045, fill: '#FFFFFF', ink: null, alpha: 0.20,
        seed: seed + 6, amp: 0.6,
      });

      /* grains scattered by the seeded hash — never Math.random */
      for (let i = 0; i < 12; i++) {
        const gx = x - r * 0.62 + (i % 5) * r * 0.30 + E.hash(seed + i) * 9;
        const gy = y + s * 0.015 - E.hash(seed + 20 + i) * s * 0.29 * lift;
        E.circle(gx, gy, s * 0.012,
          { fill: P.ink, ink: null, alpha: 0.20, seed: seed + 30 + i, amp: 0.3 });
      }

      /* the front lip, redrawn over the heap so the powder stays in the bowl */
      E.stroke(E.arcPts(x, y, r * 0.985, s * 0.165, 0, Math.PI, 18),
        { color: P.ink, w: 6, seed: seed + 7, smooth: true, amp: 0.8 });
      E.stroke(E.arcPts(x, y - 2, r * 0.94, s * 0.150, 0, Math.PI, 18),
        { color: o.rim || '#847C6E', w: 4, seed: seed + 8, smooth: true, amp: 0.8 });
    }
  };

  /* ----------------------------------------------------------- pestle */
  /* Drawn last so the head sits inside the powder. (hx,hy) is the grip. */
  E.propPestle = function (hx, hy, tx, ty, s) {
    const seed = 478;
    E.stroke([[hx, hy], [tx, ty]], { color: P.ink, w: s * 0.15, seed, amp: 0.8 });
    E.stroke([[hx, hy], [tx, ty]], { color: '#8B6A44', w: s * 0.10, seed, amp: 0.8 });
    E.stroke([
      [hx + (tx - hx) * 0.18, hy + (ty - hy) * 0.18],
      [hx + (tx - hx) * 0.80, hy + (ty - hy) * 0.80],
    ], { color: '#A9855A', w: s * 0.035, seed: seed + 1, alpha: 0.7 });
    E.circle(tx, ty, s * 0.17, {
      ry: s * 0.13, fill: '#79716A', ink: P.ink, lw: s * 0.05, seed: seed + 2, amp: 0.7,
    });
  };

  /* ----------------------------------------------------------- chilli */
  /* A dried chilli: stem at the top, bent body tapering to a point. `s` is the
     body length. Wrap it in a translate/rotate to lay one on the counter. */
  E.propChilli = function (x, y, s, o) {
    o = o || {};
    const c = E.ctx;
    const seed = o.seed == null ? 480 : o.seed;

    c.save();
    c.translate(x, y);
    if (o.rot) c.rotate(o.rot);
    if (o.flip) c.scale(-1, 1);

    const body = E.roundedPoly([
      [-0.10 * s, -0.44 * s],
      [0.10 * s, -0.44 * s],
      [0.17 * s, -0.16 * s],
      [0.16 * s, 0.18 * s],
      [0.10 * s, 0.42 * s],
      [0.02 * s, 0.56 * s],
      [-0.06 * s, 0.44 * s],
      [-0.14 * s, 0.20 * s],
      [-0.15 * s, -0.16 * s],
    ], 0.07 * s, 5);
    E.poly(body, {
      fill: o.col || P.chilliDk, ink: P.ink, lw: s * 0.055,
      seed, smooth: true, amp: 0.7,
    });

    /* a soft highlight down the near side */
    E.stroke([[-0.10 * s, -0.22 * s], [-0.08 * s, 0.14 * s], [-0.01 * s, 0.38 * s]],
      { color: '#D8735C', w: s * 0.040, seed: seed + 1, alpha: 0.32 });

    /* stem + a little curl of stalk */
    E.stroke([[0, -0.42 * s], [-0.01 * s, -0.60 * s]],
      { color: P.forestDk, w: s * 0.075, seed: seed + 2 });
    E.stroke([[-0.01 * s, -0.58 * s], [0.10 * s, -0.66 * s]],
      { color: P.forestDk, w: s * 0.048, seed: seed + 3 });

    c.restore();
  };

  /* ------------------------------------------------------------- vial */
  /* A cheap dye bottle. `y` is the centre; the neck points up. Wrap it in a
     rotation to tip it over the bowl. */
  E.propVial = function (x, y, s, o) {
    o = o || {};
    const w = s * 0.56;
    const h = s * 0.92;
    const top = y - h / 2;
    const seed = 490;

    /* glass body */
    E.poly(E.rrPts(x - w / 2, top, w, h, s * 0.10), {
      fill: '#E9F1EE', ink: P.ink, lw: s * 0.05, seed, smooth: true, alpha: 0.97,
    });

    /* the dye itself — the only bright thing on him */
    E.poly(E.rrPts(x - w * 0.40, top + h * 0.46, w * 0.80, h * 0.46, s * 0.05), {
      fill: o.col || P.dye, ink: null, seed: seed + 1, smooth: true,
    });
    E.stroke([[x - w * 0.34, top + h * 0.52], [x + w * 0.34, top + h * 0.52]],
      { color: '#F79A8C', w: s * 0.025, seed: seed + 2, alpha: 0.55 });

    /* label */
    E.rect(x - w * 0.43, top + h * 0.22, w * 0.86, h * 0.26,
      { fill: P.cream, ink: P.ink, lw: s * 0.022, seed: seed + 3 });
    E.kicker('COLOUR', {
      x, y: top + h * 0.355, size: s * 0.095, fill: P.chilli, spacing: 0,
    });

    /* neck + cork */
    E.rect(x - w * 0.22, top - h * 0.17, w * 0.44, h * 0.19,
      { fill: '#CFDCD8', ink: P.ink, lw: s * 0.04, seed: seed + 4 });
    E.rect(x - w * 0.29, top - h * 0.31, w * 0.58, h * 0.17,
      { fill: P.jaggery, ink: P.ink, lw: s * 0.04, seed: seed + 5 });
  };

  /* --------------------------------------------------------------- wipe */
  /** A cream band that sweeps down over the frame. p: 0..1, 0.5 = full cover */
  E.wipe = function (p, colour) {
    const c = E.ctx;
    if (p <= 0 || p >= 1) return;

    let y, h;
    if (p < 0.5) {
      h = E.H * E.easeIn(p / 0.5);   // grows down from the top edge
      y = 0;
    } else {
      h = E.H;                        // then slides off the bottom
      y = E.easeOut((p - 0.5) / 0.5) * E.H;
    }

    c.save();
    c.fillStyle = colour || P.cream;
    c.fillRect(-10, y - 10, E.W + 20, h + 20);
    c.restore();
  };

  /* ------------------------------------------------------------ sky/room */
  E.backdrop = function (kind, t) {
    const c = E.ctx;

    if (kind === 'kitchen') {
      /* ---- wall: mint at the top, warm cream down where the light pools ---- */
      const wall = c.createLinearGradient(0, -600, 0, E.GROUND);
      wall.addColorStop(0, '#D9E7DF');
      wall.addColorStop(0.55, '#EAF0E6');
      wall.addColorStop(1, '#F5EAD6');
      c.save();
      c.fillStyle = wall;
      c.fillRect(-500, -700, E.W + 1000, E.GROUND + 800);
      c.restore();

      const rg = c.createRadialGradient(560, 760, 40, 560, 760, 820);
      rg.addColorStop(0, 'rgba(255,236,183,0.95)');
      rg.addColorStop(0.45, 'rgba(255,236,183,0.42)');
      rg.addColorStop(1, 'rgba(255,236,183,0)');
      c.save();
      c.fillStyle = rg;
      c.fillRect(-500, -700, E.W + 1000, E.GROUND + 800);
      c.restore();

      /* ---- wall tiles behind the worktop: three soft rows, hand-drawn ---- */
      for (let row = 0; row < 3; row++) {
        const yy = 1050 + row * 86;
        E.stroke([[0, yy], [E.W, yy]],
          { color: P.ink, w: 2.2, seed: 260 + row, alpha: 0.10, smooth: false });
        for (let col = 0; col < 7; col++) {
          const xx = col * 168 + (row % 2) * 84;
          E.stroke([[xx, yy], [xx, yy + 86]],
            { color: P.ink, w: 2.2, seed: 270 + row * 8 + col, alpha: 0.08, smooth: false });
        }
      }
      E.stroke([[0, 1048], [E.W, 1048]],
        { color: P.ink, w: 4, seed: 265, alpha: 0.18, smooth: false });

      /* ---- window: a real little sky, so the room has a world outside ---- */
      const sky = c.createLinearGradient(0, 200, 0, 566);
      sky.addColorStop(0, '#7FB7E4');
      sky.addColorStop(0.58, '#CDE6F1');
      sky.addColorStop(1, '#F5E7C8');
      E.rr(96, 196, 316, 372, 16, { fill: sky, ink: P.ink, lw: 8, seed: 100 });

      /* sun + haze */
      E.circle(330, 306, 44, { fill: '#FFE9A8', ink: null, seed: 300, amp: 0.6 });
      E.circle(330, 306, 70, { fill: '#FFE9A8', ink: null, alpha: 0.22, seed: 301, amp: 0.6 });

      /* distant hills and a field line, all inside the frame */
      E.poly([[106, 470], [190, 404], [268, 468], [340, 412], [402, 462], [402, 566], [106, 566]],
        { fill: '#9CBE9E', ink: null, seed: 302, smooth: true, amp: 1.0 });
      E.poly([[106, 500], [240, 470], [402, 506], [402, 566], [106, 566]],
        { fill: '#7FA97E', ink: null, seed: 303, smooth: true, amp: 0.8 });

      /* cloud */
      E.poly([[160, 286], [190, 262], [232, 268], [262, 258], [292, 278], [282, 300], [176, 304]],
        { fill: '#FFFFFF', ink: null, alpha: 0.86, seed: 304, smooth: true, amp: 1.2 });

      /* window bars + sill */
      E.stroke([[254, 196], [254, 568]], { color: P.ink, w: 7, seed: 101, smooth: false });
      E.stroke([[96, 382], [412, 382]], { color: P.ink, w: 7, seed: 102, smooth: false });
      E.rect(74, 568, 360, 24, { fill: P.cream, ink: P.ink, lw: 5, seed: 103 });
      E.rect(78, 592, 352, 14, { fill: P.ink, ink: null, alpha: 0.12, seed: 305, amp: 0.4 });

      /* curtains, kept to the edges so Nani never wears them */
      E.poly(E.rrPts(-6, 176, 92, 470, 26),
        { fill: '#E7C9B4', ink: P.ink, lw: 5, seed: 306, smooth: true });
      E.poly(E.rrPts(438, 176, 92, 470, 26),
        { fill: '#E7C9B4', ink: P.ink, lw: 5, seed: 307, smooth: true });

      /* plant on the sill */
      E.poly(E.rrPts(298, 502, 88, 74, 10),
        { fill: P.chilli, ink: P.ink, lw: 5, seed: 106, smooth: true });
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI / 2 + (i - 1.5) * 0.44;
        E.stroke([[342, 504], [342 + Math.cos(a) * 56, 504 + Math.sin(a) * 56]],
          { color: P.forestDk, w: 6, seed: 107 + i });
        E.circle(342 + Math.cos(a) * 66, 505 + Math.sin(a) * 66, 17,
          { fill: P.forest, ink: null, seed: 111 + i });
      }

      /* framed print — the brand wedge */
      E.rect(716, 206, 214, 158, { fill: P.goldLt, ink: P.ink, lw: 6, seed: 130 });
      E.rect(736, 226, 174, 118, { fill: P.cream, ink: P.ink, lw: 4, seed: 131 });
      E.brandMark(823, 292, 40, P.forest, 0);

      /* hanging utensils, left of Nani */
      E.stroke([[66, 664], [286, 660]], { color: P.ink, w: 9, seed: 310 });
      E.stroke([[66, 664], [286, 660]], { color: P.jaggery, w: 4, seed: 311 });
      const tools = [[110, 34], [176, 44], [242, 30]];
      tools.forEach(([x, len], i) => {
        E.stroke([[x, 662], [x, 662 + len]],
          { color: P.ink, w: 7, seed: 312 + i });
        if (i === 1) {
          E.circle(x, 662 + len + 16, 28,
            { ry: 18, fill: P.iron, ink: P.ink, lw: 5, seed: 316 + i });
        } else {
          E.circle(x, 662 + len + 8, 20,
            { ry: 13, fill: P.muted, ink: P.ink, lw: 4, seed: 319 + i });
        }
      });

      /* shelf + jars — kept high, so it never collides with a head */
      E.rect(664, 496, 340, 16, { fill: P.jaggery, ink: P.ink, lw: 5, seed: 103 });
      E.stroke([[706, 512], [706, 562]], { color: P.ink, w: 5, seed: 104 });
      E.stroke([[962, 512], [962, 562]], { color: P.ink, w: 5, seed: 105 });
      E.propJar(724, 401, 100, P.turmeric);
      E.propJar(836, 405, 92, P.chilli);
      E.propJar(938, 410, 84, P.jaggery);

      /* ---- floor: warm boards running to a vanishing point ---- */
      E.rect(-400, E.GROUND, E.W + 800, E.H + 500, { fill: '#C8B291', ink: null, amp: 0 });
      const fg = c.createLinearGradient(0, E.GROUND, 0, E.H);
      fg.addColorStop(0, 'rgba(255,238,205,0.55)');
      fg.addColorStop(1, 'rgba(150,120,80,0.12)');
      c.save();
      c.fillStyle = fg;
      c.fillRect(-400, E.GROUND, E.W + 800, E.H);
      c.restore();

      for (let i = -6; i <= 6; i++) {
        E.stroke([[540 + i * 150, E.H + 60], [540 + i * 44, E.GROUND]],
          { color: P.ink, w: 3, seed: 220 + i + 7, alpha: 0.12, smooth: false });
      }
      E.stroke([[0, E.GROUND + 6], [E.W, E.GROUND + 6]],
        { color: P.ink, w: 4, seed: 240, alpha: 0.16, smooth: false });
      E.rect(0, E.GROUND - 22, E.W, 22, { fill: '#DCCFB8', ink: P.ink, lw: 4, seed: 104 });

      /* contact shade where the wall meets the floor */
      c.save();
      const sh = c.createLinearGradient(0, E.GROUND - 90, 0, E.GROUND);
      sh.addColorStop(0, 'rgba(27,25,21,0)');
      sh.addColorStop(1, 'rgba(27,25,21,0.16)');
      c.fillStyle = sh;
      c.fillRect(-400, E.GROUND - 90, E.W + 800, 90);
      c.restore();
    } else if (kind === 'field') {
      /* ---- big sky ---- */
      const g = c.createLinearGradient(0, -200, 0, 1300);
      g.addColorStop(0, '#5B9BD5');
      g.addColorStop(0.45, '#9FCBE8');
      g.addColorStop(0.78, '#DCEBF2');
      g.addColorStop(1, '#F6E9CB');
      c.save();
      c.fillStyle = g;
      c.fillRect(-400, -600, E.W + 800, E.H + 1200);
      c.restore();

      /* sun */
      E.circle(830, 430, 96, { fill: '#FFF0BE', ink: null, alpha: 0.95, seed: 330, amp: 0.6 });
      E.circle(830, 430, 168, { fill: '#FFF0BE', ink: null, alpha: 0.20, seed: 331, amp: 0.6 });

      /* clouds */
      const clouds = [[210, 300, 1.0], [600, 220, 0.72], [880, 620, 0.55]];
      clouds.forEach(([cx, cy, sc], i) => {
        E.poly([
          [cx - 150 * sc, cy + 40 * sc], [cx - 108 * sc, cy - 34 * sc],
          [cx - 34 * sc, cy - 58 * sc], [cx + 44 * sc, cy - 40 * sc],
          [cx + 122 * sc, cy - 8 * sc], [cx + 150 * sc, cy + 40 * sc],
        ], { fill: '#FFFFFF', ink: null, alpha: 0.82, seed: 340 + i, smooth: true, amp: 1.6 });
      });

      /* three depth layers of hills — bluer and softer as they recede */
      E.poly([[-200, 1010], [120, 880], [420, 1000], [700, 900], [1000, 1010], [1280, 930], [1280, 1400], [-200, 1400]],
        { fill: '#A8C4DA', ink: null, seed: 350, smooth: true, amp: 1.4 });
      E.poly([[-200, 1120], [180, 1010], [480, 1120], [760, 1020], [1280, 1110], [1280, 1500], [-200, 1500]],
        { fill: '#9CBE9E', ink: null, seed: 351, smooth: true, amp: 1.2 });
      E.poly([[-200, 1240], [240, 1160], [560, 1250], [860, 1170], [1280, 1230], [1280, 1600], [-200, 1600]],
        { fill: '#86AC7B', ink: null, seed: 352, smooth: true, amp: 1.0 });

      /* trees on the middle hill */
      [[150, 1080, 1.0], [930, 1090, 0.8], [1150, 1050, 0.62]].forEach(([x, y, s], i) => {
        E.stroke([[x, y], [x, y - 90 * s]], { color: P.jaggery, w: 12 * s, seed: 360 + i });
        E.circle(x, y - 120 * s, 52 * s, { fill: P.forest, ink: null, seed: 363 + i, amp: 1.2 });
        E.circle(x - 34 * s, y - 90 * s, 34 * s, { fill: P.forest, ink: null, seed: 366 + i, amp: 1.2 });
        E.circle(x + 34 * s, y - 96 * s, 30 * s, { fill: P.forestDk, ink: null, seed: 369 + i, amp: 1.2 });
      });

      /* field rows converging on the horizon */
      E.rect(-400, 1400, E.W + 800, E.H + 500, { fill: '#B9CBB0', ink: null, amp: 0 });
      const fld = c.createLinearGradient(0, 1380, 0, E.H);
      fld.addColorStop(0, '#C9D8AE');
      fld.addColorStop(1, '#9FB77F');
      c.save();
      c.fillStyle = fld;
      c.fillRect(-400, 1380, E.W + 800, E.H);
      c.restore();
      for (let i = -7; i <= 7; i++) {
        E.stroke([[540 + i * 44, 1390], [540 + i * 176, E.H + 80]],
          { color: '#6E8B57', w: 5, seed: 380 + i + 8, alpha: 0.35, smooth: false });
      }
      E.stroke([[0, E.GROUND + 2], [E.W, E.GROUND + 2]],
        { color: P.ink, w: 5, seed: 400, alpha: 0.22, smooth: false });

      /* birds */
      [[700, 350], [742, 330], [784, 352]].forEach(([x, y], i) => {
        E.stroke([[x - 16, y], [x - 4, y - 10], [x + 8, y]],
          { color: P.ink, w: 4, seed: 410 + i, alpha: 0.55 });
      });
    } else if (kind === 'stage') {
      /* a warm hero stage: gold rays behind a big ring. The fill runs past the
         frame because the shot pushes the camera, and a hard edge at 0 would
         show as a blank strip down the left of the picture. */
      E.rect(-600, -600, E.W + 1200, E.H + 1200, { fill: P.cream, ink: null, amp: 0 });
      const sg = c.createRadialGradient(620, 1000, 80, 620, 1000, 1100);
      sg.addColorStop(0, 'rgba(255,232,170,0.95)');
      sg.addColorStop(0.55, 'rgba(255,232,170,0.30)');
      sg.addColorStop(1, 'rgba(255,232,170,0)');
      c.save();
      c.fillStyle = sg;
      c.fillRect(-600, -600, E.W + 1200, E.H + 1200);
      c.restore();
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + 0.08;
        E.poly([[620, 1000],
          [620 + Math.cos(a - 0.055) * 1500, 1000 + Math.sin(a - 0.055) * 1500],
          [620 + Math.cos(a + 0.055) * 1500, 1000 + Math.sin(a + 0.055) * 1500]],
          { fill: P.gold, ink: null, alpha: 0.10, seed: 430 + i, smooth: false, amp: 2 });
      }
    } else {
      E.rect(0, 0, E.W, E.H, { fill: P.cream, ink: null, amp: 0 });
    }
  };
})();

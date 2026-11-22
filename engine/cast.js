/* =============================================================================
   cast.js — Param (inverted-triangle head) and the round-headed cast
   -----------------------------------------------------------------------------
   ONE figure() function draws everybody. Only the head shape, the outfit and the
   colours change. That is what keeps the cast looking like one show.

     Param        inverted rounded triangle, gold   <- the hero, from the logo
     Nani         round head, cream                (a sari drape over the torso)
     Guddu        round head, jaggery              (a jaggery cube with legs)
     Milawat Man  round head, muted grey           (always wrong)

   Every body is a coloured shirt block on stick limbs, with a neck and a big
   expressive head — the reference shorts' silhouette, drawn in flat ink.
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;

  /* ----------------------------------------------------------- proportions */
  const HIP_Y = -2.95;
  const SHO_Y = -5.18;
  const NECK_Y = -5.72;
  const HEAD_BASE = -5.66;      // Param's chin (the point of the triangle)
  const HEAD_APEX = -7.82;      // Param's top edge
  const HEAD_HW = 1.16;         // half width of Param's head, at the top edge
  const SW = 0.47;              // shoulder half-width — near the shirt edge
  const HW = 0.24;              // hip half-width
  const SHIRT_TOP = SHO_Y - 0.48;
  const ARM1 = 1.05, ARM2 = 1.00;
  const LEG1 = 1.45, LEG2 = 1.45;

  const EYE_Y = -6.62;
  const EYE_X = 0.42;
  const EYE_R = 0.145;
  const MOUTH_Y = -6.15;

  /* Param's face sits in the wide upper half of the inverted triangle. */
  const P_EYE_Y = -6.98;
  const P_EYE_X = 0.46;
  const P_MOUTH_Y = -6.34;

  E.PROPORTIONS = { HIP_Y, SHO_Y, NECK_Y, HEAD_BASE, HEAD_APEX, HEAD_HW };

  /**
   * handAt — the world position of a hand, using EXACTLY the maths figure()
   * uses internally. Needed whenever a prop has to be held.
   */
  E.handAt = function (x, y, u, side, a1, a2, flip) {
    const s = side * (flip ? -1 : 1);
    const sx = x + SW * u * s;
    const sy = y + SHO_Y * u;
    const e = E.joint(sx, sy, a1 * s, ARM1 * u);
    return E.joint(e[0], e[1], a2 * s, ARM2 * u);
  };

  /** headAt — world position of the head centre. */
  E.headAt = function (x, y, u) { return [x, y - 6.9 * u]; };

  /* --------------------------------------------------------------- helpers */
  function arcPts(cx, cy, rx, ry, a0, a1, n) {
    const out = [];
    n = n || 12;
    for (let i = 0; i <= n; i++) {
      const a = a0 + (a1 - a0) * (i / n);
      out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
    }
    return out;
  }
  E.arcPts = arcPts;

  function limbPts(side, a1, a2, o) {
    const sx = SW * o.u * side;
    const sy = SHO_Y * o.u;
    const e = E.joint(sx, sy, a1 * side, ARM1 * o.u);
    const h = E.joint(e[0], e[1], a2 * side, ARM2 * o.u);
    return [[sx, sy], e, h];
  }

  function legPts(side, a1, a2, o) {
    const hx = HW * o.u * side;
    const hy = HIP_Y * o.u;
    const k = E.joint(hx, hy, a1 * side, LEG1 * o.u);
    const f = E.joint(k[0], k[1], a2 * side, LEG2 * o.u);
    return [[hx, hy], k, f];
  }

  function drawLimb(pts, w, colour, inkW, seed) {
    if (inkW > 0) E.stroke(pts, { color: P.ink, w: w + inkW * 2, seed: seed, amp: 0.7 });
    E.stroke(pts, { color: colour, w: w, seed: seed, amp: 0.7 });
  }

  /**
   * drawHand — a mitten at the end of an arm. Without it every gesture ends in
   * a blunt stroke and the audience cannot tell where a hand is pointing.
   */
  function drawHand(pt, u, col, inkW, seed) {
    E.circle(pt[0], pt[1], 0.20 * u, {
      ry: 0.19 * u, fill: col, ink: P.ink, lw: inkW, seed: seed, amp: 0.5,
    });
  }

  /** drawFoot — a short shoe splayed away from the body, so the figure stands. */
  function drawFoot(pt, side, u, col, seed) {
    const x = pt[0], y = pt[1];
    E.stroke([[x - side * 0.05 * u, y - 0.02 * u], [x + side * 0.30 * u, y + 0.02 * u]],
      { color: P.ink, w: 0.20 * u, seed: seed, amp: 0.4 });
    E.stroke([[x - side * 0.05 * u, y - 0.02 * u], [x + side * 0.30 * u, y + 0.02 * u]],
      { color: col, w: 0.13 * u, seed: seed, amp: 0.4 });
  }

  /* ----------------------------------------------------------------- face */
  function drawEye(cx, cy, r, style, look, side) {
    const lx = (look || 0) * r * 0.45;
    switch (style) {
      case 'closed':
        E.stroke([[cx - r * 1.1, cy], [cx, cy + r * 0.55], [cx + r * 1.1, cy]],
          { color: P.ink, w: r * 0.55, seed: 11 + side });
        break;

      case 'happy':
        E.stroke(arcPts(cx, cy + r * 0.5, r * 1.15, r * 0.95, Math.PI * 1.15, Math.PI * 1.85, 8),
          { color: P.ink, w: r * 0.6, seed: 12 + side });
        break;

      case 'sad':
        E.stroke(arcPts(cx, cy - r * 0.3, r * 1.1, r * 0.8, Math.PI * 0.2, Math.PI * 0.8, 8),
          { color: P.ink, w: r * 0.55, seed: 13 + side });
        break;

      case 'x':
        E.stroke([[cx - r, cy - r], [cx + r, cy + r]], { color: P.ink, w: r * 0.5, seed: 14 + side });
        E.stroke([[cx + r, cy - r], [cx - r, cy + r]], { color: P.ink, w: r * 0.5, seed: 15 + side });
        break;

      case 'star': {
        const pts = [];
        for (let i = 0; i < 8; i++) {
          const a = -Math.PI / 2 + (i / 8) * Math.PI * 2;
          const rr = i % 2 === 0 ? r * 1.7 : r * 0.6;
          pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
        }
        E.poly(pts, { fill: P.ink, ink: null, seed: 16 + side, smooth: true, amp: 0.4 });
        break;
      }

      case 'narrow':
        E.poly(arcPts(cx, cy, r * 1.30, r * 0.66, 0, Math.PI * 2, 12),
          { fill: P.ink, ink: null, seed: 21 + side, smooth: true, amp: 0.4 });
        E.circle(cx + r * 0.35, cy - r * 0.14, r * 0.24,
          { fill: P.cream, ink: null, seed: 23 + side, amp: 0.2 });
        break;

      case 'wide':
        E.poly(arcPts(cx, cy, r * 1.5, r * 1.55, 0, Math.PI * 2, 22),
          { fill: P.cream, ink: P.ink, lw: r * 0.32, seed: 17 + side, smooth: true, amp: 0.4 });
        E.circle(cx + lx * 0.6, cy, r * 0.72, { fill: P.ink, ink: null, seed: 18 + side, amp: 0.3 });
        break;

      case 'look':
      case 'open':
      default:
        E.circle(cx, cy, r, { fill: P.ink, ink: null, seed: 19 + side, amp: 0.35 });
        if (look) {
          E.circle(cx + lx, cy, r * 0.98, { fill: P.ink, ink: null, seed: 20 + side, amp: 0.35 });
        }
        break;
    }
  }

  function drawMouth(cx, cy, u, style) {
    const r = u * 0.16;
    switch (style) {
      case 'smile':
        E.stroke(arcPts(cx, cy - r * 0.6, r * 1.6, r * 1.15, Math.PI * 0.15, Math.PI * 0.85, 10),
          { color: P.ink, w: u * 0.055, seed: 31 });
        break;

      case 'frown':
        E.stroke(arcPts(cx, cy + r * 0.9, r * 1.5, r, Math.PI * 1.15, Math.PI * 1.85, 10),
          { color: P.ink, w: u * 0.055, seed: 32 });
        break;

      case 'flat':
        E.stroke([[cx - r * 1.3, cy], [cx + r * 1.3, cy]], { color: P.ink, w: u * 0.055, seed: 33 });
        break;

      case 'smirk':
        E.stroke([[cx - r * 1.2, cy + r * 0.2], [cx + r * 0.4, cy + r * 0.3], [cx + r * 1.4, cy - r * 0.4]],
          { color: P.ink, w: u * 0.055, seed: 34 });
        break;

      case 'open':
        E.circle(cx, cy + r * 0.3, r, { ry: r * 1.25, fill: P.ink, ink: null, seed: 35, amp: 0.5 });
        break;

      case 'wail':
        E.circle(cx, cy + r * 0.5, r * 1.5, { ry: r * 1.7, fill: P.ink, ink: null, seed: 36, amp: 0.5 });
        break;

      case 'grin':
        E.poly(arcPts(cx, cy - r * 0.4, r * 1.7, r * 1.5, 0, Math.PI, 14),
          { fill: P.ink, ink: P.ink, lw: u * 0.02, seed: 37, smooth: true, amp: 0.4 });
        break;

      case 'o':
        E.circle(cx, cy + r * 0.2, r * 0.7, { fill: P.ink, ink: null, seed: 38, amp: 0.4 });
        break;

      default:
        break;
    }
  }

  function drawBrow(cx, cy, r, anger, side) {
    if (!anger) return;
    const yBase = cy - r * 1.95;          // well clear of the eye
    const inner = cx - side * r * 1.2;
    const outer = cx + side * r * 1.2;
    E.stroke([
      [outer, yBase - anger * r * 0.55],
      [inner, yBase + anger * r * 0.7],
    ], { color: P.ink, w: r * 0.5, seed: 41 + side });
  }

  /* --------------------------------------------------------- accessories */
  /** A small bindi, drawn inside the head transform. */
  E.bindi = function (u) {
    E.circle(0, -6.96 * u, 0.085 * u, { fill: P.chilli, ink: null, seed: 55, amp: 0.3 });
  };

  /** Nani's dupatta: a hood over the crown, with a knot at the temple. */
  E.scarf = function (u, colour) {
    const col = colour || P.chilli;
    const outer = E.arcPts(0, -6.9 * u, 1.24 * u, 1.30 * u, Math.PI * 0.97, Math.PI * 2.03, 20);
    const edge = [
      [1.20 * u, -6.62 * u],
      [0.90 * u, -6.94 * u],
      [0, -7.04 * u],
      [-0.90 * u, -6.94 * u],
      [-1.20 * u, -6.62 * u],
    ];
    E.poly(outer.concat(edge), { fill: col, ink: P.ink, lw: u * 0.06, seed: 58, smooth: true, amp: 1.0 });
    E.stroke(E.arcPts(0, -6.52 * u, 1.02 * u, 1.10 * u, Math.PI * 1.08, Math.PI * 1.92, 12),
      { color: P.ink, w: u * 0.018, seed: 59, alpha: 0.18 });
    E.circle(-1.19 * u, -6.36 * u, 0.16 * u,
      { fill: col, ink: P.ink, lw: u * 0.05, seed: 57, amp: 0.6 });
  };

  /** A flat cap for the supporting cast. */
  E.flatCap = function (u, colour) {
    const col = colour || P.muted;
    E.poly(E.roundedPoly([
      [-1.02 * u, -7.02 * u],
      [-0.86 * u, -7.62 * u],
      [0, -7.84 * u],
      [0.86 * u, -7.62 * u],
      [1.02 * u, -7.02 * u],
    ], 0.16 * u, 6), { fill: col, ink: P.ink, lw: u * 0.055, seed: 62, smooth: true, amp: 0.9 });
    E.poly(E.roundedPoly([
      [-1.24 * u, -7.06 * u],
      [1.24 * u, -7.06 * u],
      [1.16 * u, -6.88 * u],
      [-1.16 * u, -6.88 * u],
    ], 0.08 * u, 4), { fill: col, ink: P.ink, lw: u * 0.05, seed: 63, smooth: true, amp: 0.7 });
  };

  /* ---------------------------------------------------------- the outfit */
  /**
   * drawShirt — a soft-edged shirt block over the torso. The reference cast all
   * wear a coloured top, and a block gives the figure a body silhouette that a
   * bare stick stroke never has.
   */
  function drawShirt(u, o, seed, ink) {
    if (o.shirt === false) return;
    const sh = o.shirtCol || o.col || P.forest;
    const pts = E.roundedPoly([
      [-0.68 * u, SHIRT_TOP * u],
      [0.68 * u, SHIRT_TOP * u],
      [0.52 * u, HIP_Y * u + 0.05 * u],
      [0.36 * u, HIP_Y * u + 0.15 * u],
      [-0.36 * u, HIP_Y * u + 0.15 * u],
      [-0.52 * u, HIP_Y * u + 0.05 * u],
    ], 0.13 * u, 5);
    E.poly(pts, { fill: sh, ink: P.ink, lw: ink * 0.9, seed: seed + 3, smooth: false, amp: 0.8 });

    /* a placket and a shaded hem: two lines that stop the block reading as a slab */
    E.stroke([[0, SHIRT_TOP * u + 0.46 * u], [0, HIP_Y * u + 0.12 * u]],
      { color: P.ink, w: ink * 0.32, seed: seed + 14, alpha: 0.28, smooth: false });
    E.poly(E.roundedPoly([
      [-0.52 * u, HIP_Y * u - 0.01 * u],
      [0.52 * u, HIP_Y * u - 0.01 * u],
      [0.37 * u, HIP_Y * u + 0.15 * u],
      [-0.37 * u, HIP_Y * u + 0.15 * u],
    ], 0.05 * u, 3),
      { fill: P.ink, ink: null, alpha: 0.08, seed: seed + 15, smooth: false });

    /* collar: a V of shirt lining, so the neck does not float on a flat block */
    if (o.collar !== false) {
      const col = o.collarCol || P.cream;
      E.poly(E.roundedPoly([
        [-0.22 * u, SHIRT_TOP * u + 0.01 * u],
        [0, SHIRT_TOP * u + 0.36 * u],
        [0.22 * u, SHIRT_TOP * u + 0.01 * u],
      ], 0.05 * u, 4),
        { fill: col, ink: P.ink, lw: ink * 0.55, seed: seed + 4, smooth: false, amp: 0.6 });
    }

    /* sari drape — a diagonal sash, clipped to the shirt so it never spills */
    if (o.sash) {
      const sash = o.sashCol || P.cream;
      const c = E.ctx;
      const a = [0.52 * u, SHIRT_TOP * u + 0.04 * u];
      const b = [-0.36 * u, HIP_Y * u + 0.12 * u];
      c.save();
      E._trace(c, pts, true, false);
      c.clip();
      E.stroke([a, b], { color: P.ink, w: 0.30 * u, seed: seed + 20, smooth: true, amp: 0.8 });
      E.stroke([a, b], { color: sash, w: 0.24 * u, seed: seed + 20, smooth: true, amp: 0.8 });
      c.restore();
    }

    /* brand badge — the inverted logo triangle on the chest */
    if (o.badge !== false) {
      E.brandMark(-0.30 * u, SHO_Y * u + 0.88 * u, 0.13 * u, o.badgeCol || P.gold, 0);
    }
  }

  /* ------------------------------------------------------------ the figure */
  /**
   * figure(x, y, u, options)
   *   (x, y) = ground point between the feet.  u = size unit (8u tall).
   */
  E.figure = function (x, y, u, o) {
    o = o || {};
    const c = E.ctx;

    const head = o.head || 'round';
    const isParam = head === 'triangle' || head === 'param';
    const body = o.col || P.forest;
    const headCol = o.headCol || (isParam ? P.gold : P.cream);
    const ink = u * 0.062;
    const armW = u * 0.118;
    const legW = u * 0.140;
    const seed = o.seed == null ? 3 : o.seed;

    const aL = o.aL == null ? 11 : o.aL;
    const aL2 = o.aL2 == null ? 15 : o.aL2;
    const aR = o.aR == null ? 11 : o.aR;
    const aR2 = o.aR2 == null ? 15 : o.aR2;
    const lL = o.lL == null ? 5 : o.lL;
    const lL2 = o.lL2 == null ? 2 : o.lL2;
    const lR = o.lR == null ? 5 : o.lR;
    const lR2 = o.lR2 == null ? 2 : o.lR2;

    c.save();
    c.translate(x, y);
    if (o.rot) c.rotate(E.rad(o.rot));
    c.scale(o.flip ? -1 : 1, 1);
    const sq = o.sq || 0;
    c.scale(1 + sq * 0.45, 1 - sq * 0.45);
    if (o.alpha != null) c.globalAlpha = o.alpha;

    const ctx = { u, seed };
    const legL = legPts(-1, lL, lL2, ctx);
    const legR = legPts(1, lR, lR2, ctx);
    const armL = limbPts(-1, aL, aL2, ctx);
    const armR = limbPts(1, aR, aR2, ctx);

    // ---- legs
    drawLimb(legL, legW, body, ink * 0.72, seed + 1);
    drawLimb(legR, legW, body, ink * 0.72, seed + 2);
    drawFoot(legL[2], -1, u, o.shoeCol || P.ink, seed + 21);
    drawFoot(legR[2], 1, u, o.shoeCol || P.ink, seed + 22);

    // ---- pelvis: closes the gap between the two hip joints
    drawLimb([[-HW * u, HIP_Y * u], [HW * u, HIP_Y * u]], u * 0.16, body, ink * 0.72, seed + 9);

    // ---- far arm (behind the shirt, slightly darker)
    drawLimb(armL, armW, o.farCol || body, ink * 0.7, seed + 4);
    drawHand(armL[2], u, o.handCol || headCol, ink * 0.7, seed + 23);

    // ---- torso: shirt block over the stick spine
    drawShirt(u, o, seed, ink);

    // ---- neck
    const neckCol = o.neckCol || headCol;
    E.poly(E.roundedPoly([
      [-0.10 * u, NECK_Y * u - 0.18 * u],
      [0.10 * u, NECK_Y * u - 0.18 * u],
      [0.10 * u, SHIRT_TOP * u + 0.04 * u],
      [-0.10 * u, SHIRT_TOP * u + 0.04 * u],
    ], 0.05 * u, 4),
      { fill: neckCol, ink: P.ink, lw: ink * 0.7, seed: seed + 8, smooth: false, amp: 0.5 });

    // ---- head
    c.save();
    if (o.tilt) {
      c.translate(0, HEAD_BASE * u);
      c.rotate(E.rad(o.tilt));
      c.translate(0, -HEAD_BASE * u);
    }

    let faceY = EYE_Y, faceX = EYE_X, mouthY = MOUTH_Y;
    let headClip = null;

    if (isParam) {
      /* The logo triangle, inverted and rounded: wide at the brow, a soft point
         at the chin. Gold face, forest body — Param is the only wedge. */
      const top = HEAD_APEX * u;
      const chin = HEAD_BASE * u;
      const hw = HEAD_HW * u;
      const pts = E.roundedPoly([[-hw, top], [hw, top], [0, chin]], 0.34 * u, 7);
      E.poly(pts, { fill: headCol, ink: P.ink, lw: ink * 1.25, seed: seed + 5, smooth: false, amp: 0.9 });
      headClip = pts;
      faceY = P_EYE_Y;
      faceX = P_EYE_X;
      mouthY = P_MOUTH_Y;
    } else {
      const hcy = -6.9 * u;
      const hr = 1.05 * u;
      E.circle(0, hcy, hr, {
        ry: head === 'round' ? 1.08 * u : 1.05 * u,
        fill: headCol, ink: P.ink, lw: ink, seed: seed + 5, amp: 1.3,
      });
      headClip = E.arcPts(0, hcy, hr, head === 'round' ? 1.08 * u : hr, 0, Math.PI * 2, 22);
    }

    /* A soft studio light across the head keeps a flat fill from looking dead. */
    if (o.shade !== false) {
      c.save();
      E._trace(c, headClip, true, !isParam);
      c.clip();
      const g = c.createLinearGradient(-HEAD_HW * u, 0, HEAD_HW * u, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.24)');
      g.addColorStop(0.50, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(70,45,0,0.20)');
      c.fillStyle = g;
      c.fillRect(-HEAD_HW * u, HEAD_APEX * u, HEAD_HW * 2 * u, (HEAD_APEX - HEAD_BASE) * -u + 0.5 * u);
      c.restore();
    }

    /* optional headwear, drawn over the skull but under the face */
    if (o.hat) o.hat(u);

    // ---- face
    const ex = faceX * u;
    const ey = faceY * u;
    const er = EYE_R * u;
    const eyes = o.eyes || 'open';
    const look = o.look || 0;
    const brow = o.brow == null ? 0 : o.brow;

    if (o.blush) {
      E.circle(-ex * 1.55, ey + er * 1.5, er * 1.15, { fill: P.chilli, ink: null, alpha: 0.28, seed: 51 });
      E.circle(ex * 1.55, ey + er * 1.5, er * 1.15, { fill: P.chilli, ink: null, alpha: 0.28, seed: 52 });
    }

    if (o.sweat) {
      E.poly([[ex * 2.0, ey - er * 1.4], [ex * 2.35, ey - er * 0.2], [ex * 2.0, ey + er * 0.5], [ex * 1.7, ey - er * 0.2]],
        { fill: P.sky, ink: P.ink, lw: ink * 0.5, seed: 53, smooth: true });
    }

    drawEye(-ex, ey, er, eyes, look, 10);
    drawEye(ex, ey, er, eyes, look, 20);
    if (brow) {
      drawBrow(-ex, ey, er, brow, -1);
      drawBrow(ex, ey, er, brow, 1);
    }

    if (o.mouth !== null) drawMouth(0, mouthY * u, u, o.mouth || 'smile');

    if (o.faceExtra) o.faceExtra(u);

    c.restore(); // head tilt

    // ---- near arm (in front of the shirt)
    drawLimb(armR, armW, o.nearCol || body, ink * 0.7, seed + 6);
    drawHand(armR[2], u, o.handCol || headCol, ink * 0.7, seed + 24);

    c.restore();
  };

  /* --------------------------------------------------------------- shadow */
  E.shadow = function (x, y, u, w) {
    E.circle(x, y + u * 0.05, (w || 1.5) * u, {
      ry: (w || 1.5) * u * 0.22,
      fill: P.ink, ink: null, alpha: 0.10,
      seed: 77, n: 24,
    });
  };

  /* --------------------------------------------------------------- presets */
  E.POSE = {
    idle: { aL: 11, aL2: 15, aR: 11, aR2: 15, lL: 5, lL2: 2, lR: 5, lR2: 2 },
    wave: { aL: 11, aL2: 15, aR: 115, aR2: 135, lL: 5, lL2: 2, lR: 5, lR2: 2 },
    point: { aL: 10, aL2: 14, aR: 84, aR2: 88, lL: 5, lL2: 2, lR: 7, lR2: 3 },
    shock: { aL: 62, aL2: 70, aR: 62, aR2: 70, lL: 9, lL2: 4, lR: 9, lR2: 4, sq: -0.10 },
    block: { aL: 30, aL2: 44, aR: 70, aR2: 74, lL: 11, lL2: 6, lR: 13, lR2: 6 },
    shrug: { aL: 20, aL2: 95, aR: 20, aR2: 95, lL: 5, lL2: 2, lR: 5, lR2: 2 },
    think: { aL: 30, aL2: 96, aR: 14, aR2: 20, lL: 5, lL2: 2, lR: 5, lR2: 2, tilt: -6 },
    run: { aL: 55, aL2: 40, aR: 130, aR2: 150, lL: 34, lL2: 10, lR: 22, lR2: 34 },
    sit: { lL: 78, lL2: 6, lR: 78, lR2: 6, aL: 22, aL2: 34, aR: 22, aR2: 34 },
  };

  /** Blend two presets by k (0 = a, 1 = b). */
  E.blend = function (a, b, k) {
    const out = {};
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      const va = a[key] == null ? 0 : a[key];
      const vb = b[key] == null ? 0 : b[key];
      out[key] = E.lerp(va, vb, k);
    }
    return out;
  };
})();

/* =============================================================================
   scenes/cook008.js — "South Indian Tomato Rasam (Thakkali Rasam) in six steps"
   -----------------------------------------------------------------------------
   A 27.4-second, square (1080 x 1080) top-down traditional South Indian recipe.

      0.0 -  2.4   intro      · TOMATO RASAM title + full-frame DSLR hero preview
      2.4 -  6.8   1 · base   (white ceramic pan: ripe tomatoes + tamarind water -> mash)
      6.8 - 11.4   2 · simmer (turmeric, salt, pounded pepper-cumin-garlic -> frothy simmer)
     11.4 - 16.2   3 · tadka  (sizzling pure ghee: mustard, cumin, dry red chilli & curry leaf)
     16.2 - 20.4   4 · pour   (earthen clay pot: pour sizzling ghee tadka over rasam -> swirl)
     20.4 - 23.2   5 · garnish (generous handful of fresh chopped coriander & warm steam)
     23.2 - 27.4   6 · serve  (crossfade to full-frame DSLR plated Tomato Rasam)

   Pure function of time. Kit: engine/kitchen.js + engine/kitchen3d.js.
   ========================================================================== */
(function () {
  const E = window.E;
  const TAU = E.TAU;

  const CX = 540, CY = 508, R = 298;
  const IR = R * 0.868;
  const INTRO = 2.4;
  const STEP_DURS = [4.4, 4.6, 4.8, 4.2, 2.8, 4.2];
  const TL = E.recipeTimeline(STEP_DURS);
  const STEP_STARTS = TL.starts;
  const TOTAL_COOK = TL.total;
  const BAR_Y = 928;
  const HS = 104;
  const stepAt = TL.stepAt;
  const built = TL.built;
  const handEnv = E.handEnv;

  function stepBarInfo(cur) {
    const tk = cur.tk;
    if (cur.k === 0) {
      if (tk < 1.45) return { label: 'RIPE TOMATOES', amount: '2 medium country tomatoes' };
      if (tk < 2.85) return { label: 'TAMARIND WATER', amount: '2 tbsp extract + 2.5 cups' };
      return { label: 'MASH JUICY', amount: 'release fresh tomato pulp' };
    }
    if (cur.k === 1) {
      if (tk < 1.50) return { label: 'TURMERIC & SALT', amount: '1/4 tsp haldi + 1 tsp salt' };
      if (tk < 2.95) return { label: 'POUNDED SPICES', amount: 'pepper, cumin & garlic' };
      return { label: 'FROTHY SIMMER', amount: 'never roll-boil rasam' };
    }
    if (cur.k === 2) {
      if (tk < 1.35) return { label: 'HEAT GHEE', amount: '1.5 tbsp pure cow ghee' };
      if (tk < 2.90) return { label: 'SPLUTTER SEEDS', amount: 'mustard & cumin seeds' };
      return { label: 'CRISP HERBS', amount: 'red chilli, curry leaf & hing' };
    }
    if (cur.k === 3) {
      return tk < 1.95
        ? { label: 'POUR TADKA', amount: 'sizzling ghee tempering' }
        : { label: 'SWIRL AROMA', amount: 'infuse roasted spice oils' };
    }
    if (cur.k === 4) {
      return { label: 'CORIANDER', amount: 'handful fresh chopped leaves' };
    }
    return { label: 'SERVE HOT', amount: 'authentic South Indian Rasam' };
  }

  /* --------------------------------------------------- custom visuals */

  function potSwirlAt(tt) {
    const s0 = E.ease(E.seg(tt, STEP_STARTS[0] + 2.80, STEP_STARTS[1])) * 1.25;
    const s1 = E.ease(E.seg(tt, STEP_STARTS[1] + 2.95, STEP_STARTS[2])) * 1.15;
    return s0 + s1;
  }

  function bowlSwirlAt(tt) {
    return E.ease(E.seg(tt, STEP_STARTS[3] + 1.95, STEP_STARTS[4])) * 1.30;
  }

  /**
   * Glowing translucent ruby-terracotta / amber-red South Indian Tomato Rasam broth
   * with tender crushed ripe tomato pulp, golden frothy simmer rim, and floating ghee droplets.
   */
  function drawRasamBroth(x, y, r, appear, depth, froth, swirl, gheeGlow, t) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    const rr = r * 0.92 * E.easeOut(appear);

    c.save();
    c.globalAlpha = E.clamp(appear * 1.15, 0, 1);

    /* Translucent amber-crimson rasam broth radial depth */
    const is3D = Boolean(E.K3D && E.K3D.active);
    const hi = is3D ? E.mixHex('#BE4F1A', '#BC3E12', depth) : E.mixHex('#C96426', '#D4571C', depth);
    const mid = is3D ? E.mixHex('#923210', '#8E260A', depth) : E.mixHex('#A64418', '#AE3411', depth);
    const dk = is3D ? E.mixHex('#5A1D08', '#4E1205', depth) : E.mixHex('#73290D', '#6D1A08', depth);
    const bg = c.createRadialGradient(x - rr * 0.16, y - rr * 0.18, rr * 0.06, x, y, rr * 1.04);
    bg.addColorStop(0, hi);
    bg.addColorStop(0.62, mid);
    bg.addColorStop(1, dk);
    c.fillStyle = bg;
    c.beginPath();
    c.arc(x, y, rr, 0, TAU);
    c.fill();

    /* Soft suspended ripe tomato pulp & translucent amber convection swirls (2D fallback only; 3D uses WebGL2 shader) */
    if (!is3D) {
      c.strokeStyle = `rgba(244,158,64,${0.26 * (0.4 + 0.6 * depth)})`;
      c.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        const a0 = k * 1.25 + swirl * 0.90;
        const sr = rr * (0.24 + k * 0.13);
        c.lineWidth = 8 + (k % 2) * 4;
        c.beginPath();
        c.arc(x, y, sr, a0, a0 + 1.15);
        c.stroke();
      }
    } else {
      /* Subtle painterly organic tomato-pulp clouds inside the translucent amber broth */
      for (let k = 0; k < 10; k++) {
        const a0 = E.hash(1800 + k * 3.1) * TAU + swirl * 0.85;
        const dr = 0.16 + E.hash(1850 + k * 2.3) * 0.56;
        const px = x + Math.cos(a0) * rr * dr;
        const py = y + Math.sin(a0) * rr * dr;
        const cr = rr * (0.14 + E.hash(1900 + k) * 0.16);
        const cg = c.createRadialGradient(px, py, 2, px, py, cr);
        cg.addColorStop(0, k % 2 === 0 ? 'rgba(222,82,28,0.22)' : 'rgba(130,28,10,0.20)');
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = cg;
        c.beginPath();
        c.arc(px, py, cr, 0, TAU);
        c.fill();
      }
    }

    /* Authentic delicate golden-amber rasam froth bubbles clustered organically along the rim */
    if (froth > 0.02) {
      const fr = E.easeOut(froth);
      c.save();
      c.globalAlpha = fr * (is3D ? 0.62 : 0.82);
      if (is3D) {
        const pockets = [0.25, 1.15, 2.35, 3.40, 4.55, 5.45];
        for (let p = 0; p < pockets.length; p++) {
          const pAng = pockets[p] + swirl * 0.35;
          for (let j = 0; j < 18; j++) {
            const idx = p * 18 + j;
            const spreadA = (E.hash(2100 + idx * 3.7) - 0.5) * 0.58;
            const a = pAng + spreadA + Math.sin(t * 1.4 + idx) * 0.015;
            const ringBand = 0.88 + E.hash(2150 + idx * 2.3) * 0.10;
            const bx = x + Math.cos(a) * rr * ringBand;
            const by = y + Math.sin(a) * rr * ringBand;
            const rad = (1.1 + Math.pow(E.hash(2200 + idx), 1.8) * 2.8) * fr;
            c.fillStyle = idx % 3 === 0 ? 'rgba(255,232,172,0.68)' : 'rgba(242,190,98,0.44)';
            c.beginPath();
            c.arc(bx, by, rad, 0, TAU);
            c.fill();
          }
        }
      } else {
        for (let i = 0; i < 68; i++) {
          const a = (i / 68) * TAU + Math.sin(t * 1.4 + i) * 0.03 + swirl * 0.35;
          const ringBand = 0.80 + E.hash(2100 + i * 2.3) * 0.16;
          const bx = x + Math.cos(a) * rr * ringBand;
          const by = y + Math.sin(a) * rr * ringBand;
          const rad = (2.6 + E.hash(2200 + i) * 3.8) * fr;
          c.fillStyle = i % 3 === 0 ? 'rgba(255,228,162,0.72)' : 'rgba(245,194,104,0.52)';
          c.beginPath();
          c.arc(bx, by, rad, 0, TAU);
          c.fill();
        }
      }
      c.restore();
    }

    /* Glistening melted golden cow ghee droplets (2D fallback only; 3D renders via WebGL2 swirling oil shader) */
    if (gheeGlow > 0.02 && !is3D) {
      const gg = E.easeOut(gheeGlow);
      c.save();
      for (let i = 0; i < 18; i++) {
        const dr = 0.14 + E.hash(2600 + i * 2.1) * 0.64;
        const a = E.hash(2700 + i * 1.9) * TAU + swirl * (1.05 - dr * 0.25);
        const gx = x + Math.cos(a) * dr * rr;
        const gy = y + Math.sin(a) * dr * rr;
        const rad = (5.5 + E.hash(2800 + i) * 6.5) * gg;
        const dg = c.createRadialGradient(gx - rad * 0.25, gy - rad * 0.25, 0.5, gx, gy, rad);
        dg.addColorStop(0, 'rgba(255,228,118,0.68)');
        dg.addColorStop(0.7, 'rgba(232,174,38,0.42)');
        dg.addColorStop(1, 'rgba(218,148,22,0)');
        c.fillStyle = dg;
        c.beginPath();
        c.arc(gx, gy, rad, 0, TAU);
        c.fill();
      }
      c.restore();
    }

    c.restore();
  }

  /** Juicy chopped / hand-mashed ripe country red tomato chunks. */
  function drawTomatoChunks(x, y, r, appear, mashSoft, swirl) {
    if (appear <= 0.01) return;
    if (E.K3D && E.K3D.active) {
      E.K3D.emitTomatoChunks(x, y, r, { n: 20, appear, mashSoft, swirl, spread: 1.0, seed: 3100 });
      return;
    }
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 24; i++) {
      const ord = i / 24;
      const sc = E.backOut(E.clamp((appear - ord * 0.55) / 0.45, 0, 1));
      if (sc <= 0.05) continue;
      const dr = Math.sqrt(E.hash(3100 + i * 2.9)) * 0.72;
      const a = E.hash(3200 + i * 1.7) * TAU + swirl * (1.10 - dr * 0.30);
      const gx = x + Math.cos(a) * dr * r;
      const gy = y + Math.sin(a) * dr * r;
      const rot = E.hash(3300 + i * 3.1) * TAU + swirl * 0.60;
      const rx = (13.5 + E.hash(3400 + i) * 7.0) * sc * (1 - mashSoft * 0.16);
      const ry = (9.5 + E.hash(3500 + i) * 5.0) * sc * (1 - mashSoft * 0.10);

      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      E.softShadow(1.8, 2.8, rx * 1.05, ry * 1.05, 0.22 * (1 - mashSoft * 0.5));
      const g = c.createRadialGradient(-rx * 0.22, -ry * 0.22, 1, 0, 0, rx * 1.1);
      g.addColorStop(0, '#EA4C32');
      g.addColorStop(0.58, '#C72B19');
      g.addColorStop(1, '#8E170B');
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(0, 0, rx, ry, 0, 0, TAU);
      c.fill();
      /* Translucent fleshy seed gel highlight */
      c.fillStyle = 'rgba(255,175,132,0.34)';
      c.beginPath();
      c.ellipse(rx * 0.12, -ry * 0.10, rx * 0.44, ry * 0.34, 0, 0, TAU);
      c.fill();
      c.restore();
    }
    c.restore();
  }

  /** Coarsely pounded black pepper, toasted cumin & crushed garlic bits. */
  function drawCrushedSpices(x, y, r, appear, swirl) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    c.save();
    /* Crushed garlic cloves (warm ivory-gold chunks) */
    for (let i = 0; i < 10; i++) {
      const ord = i / 10;
      const sc = E.backOut(E.clamp((appear - ord * 0.55) / 0.45, 0, 1));
      if (sc <= 0.05) continue;
      const dr = 0.18 + E.hash(4100 + i * 2.5) * 0.54;
      const a = E.hash(4200 + i * 1.9) * TAU + swirl * (1.06 - dr * 0.28);
      const gx = x + Math.cos(a) * dr * r;
      const gy = y + Math.sin(a) * dr * r;
      const rot = E.hash(4300 + i * 3.1) * TAU + swirl * 0.55;
      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      c.fillStyle = i % 2 ? '#F3E3B6' : '#E5CF92';
      c.beginPath();
      c.ellipse(0, 0, 7.5 * sc, 5.2 * sc, 0, 0, TAU);
      c.fill();
      c.restore();
    }
    /* Coarse cracked black pepper & cumin flecks */
    for (let i = 0; i < 52; i++) {
      const ord = i / 52;
      const sc = E.clamp((appear - ord * 0.55) / 0.45, 0, 1);
      if (sc <= 0.08) continue;
      const dr = Math.sqrt(E.hash(4500 + i * 2.7)) * 0.78;
      const a = E.hash(4600 + i * 1.7) * TAU + swirl * (1.08 - dr * 0.30);
      const gx = x + Math.cos(a) * dr * r;
      const gy = y + Math.sin(a) * dr * r;
      const rad = (2.2 + E.hash(4700 + i) * 2.4) * sc;
      c.fillStyle = i % 3 === 0 ? '#6E4A22' : '#241B15';
      c.beginPath();
      c.arc(gx, gy, rad, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  /** Broken dried red chilli segments for authentic South Indian rasam tadka. */
  function drawRedChilliPieces(x, y, r, appear, swirl) {
    if (appear <= 0.01) return;
    if (E.K3D && E.K3D.active) {
      E.K3D.emitRedChillies(x, y, r, { n: 5, appear, swirl, spread: 1.0, seed: 5310 });
      return;
    }
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 5; i++) {
      const ord = i / 5;
      const sc = E.backOut(E.clamp((appear - ord * 0.55) / 0.45, 0, 1));
      if (sc <= 0.05) continue;
      const dr = 0.22 + E.hash(5310 + i * 2.1) * 0.46;
      const a = E.hash(5350 + i * 1.9) * TAU + swirl * (1.08 - dr * 0.32);
      const gx = x + Math.cos(a) * dr * r;
      const gy = y + Math.sin(a) * dr * r;
      const rot = E.hash(5390 + i * 3.3) * TAU + swirl * 0.7;
      const len = (19 + E.hash(5420 + i) * 7) * sc;
      const wid = (7.2 + E.hash(5450 + i) * 1.8) * sc;

      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      E.softShadow(2, 3.5, len * 0.65, wid * 0.85, 0.24);
      const g = c.createLinearGradient(0, -wid, 0, wid);
      g.addColorStop(0, '#BC291C');
      g.addColorStop(0.55, '#8A160E');
      g.addColorStop(1, '#540B06');
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(-len * 0.5, -wid * 0.5, len, wid, wid * 0.38);
      c.fill();
      c.fillStyle = 'rgba(255,196,158,0.34)';
      c.beginPath();
      c.ellipse(-len * 0.12, -wid * 0.16, len * 0.28, wid * 0.16, 0, 0, TAU);
      c.fill();
      c.restore();
    }
    c.restore();
  }

  /** Slender toasted cumin seeds (jeera). */
  function drawCuminSeeds(x, y, r, appear, swirl) {
    if (appear <= 0.01) return;
    if (E.K3D && E.K3D.active) {
      E.K3D.emitCuminSeeds(x, y, r, { n: 28, appear, swirl, spread: 1.0, seed: 5800 });
      return;
    }
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 28; i++) {
      const ord = i / 28;
      const sc = E.backOut(E.clamp((appear - ord * 0.58) / 0.42, 0, 1));
      if (sc <= 0.05) continue;
      const dr = Math.sqrt(E.hash(5800 + i * 2.3)) * 0.72;
      const a = E.hash(5900 + i * 1.7) * TAU + swirl * (1.06 - dr * 0.28);
      const gx = x + Math.cos(a) * dr * r;
      const gy = y + Math.sin(a) * dr * r;
      const rot = E.hash(6000 + i * 3.1) * TAU + swirl * 0.65;
      const rx = (5.8 + E.hash(6100 + i) * 1.8) * sc;
      const ry = (2.0 + E.hash(6200 + i) * 0.6) * sc;
      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      c.fillStyle = i % 2 ? '#7C5428' : '#5E3B18';
      c.beginPath();
      c.ellipse(0, 0, rx, ry, 0, 0, TAU);
      c.fill();
      c.restore();
    }
    c.restore();
  }

  /* --------------------------------------------------- cooking vessels */

  function drawCookingPhase(t, tt, cur) {
    const c = E.ctx;
    const pSwirl = potSwirlAt(tt);
    const bSwirl = bowlSwirlAt(tt);
    const tadkaSwirl = cur.k === 2
      ? E.ease(E.seg(cur.tk, 3.45, 4.65)) * 0.90
      : (cur.k > 2 ? 0.90 : 0);

    const toTadka = cur.k === 2 ? E.ease(E.seg(cur.tk, 0.0, 0.48)) : 0;
    const fromTadka = cur.k === 3 ? 1 - E.ease(E.seg(cur.tk, 0.0, 0.48)) : 0;

    const showMainPot = cur.k <= 1 || (cur.k === 2 && toTadka < 0.995);
    const showTadkaPan = (cur.k === 2 && toTadka > 0.005) || (cur.k === 3 && fromTadka > 0.005);
    const showClayPot = cur.k >= 4 || (cur.k === 3 && fromTadka < 0.995);

    const bTomato = built(0, cur, 0.22, 1.38);
    const bTamWater = built(0, cur, 1.55, 2.75);
    const mashSoft = built(0, cur, 2.85, 4.30);

    const bHaldi = built(1, cur, 0.22, 1.40);
    const bPounded = built(1, cur, 1.60, 2.85);
    const bFroth = built(1, cur, 2.95, 4.45);
    const brothDepth = E.clamp(mashSoft * 0.42 + bHaldi * 0.28 + bFroth * 0.30, 0, 1);

    const bGhee = built(2, cur, 0.42, 1.30);
    const bMustard = built(2, cur, 1.45, 2.45);
    const bCumin = built(2, cur, 1.65, 2.75);
    const bRedChilli = built(2, cur, 2.92, 3.85);
    const bCurry = built(2, cur, 3.00, 3.92);

    const bTadkaPour = built(3, cur, 0.55, 1.90);
    const bCori = built(4, cur, 0.25, 2.35);

    /* 1. White Ceramic Kadhai — Tomato-Tamarind Base & Frothy Simmer (Steps 0-1) */
    if (showMainPot) {
      const dxPot = cur.k === 2 ? -toTadka * 1160 : 0;
      const flame = cur.k === 0
        ? 0.55 * E.seg(cur.tk, 1.6, 2.8)
        : cur.k === 1
          ? 0.85 * (1 - E.seg(cur.tk, 4.05, 4.55))
          : 0;
      c.save();
      c.translate(dxPot, 0);
      E.burnerTop(CX, CY, R, { t, flame });
      E.kadhai(CX, CY, R, { seed: 486 });

      E.panClip(CX, CY, IR, () => {
        if (bTamWater > 0.01) {
          drawRasamBroth(CX, CY, IR, bTamWater, brothDepth, bFroth, pSwirl, 0, t);
        }
        if (bTomato > 0.01) {
          drawTomatoChunks(CX, CY, IR * 0.76, bTomato, mashSoft * 0.65, pSwirl);
        }
        if (bPounded > 0.01) {
          drawCrushedSpices(CX, CY, IR * 0.78, bPounded, pSwirl);
        }
        if (cur.k === 1 && bFroth > 0.15 && cur.tk < 4.45) {
          const sInt = Math.sin(E.seg(cur.tk, 2.8, 4.45) * Math.PI) * 0.55;
          E.sizzle(CX, CY, IR * 0.72, t, { n: 14, intensity: sInt, seed: 910 });
        }
      }, {
        surface: {
          wetness: 0.25 + bTamWater * 0.70,
          oilSheen: 0.10 * bTamWater,
          simmer: cur.k === 1 ? 0.55 * bFroth : 0.15 * bTamWater,
          swirl: pSwirl,
          grainRelief: 0.42,
          meniscus: 0.88 * bTamWater,
          brothSSS: 0.72 * bTamWater,
          oilTint: '#f6c844',
        },
      });

      if (cur.k === 1 && bFroth > 0.12) {
        E.steamTop(CX, CY, IR * 0.76, t, { n: 9, alpha: 0.30 * bFroth, speed: 0.36, seed: 932 });
      }
      c.restore();
    }

    /* 2. White Ceramic Tempering Pan on Hob (Step 2: Sizzling Ghee Tadka) */
    if (showTadkaPan) {
      const dxPan = cur.k === 2 ? (1 - toTadka) * 1160 : (1 - fromTadka) * 1160;
      const flame = cur.k === 2
        ? 0.90 * (1 - E.seg(cur.tk, 4.15, 4.65))
        : 0;
      c.save();
      c.translate(dxPan, 0);
      E.burnerTop(CX, CY, R, { t, flame });
      E.kadhai(CX, CY, R, { seed: 492 });

      E.panClip(CX, CY, IR, () => {
        if (bGhee > 0.01) {
          E.panFill(CX, CY, IR, {
            fill: '#ECC244', level: 0.58 * E.easeOut(bGhee), seed: 374, alpha: 0.94, t,
          });
        }
        if (flame > 0.15 && cur.k === 2 && cur.tk > 1.35) {
          E.sizzle(CX, CY, IR * 0.68, t, { n: 22, intensity: 0.85 * flame, seed: 893 });
        }
        if (bMustard > 0.01) {
          E.grains(CX, CY, IR, { n: 34, size: 7, fill: '#261A14', appear: bMustard, seed: 326, spread: 0.70, swirl: tadkaSwirl });
        }
        if (bCumin > 0.01) {
          drawCuminSeeds(CX, CY, IR * 0.74, bCumin, tadkaSwirl);
        }
        if (cur.k === 2 && cur.tk > 1.50 && cur.tk < 3.40) {
          E.splutter(CX, CY, IR * 0.68, t, { n: 10, size: 3.5, seed: 887 });
        }
        if (bRedChilli > 0.01) {
          drawRedChilliPieces(CX, CY, IR * 0.66, bRedChilli, tadkaSwirl);
        }
        if (bCurry > 0.01) {
          E.curryLeaves(CX, CY, IR, { n: 11, size: 42, appear: bCurry, seed: 702, spread: 0.66, swirl: tadkaSwirl });
        }
      }, {
        surface: {
          wetness: 0.96,
          oilSheen: 0.82,
          simmer: flame * 0.72,
          swirl: tadkaSwirl,
          grainRelief: 0.20,
          meniscus: 0.88,
          brothSSS: 0.45,
          oilTint: '#f6cf54',
        },
      });
      c.restore();
    }

    /* 3. Traditional Earthen Clay Pot (Manchatti) — Receiving Tadka & Fresh Coriander (Steps 3-4) */
    if (showClayPot) {
      const dxClay = cur.k === 3 ? -fromTadka * 1160 : 0;
      c.save();
      c.translate(dxClay, 0);
      E.clayBowl(CX, CY, R, { seed: 498 });

      E.panClip(CX, CY, IR, () => {
        drawRasamBroth(CX, CY, IR, 1, 1, 1, bSwirl, bTadkaPour, t);
        drawTomatoChunks(CX, CY, IR * 0.74, 1, 0.65, bSwirl);
        drawCrushedSpices(CX, CY, IR * 0.76, 1, bSwirl);

        if (bTadkaPour > 0.01) {
          E.grains(CX, CY, IR, { n: 32, size: 7, fill: '#241812', appear: bTadkaPour, seed: 326, spread: 0.70, swirl: bSwirl });
          drawCuminSeeds(CX, CY, IR * 0.72, bTadkaPour, bSwirl);
          drawRedChilliPieces(CX, CY, IR * 0.66, bTadkaPour, bSwirl);
          E.curryLeaves(CX, CY, IR, { n: 11, size: 42, appear: bTadkaPour, seed: 702, spread: 0.66, swirl: bSwirl });
          if (cur.k === 3 && cur.tk > 0.55 && cur.tk < 2.25) {
            const sInt = Math.sin(E.seg(cur.tk, 0.55, 2.25) * Math.PI) * 0.70;
            E.sizzle(CX, CY, IR * 0.64, t, { n: 15, intensity: sInt, seed: 908 });
          }
        }

        if (bCori > 0.01) {
          E.flecks(CX, CY, IR, { n: 30, size: 24, appear: bCori, seed: 942, spread: 0.72, swirl: 0, radial: true });
        }
      }, {
        surface: {
          wetness: 0.94,
          oilSheen: 0.14 + bTadkaPour * 0.76,
          simmer: cur.k === 3 ? 0.45 : 0.22,
          swirl: bSwirl,
          grainRelief: 0.42,
          meniscus: 0.90,
          brothSSS: 0.76,
          oilTint: '#f6c844',
        },
      });

      E.steamTop(CX, CY, IR * 0.76, t, { n: 9, alpha: 0.30, speed: 0.34, seed: 940 });
      c.restore();
    }
  }

  /* ---------------------------------------------------------- the hands */

  function drawSpoonHand(tk, t0, t1, coat) {
    const env = handEnv(tk, t0, t1, 0.26);
    if (env <= 0.01) return;
    const phase = Math.max(0, tk - t0) * 4.0;
    const tipX = CX + Math.cos(phase) * 98;
    const tipY = CY + Math.sin(phase) * 82;
    const wx = E.lerp(1220, 955 + Math.cos(phase) * 24, env);
    const wy = E.lerp(520, 480 + Math.sin(phase) * 38, env);
    const ang = Math.atan2(tipY - wy, tipX - wx);
    const dist = Math.hypot(tipX - wx, tipY - wy);
    E.handSpoon(wx, wy, ang, HS, { reach: dist / HS, coat });
  }

  function drawSpatulaHand(tk, t0, t1, coat) {
    const env = handEnv(tk, t0, t1, 0.24);
    if (env <= 0.01) return;
    const phase = Math.max(0, tk - t0) * 4.2;
    const tipX = CX + Math.cos(phase) * 98;
    const tipY = CY + Math.sin(phase) * 82;
    const wx = E.lerp(1220, 955 + Math.cos(phase) * 24, env);
    const wy = E.lerp(520, 480 + Math.sin(phase) * 38, env);
    const ang = Math.atan2(tipY - wy, tipX - wx);
    const dist = Math.hypot(tipX - wx, tipY - wy);
    E.handSpatula(wx, wy, ang, HS, { reach: dist / HS, coat });
  }

  function drawHand(t, cur) {
    const tk = cur.tk;
    switch (cur.k) {
      case 0: {
        /* Beat 1 (0.0..1.45): tip chopped ripe red country tomatoes into ceramic kadhai */
        const envT = handEnv(tk, 0.0, 1.45, 0.24);
        if (envT > 0.01) {
          const tip = E.ease(E.seg(tk, 0.20, 0.46)) * (1 - E.ease(E.seg(tk, 1.02, 1.32)));
          const wx = E.lerp(1200, 905 - tip * 22, envT);
          const wy = E.lerp(445, 452, envT);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          E.spiceRain(bx - 34, by, CX + 12, CY, t, tip, { kind: 'tomato', n: 18, spread: 132, speed: 2.0 });
          E.handBowl(wx, wy, ang, HS, { contents: '#D33722', texture: 'grains', tip, reach: 1.04, seed: 644 });
        }
        /* Beat 2 (1.40..2.85): pour amber tamarind extract + water */
        const envW = handEnv(tk, 1.40, 2.85, 0.24);
        if (envW > 0.01) {
          const tip = E.ease(E.seg(tk, 1.60, 1.88)) * (1 - E.ease(E.seg(tk, 2.40, 2.70)));
          const wx = E.lerp(1210, 916 - tip * 24, envW);
          const wy = E.lerp(496, 454 - tip * 10, envW);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          const grow = E.seg(tk, 1.62, 1.92);
          const taper = 1 - E.seg(tk, 2.36, 2.66);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(bx - 34, by + 4, CX + 16, CY - 6, grow, {
              col: '#B55A24', w: 15, t, taper,
            });
          }
          E.handBowl(wx, wy, ang, HS, { contents: '#9B481B', tip, reach: 1.04 });
        }
        /* Beat 3 (2.80..4.40): mash tomatoes gently into tamarind broth */
        drawSpoonHand(tk, 2.80, 4.40, '#BA461B');
        break;
      }
      case 1: {
        /* Beat 1 (0.0..1.50): pinch turmeric & rock salt */
        const envH = handEnv(tk, 0.0, 1.50, 0.24);
        if (envH > 0.01) {
          const open = Math.sin(E.seg(tk, 0.18, 1.24) * Math.PI);
          const sway = Math.sin(tk * 5.6) * 20;
          const wx = E.lerp(1180, 756, envH);
          const wy = E.lerp(410, 444 + sway, envH);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 68, wy, CX + 4, CY, t, open, { kind: 'turmeric', n: 22, spread: 118, speed: 2.0 });
          E.spiceRain(wx - 64, wy + 6, CX - 6, CY + 4, t, open, { kind: 'salt', n: 18, spread: 116, speed: 2.2 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        /* Beat 2 (1.45..2.95): tip freshly pounded black pepper, cumin & crushed garlic */
        const envP = handEnv(tk, 1.45, 2.95, 0.24);
        if (envP > 0.01) {
          const tip = E.ease(E.seg(tk, 1.65, 1.92)) * (1 - E.ease(E.seg(tk, 2.48, 2.76)));
          const wx = E.lerp(1200, 904 - tip * 20, envP);
          const wy = E.lerp(446, 452, envP);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          E.spiceRain(bx - 32, by, CX + 10, CY, t, tip, { kind: 'mustard', n: 26, spread: 124, speed: 2.1 });
          E.handBowl(wx, wy, ang, HS, { contents: '#6E5538', texture: 'grains', tip, reach: 1.04, seed: 652 });
        }
        /* Beat 3 (2.90..4.60): gentle stir as frothy golden-amber rasam simmers */
        drawSpoonHand(tk, 2.90, 4.60, '#B53814');
        break;
      }
      case 2: {
        /* Beat 1 (0.35..1.35): pour 1.5 tbsp pure cow ghee */
        const envG = handEnv(tk, 0.35, 1.35, 0.20);
        if (envG > 0.01) {
          const tip = E.ease(E.seg(tk, 0.50, 0.72)) * (1 - E.ease(E.seg(tk, 1.02, 1.24)));
          const wx = E.lerp(1210, 918 - tip * 24, envG);
          const wy = E.lerp(498, 454 - tip * 10, envG);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          const grow = E.seg(tk, 0.52, 0.76);
          const taper = 1 - E.seg(tk, 0.98, 1.22);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(bx - 34, by + 4, CX + 18, CY - 6, grow, {
              col: '#EBC248', w: 13, t, taper,
            });
          }
          E.handBowl(wx, wy, ang, HS, { contents: '#EBC248', tip, reach: 1.04 });
        }
        /* Beat 2 (1.30..2.90): tip mustard & cumin seeds */
        const envSp = handEnv(tk, 1.30, 2.90, 0.24);
        if (envSp > 0.01) {
          const tip = E.ease(E.seg(tk, 1.50, 1.78)) * (1 - E.ease(E.seg(tk, 2.42, 2.70)));
          const wx = E.lerp(1200, 904 - tip * 20, envSp);
          const wy = E.lerp(445, 450, envSp);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          E.spiceRain(bx - 34, by, CX + 12, CY, t, tip, { kind: 'mustard', n: 26, spread: 120, speed: 2.1 });
          E.handBowl(wx, wy, ang, HS, { contents: '#5C4426', texture: 'grains', tip, reach: 1.04, seed: 564 });
        }
        /* Beat 3 (2.85..3.80): pinch fresh curry leaves, broken red chilli & hing + stir */
        const envH = handEnv(tk, 2.85, 3.80, 0.20);
        if (envH > 0.01) {
          const open = Math.sin(E.seg(tk, 3.00, 3.62) * Math.PI);
          const wx = E.lerp(1180, 756, envH);
          const wy = E.lerp(408, 444, envH);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 70, wy, CX, CY, t, open, { kind: 'curryLeaf', n: 11, spread: 115, speed: 1.9 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        drawSpatulaHand(tk, 3.70, 4.75, '#E2B23E');
        break;
      }
      case 3: {
        /* Beat 1 (0.45..1.95): pour sizzling golden ghee tadka over steaming Tomato Rasam */
        const envP = handEnv(tk, 0.45, 1.95, 0.24);
        if (envP > 0.01) {
          const tip = E.ease(E.seg(tk, 0.65, 0.92)) * (1 - E.ease(E.seg(tk, 1.50, 1.78)));
          const wx = E.lerp(1210, 912 - tip * 24, envP);
          const wy = E.lerp(492, 452 - tip * 10, envP);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          const grow = E.seg(tk, 0.66, 0.95);
          const taper = 1 - E.seg(tk, 1.46, 1.74);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(bx - 34, by + 4, CX + 14, CY - 4, grow, {
              col: '#E7B732', w: 14, t, taper,
            });
          }
          E.spiceRain(bx - 30, by + 4, CX + 6, CY + 2, t, tip, { kind: 'mustard', n: 18, spread: 118, speed: 2.1 });
          E.spiceRain(bx - 26, by + 6, CX - 6, CY + 6, t, tip, { kind: 'curryLeaf', n: 9, spread: 112, speed: 1.8 });
          E.handBowl(wx, wy, ang, HS, { contents: '#DFAA28', texture: 'grains', tip, reach: 1.04, seed: 576 });
        }
        /* Beat 2 (1.90..4.20): gentle swirl infusing aromatic tempering into hot rasam */
        drawSpoonHand(tk, 1.90, 4.20, '#B53814');
        break;
      }
      case 4: {
        /* Beat 1 (0.10..2.65): scatter a generous handful of fresh emerald coriander */
        const envCo = handEnv(tk, 0.10, 2.65, 0.26);
        if (envCo > 0.01) {
          const open = Math.sin(E.seg(tk, 0.34, 2.30) * Math.PI);
          const sway = Math.sin((tk - 0.10) * 5.2) * 24;
          const wx = E.lerp(1180, 756, envCo);
          const wy = E.lerp(394, 438 + sway, envCo);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 70, wy, CX, CY, t, open, { kind: 'coriander', n: 26, spread: 132, speed: 1.9 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        break;
      }
    }
  }

  /* --------------------------------------------------- full-frame DSLR hero */

  function drawHeroPhoto(alpha, zoom) {
    const img = E.IMG && E.IMG.tomato_rasam_hero;
    return E.heroServeFrame(img, {
      alpha,
      zoom,
      vignette: true,
      vignetteAlpha: 0.20,
    });
  }

  /* ----------------------------------------------------- the shot */

  function draw(t) {
    const inCooking = t >= INTRO;
    const tt = Math.max(0, t - INTRO);
    const cur = stepAt(tt);
    const serving = inCooking && cur.k === 5;

    if (!inCooking) {
      const heroAlpha = 1 - E.ease(E.seg(t, INTRO - 0.55, INTRO));
      const heroZoom = 1.00 + 0.045 * E.ease(E.seg(t, 0.0, INTRO));

      if (heroAlpha < 0.995) {
        E.woodTop();
        E.camBegin(E.W / 2, E.H / 2, 1.0, 0);
        E.tableAccents({ slide: 0 });
        drawCookingPhase(t, 0, { k: 0, tk: 0, dur: STEP_DURS[0] });
        E.camEnd();
      }
      drawHeroPhoto(heroAlpha, heroZoom);

      const introBarA = E.easeOut(E.seg(t, 0.15, 0.45)) * (1 - E.easeIn(E.seg(t, INTRO - 0.45, INTRO)));
      E.cookingHeader({
        title: 'TOMATO RASAM',
        titleAlpha: E.seg(t, 0.0, 0.35),
      });
      E.stepBar({
        y: BAR_Y,
        label: 'THAKKALI RASAM',
        amount: 'South Indian · 15 mins',
        alpha: introBarA,
        progress: 0,
      });
      return;
    }

    const serveAlpha = serving ? E.ease(E.seg(cur.tk, 0.25, 1.05)) : 0;
    const serveZoom = serving ? 1.00 + 0.050 * E.ease(E.seg(cur.tk, 0.25, 4.2)) : 1.0;

    if (serveAlpha < 0.995) {
      E.woodTop();
      const camZoom = serving ? 1.0 : 1.0 + 0.016 * Math.sin(tt * 0.45);
      E.camBegin(E.W / 2, E.H / 2, camZoom, 0);
      E.tableAccents({ slide: 0 });
      drawCookingPhase(t, tt, cur);
      if (!serving) drawHand(t, cur);
      E.camEnd();
    }

    if (serveAlpha > 0.005) {
      drawHeroPhoto(serveAlpha, serveZoom);
    }

    const info = stepBarInfo(cur);
    const barA = E.easeOut(E.seg(cur.tk, 0, 0.25));
    const overallProg = serving
      ? (5 + E.seg(cur.tk, 0, 2.0)) / STEP_DURS.length
      : (cur.k + E.clamp(cur.tk / cur.dur, 0, 1)) / STEP_DURS.length;

    E.stepBar({
      y: BAR_Y,
      label: info.label,
      amount: info.amount,
      n: cur.k + 1,
      total: STEP_DURS.length,
      alpha: barA,
      progress: overallProg,
    });

    const titleOut = 1 - E.seg(tt, 1.4, 2.1);
    const readyIn = serving ? E.seg(cur.tk, 1.65, 2.25) : 0;
    if (readyIn > 0.01) {
      E.cookingHeader({ title: 'TOMATO RASAM READY', titleAlpha: readyIn, celebrate: true });
    } else if (titleOut > 0.01) {
      E.cookingHeader({ title: 'TOMATO RASAM', titleAlpha: titleOut });
    } else {
      E.cookingHeader({ title: null });
    }
  }

  E.scene = {
    name: 'cook008',
    size: { w: 1080, h: 1080 },
    duration: INTRO + TOTAL_COOK,
    shots: [
      { t0: 0.0, t1: INTRO + TOTAL_COOK, draw },
    ],
    carousel: {
      title: 'TOMATO RASAM',
      subtitle: 'Authentic South Indian Thakkali Rasam (Freshly Pounded Spices)',
      badge: 'IMMUNITY BROTH',
      meta: ['15 mins', 'Gut-warming', 'Serves 4'],
      coverTime: 1.15,
      finalTime: 26.4,
      ingredients: [
        { name: 'Ripe Country Tomatoes', qty: '2 medium (mashed)' },
        { name: 'Tamarind Extract + Water', qty: '2 tbsp + 2.5 cups' },
        { name: 'Black Peppercorns (Milagu)', qty: '1 tsp (crushed)' },
        { name: 'Cumin & Coriander Seeds', qty: '1.5 tsp + 1 tsp' },
        { name: 'Fresh Garlic Cloves', qty: '4-5 pods (crushed)' },
        { name: 'Pure Cow Ghee', qty: '1.5 tbsp' },
        { name: 'Mustard, Dry Red Chilli & Hing', qty: '1/2 tsp + 1 + pinch' },
        { name: 'Curry Leaves & Fresh Coriander', qty: '1 sprig + handful' },
      ],
      steps: [
        {
          t: 5.85,
          title: 'Mash Tomatoes in Tamarind Water',
          desc: 'Combine chopped country tomatoes with tangy tamarind extract and 2.5 cups water, mashing gently to release sweet, vibrant tomato juices.',
        },
        {
          t: 10.65,
          title: 'Add Pounded Spices & Frothy Simmer',
          desc: 'Stir in turmeric, salt, and freshly pounded black pepper, cumin & garlic. Simmer gently until a golden frothy ring rises — never roll-boil!',
        },
        {
          t: 15.25,
          title: 'Prepare Sizzling Ghee Tadka',
          desc: 'Heat 1.5 tbsp pure cow ghee, splutter mustard & cumin seeds, and crisp broken dry red chilli, fresh curry leaves & a pinch of hing.',
        },
        {
          t: 17.55,
          title: 'Pour Tadka Over Steaming Rasam',
          desc: 'Pour the aromatic sizzling ghee tempering directly into the hot earthen pot of rasam and swirl gently to infuse those warm spice oils.',
        },
        {
          t: 21.85,
          title: 'Finish with Fresh Coriander',
          desc: 'Scatter a generous handful of fresh chopped coriander leaves, rest covered 5 minutes, and serve piping hot over rice with crispy papad!',
        },
      ],
      benefits: [
        'Freshly crushed black pepper, cumin & garlic warm immunity & digestion',
        'Stopping at the frothy simmer preserves bright aroma without bitterness',
        'Tangy tamarind & ripe tomatoes create a light, restorative everyday broth',
      ],
      cta: 'Save & share this recipe · Follow @paramkisan',
      hashtags: [
        '#TomatoRasam', '#ThakkaliRasam', '#SouthIndianFood', '#RasamRecipe',
        '#SouthIndianRecipes', '#ImmunitySoup', '#ComfortFood', '#ParamKisan',
      ],
    },
  };
})();

/* =============================================================================
   scenes/cook007.js — "South Indian Ven Pongal (Khara Pongal) in six steps"
   -----------------------------------------------------------------------------
   A 27.4-second, square (1080 x 1080) top-down traditional South Indian recipe.

      0.0 -  2.4   intro      · VEN PONGAL title + full-frame DSLR hero preview
      2.4 -  6.8   1 · roast  (white ceramic pan: dry-roast yellow moong dal + add rice)
      6.8 - 11.4   2 · simmer (pour 4.5 cups water, ginger & salt -> mash velvety creamy)
     11.4 - 16.2   3 · tadka  (sizzling pure ghee: cashews, black pepper, cumin & curry leaf)
     16.2 - 20.4   4 · pour   (earthen clay bowl: pour sizzling ghee tadka over pongal -> fold)
     20.4 - 23.2   5 · finish (final drizzle of warm pure cow ghee & rising aromatic steam)
     23.2 - 27.4   6 · serve  (crossfade to full-frame DSLR plated Ven Pongal)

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
      if (tk < 1.45) return { label: 'MOONG DAL', amount: '1/2 cup split yellow dal' };
      if (tk < 2.85) return { label: 'DRY ROAST', amount: 'stir until lightly aromatic' };
      return { label: 'ADD RICE', amount: '1 cup rinsed Sona Masuri' };
    }
    if (cur.k === 1) {
      if (tk < 1.55) return { label: 'POUR WATER', amount: '4.5 cups for silky texture' };
      if (tk < 2.85) return { label: 'GINGER & SALT', amount: '1 tsp grated ginger + salt' };
      return { label: 'SIMMER & MASH', amount: 'soft creamy pongal base' };
    }
    if (cur.k === 2) {
      if (tk < 1.35) return { label: 'MELT GHEE', amount: '3 tbsp pure cow ghee' };
      if (tk < 2.95) return { label: 'TOAST SPICES', amount: 'cashews, pepper & cumin' };
      return { label: 'CRISP HERBS', amount: 'curry leaves, ginger & hing' };
    }
    if (cur.k === 3) {
      return tk < 1.95
        ? { label: 'POUR TADKA', amount: 'sizzling golden ghee tadka' }
        : { label: 'FOLD GENTLY', amount: 'infuse pepper & cumin aroma' };
    }
    if (cur.k === 4) {
      return { label: 'GHEE FINISH', amount: '1 tbsp warm pure cow ghee' };
    }
    return { label: 'SERVE HOT', amount: 'authentic South Indian Ven Pongal' };
  }

  /* --------------------------------------------------- custom visuals */

  function potSwirlAt(tt) {
    const s0 = E.ease(E.seg(tt, STEP_STARTS[0] + 1.40, STEP_STARTS[0] + 2.85)) * 1.15;
    const s1 = E.ease(E.seg(tt, STEP_STARTS[1] + 2.85, STEP_STARTS[2])) * 1.65;
    return s0 + s1;
  }

  function bowlSwirlAt(tt) {
    const s3 = E.ease(E.seg(tt, STEP_STARTS[3] + 1.95, STEP_STARTS[4])) * 1.35;
    return s3;
  }

  /**
   * High-contrast dry-roasting split yellow moong dal bed + rinsed Sona Masuri rice
   * grains resting cleanly inside the white ceramic kadhai in Step 0-1.
   */
  function drawDryRoastMound(x, y, r, bDal, dalToast, bRice, swirl) {
    const c = E.ctx;
    if (bDal > 0.01) {
      const rr = r * 0.78 * E.easeOut(bDal);
      const hi = E.mixHex('#F3CE56', '#E4AE34', dalToast);
      const mid = E.mixHex('#E2B236', '#CE8E20', dalToast);
      const dk = E.mixHex('#BC891E', '#9E6512', dalToast);

      c.save();
      c.globalAlpha = E.clamp(bDal * 1.2, 0, 1);
      /* Warm golden split moong dal bed with soft contact shadow on white ceramic */
      E.softShadow(x + 4, y + 6, rr * 0.98, rr * 0.98, 0.22);
      const bg = c.createRadialGradient(x - rr * 0.18, y - rr * 0.22, rr * 0.08, x, y, rr * 1.02);
      bg.addColorStop(0, hi);
      bg.addColorStop(0.68, mid);
      bg.addColorStop(1, dk);
      c.fillStyle = bg;
      c.beginPath();
      c.arc(x, y, rr * 0.88, 0, TAU);
      c.fill();

      /* 260 crisp split yellow moong dal grains */
      const dalCols = [
        E.mixHex('#FAE078', '#EFC24A', dalToast),
        E.mixHex('#E8B838', '#D39422', dalToast),
        E.mixHex('#C58F1C', '#A66A10', dalToast),
      ];
      for (let layer = 0; layer < 3; layer++) {
        c.fillStyle = dalCols[layer];
        c.beginPath();
        for (let i = layer; i < 260; i += 3) {
          const ord = (i % 45) / 45;
          const sc = E.clamp((bDal - ord * 0.52) / 0.48, 0, 1);
          if (sc <= 0.08) continue;
          const dr = Math.sqrt(E.hash(7100 + i * 2.9));
          const a = E.hash(7400 + i * 1.7) * TAU + swirl * (1.12 - dr * 0.34);
          const gx = x + Math.cos(a) * dr * rr * 0.92;
          const gy = y + Math.sin(a) * dr * rr * 0.92;
          const rot = E.hash(7700 + i * 3.1) * TAU + swirl * 0.65;
          const rx = (5.4 + E.hash(7900 + i) * 2.2) * sc;
          const ry = (3.6 + E.hash(8100 + i) * 1.4) * sc;
          c.moveTo(gx + Math.cos(rot) * rx, gy + Math.sin(rot) * rx);
          c.ellipse(gx, gy, rx, ry, rot, 0, TAU);
        }
        c.fill();
      }
      c.restore();
    }

    if (bRice > 0.01) {
      const rr = r * 0.72 * E.easeOut(bRice);
      c.save();
      c.globalAlpha = E.clamp(bRice * 1.18, 0, 1);
      /* Crisp washed Sona Masuri rice grains scattered generously atop the golden dal */
      const riceCols = ['#B8A988', '#EAE2CC', '#FFFFFF'];
      for (let layer = 0; layer < 3; layer++) {
        c.fillStyle = riceCols[layer];
        c.beginPath();
        for (let i = layer; i < 240; i += 3) {
          const ord = (i % 45) / 45;
          const sc = E.clamp((bRice - ord * 0.52) / 0.48, 0, 1);
          if (sc <= 0.08) continue;
          const dr = Math.sqrt(E.hash(8400 + i * 2.7));
          const a = E.hash(8700 + i * 1.9) * TAU + swirl * (1.08 - dr * 0.30);
          const ox = layer === 0 ? 1.5 : 0;
          const oy = layer === 0 ? 2.0 : 0;
          const gx = x + Math.cos(a) * dr * rr * 0.90 + ox;
          const gy = y + Math.sin(a) * dr * rr * 0.90 + oy;
          const rot = E.hash(9000 + i * 3.1) * TAU + swirl * 0.65;
          const rx = (6.8 + E.hash(9200 + i) * 2.8) * sc;
          const ry = (2.6 + E.hash(9400 + i) * 1.0) * sc;
          c.moveTo(gx + Math.cos(rot) * rx, gy + Math.sin(rot) * rx);
          c.ellipse(gx, gy, rx, ry, rot, 0, TAU);
        }
        c.fill();
      }
      c.restore();
    }
  }

  /**
   * Creamy mashed South Indian Ven Pongal base (soft ivory-gold Sona Masuri rice
   * & tender split yellow moong dal with silky porridge folds and golden ghee sheen).
   */
  function drawPongalBase(x, y, r, appear, mashProgress, swirl, gheeGloss) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    const rr = r * 0.92 * E.easeOut(appear);

    c.save();
    c.globalAlpha = E.clamp(appear * 1.15, 0, 1);

    /* Cohesive creamy ivory-gold pongal base */
    const hi = E.mixHex('#F7F1DD', '#FAF3DC', mashProgress);
    const mid = E.mixHex('#ECE0BC', '#EFE1B5', mashProgress);
    const dk = E.mixHex('#D3C192', '#D4BE85', mashProgress);
    const bg = c.createRadialGradient(x - rr * 0.20, y - rr * 0.24, rr * 0.06, x, y, rr * 1.04);
    bg.addColorStop(0, hi);
    bg.addColorStop(0.65, mid);
    bg.addColorStop(1, dk);
    c.fillStyle = bg;
    c.beginPath();
    c.arc(x, y, rr, 0, TAU);
    c.fill();

    /* Soft mashed rice & tender yellow moong dal grains */
    const grainCols = ['#FDF9EC', '#F2E5BC', '#E5C96E'];
    for (let layer = 0; layer < 3; layer++) {
      c.fillStyle = grainCols[layer];
      c.beginPath();
      for (let i = layer; i < 390; i += 3) {
        const ord = (i % 55) / 55;
        const sc = E.clamp((appear - ord * 0.45) / 0.55, 0, 1);
        if (sc <= 0.08) continue;
        const dr = Math.sqrt(E.hash(1400 + i * 2.9));
        const a = E.hash(1700 + i * 1.7) * TAU + swirl * (1.10 - dr * 0.34);
        const gx = x + Math.cos(a) * dr * rr * 0.93;
        const gy = y + Math.sin(a) * dr * rr * 0.93;
        const rot = E.hash(2100 + i * 3.1) * TAU + swirl * 0.65;
        const isDal = layer === 2;
        const rx = (isDal ? (4.6 + E.hash(2400 + i) * 2.0) : (6.8 + E.hash(2400 + i) * 3.0)) * sc;
        const ry = (isDal ? (3.5 + E.hash(2700 + i) * 1.3) : (3.2 + E.hash(2700 + i) * 1.4 + mashProgress * 0.6)) * sc;
        c.moveTo(gx + Math.cos(rot) * rx, gy + Math.sin(rot) * rx);
        c.ellipse(gx, gy, rx, ry, rot, 0, TAU);
      }
      c.fill();
    }

    /* Velvety mashed porridge folds */
    if (mashProgress > 0.15) {
      c.strokeStyle = `rgba(255,250,234,${0.40 * mashProgress})`;
      c.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        const a0 = k * 1.24 + swirl * 0.85;
        const sr = rr * (0.24 + k * 0.12);
        c.lineWidth = 7.5 + (k % 2) * 3;
        c.beginPath();
        c.arc(x, y, sr, a0, a0 + 1.30);
        c.stroke();
      }
    }

    /* Luscious melted golden ghee rim & swirled ribbons (2D fallback only; 3D renders via WebGL2 swirling ghee shader) */
    if (gheeGloss > 0.02 && !(E.K3D && E.K3D.active)) {
      const gg = E.easeOut(gheeGloss);
      c.strokeStyle = `rgba(226,172,36,${0.44 * gg})`;
      c.lineWidth = 10 * gg;
      c.beginPath();
      c.arc(x, y, rr * 0.88, 0.25, TAU - 0.15);
      c.stroke();

      c.strokeStyle = `rgba(232,180,40,${0.54 * gg})`;
      c.lineCap = 'round';
      for (let k = 0; k < 7; k++) {
        const a0 = 0.35 + k * 0.92 + swirl * 0.95;
        const sr = rr * (0.18 + (k % 4) * 0.15);
        c.lineWidth = (5.8 + (k % 3) * 2.4) * gg;
        c.beginPath();
        c.arc(x, y, sr, a0, a0 + 0.92 + (k % 2) * 0.35);
        c.stroke();
      }
    }

    c.restore();
  }

  /** Glossy whole & coarsely crushed black peppercorns for Ven Pongal. */
  function drawPeppercorns(x, y, r, appear, swirl) {
    if (appear <= 0.01) return;
    if (E.K3D && E.K3D.active) {
      E.K3D.emitPeppercorns(x, y, r, { n: 24, appear, swirl, spread: 1.0, seed: 5100 });
      return;
    }
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 24; i++) {
      const ord = i / 24;
      const sc = E.backOut(E.clamp((appear - ord * 0.58) / 0.42, 0, 1));
      if (sc <= 0.05) continue;
      const dr = Math.sqrt(E.hash(5100 + i * 2.7)) * 0.72;
      const a = E.hash(5200 + i * 1.9) * TAU + swirl * (1.08 - dr * 0.30);
      const gx = x + Math.cos(a) * dr * r;
      const gy = y + Math.sin(a) * dr * r;
      const rad = (5.2 + E.hash(5300 + i) * 2.1) * sc;

      c.save();
      c.translate(gx, gy);
      E.softShadow(1.4, 2.4, rad * 1.1, rad * 1.1, 0.26);
      const g = c.createRadialGradient(-rad * 0.3, -rad * 0.3, rad * 0.1, 0, 0, rad * 1.05);
      g.addColorStop(0, '#5A4A3E');
      g.addColorStop(0.55, '#2A211B');
      g.addColorStop(1, '#120E0B');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, rad, 0, TAU);
      c.fill();
      c.fillStyle = 'rgba(255,235,205,0.42)';
      c.beginPath();
      c.ellipse(-rad * 0.28, -rad * 0.26, rad * 0.28, rad * 0.18, -0.5, 0, TAU);
      c.fill();
      c.restore();
    }
    c.restore();
  }

  /** Slender toasted cumin seeds (jeera) blooming in hot ghee. */
  function drawCuminSeeds(x, y, r, appear, swirl) {
    if (appear <= 0.01) return;
    if (E.K3D && E.K3D.active) {
      E.K3D.emitCuminSeeds(x, y, r, { n: 34, appear, swirl, spread: 1.0, seed: 5600 });
      return;
    }
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 34; i++) {
      const ord = i / 34;
      const sc = E.backOut(E.clamp((appear - ord * 0.58) / 0.42, 0, 1));
      if (sc <= 0.05) continue;
      const dr = Math.sqrt(E.hash(5600 + i * 2.3)) * 0.74;
      const a = E.hash(5700 + i * 1.7) * TAU + swirl * (1.06 - dr * 0.28);
      const gx = x + Math.cos(a) * dr * r;
      const gy = y + Math.sin(a) * dr * r;
      const rot = E.hash(5800 + i * 3.1) * TAU + swirl * 0.65;
      const rx = (6.2 + E.hash(5900 + i) * 2.0) * sc;
      const ry = (2.1 + E.hash(6000 + i) * 0.7) * sc;

      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      c.fillStyle = i % 2 ? '#7C5428' : '#613E1B';
      c.beginPath();
      c.ellipse(0, 0, rx, ry, 0, 0, TAU);
      c.fill();
      c.strokeStyle = 'rgba(215,175,112,0.45)';
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(-rx * 0.65, 0);
      c.lineTo(rx * 0.65, 0);
      c.stroke();
      c.restore();
    }
    c.restore();
  }

  /** Fine golden-tan fresh ginger slivers. */
  function drawGingerSlivers(x, y, r, appear, swirl) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 18; i++) {
      const ord = i / 18;
      const sc = E.backOut(E.clamp((appear - ord * 0.62) / 0.38, 0, 1));
      if (sc <= 0.05) continue;
      const dr = Math.sqrt(E.hash(6300 + i * 2.5)) * 0.66;
      const a = E.hash(6400 + i * 1.8) * TAU + swirl * (1.06 - dr * 0.30);
      const gx = x + Math.cos(a) * dr * r;
      const gy = y + Math.sin(a) * dr * r;
      const rot = E.hash(6500 + i * 2.9) * TAU + swirl * 0.55;
      const len = (14 + E.hash(6600 + i) * 6) * sc;
      const wid = (2.8 + E.hash(6700 + i) * 1.0) * sc;

      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      c.fillStyle = i % 2 ? '#E4C373' : '#D2A84E';
      c.beginPath();
      c.roundRect(-len * 0.5, -wid * 0.5, len, wid, wid * 0.45);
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

    /* Vessel choreography:
       Steps 0-1: White ceramic kadhai on hob (roast moong dal, add rice, simmer & mash pongal)
       Step 2:    Cooked kadhai glides left -> clean white ceramic tempering pan glides in for ghee tadka
       Steps 3-4: Tempering pan glides right -> earthen clay bowl with steaming pongal glides in for tadka pour & ghee finish */
    const toTadka = cur.k === 2 ? E.ease(E.seg(cur.tk, 0.0, 0.48)) : 0;
    const fromTadka = cur.k === 3 ? 1 - E.ease(E.seg(cur.tk, 0.0, 0.48)) : 0;

    const showMainPot = cur.k <= 1 || (cur.k === 2 && toTadka < 0.995);
    const showTadkaPan = (cur.k === 2 && toTadka > 0.005) || (cur.k === 3 && fromTadka > 0.005);
    const showClayBowl = cur.k >= 4 || (cur.k === 3 && fromTadka < 0.995);

    /* Progress factors */
    const bDal = built(0, cur, 0.22, 1.38);
    const dalToast = cur.k === 0 ? E.seg(cur.tk, 1.40, 2.85) : 1;
    const bRice = built(0, cur, 2.95, 4.18);

    const bWater = built(1, cur, 0.22, 1.50);
    const bGingerBase = built(1, cur, 1.70, 2.75);
    const bMash = built(1, cur, 2.82, 4.45);

    const bGhee = built(2, cur, 0.42, 1.30);
    const bCashew = built(2, cur, 1.48, 2.48);
    const bPepper = built(2, cur, 1.65, 2.70);
    const bCumin = built(2, cur, 1.82, 2.85);
    const bCurry = built(2, cur, 3.00, 3.95);
    const bTadkaGinger = built(2, cur, 3.12, 4.02);
    const nutToast = cur.k === 2 ? E.seg(cur.tk, 2.0, 4.4) : (cur.k > 2 ? 1 : 0);

    const bTadkaPour = built(3, cur, 0.55, 1.90);
    const bFinalGhee = built(4, cur, 0.35, 2.15);
    const bowlGloss = E.clamp(bTadkaPour * 0.65 + bFinalGhee * 0.45, 0, 1);

    /* 1. White Ceramic Kadhai — Roasting & Simmering Pongal (Steps 0-1, exits left in Step 2) */
    if (showMainPot) {
      const dxPot = cur.k === 2 ? -toTadka * 1160 : 0;
      const flame = cur.k === 0
        ? 0.72 * E.seg(cur.tk, 0.15, 0.65)
        : cur.k === 1
          ? 0.92 * (1 - E.seg(cur.tk, 4.10, 4.55))
          : 0;
      c.save();
      c.translate(dxPot, 0);
      E.burnerTop(CX, CY, R, { t, flame });
      E.kadhai(CX, CY, R, { seed: 472 });

      E.panClip(CX, CY, IR, () => {
        /* Raw/roasted yellow moong dal & Sona Masuri rice before full mash */
        if (bMash < 0.98) {
          const rawAlpha = 1 - E.ease(E.seg(bMash, 0.25, 0.95));
          c.save();
          c.globalAlpha = rawAlpha;
          drawDryRoastMound(CX, CY, IR, bDal, dalToast, bRice, pSwirl);
          if (bWater > 0.01) {
            E.panFill(CX, CY, IR, {
              fill: '#EFE9D4', level: 0.86 * E.easeOut(bWater), seed: 394, alpha: 0.68, t,
            });
          }
          c.restore();
        }

        /* Creamy mashed Ven Pongal base rising smoothly during Step 1 simmer & mash */
        if (bMash > 0.01) {
          drawPongalBase(CX, CY, IR, bMash, bMash, pSwirl, 0.12 * bMash);
        }

        if (bGingerBase > 0.01) {
          drawGingerSlivers(CX, CY, IR * 0.72, bGingerBase, pSwirl);
        }

        /* Simmer bubbles while cooking water + dal + rice */
        if (cur.k === 1 && bWater > 0.45 && cur.tk < 4.35) {
          const bInt = Math.sin(E.seg(cur.tk, 0.90, 4.35) * Math.PI) * 0.72;
          E.sizzle(CX, CY, IR * 0.70, t, { n: 18, intensity: bInt, seed: 896 });
        }
      }, {
        surface: {
          wetness: 0.12 + bWater * 0.56,
          oilSheen: 0.08 * bMash,
          simmer: cur.k === 1 ? 0.52 * bWater : 0,
          swirl: pSwirl,
          grainRelief: 0.92 - bMash * 0.12,
          meniscus: 0.15 + bWater * 0.45,
          brothSSS: 0.18 * bWater,
          oilTint: '#f5cc4c',
        },
      });

      /* Warm rising steam during roasting & simmering */
      if (cur.k === 1 && bWater > 0.65) {
        E.steamTop(CX, CY, IR * 0.74, t, { n: 8, alpha: 0.28 * E.seg(cur.tk, 1.4, 2.8), speed: 0.36, seed: 918 });
      }
      c.restore();
    }

    /* 2. White Ceramic Tempering Pan on Hob (Step 2: Sizzling Ghee Tadka) */
    if (showTadkaPan) {
      const dxPan = cur.k === 2 ? (1 - toTadka) * 1160 : (1 - fromTadka) * 1160;
      const flame = cur.k === 2
        ? 0.92 * (1 - E.seg(cur.tk, 4.15, 4.65))
        : 0;
      c.save();
      c.translate(dxPan, 0);
      E.burnerTop(CX, CY, R, { t, flame });
      E.kadhai(CX, CY, R, { seed: 478 });

      E.panClip(CX, CY, IR, () => {
        if (bGhee > 0.01) {
          E.panFill(CX, CY, IR, {
            fill: '#ECC244', level: 0.62 * E.easeOut(bGhee), seed: 368, alpha: 0.94, t,
          });
        }
        if (flame > 0.15 && cur.k === 2 && cur.tk > 1.35) {
          E.sizzle(CX, CY, IR * 0.68, t, { n: 22, intensity: 0.85 * flame, seed: 889 });
        }
        if (bCashew > 0.01) {
          E.cashews(CX, CY, IR, { n: 10, size: 24, appear: bCashew, toast: nutToast * 0.94, seed: 534, spread: 0.64, swirl: tadkaSwirl });
        }
        if (bPepper > 0.01) {
          drawPeppercorns(CX, CY, IR * 0.76, bPepper, tadkaSwirl);
        }
        if (bCumin > 0.01) {
          drawCuminSeeds(CX, CY, IR * 0.76, bCumin, tadkaSwirl);
        }
        if (cur.k === 2 && cur.tk > 1.75 && cur.tk < 3.45) {
          E.splutter(CX, CY, IR * 0.68, t, { n: 10, size: 3.5, seed: 882 });
        }
        if (bCurry > 0.01) {
          E.curryLeaves(CX, CY, IR, { n: 11, size: 42, appear: bCurry, seed: 694, spread: 0.66, swirl: tadkaSwirl });
        }
        if (bTadkaGinger > 0.01) {
          drawGingerSlivers(CX, CY, IR * 0.68, bTadkaGinger, tadkaSwirl);
        }
      }, {
        surface: {
          wetness: 0.96,
          oilSheen: 0.85,
          simmer: flame * 0.75,
          swirl: tadkaSwirl,
          grainRelief: 0.20,
          meniscus: 0.88,
          brothSSS: 0.46,
          oilTint: '#f6cf54',
        },
      });
      c.restore();
    }

    /* 3. Earthen Clay Serving Bowl — Receiving Sizzling Ghee Tadka & Final Ghee Finish (Steps 3-4) */
    if (showClayBowl) {
      const dxClay = cur.k === 3 ? -fromTadka * 1160 : 0;
      c.save();
      c.translate(dxClay, 0);
      E.clayBowl(CX, CY, R, { seed: 484 });

      E.panClip(CX, CY, IR, () => {
        /* Steaming velvety cooked Ven Pongal base */
        drawPongalBase(CX, CY, IR, 1, 1, bSwirl, bowlGloss);
        drawGingerSlivers(CX, CY, IR * 0.70, 1, bSwirl * 0.8);

        /* Sizzling golden ghee tadka ingredients landed over the steaming pongal */
        if (bTadkaPour > 0.01) {
          drawPeppercorns(CX, CY, IR * 0.72, bTadkaPour, bSwirl);
          drawCuminSeeds(CX, CY, IR * 0.74, bTadkaPour, bSwirl);
          E.cashews(CX, CY, IR, { n: 10, size: 24, appear: bTadkaPour, toast: 0.94, seed: 534, spread: 0.62, swirl: bSwirl });
          E.curryLeaves(CX, CY, IR, { n: 10, size: 42, appear: bTadkaPour, seed: 694, spread: 0.66, swirl: bSwirl });
          if (cur.k === 3 && cur.tk > 0.55 && cur.tk < 2.25) {
            const sInt = Math.sin(E.seg(cur.tk, 0.55, 2.25) * Math.PI) * 0.68;
            E.sizzle(CX, CY, IR * 0.62, t, { n: 14, intensity: sInt, seed: 902 });
          }
        }
      }, {
        surface: {
          wetness: 0.56,
          oilSheen: bowlGloss * 0.72,
          simmer: cur.k === 3 ? 0.30 : 0.10,
          swirl: bSwirl,
          grainRelief: 0.82,
          meniscus: 0.48,
          brothSSS: 0.14,
          oilTint: '#f5cc4c',
        },
      });

      /* Fragrant rising steam wisps over piping-hot Ven Pongal */
      E.steamTop(CX, CY, IR * 0.74, t, { n: 8, alpha: 0.28, speed: 0.34, seed: 924 });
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
        /* Beat 1 (0.0..1.45): tip 1/2 cup split yellow moong dal into warm white ceramic pan */
        const envD = handEnv(tk, 0.0, 1.45, 0.24);
        if (envD > 0.01) {
          const tip = E.ease(E.seg(tk, 0.20, 0.46)) * (1 - E.ease(E.seg(tk, 1.02, 1.32)));
          const wx = E.lerp(1200, 905 - tip * 22, envD);
          const wy = E.lerp(445, 452, envD);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          E.spiceRain(bx - 34, by, CX + 14, CY, t, tip, { kind: 'dal', n: 32, spread: 138, speed: 2.1 });
          E.handBowl(wx, wy, ang, HS, { contents: '#E8C958', texture: 'grains', tip, reach: 1.04, seed: 630 });
        }
        /* Beat 2 (1.38..2.85): dry-roast moong dal with wooden spatula until fragrant */
        drawSpatulaHand(tk, 1.38, 2.85, '#DFB346');
        /* Beat 3 (2.82..4.40): tip 1 cup washed Sona Masuri rice */
        const envR = handEnv(tk, 2.82, 4.40, 0.24);
        if (envR > 0.01) {
          const tip = E.ease(E.seg(tk, 3.02, 3.30)) * (1 - E.ease(E.seg(tk, 3.92, 4.24)));
          const wx = E.lerp(1200, 905 - tip * 22, envR);
          const wy = E.lerp(448, 454, envR);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          E.spiceRain(bx - 34, by, CX + 12, CY, t, tip, { kind: 'poha', n: 34, spread: 140, speed: 2.1 });
          E.handBowl(wx, wy, ang, HS, { contents: '#FAF6EC', texture: 'grains', tip, reach: 1.04, seed: 638 });
        }
        break;
      }
      case 1: {
        /* Beat 1 (0.0..1.55): pour 4.5 cups water */
        const envW = handEnv(tk, 0.0, 1.55, 0.24);
        if (envW > 0.01) {
          const tip = E.ease(E.seg(tk, 0.20, 0.46)) * (1 - E.ease(E.seg(tk, 1.08, 1.38)));
          const wx = E.lerp(1210, 916 - tip * 24, envW);
          const wy = E.lerp(496, 454 - tip * 10, envW);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          const grow = E.seg(tk, 0.22, 0.50);
          const taper = 1 - E.seg(tk, 1.04, 1.34);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(bx - 34, by + 4, CX + 16, CY - 6, grow, {
              col: '#E4EEF2', w: 16, t, taper,
            });
          }
          E.handBowl(wx, wy, ang, HS, { contents: '#E4EEF2', tip, reach: 1.04 });
        }
        /* Beat 2 (1.50..2.85): pinch grated fresh ginger & rock salt */
        const envS = handEnv(tk, 1.50, 2.85, 0.24);
        if (envS > 0.01) {
          const open = Math.sin(E.seg(tk, 1.70, 2.60) * Math.PI);
          const sway = Math.sin((tk - 1.50) * 5.6) * 20;
          const wx = E.lerp(1180, 756, envS);
          const wy = E.lerp(410, 444 + sway, envS);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 66, wy + 4, CX - 4, CY + 4, t, open, { kind: 'salt', n: 26, spread: 120, speed: 2.2 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        /* Beat 3 (2.80..4.60): mash & fold velvety smooth with wooden spoon */
        drawSpoonHand(tk, 2.80, 4.60, '#F1E3B9');
        break;
      }
      case 2: {
        /* Beat 1 (0.35..1.35): pour 3 tbsp pure golden cow ghee */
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
              col: '#EBC248', w: 14, t, taper,
            });
          }
          E.handBowl(wx, wy, ang, HS, { contents: '#EBC248', tip, reach: 1.04 });
        }
        /* Beat 2 (1.30..2.95): tip cashews, black peppercorns & cumin seeds */
        const envSp = handEnv(tk, 1.30, 2.95, 0.24);
        if (envSp > 0.01) {
          const tip = E.ease(E.seg(tk, 1.50, 1.78)) * (1 - E.ease(E.seg(tk, 2.46, 2.74)));
          const wx = E.lerp(1200, 904 - tip * 20, envSp);
          const wy = E.lerp(445, 450, envSp);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          E.spiceRain(bx - 34, by, CX + 14, CY, t, tip, { kind: 'mustard', n: 22, spread: 120, speed: 2.1 });
          E.spiceRain(bx - 26, by + 8, CX - 6, CY + 6, t, tip, { kind: 'cashew', n: 10, spread: 112, speed: 1.9, seed: 752 });
          E.handBowl(wx, wy, ang, HS, { contents: '#B89358', texture: 'grains', tip, reach: 1.04, seed: 556 });
        }
        /* Beat 3 (2.90..3.80): pinch fresh curry leaves & ginger + quick bloom stir */
        const envH = handEnv(tk, 2.90, 3.80, 0.20);
        if (envH > 0.01) {
          const open = Math.sin(E.seg(tk, 3.04, 3.64) * Math.PI);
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
        /* Beat 1 (0.45..1.95): pour sizzling golden ghee tadka over steaming Ven Pongal */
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
          E.spiceRain(bx - 30, by + 4, CX + 6, CY + 2, t, tip, { kind: 'mustard', n: 16, spread: 118, speed: 2.1 });
          E.spiceRain(bx - 26, by + 6, CX - 6, CY + 6, t, tip, { kind: 'curryLeaf', n: 8, spread: 112, speed: 1.8 });
          E.handBowl(wx, wy, ang, HS, { contents: '#DFAA28', texture: 'grains', tip, reach: 1.04, seed: 568 });
        }
        /* Beat 2 (1.90..4.20): gentle fold swirling aromatic pepper-ghee tadka into pongal */
        drawSpoonHand(tk, 1.90, 4.20, '#F1DFAA');
        break;
      }
      case 4: {
        /* Beat 1 (0.15..2.55): final warm pure cow ghee drizzle over piping-hot Ven Pongal */
        const envF = handEnv(tk, 0.15, 2.55, 0.28);
        if (envF > 0.01) {
          const tip = E.ease(E.seg(tk, 0.42, 0.80)) * (1 - E.ease(E.seg(tk, 1.90, 2.28)));
          const sway = Math.sin((tk - 0.15) * 3.4) * 18;
          const wx = E.lerp(1210, 914 - tip * 22, envF);
          const wy = E.lerp(494, 452 + sway - tip * 10, envF);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          const grow = E.seg(tk, 0.44, 0.82);
          const taper = 1 - E.seg(tk, 1.86, 2.24);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(bx - 34, by + 4, CX + 14, CY - 4 + sway * 0.45, grow, {
              col: '#F0C646', w: 12, t, taper,
            });
          }
          E.handBowl(wx, wy, ang, HS, { contents: '#F0C646', tip, reach: 1.04 });
        }
        break;
      }
    }
  }

  /* --------------------------------------------------- full-frame DSLR hero */

  function drawHeroPhoto(alpha, zoom) {
    const img = E.IMG && E.IMG.ven_pongal_hero;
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

    /* Intro: full-frame DSLR hero photograph with smooth Ken Burns push-in,
       crossfading seamlessly into the 3D white ceramic kadhai during the final 0.55s */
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
        title: 'VEN PONGAL',
        titleAlpha: E.seg(t, 0.0, 0.35),
      });
      E.stepBar({
        y: BAR_Y,
        label: 'KHARA PONGAL',
        amount: 'South Indian · 20 mins',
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
      E.cookingHeader({ title: 'VEN PONGAL READY', titleAlpha: readyIn, celebrate: true });
    } else if (titleOut > 0.01) {
      E.cookingHeader({ title: 'VEN PONGAL', titleAlpha: titleOut });
    } else {
      E.cookingHeader({ title: null });
    }
  }

  E.scene = {
    name: 'cook007',
    size: { w: 1080, h: 1080 },
    duration: INTRO + TOTAL_COOK,
    shots: [
      { t0: 0.0, t1: INTRO + TOTAL_COOK, draw },
    ],
    carousel: {
      title: 'VEN PONGAL',
      subtitle: 'Authentic South Indian Khara Pongal (Temple-Style)',
      badge: 'GHEE COMFORT',
      meta: ['20 mins', 'Protein-rich', 'Serves 4'],
      coverTime: 1.15,
      finalTime: 26.4,
      ingredients: [
        { name: 'Sona Masuri / Raw Rice', qty: '1 cup (rinsed)' },
        { name: 'Split Yellow Moong Dal', qty: '1/2 cup' },
        { name: 'Water (for silky texture)', qty: '4.5 cups' },
        { name: 'Pure Cow Ghee', qty: '4 tbsp total' },
        { name: 'Black Peppercorns (crushed)', qty: '1.5 tsp' },
        { name: 'Cumin Seeds (Jeera)', qty: '1.5 tsp' },
        { name: 'Cashew Nuts', qty: '12 halves' },
        { name: 'Fresh Ginger, Curry Leaf & Hing', qty: '1 tsp + 1 sprig + pinch' },
      ],
      steps: [
        {
          t: 5.85,
          title: 'Dry-Roast Moong Dal & Add Rice',
          desc: 'Lightly roast 1/2 cup split yellow moong dal on low heat until nutty and aromatic (do not brown), then stir in 1 cup rinsed Sona Masuri rice.',
        },
        {
          t: 10.60,
          title: 'Simmer & Mash Until Velvety',
          desc: 'Pour 4.5 cups water with grated fresh ginger & salt. Cook until thoroughly soft and mash with the back of a spoon into a smooth, creamy base.',
        },
        {
          t: 15.25,
          title: 'Prepare Sizzling Ghee Tadka',
          desc: 'Melt 3 tbsp pure cow ghee, toast cashews golden, splutter coarsely crushed black pepper & cumin seeds, then crisp curry leaves, ginger & hing.',
        },
        {
          t: 17.55,
          title: 'Pour Tadka Over Steaming Pongal',
          desc: 'Pour the fragrant sizzling ghee-pepper tempering straight over the hot mashed pongal and fold gently so every spoonful glows with aroma.',
        },
        {
          t: 21.85,
          title: 'Finish with Warm Cow Ghee',
          desc: 'Drizzle 1 final tbsp of melted pure cow ghee over the top. Serve piping hot with fresh coconut chutney and sambar!',
        },
      ],
      benefits: [
        'Complete plant protein pairing of split yellow moong dal & rice',
        'Coarsely crushed black pepper, cumin & ginger kindle warm digestion',
        'Pure cow ghee delivers sustained morning energy & temple-style aroma',
      ],
      cta: 'Save & share this recipe · Follow @paramkisan',
      hashtags: [
        '#VenPongal', '#KharaPongal', '#SouthIndianBreakfast', '#TempleStyleFood',
        '#SouthIndianRecipes', '#GheePongal', '#ComfortFood', '#ParamKisan',
      ],
    },
  };
})();

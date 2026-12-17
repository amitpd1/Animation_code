/* =============================================================================
   scenes/cook009.js — "South Indian Temple Puliyodharai (Tamarind Rice) in six steps"
   -----------------------------------------------------------------------------
   A 27.4-second, square (1080 x 1080) top-down traditional South Indian recipe.

      0.0 -  2.4   intro      · PULIYODHARAI title + full-frame DSLR hero preview
      2.4 -  6.8   1 · temper (white ceramic pan: gingelly oil, peanuts, dal, chilli, curry leaf)
      6.8 - 11.4   2 · reduce (thick tamarind extract + turmeric, jaggery & salt -> glossy pulikachal)
     11.4 - 16.0   3 · podi   (fold roasted sesame-fenugreek-pepper podi into thick gojju glaze)
     16.0 - 20.4   4 · fold   (earthen clay bowl: pour pulikachal over fluffy rice -> coat golden-bronze)
     20.4 - 23.2   5 · finish (scatter toasted sesame seeds & extra crunchy roasted peanuts)
     23.2 - 27.4   6 · serve  (crossfade to full-frame DSLR plated Temple Puliyodharai)

   Pure function of time. Kit: engine/kitchen.js + engine/kitchen3d.js.
   ========================================================================== */
(function () {
  const E = window.E;
  const TAU = E.TAU;

  const CX = 540, CY = 508, R = 298;
  const IR = R * 0.868;
  const INTRO = 2.4;
  const STEP_DURS = [4.4, 4.6, 4.6, 4.4, 2.8, 4.2];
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
      if (tk < 1.35) return { label: 'GINGELLY OIL', amount: '1/4 cup cold-pressed sesame' };
      if (tk < 2.85) return { label: 'ROAST CRUNCH', amount: 'peanuts, mustard & dals' };
      return { label: 'AROMATICS', amount: 'dry red chilli, curry & hing' };
    }
    if (cur.k === 1) {
      if (tk < 1.55) return { label: 'TAMARIND PULP', amount: '1.5 cups thick extract' };
      if (tk < 2.85) return { label: 'BALANCE TANG', amount: 'turmeric, jaggery & salt' };
      return { label: 'REDUCE GOJJU', amount: 'simmer till oil separates' };
    }
    if (cur.k === 2) {
      if (tk < 1.55) return { label: 'TEMPLE PODI', amount: 'sesame, methi, dhania, pepper' };
      return { label: 'THICKEN GLAZE', amount: 'glossy dark pulikachal' };
    }
    if (cur.k === 3) {
      return tk < 1.95
        ? { label: 'ADD PULIKACHAL', amount: 'warm spiced tamarind paste' }
        : { label: 'FOLD GENTLY', amount: 'coat every fluffy grain' };
    }
    if (cur.k === 4) {
      return { label: 'SESAME CRUNCH', amount: 'toasted sesame & peanuts' };
    }
    return { label: 'REST & SERVE', amount: 'authentic Temple Puliyodharai' };
  }

  /* --------------------------------------------------- custom visuals */

  function panSwirlAt(tt) {
    const s0 = E.ease(E.seg(tt, STEP_STARTS[0] + 3.45, STEP_STARTS[1])) * 0.75;
    const s1 = E.ease(E.seg(tt, STEP_STARTS[1] + 2.85, STEP_STARTS[2])) * 1.15;
    const s2 = E.ease(E.seg(tt, STEP_STARTS[2] + 1.55, STEP_STARTS[3])) * 1.45;
    return s0 + s1 + s2;
  }

  function bowlSwirlAt(tt) {
    return E.ease(E.seg(tt, STEP_STARTS[3] + 1.95, STEP_STARTS[4])) * 1.65;
  }

  /**
   * Glossy reduced South Indian tamarind-jaggery pulikachal glaze with
   * authentic gingelly (sesame) oil separation glistening around the rim.
   */
  function drawPulikachal(x, y, r, appear, reduction, podiBlend, swirl) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    const rr = r * 0.89 * E.easeOut(appear);

    c.save();
    c.globalAlpha = E.clamp(appear * 1.15, 0, 1);

    /* Deepening mahogany-bronze tamarind reduction as water cooks off & podi thickens it */
    const d = E.clamp(reduction * 0.60 + podiBlend * 0.40, 0, 1);
    const hi = E.mixHex('#8A421C', '#6A2A0E', d);
    const mid = E.mixHex('#682B10', '#4A1907', d);
    const dk = E.mixHex('#451A08', '#2E0D03', d);
    const bg = c.createRadialGradient(x - rr * 0.18, y - rr * 0.22, rr * 0.06, x, y, rr * 1.04);
    bg.addColorStop(0, hi);
    bg.addColorStop(0.64, mid);
    bg.addColorStop(1, dk);
    c.fillStyle = bg;
    c.beginPath();
    c.arc(x, y, rr, 0, TAU);
    c.fill();

    /* Thick glossy spiced paste swirl ridges (2D fallback only; 3D uses WebGL2 oil & relief shader) */
    const is3D = Boolean(E.K3D && E.K3D.active);
    if (!is3D) {
      c.strokeStyle = `rgba(178,94,38,${0.32 * (0.4 + 0.6 * d)})`;
      c.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        const a0 = k * 1.24 + swirl * 0.92;
        const sr = rr * (0.22 + k * 0.13);
        c.lineWidth = 7 + (k % 2) * 3.5;
        c.beginPath();
        c.arc(x, y, sr, a0, a0 + 1.18);
        c.stroke();
      }
    }

    /* Authentic golden-amber gingelly oil separation (2D fallback only; 3D renders via WebGL2 swirling oil shader) */
    if (reduction > 0.15 && !is3D) {
      const oilA = E.easeOut(E.seg(reduction, 0.15, 1.0));
      c.strokeStyle = `rgba(222,158,42,${0.56 * oilA})`;
      c.lineWidth = 10 * oilA;
      c.beginPath();
      c.arc(x, y, rr * 0.91, 0.15, TAU - 0.15);
      c.stroke();

      for (let i = 0; i < 14; i++) {
        const dr = 0.22 + E.hash(2100 + i * 2.3) * 0.62;
        const a = E.hash(2200 + i * 1.7) * TAU + swirl * (1.02 - dr * 0.28);
        const gx = x + Math.cos(a) * dr * rr;
        const gy = y + Math.sin(a) * dr * rr;
        const rad = (5.0 + E.hash(2300 + i) * 6.5) * oilA;
        const og = c.createRadialGradient(gx - rad * 0.2, gy - rad * 0.2, 0.5, gx, gy, rad);
        og.addColorStop(0, 'rgba(246,196,76,0.58)');
        og.addColorStop(0.7, 'rgba(208,136,28,0.34)');
        og.addColorStop(1, 'rgba(180,104,14,0)');
        c.fillStyle = og;
        c.beginPath();
        c.arc(gx, gy, rad, 0, TAU);
        c.fill();
      }
    }

    c.restore();
  }

  /** Coarse freshly ground temple spice podi specks (roasted sesame, methi, dhania, pepper). */
  function drawSpicePodi(x, y, r, appear, swirl) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 95; i++) {
      const ord = i / 95;
      const sc = E.clamp((appear - ord * 0.52) / 0.48, 0, 1);
      if (sc <= 0.08) continue;
      const dr = Math.sqrt(E.hash(3100 + i * 2.7)) * 0.78;
      const a = E.hash(3200 + i * 1.9) * TAU + swirl * (1.08 - dr * 0.30);
      const gx = x + Math.cos(a) * dr * r;
      const gy = y + Math.sin(a) * dr * r;
      const rad = (2.4 + E.hash(3300 + i) * 3.0) * sc;
      c.fillStyle = i % 3 === 0 ? '#C97F34' : (i % 3 === 1 ? '#9E4B18' : '#E5C484');
      c.beginPath();
      c.arc(gx, gy, rad, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  /**
   * Fluffy separated Sona Masuri rice transforming smoothly from snow-white
   * cooled rice into glossy burnished mahogany-bronze Temple Puliyodharai.
   */
  function drawPuliyodharaiRice(x, y, r, appear, coat, swirl) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    const rr = r * 0.92 * E.easeOut(appear);

    c.save();
    c.globalAlpha = E.clamp(appear * 1.15, 0, 1);

    /* Base bed transitioning from ivory rice to warm spiced mahogany-amber */
    const hi = E.mixHex('#F9F5EA', '#B4692B', coat);
    const mid = E.mixHex('#ECE4D0', '#8F4918', coat);
    const dk = E.mixHex('#D2C6AC', '#5E2B0A', coat);
    const bg = c.createRadialGradient(x - rr * 0.18, y - rr * 0.22, rr * 0.06, x, y, rr * 1.04);
    bg.addColorStop(0, hi);
    bg.addColorStop(0.65, mid);
    bg.addColorStop(1, dk);
    c.fillStyle = bg;
    c.beginPath();
    c.arc(x, y, rr, 0, TAU);
    c.fill();

    /* Subtle dark inter-grain shadow under-layer so WebGL2 Sobel normal relief makes grains pop in 3D */
    if (E.K3D && E.K3D.active) {
      c.fillStyle = E.mixHex('#7A6C56', '#2E1406', coat, 0.24);
      c.beginPath();
      for (let i = 0; i < 420; i++) {
        const ord = (i % 55) / 55;
        const sc = E.clamp((appear - ord * 0.45) / 0.55, 0, 1);
        if (sc <= 0.08) continue;
        const dr = Math.sqrt(E.hash(4100 + i * 2.9));
        const a = E.hash(4400 + i * 1.7) * TAU + swirl * (1.12 - dr * 0.34);
        const gx = x + Math.cos(a) * dr * rr * 0.93 + 1.8;
        const gy = y + Math.sin(a) * dr * rr * 0.93 + 2.2;
        const rot = E.hash(4700 + i * 3.1) * TAU + swirl * 0.70;
        const rx = (7.4 + E.hash(5000 + i) * 3.2) * sc;
        const ry = (2.8 + E.hash(5300 + i) * 1.1) * sc;
        c.moveTo(gx + Math.cos(rot) * rx, gy + Math.sin(rot) * rx);
        c.ellipse(gx, gy, rx, ry, rot, 0, TAU);
      }
      c.fill();
    }

    /* 420 distinct separated fluffy Sona Masuri grains */
    const grainCols = [
      E.mixHex('#FFFFFF', '#D18942', coat),
      E.mixHex('#F3ECDA', '#AE6022', coat),
      E.mixHex('#DDD3BC', '#7C3C12', coat),
    ];
    for (let layer = 0; layer < 3; layer++) {
      c.fillStyle = grainCols[layer];
      c.beginPath();
      for (let i = layer; i < 420; i += 3) {
        const ord = (i % 55) / 55;
        const sc = E.clamp((appear - ord * 0.45) / 0.55, 0, 1);
        if (sc <= 0.08) continue;
        const dr = Math.sqrt(E.hash(4100 + i * 2.9));
        const a = E.hash(4400 + i * 1.7) * TAU + swirl * (1.12 - dr * 0.34);
        const gx = x + Math.cos(a) * dr * rr * 0.93;
        const gy = y + Math.sin(a) * dr * rr * 0.93;
        const rot = E.hash(4700 + i * 3.1) * TAU + swirl * 0.70;
        const rx = (7.2 + E.hash(5000 + i) * 3.2) * sc;
        const ry = (2.6 + E.hash(5300 + i) * 1.1) * sc;
        c.moveTo(gx + Math.cos(rot) * rx, gy + Math.sin(rot) * rx);
        c.ellipse(gx, gy, rx, ry, rot, 0, TAU);
      }
      c.fill();
    }

    /* Glossy mahogany pulikachal glaze ribbons during early folding */
    if (coat > 0.04 && coat < 0.96) {
      const ribA = Math.sin(coat * Math.PI) * 0.65;
      c.strokeStyle = `rgba(98,38,10,${ribA})`;
      c.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        const a0 = 0.3 + k * 1.05 + swirl * 0.95;
        const sr = rr * (0.20 + (k % 4) * 0.15);
        c.lineWidth = 7 + (k % 3) * 2.5;
        c.beginPath();
        c.arc(x, y, sr, a0, a0 + 0.95);
        c.stroke();
      }
    }

    c.restore();
  }

  /** Broken dried red chilli segments for authentic temple Puliyodharai. */
  function drawRedChilliPieces(x, y, r, appear, swirl) {
    if (appear <= 0.01) return;
    if (E.K3D && E.K3D.active) {
      E.K3D.emitRedChillies(x, y, r, { n: 6, appear, swirl, spread: 1.0, seed: 5610 });
      return;
    }
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 6; i++) {
      const ord = i / 6;
      const sc = E.backOut(E.clamp((appear - ord * 0.55) / 0.45, 0, 1));
      if (sc <= 0.05) continue;
      const dr = 0.22 + E.hash(5610 + i * 2.1) * 0.48;
      const a = E.hash(5650 + i * 1.9) * TAU + swirl * (1.08 - dr * 0.32);
      const gx = x + Math.cos(a) * dr * r;
      const gy = y + Math.sin(a) * dr * r;
      const rot = E.hash(5690 + i * 3.3) * TAU + swirl * 0.7;
      const len = (19 + E.hash(5720 + i) * 7) * sc;
      const wid = (7.2 + E.hash(5750 + i) * 1.8) * sc;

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

  /** Toasted ivory-gold white sesame seeds (ellu) scattered over Puliyodharai. */
  function drawSesameSeeds(x, y, r, appear, swirl) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 64; i++) {
      const ord = i / 64;
      const sc = E.backOut(E.clamp((appear - ord * 0.60) / 0.40, 0, 1));
      if (sc <= 0.05) continue;
      const dr = Math.sqrt(E.hash(6100 + i * 2.3)) * 0.78;
      const a = E.hash(6200 + i * 1.7) * TAU + swirl * (1.04 - dr * 0.25);
      const gx = x + Math.cos(a) * dr * r;
      const gy = y + Math.sin(a) * dr * r;
      const rot = E.hash(6300 + i * 3.1) * TAU;
      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      c.fillStyle = i % 2 ? '#F6E8C6' : '#E7CE98';
      c.beginPath();
      c.ellipse(0, 0, 4.4 * sc, 2.2 * sc, 0, 0, TAU);
      c.fill();
      c.restore();
    }
    c.restore();
  }

  /* --------------------------------------------------- cooking vessels */

  function drawCookingPhase(t, tt, cur) {
    const c = E.ctx;
    const pSwirl = panSwirlAt(tt);
    const bSwirl = bowlSwirlAt(tt);

    /* Vessel choreography:
       Steps 0-2: White ceramic kadhai on hob (gingelly oil tempering, tamarind pulikachal reduction & spice podi)
       Steps 3-4: Ceramic kadhai glides left -> earthen clay bowl with fluffy cooled rice glides in for pulikachal folding & sesame finish */
    const toBowl = cur.k === 3 ? E.ease(E.seg(cur.tk, 0.0, 0.48)) : (cur.k > 3 ? 1 : 0);
    const showKadhai = toBowl < 0.995;
    const showClayBowl = toBowl > 0.005;

    const bOil = built(0, cur, 0.22, 1.30);
    const bPeanuts = built(0, cur, 1.45, 2.55);
    const bMustard = built(0, cur, 1.60, 2.65);
    const bDal = built(0, cur, 1.75, 2.75);
    const bRedChilli = built(0, cur, 2.92, 3.85);
    const bCurry = built(0, cur, 3.00, 3.92);
    const nutToast = cur.k === 0 ? E.seg(cur.tk, 2.0, 4.3) : 1;

    const bTam = built(1, cur, 0.22, 1.50);
    const bReduce = built(1, cur, 2.80, 4.45);
    const bPodi = built(2, cur, 0.25, 1.55);
    const bGojju = built(2, cur, 1.55, 3.55);

    const bPour = built(3, cur, 0.55, 1.90);
    const bCoat = built(3, cur, 1.85, 4.25);
    const bSesame = built(4, cur, 0.25, 2.25);

    /* 1. White Ceramic Kadhai — Gingelly Oil Tempering & Pulikachal Reduction (Steps 0-2) */
    if (showKadhai) {
      const dxPan = -toBowl * 1160;
      const flame = cur.k === 0
        ? 0.85 * E.seg(cur.tk, 0.15, 0.65)
        : cur.k === 1
          ? 0.92
          : cur.k === 2
            ? 0.78 * (1 - E.seg(cur.tk, 3.15, 3.85))
            : 0;
      c.save();
      c.translate(dxPan, 0);
      E.burnerTop(CX, CY, R, { t, flame });
      E.kadhai(CX, CY, R, { seed: 504 });

      E.panClip(CX, CY, IR, () => {
        if (bOil > 0.01 && bTam < 0.98) {
          c.save();
          c.globalAlpha = 1 - E.ease(E.seg(bTam, 0.2, 0.95));
          E.panFill(CX, CY, IR, {
            fill: '#DFA834', level: 0.62 * E.easeOut(bOil), seed: 382, alpha: 0.92, t,
          });
          c.restore();
        }
        if (bTam > 0.01) {
          drawPulikachal(CX, CY, IR, bTam, bReduce, bGojju, pSwirl);
        }
        if (bMustard > 0.01) {
          E.grains(CX, CY, IR, { n: 32, size: 7, fill: '#221712', appear: bMustard, seed: 334, spread: 0.70, swirl: pSwirl });
        }
        if (bDal > 0.01) {
          E.grains(CX, CY, IR, { n: 28, size: 9, fill: '#E4BF5E', appear: bDal, seed: 348, spread: 0.68, swirl: pSwirl });
        }
        if (bPeanuts > 0.01) {
          E.peanuts(CX, CY, IR, { n: 15, size: 22, appear: bPeanuts, toast: nutToast * 0.92, seed: 542, spread: 0.66, swirl: pSwirl });
        }
        if (bRedChilli > 0.01) {
          drawRedChilliPieces(CX, CY, IR * 0.68, bRedChilli, pSwirl);
        }
        if (bCurry > 0.01) {
          E.curryLeaves(CX, CY, IR, { n: 11, size: 42, appear: bCurry, seed: 712, spread: 0.66, swirl: pSwirl });
        }
        if (bPodi > 0.01) {
          drawSpicePodi(CX, CY, IR * 0.78, bPodi, pSwirl);
        }
        if (flame > 0.15 && ((cur.k === 0 && cur.tk > 1.45) || cur.k === 1 || (cur.k === 2 && cur.tk < 3.4))) {
          E.sizzle(CX, CY, IR * 0.68, t, { n: 18, intensity: 0.72 * flame, seed: 916 });
        }
        if (cur.k === 0 && cur.tk > 1.55 && cur.tk < 3.10) {
          E.splutter(CX, CY, IR * 0.68, t, { n: 9, size: 3.4, seed: 894 });
        }
      }, {
        surface: {
          wetness: bTam > 0.05 ? 0.88 : 0.95,
          oilSheen: bTam > 0.05 ? (0.24 + bReduce * 0.64) : 0.82,
          simmer: flame * 0.65,
          swirl: pSwirl,
          grainRelief: bTam > 0.05 ? 0.48 : 0.22,
          meniscus: 0.88,
          brothSSS: bTam > 0.05 ? 0.44 : 0.48,
          oilTint: '#e8a830',
        },
      });

      if (cur.k >= 1 && bTam > 0.55) {
        E.steamTop(CX, CY, IR * 0.74, t, { n: 8, alpha: 0.26 * (cur.k === 2 ? (1 - E.seg(cur.tk, 3.2, 4.5) * 0.5) : 1), speed: 0.34, seed: 948 });
      }
      c.restore();
    }

    /* 2. Earthen Clay Bowl — Folding Pulikachal into Fluffy Cooled Rice & Sesame Finish (Steps 3-4) */
    if (showClayBowl) {
      const dxClay = (1 - toBowl) * 1160;
      c.save();
      c.translate(dxClay, 0);
      E.clayBowl(CX, CY, R, { seed: 510 });

      E.panClip(CX, CY, IR, () => {
        drawPuliyodharaiRice(CX, CY, IR, 1, bCoat, bSwirl);

        if (bPour > 0.01) {
          E.grains(CX, CY, IR, { n: 34, size: 7, fill: '#221712', appear: bPour, seed: 334, spread: 0.72, swirl: bSwirl });
          E.grains(CX, CY, IR, { n: 28, size: 9, fill: '#E4BF5E', appear: bPour, seed: 348, spread: 0.70, swirl: bSwirl });
          E.peanuts(CX, CY, IR, { n: 16, size: 22, appear: bPour, toast: 0.94, seed: 542, spread: 0.68, swirl: bSwirl });
          drawRedChilliPieces(CX, CY, IR * 0.68, bPour, bSwirl);
          E.curryLeaves(CX, CY, IR, { n: 11, size: 42, appear: bPour, seed: 712, spread: 0.66, swirl: bSwirl });
        }

        if (bSesame > 0.01) {
          drawSesameSeeds(CX, CY, IR * 0.78, bSesame, bSwirl * 0.15);
          E.peanuts(CX, CY, IR, { n: 6, size: 21, appear: bSesame, toast: 0.95, seed: 588, spread: 0.54, swirl: 0 });
        }
      }, {
        surface: {
          wetness: 0.24 + bCoat * 0.44,
          oilSheen: bCoat * 0.48,
          simmer: 0,
          swirl: bSwirl,
          grainRelief: 0.92,
          meniscus: 0.28 + bCoat * 0.30,
          brothSSS: 0.08,
          oilTint: '#d89428',
        },
      });

      c.restore();
    }
  }

  /* ---------------------------------------------------------- the hands */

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
        /* Beat 1 (0.0..1.35): pour 1/4 cup cold-pressed gingelly oil */
        const envO = handEnv(tk, 0.0, 1.35, 0.22);
        if (envO > 0.01) {
          const tip = E.ease(E.seg(tk, 0.20, 0.44)) * (1 - E.ease(E.seg(tk, 0.98, 1.22)));
          const wx = E.lerp(1210, 918 - tip * 24, envO);
          const wy = E.lerp(498, 454 - tip * 10, envO);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          const grow = E.seg(tk, 0.22, 0.48);
          const taper = 1 - E.seg(tk, 0.94, 1.18);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(bx - 34, by + 4, CX + 18, CY - 6, grow, {
              col: '#E0A832', w: 14, t, taper,
            });
          }
          E.handBowl(wx, wy, ang, HS, { contents: '#DFA834', tip, reach: 1.04 });
        }
        /* Beat 2 (1.30..2.85): tip peanuts, mustard seeds, chana & urad dal */
        const envP = handEnv(tk, 1.30, 2.85, 0.24);
        if (envP > 0.01) {
          const tip = E.ease(E.seg(tk, 1.50, 1.78)) * (1 - E.ease(E.seg(tk, 2.38, 2.66)));
          const wx = E.lerp(1200, 904 - tip * 20, envP);
          const wy = E.lerp(445, 450, envP);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          E.spiceRain(bx - 34, by, CX + 14, CY, t, tip, { kind: 'mustard', n: 22, spread: 120, speed: 2.1 });
          E.spiceRain(bx - 30, by + 4, CX, CY + 4, t, tip, { kind: 'dal', n: 22, spread: 118, speed: 2.0 });
          E.spiceRain(bx - 26, by + 8, CX - 6, CY + 8, t, tip, { kind: 'peanut', n: 12, spread: 115, speed: 1.9, seed: 760 });
          E.handBowl(wx, wy, ang, HS, { contents: '#C8924C', texture: 'grains', tip, reach: 1.04, seed: 582 });
        }
        /* Beat 3 (2.80..3.60): pinch curry leaves & red chillies + quick roast stir */
        const envH = handEnv(tk, 2.80, 3.60, 0.20);
        if (envH > 0.01) {
          const open = Math.sin(E.seg(tk, 2.94, 3.46) * Math.PI);
          const wx = E.lerp(1180, 756, envH);
          const wy = E.lerp(408, 444, envH);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 70, wy, CX, CY, t, open, { kind: 'curryLeaf', n: 10, spread: 115, speed: 1.9 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        drawSpatulaHand(tk, 3.45, 4.40, '#D49A2E');
        break;
      }
      case 1: {
        /* Beat 1 (0.0..1.55): pour thick amber-mahogany tamarind extract */
        const envT = handEnv(tk, 0.0, 1.55, 0.24);
        if (envT > 0.01) {
          const tip = E.ease(E.seg(tk, 0.20, 0.46)) * (1 - E.ease(E.seg(tk, 1.08, 1.38)));
          const wx = E.lerp(1210, 916 - tip * 24, envT);
          const wy = E.lerp(496, 454 - tip * 10, envT);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          const grow = E.seg(tk, 0.22, 0.50);
          const taper = 1 - E.seg(tk, 1.04, 1.34);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(bx - 34, by + 4, CX + 16, CY - 6, grow, {
              col: '#7A3514', w: 16, t, taper,
            });
          }
          E.handBowl(wx, wy, ang, HS, { contents: '#6E2E10', tip, reach: 1.04 });
        }
        /* Beat 2 (1.50..2.85): pinch turmeric, powdered jaggery & salt */
        const envJ = handEnv(tk, 1.50, 2.85, 0.24);
        if (envJ > 0.01) {
          const open = Math.sin(E.seg(tk, 1.70, 2.60) * Math.PI);
          const sway = Math.sin((tk - 1.50) * 5.6) * 20;
          const wx = E.lerp(1180, 756, envJ);
          const wy = E.lerp(410, 444 + sway, envJ);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 68, wy, CX + 4, CY, t, open, { kind: 'turmeric', n: 22, spread: 118, speed: 2.0 });
          E.spiceRain(wx - 64, wy + 6, CX - 6, CY + 4, t, open, { kind: 'salt', n: 18, spread: 116, speed: 2.2 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        /* Beat 3 (2.80..4.60): simmer & stir reduction with wooden spatula */
        drawSpatulaHand(tk, 2.80, 4.60, '#723012');
        break;
      }
      case 2: {
        /* Beat 1 (0.0..1.55): tip freshly roasted & ground sesame-methi-pepper podi */
        const envPo = handEnv(tk, 0.0, 1.55, 0.24);
        if (envPo > 0.01) {
          const tip = E.ease(E.seg(tk, 0.20, 0.48)) * (1 - E.ease(E.seg(tk, 1.08, 1.38)));
          const wx = E.lerp(1200, 904 - tip * 20, envPo);
          const wy = E.lerp(446, 452, envPo);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          E.spiceRain(bx - 32, by, CX + 10, CY, t, tip, { kind: 'turmeric', n: 28, spread: 126, speed: 2.0 });
          E.handBowl(wx, wy, ang, HS, { contents: '#A85C24', texture: 'grains', tip, reach: 1.04, seed: 660 });
        }
        /* Beat 2 (1.50..4.50): stir thick glossy temple pulikachal glaze */
        drawSpatulaHand(tk, 1.50, 4.50, '#5E240B');
        break;
      }
      case 3: {
        /* Beat 1 (0.45..1.95): pour warm glossy pulikachal over fluffy cooled Sona Masuri rice */
        const envPl = handEnv(tk, 0.45, 1.95, 0.24);
        if (envPl > 0.01) {
          const tip = E.ease(E.seg(tk, 0.65, 0.92)) * (1 - E.ease(E.seg(tk, 1.50, 1.78)));
          const wx = E.lerp(1210, 912 - tip * 24, envPl);
          const wy = E.lerp(492, 452 - tip * 10, envPl);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          const grow = E.seg(tk, 0.66, 0.95);
          const taper = 1 - E.seg(tk, 1.46, 1.74);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(bx - 34, by + 4, CX + 14, CY - 4, grow, {
              col: '#743010', w: 15, t, taper,
            });
          }
          E.spiceRain(bx - 28, by + 4, CX + 4, CY + 2, t, tip, { kind: 'peanut', n: 10, spread: 112, speed: 2.0, seed: 766 });
          E.spiceRain(bx - 26, by + 6, CX - 6, CY + 6, t, tip, { kind: 'curryLeaf', n: 8, spread: 110, speed: 1.8 });
          E.handBowl(wx, wy, ang, HS, { contents: '#64260B', texture: 'grains', tip, reach: 1.04, seed: 590 });
        }
        /* Beat 2 (1.90..4.40): gently fold every fluffy grain into mahogany-bronze Puliyodharai */
        drawSpatulaHand(tk, 1.90, 4.40, '#9E5620');
        break;
      }
      case 4: {
        /* Beat 1 (0.10..2.65): scatter toasted white sesame seeds & crunchy peanuts */
        const envSe = handEnv(tk, 0.10, 2.65, 0.26);
        if (envSe > 0.01) {
          const open = Math.sin(E.seg(tk, 0.34, 2.30) * Math.PI);
          const sway = Math.sin((tk - 0.10) * 5.2) * 24;
          const wx = E.lerp(1180, 756, envSe);
          const wy = E.lerp(394, 438 + sway, envSe);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 68, wy, CX, CY, t, open, { kind: 'salt', n: 24, spread: 132, speed: 1.9 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        break;
      }
    }
  }

  /* --------------------------------------------------- full-frame DSLR hero */

  function drawHeroPhoto(alpha, zoom) {
    const img = E.IMG && E.IMG.puliyodharai_hero;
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
        title: 'PULIYODHARAI',
        titleAlpha: E.seg(t, 0.0, 0.35),
      });
      E.stepBar({
        y: BAR_Y,
        label: 'TAMARIND RICE',
        amount: 'Temple-Style · 25 mins',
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
      E.cookingHeader({ title: 'PULIYODHARAI READY', titleAlpha: readyIn, celebrate: true });
    } else if (titleOut > 0.01) {
      E.cookingHeader({ title: 'PULIYODHARAI', titleAlpha: titleOut });
    } else {
      E.cookingHeader({ title: null });
    }
  }

  E.scene = {
    name: 'cook009',
    size: { w: 1080, h: 1080 },
    duration: INTRO + TOTAL_COOK,
    shots: [
      { t0: 0.0, t1: INTRO + TOTAL_COOK, draw },
    ],
    carousel: {
      title: 'PULIYODHARAI',
      subtitle: 'Authentic South Indian Temple-Style Tamarind Rice',
      badge: 'TEMPLE CLASSIC',
      meta: ['25 mins', 'Bold & tangy', 'Serves 4'],
      coverTime: 1.15,
      finalTime: 26.4,
      ingredients: [
        { name: 'Fluffy Sona Masuri Rice', qty: '1 cup (cooled)' },
        { name: 'Thick Tamarind Extract', qty: '1.5 cups (lime-sized)' },
        { name: 'Cold-Pressed Gingelly Oil', qty: '1/4 cup + 1 tbsp' },
        { name: 'Roasted Peanuts & Dals', qty: '1/3 cup + 2 tsp' },
        { name: 'Podi (Dhania, Methi, Pepper)', qty: '2 tbsp + 1/2 + 1 tsp' },
        { name: 'Toasted Sesame Seeds (Ellu)', qty: '2 tsp' },
        { name: 'Mustard, Dry Red Chilli & Hing', qty: '1 tsp + 2 + 1/2 tsp' },
        { name: 'Jaggery, Turmeric & Curry Leaf', qty: '2 tsp + 1/2 tsp + 2 sprigs' },
      ],
      steps: [
        {
          t: 6.15,
          title: 'Temper Crunch in Gingelly Oil',
          desc: 'Heat 1/4 cup cold-pressed sesame oil, fry peanuts crisp & golden, then splutter mustard, chana dal, urad dal, dry red chillies, curry leaves & hing.',
        },
        {
          t: 10.65,
          title: 'Reduce Tamarind & Jaggery Gojju',
          desc: 'Pour thick tamarind extract with turmeric, jaggery & salt. Simmer slowly until the raw tang vanishes and glossy sesame oil separates at the rim.',
        },
        {
          t: 14.95,
          title: 'Fold Fresh Roasted Temple Podi',
          desc: 'Stir in freshly roasted & ground coriander, fenugreek, black pepper & sesame podi until the pulikachal thickens into an aromatic bronze glaze.',
        },
        {
          t: 17.55,
          title: 'Pour Pulikachal Over Fluffy Rice',
          desc: 'Spoon the glossy spiced tamarind paste over cooled, separate-grained rice and fold gently so every single grain glistens evenly.',
        },
        {
          t: 21.85,
          title: 'Top with Sesame, Rest & Serve',
          desc: 'Scatter toasted white sesame seeds & extra crunchy peanuts. Rest 1 hour so flavours deepen, then serve with crispy appalam!',
        },
      ],
      benefits: [
        'Cold-pressed gingelly oil & roasted sesame deliver rich calcium & warmth',
        'Tangy tamarind, jaggery & fenugreek create a natural travel-friendly classic',
        'Resting the Puliyodharai for 1 hour lets temple-style spice oils infuse deeply',
      ],
      cta: 'Save & share this recipe · Follow @paramkisan',
      hashtags: [
        '#Puliyodharai', '#Puliyogare', '#TamarindRice', '#TempleStyleFood',
        '#SouthIndianFood', '#SouthIndianRecipes', '#TraditionalRecipes', '#ParamKisan',
      ],
    },
  };
})();

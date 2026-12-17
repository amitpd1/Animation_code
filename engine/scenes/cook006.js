/* =============================================================================
   scenes/cook006.js — "South Indian Curd Rice (Thayir Sadam) in six steps"
   -----------------------------------------------------------------------------
   A 27.0-second, square (1080 x 1080) top-down traditional South Indian recipe.

      0.0 -  2.4   intro      · CURD RICE title + full-frame DSLR hero preview
      2.4 -  6.8   1 · mash   (soft Sona Masuri rice + 1/2 cup milk -> velvety mash)
      6.8 - 11.2   2 · curd   (1.5 cups fresh curd + ginger, green chilli, salt -> whisk)
     11.2 - 15.8   3 · tadka  (white ceramic pan: ghee, mustard, dal, cashews, curry leaf)
     15.8 - 20.0   4 · pour   (sizzling golden tadka poured over white curd rice -> fold)
     20.0 - 22.8   5 · garnish (ruby pomegranate arils & fresh chopped coriander)
     22.8 - 27.0   6 · serve  (crossfade to full-frame DSLR plated Thayir Sadam)

   Pure function of time. Kit: engine/kitchen.js + engine/kitchen3d.js.
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;
  const TAU = E.TAU;

  const CX = 540, CY = 508, R = 298;
  const IR = R * 0.868;
  const INTRO = 2.4;
  const STEP_DURS = [4.4, 4.4, 4.6, 4.2, 2.8, 4.2];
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
      if (tk < 1.45) return { label: 'SOFT RICE', amount: '1 cup Sona Masuri (mashed)' };
      if (tk < 2.85) return { label: 'ADD MILK', amount: '1/2 cup · prevents souring' };
      return { label: 'MASH SMOOTH', amount: 'creamy rice base' };
    }
    if (cur.k === 1) {
      if (tk < 1.60) return { label: 'FRESH CURD', amount: '1.5 cups thick & cool' };
      if (tk < 2.95) return { label: 'AROMATICS', amount: 'ginger, green chilli & salt' };
      return { label: 'WHISK SILKY', amount: 'lump-free probiotic base' };
    }
    if (cur.k === 2) {
      if (tk < 1.35) return { label: 'HEAT GHEE', amount: '1.5 tbsp pure cow ghee' };
      if (tk < 2.85) return { label: 'TEMPER DAL', amount: 'mustard, urad, chana & cashews' };
      return { label: 'CRISP HERBS', amount: 'curry leaf, chilli & hing' };
    }
    if (cur.k === 3) {
      return tk < 1.95
        ? { label: 'POUR TADKA', amount: 'sizzling ghee tempering' }
        : { label: 'FOLD GENTLY', amount: 'swirl aromatic spices in' };
    }
    if (cur.k === 4) {
      return tk < 1.45
        ? { label: 'POMEGRANATE', amount: '2 tbsp ruby arils' }
        : { label: 'CORIANDER', amount: 'fresh chopped leaves' };
    }
    return { label: 'SERVE', amount: 'authentic South Indian Thayir Sadam' };
  }

  /* --------------------------------------------------- custom visuals */

  function bowlSwirlAt(tt) {
    const s0 = E.ease(E.seg(tt, STEP_STARTS[0] + 2.85, STEP_STARTS[1])) * 0.95;
    const s1 = E.ease(E.seg(tt, STEP_STARTS[1] + 2.95, STEP_STARTS[2])) * 1.65;
    const s3 = E.ease(E.seg(tt, STEP_STARTS[3] + 1.95, STEP_STARTS[4])) * 1.25;
    return s0 + s1 + s3;
  }

  /**
   * Soft mashed Sona Masuri rice transitioning into silky snow-white yogurt
   * Curd Rice as milk and fresh curd are folded in.
   */
  function drawCurdRiceBase(x, y, r, appear, creaminess, swirl, tadkaGloss) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    const rr = r * 0.91 * E.easeOut(appear);

    c.save();
    c.globalAlpha = E.clamp(appear * 1.15, 0, 1);

    /* Cohesive creamy curd-rice base */
    const hi = E.mixHex('#FBF8F0', '#FFFFFF', creaminess);
    const mid = E.mixHex('#EFE9DC', '#F5F3EC', creaminess);
    const dk = E.mixHex('#D4CCBC', '#DFDDD2', creaminess);
    const bg = c.createRadialGradient(x - rr * 0.20, y - rr * 0.24, rr * 0.06, x, y, rr * 1.04);
    bg.addColorStop(0, hi);
    bg.addColorStop(0.65, mid);
    bg.addColorStop(1, dk);
    c.fillStyle = bg;
    c.beginPath();
    c.arc(x, y, rr, 0, TAU);
    c.fill();

    /* Soft mashed rice grain texture (softens as curd blends in) */
    const grainCols = [
      E.mixHex('#FFFFFF', '#FDFCF8', creaminess),
      E.mixHex('#F3EDE0', '#F0EEE5', creaminess),
      E.mixHex('#DFD8C8', '#E2DFD4', creaminess),
    ];
    for (let layer = 0; layer < 3; layer++) {
      c.fillStyle = grainCols[layer];
      c.beginPath();
      for (let i = layer; i < 360; i += 3) {
        const ord = (i % 55) / 55;
        const sc = E.clamp((appear - ord * 0.52) / 0.48, 0, 1);
        if (sc <= 0.08) continue;
        const dr = Math.sqrt(E.hash(1200 + i * 2.9));
        const a = E.hash(1500 + i * 1.7) * TAU + swirl * (1.10 - dr * 0.35);
        const gx = x + Math.cos(a) * dr * rr * 0.94;
        const gy = y + Math.sin(a) * dr * rr * 0.94;
        const rot = E.hash(1900 + i * 3.1) * TAU + swirl * 0.65;
        const rx = (6.6 + E.hash(2200 + i) * 3.2) * sc;
        const ry = (3.0 + E.hash(2500 + i) * 1.3 + creaminess * 0.7) * sc;
        c.moveTo(gx + Math.cos(rot) * rx, gy + Math.sin(rot) * rx);
        c.ellipse(gx, gy, rx, ry, rot, 0, TAU);
      }
      c.fill();
    }

    /* Creamy yogurt swirl folds once curd is whisked */
    if (creaminess > 0.15) {
      c.strokeStyle = `rgba(255,255,255,${0.38 * creaminess})`;
      c.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        const a0 = k * 1.26 + swirl * 0.85;
        const sr = rr * (0.26 + k * 0.12);
        c.lineWidth = 7 + (k % 2) * 3;
        c.beginPath();
        c.arc(x, y, sr, a0, a0 + 1.35);
        c.stroke();
      }
    }

    /* Golden ghee tempering ribbons swirled gently into the snow-white curd rice */
    if (tadkaGloss > 0.02) {
      c.strokeStyle = `rgba(228,174,46,${0.48 * tadkaGloss})`;
      c.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        const a0 = 0.4 + k * 1.05 + swirl * 0.95;
        const sr = rr * (0.20 + (k % 4) * 0.14);
        c.lineWidth = (5.5 + (k % 3) * 2.2) * E.easeOut(tadkaGloss);
        c.beginPath();
        c.arc(x, y, sr, a0, a0 + 0.95 + (k % 2) * 0.35);
        c.stroke();
      }
    }

    c.restore();
  }

  /** Crisp 3D-backed sliced green chillies. */
  function drawChilliSlices(x, y, r, appear) {
    if (appear <= 0.01) return;
    if (E.K3D && E.K3D.active) { E.K3D.emitChilliRings(x, y, r, appear); return; }
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 8; i++) {
      const a = E.hash(810 + i * 2.5) * TAU;
      const d = Math.sqrt(E.hash(840 + i * 1.8)) * r * 0.65;
      c.fillStyle = '#3B8222';
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 8 * appear, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  /** Broken dried red chilli segments for authentic South Indian tadka. */
  function drawRedChilliPieces(x, y, r, appear, swirl) {
    if (appear <= 0.01) return;
    if (E.K3D && E.K3D.active) {
      E.K3D.emitRedChillies(x, y, r, { n: 5, appear, swirl, spread: 1.0, seed: 3310 });
      return;
    }
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 5; i++) {
      const ord = i / 5;
      const sc = E.backOut(E.clamp((appear - ord * 0.55) / 0.45, 0, 1));
      if (sc <= 0.05) continue;
      const dr = 0.25 + E.hash(3310 + i * 2.1) * 0.46;
      const a = E.hash(3350 + i * 1.9) * TAU + swirl * (1.08 - dr * 0.32);
      const gx = x + Math.cos(a) * dr * r;
      const gy = y + Math.sin(a) * dr * r;
      const rot = E.hash(3390 + i * 3.3) * TAU + swirl * 0.7;
      const len = (17 + E.hash(3420 + i) * 6) * sc;
      const wid = (6.8 + E.hash(3450 + i) * 1.8) * sc;

      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      E.softShadow(2, 3.5, len * 0.65, wid * 0.85, 0.24);
      const g = c.createLinearGradient(0, -wid, 0, wid);
      g.addColorStop(0, '#B9291E');
      g.addColorStop(0.55, '#8A1710');
      g.addColorStop(1, '#580D08');
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(-len * 0.5, -wid * 0.5, len, wid, wid * 0.38);
      c.fill();
      c.fillStyle = 'rgba(255,190,150,0.30)';
      c.beginPath();
      c.ellipse(-len * 0.12, -wid * 0.16, len * 0.28, wid * 0.16, 0, 0, TAU);
      c.fill();
      c.restore();
    }
    c.restore();
  }

  /** Jewel-like glossy ruby-red pomegranate arils scattered over Curd Rice. */
  function drawPomegranateArils(x, y, r, appear, swirl) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 34; i++) {
      const ord = i / 34;
      const sc = E.backOut(E.clamp((appear - ord * 0.65) / 0.35, 0, 1));
      if (sc <= 0.05) continue;
      const dr = Math.sqrt(E.hash(4100 + i * 2.7)) * 0.74;
      const a = E.hash(4200 + i * 1.9) * TAU + swirl * (1.05 - dr * 0.28);
      const gx = x + Math.cos(a) * dr * r;
      const gy = y + Math.sin(a) * dr * r;
      const rot = E.hash(4300 + i * 3.1) * TAU;
      const rx = (6.6 + E.hash(4400 + i) * 2.4) * sc;
      const ry = (5.0 + E.hash(4500 + i) * 1.8) * sc;

      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      E.softShadow(1.6, 2.8, rx * 1.15, ry * 1.15, 0.20);
      /* Translucent ruby-crimson jewel body */
      const g = c.createRadialGradient(-rx * 0.25, -ry * 0.25, rx * 0.12, 0, 0, rx * 1.08);
      g.addColorStop(0, '#F03A52');
      g.addColorStop(0.55, '#B8102C');
      g.addColorStop(1, '#6E0518');
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(0, 0, rx, ry, 0, 0, TAU);
      c.fill();
      /* Inner pale pink seed glint */
      c.fillStyle = 'rgba(255,178,188,0.45)';
      c.beginPath();
      c.ellipse(rx * 0.10, ry * 0.08, rx * 0.34, ry * 0.26, 0, 0, TAU);
      c.fill();
      /* Crisp specular highlight dot */
      c.fillStyle = 'rgba(255,245,248,0.82)';
      c.beginPath();
      c.ellipse(-rx * 0.30, -ry * 0.28, rx * 0.26, ry * 0.16, -0.4, 0, TAU);
      c.fill();
      c.restore();
    }
    c.restore();
  }

  /** Fine minced fresh ginger bits scattered into the curd rice. */
  function drawMincedGinger(x, y, r, appear, swirl) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 20; i++) {
      const ord = i / 20;
      const sc = E.backOut(E.clamp((appear - ord * 0.65) / 0.35, 0, 1));
      if (sc <= 0.05) continue;
      const dr = Math.sqrt(E.hash(4700 + i * 2.3)) * 0.68;
      const a = E.hash(4800 + i * 1.7) * TAU + swirl * (1.06 - dr * 0.30);
      const gx = x + Math.cos(a) * dr * r;
      const gy = y + Math.sin(a) * dr * r;
      const rot = E.hash(4900 + i * 2.9) * TAU;
      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      c.fillStyle = i % 2 ? '#E7CC7E' : '#D5B45C';
      c.beginPath();
      c.roundRect(-3.6 * sc, -2.5 * sc, 7.2 * sc, 5.0 * sc, 1.5);
      c.fill();
      c.restore();
    }
    c.restore();
  }

  /* --------------------------------------------------- cooking vessels */

  function drawCookingPhase(t, tt, cur) {
    const c = E.ctx;
    const bSwirl = bowlSwirlAt(tt);
    const tadkaSwirl = cur.k === 2
      ? E.ease(E.seg(cur.tk, 3.25, 4.45)) * 0.85
      : (cur.k > 2 ? 0.85 : 0);

    /* Vessel choreography:
       Steps 0-1: Earthen clay bowl at center
       Step 2:    Clay bowl glides left -> White ceramic kadhai on hob glides in for sizzling tadka
       Step 3-4:  Kadhai glides right -> Clay bowl returns to center to receive tadka & garnish */
    const toTadka = cur.k === 2
      ? E.ease(E.seg(cur.tk, 0.0, 0.48))
      : 0;
    const fromTadka = cur.k === 3
      ? 1 - E.ease(E.seg(cur.tk, 0.0, 0.48))
      : 0;
    const tadkaBlend = cur.k === 2 ? toTadka : cur.k === 3 ? fromTadka : 0;

    const showClay = tadkaBlend < 0.995;
    const showKadhai = tadkaBlend > 0.005;

    const bRice = built(0, cur, 0.25, 1.38);
    const bMilk = built(0, cur, 1.55, 2.70);
    const bCurd = built(1, cur, 0.25, 1.55);
    const bGinger = built(1, cur, 1.72, 2.75);
    const bChilli = built(1, cur, 1.85, 2.85);
    const creaminess = E.clamp(bMilk * 0.35 + bCurd * 0.65, 0, 1);

    const bGhee = built(2, cur, 0.42, 1.30);
    const bMustard = built(2, cur, 1.45, 2.35);
    const bDal = built(2, cur, 1.65, 2.65);
    const bCashew = built(2, cur, 1.85, 2.80);
    const bCurry = built(2, cur, 2.95, 3.85);
    const bRedChilli = built(2, cur, 3.05, 3.90);
    const nutToast = cur.k === 2 ? E.seg(cur.tk, 2.1, 4.3) : (cur.k > 2 ? 1 : 0);

    const bTadkaPour = built(3, cur, 0.55, 1.90);
    const bPomeg = built(4, cur, 0.22, 1.38);
    const bCori = built(4, cur, 1.52, 2.55);

    /* 1. Earthen Clay Bowl (Steps 0, 1, 3, 4) */
    if (showClay) {
      const dxClay = -tadkaBlend * 1160;
      c.save();
      c.translate(dxClay, 0);
      E.clayBowl(CX, CY, R, { seed: 460 });

      E.panClip(CX, CY, IR, () => {
        if (bRice > 0.01) {
          drawCurdRiceBase(CX, CY, IR, bRice, creaminess, bSwirl, bTadkaPour);
        }
        if (bGinger > 0.01) {
          drawMincedGinger(CX, CY, IR * 0.72, bGinger, bSwirl);
        }
        if (bChilli > 0.01) {
          drawChilliSlices(CX, CY, IR * 0.68, bChilli);
        }

        /* Sizzling golden tadka ingredients landed over the snow-white curd rice in Step 3+ */
        if (bTadkaPour > 0.01) {
          E.grains(CX, CY, IR, { n: 32, size: 7, fill: '#2B1D16', appear: bTadkaPour, seed: 318, spread: 0.70, swirl: bSwirl });
          E.grains(CX, CY, IR, { n: 26, size: 9, fill: '#E0BA56', appear: bTadkaPour, seed: 342, spread: 0.68, swirl: bSwirl });
          E.cashews(CX, CY, IR, { n: 9, size: 23, appear: bTadkaPour, toast: 0.92, seed: 528, spread: 0.62, swirl: bSwirl });
          E.curryLeaves(CX, CY, IR, { n: 10, size: 40, appear: bTadkaPour, seed: 688, spread: 0.66, swirl: bSwirl });
          drawRedChilliPieces(CX, CY, IR * 0.66, bTadkaPour, bSwirl);
          if (cur.k === 3 && cur.tk > 0.55 && cur.tk < 2.25) {
            const sInt = Math.sin(E.seg(cur.tk, 0.55, 2.25) * Math.PI) * 0.65;
            E.sizzle(CX, CY, IR * 0.62, t, { n: 14, intensity: sInt, seed: 892 });
          }
        }

        /* Step 4: Ruby pomegranate arils & fresh chopped coriander */
        if (bPomeg > 0.01) {
          drawPomegranateArils(CX, CY, IR * 0.78, bPomeg, bSwirl * 0.15);
        }
        if (bCori > 0.01) {
          E.flecks(CX, CY, IR, { n: 26, size: 22, appear: bCori, seed: 934, spread: 0.70, swirl: 0, radial: true });
        }
      });

      /* Gentle warmth wisps on freshly mashed rice in Step 0 before cooling */
      if (cur.k === 0 && bRice > 0.35 && bMilk < 0.85) {
        E.steamTop(CX, CY, IR * 0.72, t, { n: 6, alpha: 0.18 * (1 - bMilk * 0.75), speed: 0.30, seed: 912 });
      }
      c.restore();
    }

    /* 2. White Ceramic Kadhai on Hob Burner (Step 2: Sizzling Ghee Tadka) */
    if (showKadhai) {
      const dxPan = (1 - tadkaBlend) * 1160;
      const flame = cur.k === 2
        ? 0.90 * (1 - E.seg(cur.tk, 3.85, 4.35))
        : 0;
      c.save();
      c.translate(dxPan, 0);
      E.burnerTop(CX, CY, R, { t, flame });
      E.kadhai(CX, CY, R, { seed: 465 });

      E.panClip(CX, CY, IR, () => {
        if (bGhee > 0.01) {
          E.panFill(CX, CY, IR, {
            fill: '#E9C24B', level: 0.58 * E.easeOut(bGhee), seed: 360, alpha: 0.92, t,
          });
        }
        if (flame > 0.15 && cur.k === 2 && cur.tk > 1.35) {
          E.sizzle(CX, CY, IR * 0.68, t, { n: 22, intensity: 0.85 * flame, seed: 884 });
        }
        if (bMustard > 0.01) {
          E.grains(CX, CY, IR, { n: 32, size: 7, fill: '#2B1D16', appear: bMustard, seed: 318, spread: 0.70, swirl: tadkaSwirl });
        }
        if (cur.k === 2 && cur.tk > 1.45 && cur.tk < 3.2) {
          E.splutter(CX, CY, IR * 0.68, t, { n: 9, size: 3.4, seed: 878 });
        }
        if (bDal > 0.01) {
          E.grains(CX, CY, IR, { n: 26, size: 9, fill: '#E4C368', appear: bDal, seed: 342, spread: 0.68, swirl: tadkaSwirl });
        }
        if (bCashew > 0.01) {
          E.cashews(CX, CY, IR, { n: 9, size: 23, appear: bCashew, toast: nutToast * 0.90, seed: 528, spread: 0.62, swirl: tadkaSwirl });
        }
        if (bCurry > 0.01) {
          E.curryLeaves(CX, CY, IR, { n: 10, size: 40, appear: bCurry, seed: 688, spread: 0.66, swirl: tadkaSwirl });
        }
        if (bRedChilli > 0.01) {
          drawRedChilliPieces(CX, CY, IR * 0.66, bRedChilli, tadkaSwirl);
        }
      });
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

  function drawWhiskHand(tk, t0, t1) {
    const env = handEnv(tk, t0, t1, 0.26);
    if (env <= 0.01) return;
    const phase = Math.max(0, tk - t0) * 5.2;
    const tipX = CX + Math.cos(phase) * 92;
    const tipY = CY + Math.sin(phase) * 78;
    const wx = E.lerp(1220, 955 + Math.cos(phase) * 22, env);
    const wy = E.lerp(520, 480 + Math.sin(phase) * 34, env);
    const ang = Math.atan2(tipY - wy, tipX - wx);
    const dist = Math.hypot(tipX - wx, tipY - wy);
    E.handWhisk(wx, wy, ang, HS, { reach: dist / HS });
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
        /* Beat 1 (0.0..1.45): tip soft cooked Sona Masuri rice into clay bowl */
        const envR = handEnv(tk, 0.0, 1.45, 0.24);
        if (envR > 0.01) {
          const tip = E.ease(E.seg(tk, 0.20, 0.46)) * (1 - E.ease(E.seg(tk, 1.02, 1.32)));
          const wx = E.lerp(1200, 905 - tip * 22, envR);
          const wy = E.lerp(445, 452, envR);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          E.spiceRain(bx - 34, by, CX + 14, CY, t, tip, { kind: 'poha', n: 32, spread: 140, speed: 2.1 });
          E.handBowl(wx, wy, ang, HS, { contents: '#FAF6EC', texture: 'grains', tip, reach: 1.04, seed: 625 });
        }
        /* Beat 2 (1.40..2.85): pour 1/2 cup cool milk */
        const envM = handEnv(tk, 1.40, 2.85, 0.24);
        if (envM > 0.01) {
          const tip = E.ease(E.seg(tk, 1.60, 1.88)) * (1 - E.ease(E.seg(tk, 2.40, 2.70)));
          const wx = E.lerp(1210, 918 - tip * 24, envM);
          const wy = E.lerp(495, 455 - tip * 10, envM);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          const grow = E.seg(tk, 1.62, 1.92);
          const taper = 1 - E.seg(tk, 2.35, 2.65);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(bx - 34, by + 4, CX + 18, CY - 6, grow, {
              col: '#FBF9F2', w: 15, t, taper,
            });
          }
          E.handBowl(wx, wy, ang, HS, { contents: '#FBF9F2', tip, reach: 1.04 });
        }
        /* Beat 3 (2.80..4.40): mash & fold smooth with spoon */
        drawSpoonHand(tk, 2.80, 4.40, '#F6F3EB');
        break;
      }
      case 1: {
        /* Beat 1 (0.0..1.60): pour 1.5 cups thick fresh curd */
        const envC = handEnv(tk, 0.0, 1.60, 0.26);
        if (envC > 0.01) {
          const tip = E.ease(E.seg(tk, 0.20, 0.48)) * (1 - E.ease(E.seg(tk, 1.12, 1.42)));
          const wx = E.lerp(1210, 916 - tip * 24, envC);
          const wy = E.lerp(498, 454 - tip * 10, envC);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          const grow = E.seg(tk, 0.22, 0.54);
          const taper = 1 - E.seg(tk, 1.08, 1.38);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(bx - 34, by + 4, CX + 14, CY - 4, grow, {
              col: '#FFFFFF', w: 18, t, taper,
            });
          }
          E.handBowl(wx, wy, ang, HS, { contents: '#FFFFFF', tip, reach: 1.04 });
        }
        /* Beat 2 (1.55..2.95): pinch minced ginger, green chillies & salt */
        const envA = handEnv(tk, 1.55, 2.95, 0.24);
        if (envA > 0.01) {
          const open = Math.sin(E.seg(tk, 1.75, 2.68) * Math.PI);
          const sway = Math.sin((tk - 1.55) * 5.6) * 20;
          const wx = E.lerp(1180, 756, envA);
          const wy = E.lerp(412, 444 + sway, envA);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 68, wy, CX + 6, CY, t, open, { kind: 'chilliRing', n: 10, spread: 118, speed: 1.9, seed: 785 });
          E.spiceRain(wx - 66, wy + 6, CX - 6, CY + 4, t, open, { kind: 'salt', n: 22, spread: 120, speed: 2.2 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        /* Beat 3 (2.90..4.40): whisk silky smooth */
        drawWhiskHand(tk, 2.90, 4.40);
        break;
      }
      case 2: {
        /* Beat 1 (0.35..1.35): pour 1.5 tbsp pure golden cow ghee into white ceramic pan */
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
        /* Beat 2 (1.30..2.85): tip mustard, urad/chana dal & cashews */
        const envD = handEnv(tk, 1.30, 2.85, 0.24);
        if (envD > 0.01) {
          const tip = E.ease(E.seg(tk, 1.50, 1.78)) * (1 - E.ease(E.seg(tk, 2.38, 2.66)));
          const wx = E.lerp(1200, 904 - tip * 20, envD);
          const wy = E.lerp(445, 450, envD);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          E.spiceRain(bx - 34, by, CX + 14, CY, t, tip, { kind: 'mustard', n: 22, spread: 120, speed: 2.1 });
          E.spiceRain(bx - 30, by + 4, CX, CY + 4, t, tip, { kind: 'dal', n: 20, spread: 118, speed: 2.0 });
          E.spiceRain(bx - 26, by + 8, CX - 8, CY + 8, t, tip, { kind: 'cashew', n: 9, spread: 112, speed: 1.9, seed: 744 });
          E.handBowl(wx, wy, ang, HS, { contents: '#D6A85C', texture: 'grains', tip, reach: 1.04, seed: 548 });
        }
        /* Beat 3 (2.80..3.68): pinch curry leaves & broken red chillies + quick bloom stir */
        const envH = handEnv(tk, 2.80, 3.68, 0.20);
        if (envH > 0.01) {
          const open = Math.sin(E.seg(tk, 2.94, 3.52) * Math.PI);
          const wx = E.lerp(1180, 756, envH);
          const wy = E.lerp(408, 444, envH);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 70, wy, CX, CY, t, open, { kind: 'curryLeaf', n: 10, spread: 115, speed: 1.9 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        drawSpatulaHand(tk, 3.58, 4.55, '#E2B23E');
        break;
      }
      case 3: {
        /* Beat 1 (0.45..1.95): pour sizzling golden tadka over the snow-white curd rice! */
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
              col: '#E5B434', w: 14, t, taper,
            });
          }
          E.spiceRain(bx - 30, by + 4, CX + 6, CY + 2, t, tip, { kind: 'mustard', n: 18, spread: 120, speed: 2.1 });
          E.spiceRain(bx - 26, by + 6, CX - 6, CY + 6, t, tip, { kind: 'curryLeaf', n: 8, spread: 112, speed: 1.8 });
          E.handBowl(wx, wy, ang, HS, { contents: '#DFAA28', texture: 'grains', tip, reach: 1.04, seed: 560 });
        }
        /* Beat 2 (1.90..4.20): gentle fold swirling aromatic tadka into curd rice */
        drawSpoonHand(tk, 1.90, 4.20, '#F5ECCB');
        break;
      }
      case 4: {
        /* Beat 1 (0.0..1.45): scatter ruby pomegranate arils */
        const envPo = handEnv(tk, 0.0, 1.45, 0.24);
        if (envPo > 0.01) {
          const open = Math.sin(E.seg(tk, 0.18, 1.18) * Math.PI);
          const sway = Math.sin(tk * 5.8) * 22;
          const wx = E.lerp(1180, 756, envPo);
          const wy = E.lerp(398, 440 + sway, envPo);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        /* Beat 2 (1.38..2.80): flutter fresh chopped coriander */
        const envCo = handEnv(tk, 1.38, 2.80, 0.24);
        if (envCo > 0.01) {
          const open = Math.sin(E.seg(tk, 1.56, 2.52) * Math.PI);
          const sway = Math.sin((tk - 1.38) * 6.0) * 24;
          const wx = E.lerp(1180, 756, envCo);
          const wy = E.lerp(394, 438 + sway, envCo);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 70, wy, CX, CY, t, open, { kind: 'coriander', n: 22, spread: 130, speed: 1.9 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        break;
      }
    }
  }

  /* --------------------------------------------------- full-frame DSLR hero */

  function drawHeroPhoto(alpha, zoom) {
    const img = E.IMG && E.IMG.curd_rice_hero;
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
       crossfading seamlessly into the 3D clay bowl during the final 0.55s */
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
        title: 'CURD RICE',
        titleAlpha: E.seg(t, 0.0, 0.35),
      });
      E.stepBar({
        y: BAR_Y,
        label: 'THAYIR SADAM',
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
      E.cookingHeader({ title: 'THAYIR SADAM READY', titleAlpha: readyIn, celebrate: true });
    } else if (titleOut > 0.01) {
      E.cookingHeader({ title: 'CURD RICE', titleAlpha: titleOut });
    } else {
      E.cookingHeader({ title: null });
    }
  }

  E.scene = {
    name: 'cook006',
    size: { w: 1080, h: 1080 },
    duration: INTRO + TOTAL_COOK,
    shots: [
      { t0: 0.0, t1: INTRO + TOTAL_COOK, draw },
    ],
    carousel: {
      title: 'CURD RICE',
      subtitle: 'Authentic South Indian Thayir Sadam (Temple-Style)',
      badge: 'PROBIOTIC COMFORT',
      meta: ['15 mins', 'Gut-cooling', 'Serves 4'],
      coverTime: 1.15,
      finalTime: 26.0,
      ingredients: [
        { name: 'Soft-Cooked Sona Masuri Rice', qty: '1 cup (mashed)' },
        { name: 'Fresh Thick Curd (Yogurt)', qty: '1.5 cups (cool)' },
        { name: 'Boiled & Cooled Milk', qty: '1/2 cup' },
        { name: 'Pure Cow Ghee', qty: '1.5 tbsp' },
        { name: 'Mustard, Urad & Chana Dal', qty: '1/2 + 1 + 1/2 tsp' },
        { name: 'Cashews & Dry Red Chillies', qty: '1 tbsp + 2' },
        { name: 'Ginger, Green Chilli & Curry Leaf', qty: '1 tsp + 2 + 1 sprig' },
        { name: 'Pomegranate & Fresh Coriander', qty: '2 tbsp + 2 tbsp' },
      ],
      steps: [
        {
          t: 5.85,
          title: 'Mash Soft Rice with Milk',
          desc: 'Mash piping-hot soft Sona Masuri rice until velvety, mix in 1/2 cup milk so it never turns sour, and cool completely.',
        },
        {
          t: 10.35,
          title: 'Whisk Fresh Curd & Aromatics',
          desc: 'Fold in 1.5 cups smooth fresh curd, minced ginger, sliced green chillies & salt until rich, creamy, and lump-free.',
        },
        {
          t: 14.95,
          title: 'Prepare Sizzling Ghee Tadka',
          desc: 'Heat 1.5 tbsp cow ghee in a ceramic pan. Splutter mustard, toast urad dal, chana dal & cashews, then crisp curry leaves, red chillies & hing.',
        },
        {
          t: 18.85,
          title: 'Pour Tadka Over Curd Rice',
          desc: 'Pour the aromatic sizzling ghee tempering straight over the chilled curd rice and gently fold those golden spice ribbons in.',
        },
        {
          t: 22.05,
          title: 'Top with Pomegranate & Coriander',
          desc: 'Scatter jewel-like ruby pomegranate arils and fresh chopped coriander leaves. Rest 15 minutes and serve with mango pickle!',
        },
      ],
      benefits: [
        'Rich in natural live probiotics that cool & soothe digestion',
        'Adding milk before curd keeps Thayir Sadam sweet & creamy for hours',
        'Pure cow ghee & curry leaf tadka boosts aroma & nutrient absorption',
      ],
      cta: 'Save & share this recipe · Follow @paramkisan',
      hashtags: [
        '#CurdRice', '#ThayirSadam', '#SouthIndianFood', '#ProbioticFood',
        '#SouthIndianRecipes', '#TempleStyleFood', '#ComfortFood', '#ParamKisan',
      ],
    },
  };
})();

/* =============================================================================
   scenes/cook005.js — "South Indian Lemon Rice (Chitranna) in six steps, served"
   -----------------------------------------------------------------------------
   A 26.6-second, square (1080 x 1080) top-down traditional South Indian recipe.

      0.0 -  2.4   intro      · LEMON RICE title + finished plated Chitranna preview
      2.4 -  7.0   1 · temper (2 tbsp sesame oil -> peanuts, cashews, chana & urad dal)
      7.0 - 11.4   2 · spices (mustard, green chilli, curry leaf -> turmeric -> flame OFF)
     11.4 - 16.0   3 · rice   (3 cups cooled steamed rice -> fold into golden Chitranna)
     16.0 - 19.6   4 · lemon  (off-heat fresh lemon squeeze + salt)
     19.6 - 22.4   5 · garnish (fresh chopped coriander -> final gentle toss)
     22.4 - 26.6   6 · serve  (kadhai exits, plated Chitranna glides in + lemon wedge & spoon)

   Pure function of time. Kit: engine/kitchen.js + engine/kitchen3d.js.
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;
  const TAU = E.TAU;

  const CX = 540, CY = 508, R = 298;   // cast-iron kadhai center & outer radius
  const IR = R * 0.868;                // inner cooking floor radius
  const PR = 308;                      // ceramic serving plate radius
  const INTRO = 2.4;
  const STEP_DURS = [4.6, 4.4, 4.6, 3.6, 2.8, 4.2];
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
      if (tk < 1.55) return { label: 'HEAT OIL', amount: '2 tbsp sesame / peanut oil' };
      if (tk < 3.05) return { label: 'ROAST NUTS', amount: 'peanuts & cashews' };
      return { label: 'TEMPER DAL', amount: 'chana & urad dal' };
    }
    if (cur.k === 1) {
      if (tk < 1.45) return { label: 'SPLUTTER', amount: 'mustard & green chilli' };
      if (tk < 2.85) return { label: 'AROMATICS', amount: 'curry leaves & hing' };
      return { label: 'TURMERIC', amount: '3/4 tsp · flame off' };
    }
    if (cur.k === 2) {
      return tk < 1.75
        ? { label: 'STEAMED RICE', amount: '3 cups cooled grains' }
        : { label: 'FOLD GOLDEN', amount: 'toss evenly off-heat' };
    }
    if (cur.k === 3) {
      return tk < 2.25
        ? { label: 'FRESH LEMON', amount: '2 tbsp juice (off-heat)' }
        : { label: 'SEASON', amount: 'salt to taste' };
    }
    if (cur.k === 4) {
      return { label: 'GARNISH', amount: 'fresh chopped coriander' };
    }
    return { label: 'SERVE', amount: 'authentic South Indian Chitranna' };
  }

  /* --------------------------------------------------- custom visuals */

  /** Cumulative gentle fold/toss swirl driven by active stirring beats. */
  function swirlAt(tt) {
    const s0 = E.ease(E.seg(tt, STEP_STARTS[0] + 3.05, STEP_STARTS[1])) * 0.65;
    const s1 = E.ease(E.seg(tt, STEP_STARTS[1] + 2.95, STEP_STARTS[2])) * 0.70;
    const s2 = E.ease(E.seg(tt, STEP_STARTS[2] + 1.85, STEP_STARTS[3])) * 1.55;
    const s4 = E.ease(E.seg(tt, STEP_STARTS[4] + 1.45, STEP_STARTS[5])) * 0.55;
    return s0 + s1 + s2 + s4;
  }

  /**
   * Lush fluffy bed of separated Sona Masuri steamed rice grains transitioning
   * from pearlescent white (#FAF6EC) to radiant turmeric-lemon gold (#F0C236).
   */
  function drawRiceBed(x, y, r, appear, gold, swirl, lemonGloss) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    const rr = r * 0.90 * E.easeOut(appear);

    c.save();
    c.globalAlpha = E.clamp(appear * 1.15, 0, 1);

    /* Soft cohesive warm rice mound base beneath individual grains */
    const baseHi = E.mixHex('#FDFBF5', '#F7D554', gold);
    const baseMid = E.mixHex('#F0E9DA', '#E6B226', gold);
    const baseDk = E.mixHex('#D2C7B0', '#B68314', gold);
    const bg = c.createRadialGradient(x - rr * 0.22, y - rr * 0.25, rr * 0.08, x, y, rr * 1.04);
    bg.addColorStop(0, baseHi);
    bg.addColorStop(0.62, baseMid);
    bg.addColorStop(1, baseDk);
    c.fillStyle = bg;
    c.beginPath();
    c.arc(x, y, rr, 0, TAU);
    c.fill();

    /* 440 individual elongated Sona Masuri rice grains (batched into 3 tonal layers) */
    const grainCols = [
      E.mixHex('#FFFFFF', '#FCE374', gold),
      E.mixHex('#F4EFE2', '#EFC238', gold),
      E.mixHex('#DDD4C0', '#C9961A', gold),
    ];
    for (let layer = 0; layer < 3; layer++) {
      c.fillStyle = grainCols[layer];
      c.beginPath();
      for (let i = layer; i < 440; i += 3) {
        const ord = (i % 60) / 60;
        const sc = E.clamp((appear - ord * 0.55) / 0.45, 0, 1);
        if (sc <= 0.08) continue;
        const dr = Math.sqrt(E.hash(1100 + i * 2.9));
        const a = E.hash(1400 + i * 1.7) * TAU + swirl * (1.12 - dr * 0.36);
        const gx = x + Math.cos(a) * dr * rr * 0.95;
        const gy = y + Math.sin(a) * dr * rr * 0.95;
        const rot = E.hash(1800 + i * 3.1) * TAU + swirl * 0.6;
        const rx = (7.2 + E.hash(2100 + i) * 3.6) * sc;
        const ry = (2.6 + E.hash(2400 + i) * 1.1) * sc;
        c.moveTo(gx + Math.cos(rot) * rx, gy + Math.sin(rot) * rx);
        c.ellipse(gx, gy, rx, ry, rot, 0, TAU);
      }
      c.fill();
    }

    /* Subtle lemon-infused citrus moisture shimmer after fresh lemon squeeze */
    if (lemonGloss > 0.02) {
      c.fillStyle = `rgba(255,246,195,${0.14 * lemonGloss})`;
      c.beginPath();
      for (let i = 0; i < 45; i++) {
        const a = E.hash(2700 + i * 2.3) * TAU + swirl * 0.5;
        const d = Math.sqrt(E.hash(2900 + i)) * rr * 0.80;
        const sx = x + Math.cos(a) * d;
        const sy = y + Math.sin(a) * d;
        c.moveTo(sx + 4, sy);
        c.arc(sx, sy, 2.2 + E.hash(3100 + i) * 2.0, 0, TAU);
      }
      c.fill();
    }

    c.restore();
  }

  /** Crisp 3D-backed sliced green chillies in the kadhai tempering. */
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

  /* --------------------------------------------------- cooking vessel */

  function drawCookingPhase(t, tt, cur, dx) {
    const c = E.ctx;
    const swirl = swirlAt(tt);

    const bOil = built(0, cur, 0.32, 1.38);
    const bNuts = built(0, cur, 1.65, 2.85);
    const bDal = built(0, cur, 3.10, 4.15);
    const bMustard = built(1, cur, 0.25, 1.25);
    const bChilli = built(1, cur, 0.45, 1.38);
    const bCurry = built(1, cur, 1.55, 2.65);
    const bTurmeric = built(1, cur, 2.95, 3.95);
    const bRice = built(2, cur, 0.28, 1.68);
    const goldBlend = built(2, cur, 1.85, 4.45);
    const lemonGloss = built(3, cur, 0.45, 2.15);
    const bCori = built(4, cur, 0.22, 1.38);

    const nutToast = E.seg(tt, STEP_STARTS[0] + 2.2, STEP_STARTS[1] + 2.8);
    /* Authentic Chitranna technique: flame stays ON through tempering, then turns OFF right after turmeric! */
    const flame = cur.k === 0
      ? 0.90
      : cur.k === 1
        ? 0.90 * (1 - E.seg(cur.tk, 3.35, 3.95))
        : 0;

    c.save();
    c.translate(dx, 0);

    E.burnerTop(CX, CY, R, { t, flame });
    E.kadhai(CX, CY, R, { seed: 455 });

    E.panClip(CX, CY, IR, () => {
      /* Golden sesame / peanut oil pool shifting rich turmeric-gold in Step 2 */
      if (bOil > 0.01) {
        const oilFade = 1 - bRice * 0.72;
        const oilCol = E.mixHex('#E8BE48', '#E2A412', bTurmeric);
        const oilLevel = E.lerp(0.48, 0.78, E.seg(tt, STEP_STARTS[0] + 1.5, STEP_STARTS[1] + 2.5)) * bOil;
        E.panFill(CX, CY, IR, {
          fill: oilCol, level: oilLevel, seed: 355, alpha: 0.92 * oilFade, t,
        });
      }

      /* Active tempering sizzle while flame is on */
      if (flame > 0.15 && (cur.k === 0 || cur.k === 1)) {
        const sizInt = cur.k === 0 ? E.seg(cur.tk, 1.5, 2.6) * 0.75 : 0.85 * flame;
        if (sizInt > 0.05) {
          E.sizzle(CX, CY, IR * 0.72, t, { n: 20, intensity: sizInt, seed: 880 });
        }
      }

      /* Step 3+: Fluffy white steamed rice folding into radiant golden Chitranna */
      if (bRice > 0.01) {
        drawRiceBed(CX, CY, IR, bRice, goldBlend, swirl, lemonGloss);
      }

      /* Golden turmeric powder blooming in oil before folding into rice */
      const rawTurm = bTurmeric * (1 - goldBlend * 0.82);
      if (rawTurm > 0.03) {
        E.powder(CX, CY, IR * 0.68, {
          n: 190, size: 3.0, fill: P.turmeric, appear: rawTurm,
          seed: 862, spread: 0.70, alpha: 0.90 * rawTurm, swirl, radial: true,
        });
      }

      /* Real 3D tempering ingredients resting cleanly on top of oil / golden rice! */
      if (bNuts > 0.01) {
        E.peanuts(CX, CY, IR, { n: 18, size: 22, appear: bNuts, toast: nutToast, seed: 565, spread: 0.72, swirl });
        E.cashews(CX, CY, IR, { n: 10, size: 24, appear: bNuts, toast: nutToast * 0.85, seed: 525, spread: 0.66, swirl });
      }
      if (bDal > 0.01) {
        E.grains(CX, CY, IR, { n: 24, size: 9, fill: '#E4C368', appear: bDal, seed: 340, spread: 0.70, swirl });
      }
      if (bMustard > 0.01) {
        E.grains(CX, CY, IR, { n: 28, size: 7, fill: '#2B1D16', appear: bMustard, seed: 315, spread: 0.74, swirl });
      }
      if (cur.k === 1 && cur.tk > 0.25 && cur.tk < 2.2) {
        E.splutter(CX, CY, IR * 0.72, t, { n: 8, size: 3.4, seed: 875 });
      }
      if (bChilli > 0.01) {
        drawChilliSlices(CX, CY, IR * 0.70, bChilli);
      }
      if (bCurry > 0.01) {
        E.curryLeaves(CX, CY, IR, { n: 10, size: 42, appear: bCurry, seed: 685, spread: 0.68, swirl });
      }
      if (bCori > 0.01) {
        E.flecks(CX, CY, IR, { n: 28, size: 22, appear: bCori, seed: 930, spread: 0.70, swirl, radial: true });
      }
    });

    /* Aromatic curling steam rising off the warm golden rice */
    if (cur.k >= 2 && cur.k < 5) {
      const steamA = cur.k === 2 ? 0.24 : cur.k === 3 ? 0.20 : 0.16;
      E.steamTop(CX, CY, IR * 0.80, t, { n: 8, alpha: steamA, speed: 0.32, seed: 910 });
    }

    c.restore();
  }

  /* ---------------------------------------------------------- the hands */

  function drawStirHand(tk, t0, t1, coat) {
    const env = handEnv(tk, t0, t1, 0.26);
    if (env <= 0.01) return;
    const phase = Math.max(0, tk - t0) * 4.0;
    const tipX = CX + Math.cos(phase) * 104;
    const tipY = CY + Math.sin(phase) * 86;
    const wx = E.lerp(1220, 955 + Math.cos(phase) * 26, env);
    const wy = E.lerp(520, 480 + Math.sin(phase) * 40, env);
    const ang = Math.atan2(tipY - wy, tipX - wx);
    const dist = Math.hypot(tipX - wx, tipY - wy);
    E.handSpatula(wx, wy, ang, HS, { reach: dist / HS, coat });
  }

  function drawHand(t, cur) {
    const tk = cur.tk;
    switch (cur.k) {
      case 0: {
        /* Beat 1 (0.0..1.55): pour golden sesame/peanut oil */
        const envO = handEnv(tk, 0.0, 1.55, 0.26);
        if (envO > 0.01) {
          const tip = E.ease(E.seg(tk, 0.20, 0.46)) * (1 - E.ease(E.seg(tk, 1.05, 1.35)));
          const wx = E.lerp(1210, 920 - tip * 26, envO);
          const wy = E.lerp(500, 455 - tip * 10, envO);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          const grow = E.seg(tk, 0.24, 0.52);
          const taper = 1 - E.seg(tk, 1.00, 1.30);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(bx - 36, by + 4, CX + 20, CY - 8, grow, {
              col: '#E8BC42', w: 14, t, taper,
            });
          }
          E.handBowl(wx, wy, ang, HS, { contents: '#E8BC42', tip, reach: 1.04 });
        }
        /* Beat 2 (1.50..3.05): tip peanuts & cashews */
        const envN = handEnv(tk, 1.50, 3.05, 0.24);
        if (envN > 0.01) {
          const tip = E.ease(E.seg(tk, 1.68, 1.94)) * (1 - E.ease(E.seg(tk, 2.55, 2.82)));
          const wx = E.lerp(1200, 905 - tip * 20, envN);
          const wy = E.lerp(445, 450, envN);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          E.spiceRain(bx - 34, by, CX + 14, CY, t, tip, { kind: 'peanut', n: 16, spread: 130, speed: 2.0 });
          E.spiceRain(bx - 28, by + 6, CX - 6, CY + 6, t, tip, { kind: 'cashew', n: 10, spread: 120, speed: 1.9, seed: 740 });
          E.handBowl(wx, wy, ang, HS, { contents: '#C88D52', texture: 'grains', tip, reach: 1.04, seed: 540 });
        }
        /* Beat 3 (3.00..4.60): dal + quick stir */
        const envD = handEnv(tk, 3.00, 3.85, 0.20);
        if (envD > 0.01) {
          const open = Math.sin(E.seg(tk, 3.12, 3.68) * Math.PI);
          const wx = E.lerp(1180, 760, envD);
          const wy = E.lerp(420, 446, envD);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 70, wy, CX + 10, CY, t, open, { kind: 'dal', n: 22, spread: 120, speed: 2.2 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        drawStirHand(tk, 3.70, 4.60, '#E0B244');
        break;
      }
      case 1: {
        /* Beat 1 (0.0..1.45): pinch mustard seeds & sliced green chillies */
        const envM = handEnv(tk, 0.0, 1.45, 0.24);
        if (envM > 0.01) {
          const open = Math.sin(E.seg(tk, 0.20, 1.18) * Math.PI);
          const sway = Math.sin(tk * 5.8) * 20;
          const wx = E.lerp(1180, 758, envM);
          const wy = E.lerp(410, 444 + sway, envM);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 70, wy, CX + 10, CY, t, open, { kind: 'mustard', n: 24, spread: 125, speed: 2.2 });
          E.spiceRain(wx - 66, wy + 8, CX - 6, CY + 6, t, open, { kind: 'chilliRing', n: 10, spread: 115, speed: 1.9, seed: 780 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        /* Beat 2 (1.40..2.85): pinch fresh curry leaves */
        const envC = handEnv(tk, 1.40, 2.85, 0.24);
        if (envC > 0.01) {
          const open = Math.sin(E.seg(tk, 1.60, 2.55) * Math.PI);
          const sway = Math.sin((tk - 1.40) * 5.2) * 20;
          const wx = E.lerp(1180, 752, envC);
          const wy = E.lerp(405, 442 + sway, envC);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 70, wy, CX, CY, t, open, { kind: 'curryLeaf', n: 10, spread: 115, speed: 1.8 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        /* Beat 3 (2.80..4.40): sprinkle turmeric + quick bloom stir */
        const envT = handEnv(tk, 2.80, 3.70, 0.20);
        if (envT > 0.01) {
          const open = Math.sin(E.seg(tk, 2.95, 3.55) * Math.PI);
          const wx = E.lerp(1180, 758, envT);
          const wy = E.lerp(415, 448, envT);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 70, wy, CX, CY, t, open, { kind: 'turmeric', n: 28, spread: 115, speed: 2.3 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        drawStirHand(tk, 3.60, 4.40, P.turmeric);
        break;
      }
      case 2: {
        /* Beat 1 (0.0..1.75): tip cooled fluffy white rice into golden tempering */
        const envR = handEnv(tk, 0.0, 1.75, 0.26);
        if (envR > 0.01) {
          const tip = E.ease(E.seg(tk, 0.22, 0.50)) * (1 - E.ease(E.seg(tk, 1.25, 1.56)));
          const wx = E.lerp(1200, 905 - tip * 22, envR);
          const wy = E.lerp(445, 452, envR);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.04 * HS;
          const by = wy + Math.sin(ang) * 1.04 * HS;
          E.spiceRain(bx - 34, by, CX + 14, CY, t, tip, { kind: 'poha', n: 34, spread: 145, speed: 2.1 });
          E.handBowl(wx, wy, ang, HS, { contents: '#FAF6EC', texture: 'grains', tip, reach: 1.04, seed: 620 });
        }
        /* Beat 2 (1.70..4.60): wooden spatula folds white rice into sunshine gold! */
        drawStirHand(tk, 1.70, 4.60, P.turmeric);
        break;
      }
      case 3: {
        /* Beat 1 (0.0..2.30): off-heat fresh yellow lemon double squeeze! */
        const envL = handEnv(tk, 0.0, 2.30, 0.28);
        if (envL > 0.01) {
          const sq1 = Math.sin(E.seg(tk, 0.35, 1.08) * Math.PI);
          const sq2 = Math.sin(E.seg(tk, 1.15, 1.92) * Math.PI);
          const sq = Math.max(sq1, sq2);
          const wx = E.lerp(1200, 745, envL);
          const wy = E.lerp(458, 454 + sq * 8, envL);
          const ang = Math.atan2(CY - wy, CX - wx);
          const lx = wx + Math.cos(ang) * 1.05 * HS;
          const ly = wy + Math.sin(ang) * 1.05 * HS;
          if (sq > 0.08) {
            E.lemonSpritz(lx - 18, ly + 10, CX - 10, CY + 10, t, sq, { n: 20 });
          }
          E.handLemon(wx, wy, ang, HS * 0.96, { squeeze: sq });
        }
        /* Beat 2 (2.22..3.60): pinch of salt */
        const envS = handEnv(tk, 2.22, 3.60, 0.24);
        if (envS > 0.01) {
          const open = Math.sin(E.seg(tk, 2.42, 3.30) * Math.PI);
          const sway = Math.sin((tk - 2.22) * 5.8) * 20;
          const wx = E.lerp(1180, 756, envS);
          const wy = E.lerp(410, 444 + sway, envS);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 70, wy, CX, CY, t, open, { kind: 'salt', n: 22, spread: 120, speed: 2.3 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        break;
      }
      case 4: {
        /* Beat 1 (0.0..1.50): flutter fresh chopped coriander */
        const envCo = handEnv(tk, 0.0, 1.50, 0.24);
        if (envCo > 0.01) {
          const open = Math.sin(E.seg(tk, 0.20, 1.22) * Math.PI);
          const sway = Math.sin(tk * 6.0) * 24;
          const wx = E.lerp(1180, 756, envCo);
          const wy = E.lerp(392, 438 + sway, envCo);
          const ang = Math.atan2(CY - wy, CX - wx);
          E.spiceRain(wx - 70, wy, CX, CY, t, open, { kind: 'coriander', n: 22, spread: 130, speed: 1.9 });
          E.handPinch(wx, wy, ang, HS * 0.95, { open });
        }
        /* Beat 2 (1.42..2.80): gentle final fold */
        drawStirHand(tk, 1.42, 2.80, '#E8BA2E');
        break;
      }
    }
  }

  /* --------------------------------------------------- full-frame DSLR hero */

  function drawHeroPhoto(alpha, zoom) {
    const img = E.IMG && (E.IMG.chitranna_hero || E.IMG.chitranna_dish);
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
       crossfading seamlessly into the 3D ceramic pan during the final 0.55s */
    if (!inCooking) {
      const heroAlpha = 1 - E.ease(E.seg(t, INTRO - 0.55, INTRO));
      const heroZoom = 1.00 + 0.045 * E.ease(E.seg(t, 0.0, INTRO));

      if (heroAlpha < 0.995) {
        E.woodTop();
        E.camBegin(E.W / 2, E.H / 2, 1.0, 0);
        E.tableAccents({ slide: 0 });
        drawCookingPhase(t, 0, { k: 0, tk: 0, dur: STEP_DURS[0] }, 0);
        E.camEnd();
      }
      drawHeroPhoto(heroAlpha, heroZoom);

      const introBarA = E.easeOut(E.seg(t, 0.15, 0.45)) * (1 - E.easeIn(E.seg(t, INTRO - 0.45, INTRO)));
      E.cookingHeader({
        title: 'LEMON RICE',
        titleAlpha: E.seg(t, 0.0, 0.35),
      });
      E.stepBar({
        y: BAR_Y,
        label: 'CHITRANNA',
        amount: 'South Indian · 15 mins',
        alpha: introBarA,
        progress: 0,
      });
      return;
    }

    const serveAlpha = serving ? E.ease(E.seg(cur.tk, 0.25, 1.05)) : 0;
    const serveZoom = serving ? 1.00 + 0.050 * E.ease(E.seg(cur.tk, 0.25, 4.2)) : 1.0;

    /* Skip 3D WebGL render once the opaque DSLR hero photo has fully crossfaded in */
    if (serveAlpha < 0.995) {
      E.woodTop();
      const camZoom = serving ? 1.0 : 1.0 + 0.016 * Math.sin(tt * 0.45);
      E.camBegin(E.W / 2, E.H / 2, camZoom, 0);
      E.tableAccents({ slide: 0 });
      drawCookingPhase(t, tt, cur, 0);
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
      E.cookingHeader({ title: 'CHITRANNA READY', titleAlpha: readyIn, celebrate: true });
    } else if (titleOut > 0.01) {
      E.cookingHeader({ title: 'LEMON RICE', titleAlpha: titleOut });
    } else {
      E.cookingHeader({ title: null });
    }
  }

  E.scene = {
    name: 'cook005',
    size: { w: 1080, h: 1080 },
    duration: INTRO + TOTAL_COOK,
    shots: [
      { t0: 0.0, t1: INTRO + TOTAL_COOK, draw },
    ],
    carousel: {
      title: 'LEMON RICE',
      subtitle: 'Authentic South Indian Chitranna (Elumichai Sadam)',
      badge: 'SOUTH INDIAN CLASSIC',
      meta: ['15 mins', 'One-pan tadka', 'Serves 3'],
      coverTime: 1.15,
      finalTime: 25.6,
      ingredients: [
        { name: 'Cooked Sona Masuri Rice', qty: '3 cups (cooled)' },
        { name: 'Sesame or Peanut Oil', qty: '2 tbsp' },
        { name: 'Raw Peanuts & Cashews', qty: '3 tbsp + 8–10' },
        { name: 'Chana Dal & Urad Dal', qty: '1.5 + 1 tsp' },
        { name: 'Mustard Seeds & Hing', qty: '1 tsp + 1/4 tsp' },
        { name: 'Green Chillies & Curry Leaves', qty: '3 + 1 sprig' },
        { name: 'Turmeric Powder', qty: '3/4 tsp' },
        { name: 'Fresh Lemon Juice & Coriander', qty: '2 tbsp + 2 tbsp' },
      ],
      steps: [
        {
          t: 5.10,
          title: 'Roast Peanuts, Cashews & Dal',
          desc: 'Heat 2 tbsp sesame oil in a ceramic kadhai. Fry raw peanuts, cashews, chana dal & urad dal until crisp and golden.',
        },
        {
          t: 9.80,
          title: 'Bloom Spices & Turn Flame Off',
          desc: 'Splutter mustard seeds, sliced green chillies, curry leaves & hing. Stir in 3/4 tsp turmeric and switch the flame off.',
        },
        {
          t: 14.80,
          title: 'Fold Cooled Rice Until Golden',
          desc: 'Add 3 cups cooled, separated steamed rice over the golden tadka and gently fold until every grain turns sunshine yellow.',
        },
        {
          t: 17.60,
          title: 'Squeeze Fresh Lemon Off-Heat',
          desc: 'Always squeeze 2 tbsp fresh lemon juice off-heat (so it never turns bitter!) along with salt to taste.',
        },
        {
          t: 21.10,
          title: 'Garnish with Coriander & Serve',
          desc: 'Toss in fresh chopped coriander leaves, let rest 5 minutes to absorb flavours, and serve with a fresh lemon wedge!',
        },
      ],
      benefits: [
        'Ready in 15 minutes — ideal for lunchboxes & travel',
        'Off-heat fresh lemon keeps bright Vitamin C & zero bitterness',
        'Crunchy protein-rich peanuts, cashews & toasted lentils',
      ],
      cta: 'Save & share this recipe · Follow @paramkisan',
      hashtags: [
        '#LemonRice', '#Chitranna', '#ElumichaiSadam', '#SouthIndianFood',
        '#SouthIndianRecipes', '#TraditionalIndianFood', '#QuickLunchbox', '#ParamKisan',
      ],
    },
  };
})();

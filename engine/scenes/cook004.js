/* =============================================================================
   scenes/cook004.js — "Ragi Ambali in six steps, served" (studio edition)
   -----------------------------------------------------------------------------
   A 26.4-second, square (1080 x 1080) top-down traditional recipe, silent.

      0.0 -  2.4   intro     · RAGI AMBALI title + finished plated dish preview
      2.4 -  7.2   1 · cook  (1/2 cup ragi flour -> 2 cups water + salt -> cook glossy)
      7.2 - 10.6   2 · ferment (transfer to earthen clay pot, lid + 8 hrs overnight)
     10.6 - 14.8   3 · blend (1.5 cups chilled buttermilk -> whisk silky smooth)
     14.8 - 19.2   4 · season (diced red onion -> green chilli rings -> roasted cumin)
     19.2 - 22.2   5 · garnish (fresh coriander -> glossy curry leaf)
     22.2 - 26.4   6 · serve (clay pot exits, same plated dish returns + wooden spoon)

   Pure function of time. Kit: engine/kitchen.js.
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;
  const TAU = E.TAU;

  const CX = 540, CY = 508, R = 298;   // cooking vessel center & outer radius
  const IR = R * 0.868;                // inner cooking/mixing floor radius
  const PR = 304;                      // serving plate radius
  const INTRO = 2.4;
  const STEP_DURS = [4.8, 3.4, 4.2, 4.4, 3.0, 4.2];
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
      if (tk < 1.92) return { label: 'RAGI FLOUR', amount: '1/2 cup finger millet' };
      if (tk < 3.42) return { label: 'WATER & SALT', amount: '2 cups + pinch salt' };
      return { label: 'COOK SMOOTH', amount: 'stir until glossy' };
    }
    if (cur.k === 1) {
      return { label: 'CLAY POT', amount: 'ferment overnight (8 hrs)' };
    }
    if (cur.k === 2) {
      return tk < 2.02
        ? { label: 'BUTTERMILK', amount: '1.5 cups chilled' }
        : { label: 'WHISK SMOOTH', amount: 'blend creamy' };
    }
    if (cur.k === 3) {
      if (tk < 1.42) return { label: 'RED ONION', amount: '2 tbsp finely diced' };
      if (tk < 2.88) return { label: 'GREEN CHILLI', amount: '1 tsp sliced' };
      return { label: 'CUMIN & SALT', amount: '1/2 tsp roasted jeera' };
    }
    if (cur.k === 4) {
      return tk < 1.52
        ? { label: 'GARNISH', amount: 'fresh coriander' }
        : { label: 'GARNISH', amount: 'fresh curry leaf' };
    }
    return { label: 'SERVE', amount: 'cooling probiotic drink' };
  }

  /* --------------------------------------------------- custom visuals */

  /** Soft cocoa-plum mound of dry ragi (finger millet) flour before water is poured. */
  function drawRagiFlourMound(x, y, r, appear, wet) {
    if (appear <= 0.01) return;
    const vis = 1 - wet * 0.92;
    if (vis <= 0.02) return;
    const c = E.ctx;
    const rr = r * 0.52 * E.easeOut(appear);

    c.save();
    c.globalAlpha = E.clamp(appear * 1.2, 0, 1) * vis;
    E.softShadow(x + 4, y + 8, rr * 1.05, rr * 0.96, 0.24 * vis);

    const mg = c.createRadialGradient(x - rr * 0.28, y - rr * 0.30, rr * 0.08, x, y, rr * 1.04);
    mg.addColorStop(0, '#AF887A');
    mg.addColorStop(0.55, '#865F54');
    mg.addColorStop(1, '#583A31');
    c.fillStyle = mg;
    c.beginPath();
    c.arc(x, y, rr, 0, TAU);
    c.fill();

    for (let i = 0; i < 68; i++) {
      const a = E.hash(130 + i * 2.1) * TAU;
      const d = Math.sqrt(E.hash(180 + i)) * rr * 0.90;
      c.fillStyle = i % 2 ? 'rgba(222,194,182,0.34)' : 'rgba(54,32,24,0.38)';
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.4 + E.hash(220 + i) * 1.8, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  /** Silky buttermilk cream ribbons swirling across the ragi Ambali. */
  function drawButtermilkSwirls(x, y, r, appear, blend, swirl, t) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    c.save();

    /* Soft feathered milky marbling ribbons fading gracefully as buttermilk blends */
    const alpha = (1 - blend * 0.68) * E.clamp(appear * 1.15, 0, 1);
    for (let i = 0; i < 5; i++) {
      const a0 = swirl * 0.85 + i * 1.28;
      const rad = r * (0.24 + i * 0.125);
      const span = 1.35 * Math.min(1, appear * 1.15);
      /* Soft wide outer feather */
      c.strokeStyle = `rgba(246,240,228,${alpha * (0.14 - i * 0.016)})`;
      c.lineWidth = (24 - blend * 8);
      c.lineCap = 'round';
      c.beginPath();
      c.arc(x, y, rad, a0, a0 + span);
      c.stroke();
      /* Delicate silky inner wisp */
      c.strokeStyle = `rgba(250,245,235,${alpha * (0.26 - i * 0.032)})`;
      c.lineWidth = (8 - blend * 3.5);
      c.beginPath();
      c.arc(x, y, rad, a0 + 0.08, a0 + span - 0.08);
      c.stroke();
    }

    /* Fine subtle probiotic micro-specks & millet grain texture */
    for (let i = 0; i < 42; i++) {
      const a = E.hash(410 + i * 2.3) * TAU + swirl * 0.4;
      const d = Math.sqrt(E.hash(460 + i)) * r * 0.84;
      c.fillStyle = i % 2 ? 'rgba(78,52,44,0.22)' : 'rgba(245,238,224,0.26)';
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.4 + E.hash(500 + i) * 1.4, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  /** Crisp finely diced purple-red shallots/onions floating neatly in Ambali. */
  function drawDicedOnions(x, y, r, appear) {
    if (appear <= 0.01) return;
    if (E.K3D && E.K3D.active) { E.K3D.emitDicedOnions(x, y, r, appear); return; }
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 18; i++) {
      const ord = i / 18;
      const sc = E.backOut(E.clamp((appear - ord * 0.72) / 0.28, 0, 1));
      if (sc <= 0.05) continue;
      const a = E.hash(610 + i * 2.1) * TAU;
      const d = Math.sqrt(E.hash(650 + i * 1.7)) * r * 0.66;
      const ox = x + Math.cos(a) * d;
      const oy = y + Math.sin(a) * d;
      const sz = (7.5 + E.hash(690 + i) * 4.5) * sc;

      c.save();
      c.translate(ox, oy);
      c.rotate(E.hash(730 + i) * TAU);
      E.softShadow(1.5, 2.5, sz * 1.0, sz * 0.85, 0.16);
      c.fillStyle = i % 3 === 0 ? '#CE7A99' : '#F6EAF0';
      c.strokeStyle = 'rgba(138,54,88,0.52)';
      c.lineWidth = 1.2;
      c.beginPath();
      c.roundRect(-sz * 0.68, -sz * 0.56, sz * 1.36, sz * 1.12, 2.5);
      c.fill();
      c.stroke();
      c.restore();
    }
    c.restore();
  }

  /** Crisp sliced fresh green chilli rings floating in Ambali. */
  function drawChilliRings(x, y, r, appear) {
    if (appear <= 0.01) return;
    if (E.K3D && E.K3D.active) { E.K3D.emitChilliRings(x, y, r, appear); return; }
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 8; i++) {
      const ord = i / 8;
      const sc = E.backOut(E.clamp((appear - ord * 0.68) / 0.32, 0, 1));
      if (sc <= 0.05) continue;
      const a = E.hash(810 + i * 2.5) * TAU;
      const d = Math.sqrt(E.hash(840 + i * 1.8)) * r * 0.62;
      const gx = x + Math.cos(a) * d;
      const gy = y + Math.sin(a) * d;
      const rad = (9.5 + E.hash(870 + i) * 3.0) * sc;

      c.save();
      c.translate(gx, gy);
      E.softShadow(1.5, 3, rad * 1.1, rad * 1.0, 0.18);
      c.fillStyle = '#D9EEAD';
      c.beginPath();
      c.arc(0, 0, rad * 0.68, 0, TAU);
      c.fill();
      c.strokeStyle = '#3B8222';
      c.lineWidth = 4.2 * sc;
      c.beginPath();
      c.arc(0, 0, rad * 0.85, 0, TAU);
      c.stroke();
      /* Tiny pale chilli seeds inside ring */
      c.fillStyle = '#FFF8DC';
      for (let s = 0; s < 3; s++) {
        const sa = s * 2.1 + i;
        c.beginPath();
        c.arc(Math.cos(sa) * rad * 0.28, Math.sin(sa) * rad * 0.28, 1.4 * sc, 0, TAU);
        c.fill();
      }
      c.restore();
    }
    c.restore();
  }

  /** Aromatic roasted cumin (jeera) seeds scattered cleanly over Ambali. */
  function drawCuminInBowl(x, y, r, appear) {
    if (appear <= 0.01) return;
    if (E.K3D && E.K3D.active) { E.K3D.emitCuminSeeds(x, y, r, appear); return; }
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 24; i++) {
      const ord = i / 24;
      const sc = E.backOut(E.clamp((appear - ord * 0.72) / 0.28, 0, 1));
      if (sc <= 0.05) continue;
      const a = E.hash(910 + i * 2.1) * TAU;
      const d = Math.sqrt(E.hash(950 + i * 1.7)) * r * 0.66;
      c.save();
      c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
      c.rotate(E.hash(990 + i) * Math.PI);
      c.fillStyle = i % 2 ? '#8B5E2E' : '#5E3B18';
      c.beginPath();
      c.ellipse(0, 0, 6.8 * sc, 2.5 * sc, 0, 0, TAU);
      c.fill();
      c.restore();
    }
    c.restore();
  }

  /* --------------------------------------------------- cooking vessels */

  function drawCookingPhase(t, tt, cur) {
    const c = E.ctx;

    /* Smooth stove kadhai -> earthen clay pot cross-transition during Step 2 (k===1) */
    const stoveEnter = cur.k === 0 ? E.easeOut(E.seg(tt, 0.0, 0.42)) : 1;
    const stoveExit = cur.k === 1 ? E.easeIn(E.seg(cur.tk, 0.0, 0.52)) : (cur.k > 1 ? 1 : 0);
    const clayEnter = cur.k === 1 ? E.easeOut(E.seg(cur.tk, 0.20, 0.68)) : (cur.k > 1 ? 1 : 0);
    const clayExit = cur.k === 5 ? E.easeIn(E.seg(cur.tk, 0.0, 0.62)) : 0;

    const bFlour = built(0, cur, 0.52, 1.75);
    const bWater = built(0, cur, 2.08, 3.25);
    const cookGloss = built(0, cur, 3.45, 4.70);
    const swirl0 = cur.k === 0
      ? E.ease(E.seg(cur.tk, 3.45, 4.75)) * 1.4
      : 1.4;

    const ferment = built(1, cur, 1.05, 2.75);
    const bButter = built(2, cur, 0.25, 1.85);
    const blend = built(2, cur, 2.15, 4.05);
    const swirl2 = cur.k >= 2 ? E.ease(E.seg(tt, STEP_STARTS[2] + 2.05, STEP_STARTS[3])) * 2.2 : 0;

    const bOnion = built(3, cur, 0.22, 1.32);
    const bChilli = built(3, cur, 1.62, 2.72);
    const bCumin = built(3, cur, 3.05, 4.18);
    const bCori = built(4, cur, 0.22, 1.35);
    const bCurry = built(4, cur, 1.72, 2.82);

    /* 1. Stove + Kadhai (Step 1 cooking the ragi slurry, sliding off left at Step 2 start) */
    if (stoveExit < 0.995) {
      const dx = (1 - stoveEnter) * 1160 - stoveExit * 1160;
      const flame = cur.k === 0 ? E.seg(cur.tk, 3.30, 3.80) * 0.85 : 0;
      c.save();
      c.translate(dx, 0);
      E.burnerTop(CX, CY, R, { t, flame });
      E.kadhai(CX, CY, R, { seed: 410 });
      E.panClip(CX, CY, IR, () => {
        if (bFlour > 0.01 && bWater < 0.98) {
          drawRagiFlourMound(CX, CY, IR, bFlour, bWater);
        }
        if (bWater > 0.01) {
          const slurryCol = E.mixHex('#8A6357', '#6E4A3F', cookGloss);
          E.panFill(CX, CY, IR, {
            fill: slurryCol, level: 0.78 * E.easeOut(bWater), seed: 335, alpha: 0.96, t,
          });
        }
        if (cookGloss > 0.15) {
          E.bubbles(CX, CY, IR * 0.65, t, { n: 10, size: 11, speed: 1.1, intensity: cookGloss * 0.65, foam: false, seed: 960 });
        }
      });
      if (cookGloss > 0.15) {
        E.steamTop(CX, CY, IR * 0.78, t, { n: 8, alpha: 0.24 * cookGloss, speed: 0.34, seed: 890 });
      }
      c.restore();
    }

    /* 2. Earthen Clay Pot (ferment -> buttermilk -> aromatics -> garnish -> exits at Serve) */
    if (clayEnter > 0.005 && clayExit < 0.995) {
      const dx = (1 - clayEnter) * 1160 - clayExit * 1160;
      c.save();
      c.translate(dx, 0);
      E.clayBowl(CX, CY, R, { seed: 440 });

      const lidIn = cur.k === 1 ? E.easeOut(E.seg(cur.tk, 0.68, 1.16)) : 0;
      const lidOut = cur.k === 1 ? E.easeIn(E.seg(cur.tk, 2.62, 3.16)) : 0;
      const isCovered = cur.k === 1 && lidIn > 0.99 && lidOut < 0.01;

      E.panClip(CX, CY, IR, () => {
        /* Cooked ragi base shifting from rich brown -> tangy aerated ferment -> creamy mauve Ambali */
        const baseColor = bButter > 0.01
          ? E.mixHex(E.mixHex('#755248', '#86655B', ferment), '#987D73', blend * 0.88)
          : E.mixHex('#724E43', '#846359', ferment);
        const level = E.lerp(0.76, 0.89, bButter);
        E.panFill(CX, CY, IR, {
          fill: baseColor, level, seed: 345, alpha: 0.98, t,
        });

        /* Soft fermentation aeration micro-bubbles during Step 2 */
        if (ferment > 0.08 && bButter < 0.85) {
          const fc = E.ctx;
          const fVis = (1 - bButter * 0.9) * ferment;
          for (let i = 0; i < 16; i++) {
            const a = E.hash(380 + i * 2.4) * TAU;
            const d = Math.sqrt(E.hash(405 + i)) * IR * 0.64;
            fc.fillStyle = `rgba(235,218,204,${0.32 * fVis})`;
            fc.beginPath();
            fc.arc(CX + Math.cos(a) * d, CY + Math.sin(a) * d, 3.2 + E.hash(430 + i) * 3.5, 0, TAU);
            fc.fill();
          }
        }

        /* Step 3: chilled buttermilk swirls & creamy blending */
        if (bButter > 0.01) {
          drawButtermilkSwirls(CX, CY, IR * 0.84, bButter, blend, swirl2, t);
        }

        /* Step 4: crisp red onion, sliced green chilli, roasted cumin */
        if (bOnion > 0.01) drawDicedOnions(CX, CY, IR * 0.74, bOnion);
        if (bChilli > 0.01) drawChilliRings(CX, CY, IR * 0.72, bChilli);
        if (bCumin > 0.01) drawCuminInBowl(CX, CY, IR * 0.72, bCumin);

        /* Step 5: fresh chopped coriander & glossy center curry leaf */
        if (bCori > 0.01) {
          E.flecks(CX, CY, IR, { n: 26, size: 22, appear: bCori, seed: 920, spread: 0.68, radial: true });
        }
        if (bCurry > 0.01) {
          E.curryLeaves(CX, CY, IR * 0.38, { n: 3, size: 46, appear: bCurry, seed: 690, spread: 0.45 });
        }

        E.sheen(CX, CY, IR * 0.84, { alpha: 0.24 });
      }, { covered: isCovered });

      /* Step 2 lid + fermentation timer card (3D vertical lift & opacity fade) */
      if (cur.k === 1) {
        if (lidIn > 0.02 && lidOut < 0.98) {
          E.lidTop(CX, CY, R * 0.94, {
            lift: (1 - lidIn) + lidOut,
            alpha: lidIn * (1 - lidOut),
          });
        }
        const cardK = E.backOut(E.seg(cur.tk, 1.05, 1.48)) * (1 - E.easeIn(E.seg(cur.tk, 2.38, 2.75)));
        if (cardK > 0.02) {
          E.timerCard(cardK, { x: CX, y: 760, w: 500, h: 175, big: 'FERMENT', small: '8 HOURS · OVERNIGHT' });
        }
      }

      c.restore();
    }
  }

  /* ---------------------------------------------------------- the hands */

  function drawHand(t, cur) {
    const tk = cur.tk;
    switch (cur.k) {
      case 0: {
        /* Beat 1 (0.35..1.98): tip ragi flour katori */
        const envF = handEnv(tk, 0.35, 1.98, 0.26);
        if (envF > 0.01) {
          const tip = E.ease(E.seg(tk, 0.56, 0.84)) * (1 - E.ease(E.seg(tk, 1.46, 1.76)));
          const wx = E.lerp(1190, 845 - tip * 18, envF);
          const wy = E.lerp(465, 462, envF);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.02 * HS;
          const by = wy + Math.sin(ang) * 1.02 * HS;
          E.spiceRain(bx - 32, by, CX + 10, CY, t, tip, { kind: 'ragi', n: 38, spread: 120, speed: 2.3 });
          E.handBowl(wx, wy, ang, HS, { contents: '#7B5449', texture: 'grains', tip, reach: 1.02, seed: 350 });
        }

        /* Beat 2 (1.92..3.45): kettle pours water */
        const envW = handEnv(tk, 1.92, 3.45, 0.26);
        if (envW > 0.01) {
          const tip = E.ease(E.seg(tk, 2.14, 2.42)) * (1 - E.ease(E.seg(tk, 2.94, 3.24)));
          const wx = E.lerp(1220, 862 - tip * 22, envW);
          const wy = E.lerp(470, 468 - tip * 8, envW);
          const ang = Math.atan2(CY - wy, CX - wx);
          const kx = wx + Math.cos(ang) * 1.16 * HS;
          const ky = wy + Math.sin(ang) * 1.16 * HS;
          const spX = kx + Math.cos(ang) * 1.08 * HS;
          const spY = ky + Math.sin(ang) * 1.08 * HS;
          const grow = E.seg(tk, 2.18, 2.46);
          const taper = 1 - E.seg(tk, 2.90, 3.20);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(spX, spY, CX + 14, CY - 4, grow, {
              col: '#CBE5EF', w: 14, t, taper, droop: 6,
            });
          }
          E.handKettle(wx, wy, ang, HS, { reach: 1.16 });
        }

        /* Beat 3 (3.38..4.80): wooden spatula stirs cooking ragi until smooth & glossy */
        const envS = handEnv(tk, 3.38, 4.80, 0.26);
        if (envS > 0.01) {
          const phase = Math.max(0, tk - 3.45) * 4.2;
          const tipX = CX + Math.cos(phase) * 95;
          const tipY = CY + Math.sin(phase) * 78;
          const wx = E.lerp(1220, 955 + Math.cos(phase) * 24, envS);
          const wy = E.lerp(520, 480 + Math.sin(phase) * 38, envS);
          const ang = Math.atan2(tipY - wy, tipX - wx);
          const dist = Math.hypot(tipX - wx, tipY - wy);
          E.handSpatula(wx, wy, ang, HS, { reach: dist / HS, coat: '#724E43' });
        }
        break;
      }
      case 2: {
        /* Beat 1 (0.00..2.05): kettle pours chilled creamy buttermilk into fermented ragi */
        const envB = handEnv(tk, 0.0, 2.05, 0.28);
        if (envB > 0.01) {
          const tip = E.ease(E.seg(tk, 0.24, 0.54)) * (1 - E.ease(E.seg(tk, 1.48, 1.82)));
          const wx = E.lerp(1220, 862 - tip * 22, envB);
          const wy = E.lerp(470, 468 - tip * 8, envB);
          const ang = Math.atan2(CY - wy, CX - wx);
          const kx = wx + Math.cos(ang) * 1.16 * HS;
          const ky = wy + Math.sin(ang) * 1.16 * HS;
          const spX = kx + Math.cos(ang) * 1.08 * HS;
          const spY = ky + Math.sin(ang) * 1.08 * HS;
          const grow = E.seg(tk, 0.28, 0.58);
          const taper = 1 - E.seg(tk, 1.44, 1.76);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(spX, spY, CX + 14, CY - 4, grow, {
              col: '#F7F3EA', w: 15, t, taper, droop: 6,
            });
          }
          E.handKettle(wx, wy, ang, HS, { reach: 1.16 });
        }

        /* Beat 2 (2.00..4.20): steel wire balloon whisk blends creamy cooling Ambali */
        const envW = handEnv(tk, 2.00, 4.20, 0.28);
        if (envW > 0.01) {
          const phase = Math.max(0, tk - 2.10) * 4.8;
          const tipX = CX + Math.cos(phase) * 95;
          const tipY = CY + Math.sin(phase) * 78;
          const wx = E.lerp(1220, 945 + Math.cos(phase) * 24, envW);
          const wy = E.lerp(520, 480 + Math.sin(phase) * 38, envW);
          const ang = Math.atan2(tipY - wy, tipX - wx);
          const dist = Math.hypot(tipX - wx, tipY - wy);
          E.handWhisk(wx, wy, ang, HS, { reach: dist / HS, spin: tk * 8 });
        }
        break;
      }
      case 3: {
        /* Beat 1 (0.00..1.45): katori tips crisp diced red onions */
        const envO = handEnv(tk, 0.0, 1.45, 0.24);
        if (envO > 0.01) {
          const tip = E.ease(E.seg(tk, 0.18, 0.42)) * (1 - E.ease(E.seg(tk, 1.00, 1.26)));
          const wx = E.lerp(1185, 855 - tip * 18, envO);
          const wy = E.lerp(450, 460, envO);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.02 * HS;
          const by = wy + Math.sin(ang) * 1.02 * HS;
          E.spiceRain(bx - 32, by, CX + 10, CY, t, tip, { kind: 'dicedOnion', n: 22, spread: 125, speed: 2.0 });
          E.handBowl(wx, wy, ang, HS, { contents: '#ECC8D8', texture: 'grains', tip, reach: 1.02, seed: 610 });
        }

        /* Beat 2 (1.40..2.90): pinching hand sprinkles green chilli slices */
        const envCh = handEnv(tk, 1.40, 2.90, 0.24);
        if (envCh > 0.01) {
          const open = Math.sin(E.seg(tk, 1.60, 2.60) * Math.PI);
          const sway = Math.sin((tk - 1.40) * 5.8) * 22;
          const wx = E.lerp(1180, 755, envCh);
          const wy = E.lerp(400, 444 + sway, envCh);
          const ang = Math.atan2(CY - wy, CX - wx);
          const px = wx + Math.cos(ang) * 0.90 * HS;
          const py = wy + Math.sin(ang) * 0.90 * HS;
          E.spiceRain(px, py, CX + 6, CY, t, open, { kind: 'chilliRing', n: 12, spread: 115, speed: 1.9 });
          E.handPinch(wx, wy, ang, HS * 0.95, { contents: open > 0.15 ? '#48882B' : null, open });
        }

        /* Beat 3 (2.85..4.40): pinching hand sprinkles roasted cumin seeds & salt */
        const envCu = handEnv(tk, 2.85, 4.40, 0.24);
        if (envCu > 0.01) {
          const open = Math.sin(E.seg(tk, 3.05, 4.08) * Math.PI);
          const sway = Math.sin((tk - 2.85) * 6.0) * 24;
          const wx = E.lerp(1180, 758, envCu);
          const wy = E.lerp(410, 446 + sway, envCu);
          const ang = Math.atan2(CY - wy, CX - wx);
          const px = wx + Math.cos(ang) * 0.90 * HS;
          const py = wy + Math.sin(ang) * 0.90 * HS;
          E.spiceRain(px, py, CX + 8, CY, t, open, { kind: 'cumin', n: 26, spread: 125, speed: 2.0 });
          E.handPinch(wx, wy, ang, HS * 0.95, { contents: open > 0.15 ? '#7A5128' : null, open });
        }
        break;
      }
      case 4: {
        /* Beat 1 (0.00..1.55): pinching hand flutters chopped coriander */
        const envCo = handEnv(tk, 0.0, 1.55, 0.24);
        if (envCo > 0.01) {
          const open = Math.sin(E.seg(tk, 0.20, 1.25) * Math.PI);
          const sway = Math.sin(tk * 6.2) * 24;
          const wx = E.lerp(1180, 758, envCo);
          const wy = E.lerp(390, 436 + sway, envCo);
          const ang = Math.atan2(CY - wy, CX - wx);
          const px = wx + Math.cos(ang) * 0.90 * HS;
          const py = wy + Math.sin(ang) * 0.90 * HS;
          E.spiceRain(px, py, CX, CY, t, open, { kind: 'coriander', n: 18, spread: 125 });
          E.handPinch(wx, wy, ang, HS * 0.95, { contents: open > 0.15 ? '#4E8D2E' : null, open });
        }

        /* Beat 2 (1.50..3.00): pinching hand places glossy fresh curry leaves */
        const envCl = handEnv(tk, 1.50, 3.00, 0.24);
        if (envCl > 0.01) {
          const open = Math.sin(E.seg(tk, 1.70, 2.70) * Math.PI);
          const sway = Math.sin((tk - 1.50) * 5.0) * 16;
          const wx = E.lerp(1180, 748, envCl);
          const wy = E.lerp(415, 452 + sway, envCl);
          const ang = Math.atan2(CY - wy, CX - wx);
          const px = wx + Math.cos(ang) * 0.90 * HS;
          const py = wy + Math.sin(ang) * 0.90 * HS;
          E.spiceRain(px, py, CX, CY, t, open, { kind: 'curryLeaf', n: 6, spread: 58, speed: 1.7, arc: 22 });
          E.handPinch(wx, wy, ang, HS * 0.95, { contents: open > 0.15 ? '#387624' : null, open });
        }
        break;
      }
    }
  }

  /* ---------------------------------------------- shared hero dish & serve */

  /** Fresh whole green chilli + curry leaf sprig separated cleanly beside plate. */
  function drawTableGarnish(cx, cy, appear) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    c.save();
    c.translate(cx, cy);
    c.scale(appear, appear);
    E.ingredient('chilli', -24, 24, 92, { rot: -0.45 });
    E.ingredient('leaf', 26, -18, 84);
    c.restore();
  }

  /**
   * drawPlatedAmbali — the finished Ragi Ambali visual shared symmetrically
   * by both the Intro hero preview and the final Serve shot!
   */
  function drawPlatedAmbali(t, o) {
    const c = E.ctx;
    const arrive = o.arrive == null ? 1 : o.arrive;
    const leave = o.leave == null ? 0 : o.leave;
    if (arrive <= 0.005 || leave >= 0.995) return;

    const px = CX - 22 + (1 - arrive) * 1160 - leave * 1160;
    const py = CY + 12;
    const push = o.push || 1;
    const scaleIn = o.scale || 1;

    c.save();
    c.translate(CX, CY + 6);
    c.scale(push * scaleIn, push * scaleIn);
    c.translate(-CX, -(CY + 6));

    const acc = o.accent == null ? 1 : o.accent;
    if (acc > 0.01) {
      if (E.K3D && E.K3D.active) {
        E.K3D.onTableGarnish(885 + (1 - acc) * 280 - leave * 1160, 272, acc, { kind: 'herbs' });
      } else {
        drawTableGarnish(885 + (1 - acc) * 280 - leave * 1160, 272, acc);
      }
    }

    E.plateTop(px, py, PR, { seed: 480 });

    const img = E.IMG && E.IMG.ambali_dish;
    const rad = PR * 0.70;

    E.platedPhoto(px, py, rad, img, {
      imgScale: 1.43,
      dome: 1.15,
      yOffset: -0.005,
      doubleShadow: true,
      tightVignette: true,
      sweep: o.sweep || 0,
      arcStart: -2.55,
      arcEnd: -0.95,
      catchlight: 'rgba(255,232,208,0.38)',
      fallback: () => {
        E.clayBowl(px, py, rad, { seed: 485 });
        E.panClip(px, py, rad * 0.86, () => {
          E.panFill(px, py, rad * 0.86, { fill: '#987D73', level: 0.92, t });
          drawButtermilkSwirls(px, py, rad * 0.76, 1, 0.7, 1.2, t);
          drawDicedOnions(px, py, rad * 0.66, 1);
        });
      },
    });

    const sp = o.spoon == null ? 1 : o.spoon;
    if (sp > 0.01) {
      const spX = px + PR * 0.80 + (1 - sp) * 90;
      const spY = py + PR * 0.44;
      E.tableSpoon(spX, spY, 1.24, 98 * sp, { metal: 'wood' });
    }

    c.restore();
  }

  /* ----------------------------------------------------- the shot */

  function draw(t) {
    E.woodTop();

    const inCooking = t >= INTRO;
    const tt = Math.max(0, t - INTRO);
    const cur = stepAt(tt);
    const serving = inCooking && cur.k === 5;

    const introLeave = !inCooking ? E.easeIn(E.seg(t, INTRO - 0.48, INTRO)) : 1;
    const stoveEnter = inCooking && cur.k === 0 ? E.easeOut(E.seg(tt, 0.0, 0.42)) : 1;
    const panLeave = serving ? E.easeIn(E.seg(cur.tk, 0, 0.62)) : 0;

    const camZoom = !inCooking
      ? 1.0 + 0.025 * E.ease(E.seg(t, 0.0, INTRO - 0.5))
      : serving
        ? 1.0
        : 1.0 + 0.016 * Math.sin(tt * 0.45);

    E.camBegin(E.W / 2, E.H / 2, camZoom, 0);
    E.tableAccents({ slide: Math.max(panLeave, 1 - stoveEnter) });

    if (!inCooking) {
      const enter = E.easeOut(E.seg(t, 0.0, 0.42));
      drawPlatedAmbali(t, {
        arrive: 1,
        leave: introLeave,
        scale: 0.94 + 0.06 * enter,
        push: 1 + 0.028 * E.ease(E.seg(t, 0.3, INTRO - 0.4)),
        accent: enter,
        spoon: enter,
        sweep: E.seg(t, 0.65, 1.65),
      });
      E.camEnd();

      const introBarA = E.easeOut(E.seg(t, 0.15, 0.45)) * (1 - E.easeIn(E.seg(t, INTRO - 0.45, INTRO)));
      E.cookingHeader({
        title: 'RAGI AMBALI',
        titleAlpha: E.seg(t, 0.0, 0.35),
      });
      E.stepBar({
        y: BAR_Y,
        label: 'PROBIOTIC DRINK',
        amount: 'Cooling · 10 mins recipe',
        alpha: introBarA,
        progress: 0,
      });
      return;
    }

    if (serving) {
      drawCookingPhase(t, tt, cur);
      const arrive = E.easeOut(E.seg(cur.tk, 0.42, 1.25));
      drawPlatedAmbali(t, {
        arrive,
        leave: 0,
        push: 1 + 0.042 * E.ease(E.seg(cur.tk, 1.25, 4.2)),
        accent: E.backOut(E.seg(cur.tk, 0.78, 1.55)),
        spoon: E.backOut(E.seg(cur.tk, 1.15, 1.85)),
        sweep: E.seg(cur.tk, 1.55, 2.75),
      });
    } else {
      drawCookingPhase(t, tt, cur);
      drawHand(t, cur);
    }

    E.camEnd();

    /* ---- Screen-space editorial UI ---- */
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
      E.cookingHeader({ title: 'AMBALI READY', titleAlpha: readyIn, celebrate: true });
    } else if (titleOut > 0.01) {
      E.cookingHeader({ title: 'RAGI AMBALI', titleAlpha: titleOut });
    } else {
      E.cookingHeader({ title: null });
    }
  }

  E.scene = {
    name: 'cook004',
    size: { w: 1080, h: 1080 },
    duration: INTRO + TOTAL_COOK,
    shots: [
      { t0: 0.0, t1: INTRO + TOTAL_COOK, draw },
    ],
    carousel: {
      title: 'RAGI AMBALI',
      subtitle: 'Traditional Cooling Probiotic Finger Millet Drink',
      badge: 'PROBIOTIC RECIPE',
      meta: ['10 mins active', '8 hrs ferment', 'Serves 2'],
      coverTime: 1.15,
      finalTime: 25.4,
      ingredients: [
        { name: 'Ragi (Finger Millet) Flour', qty: '1/2 cup' },
        { name: 'Water', qty: '2 cups' },
        { name: 'Chilled Buttermilk', qty: '1.5 cups' },
        { name: 'Red Onion (finely diced)', qty: '2 tbsp' },
        { name: 'Green Chilli (sliced)', qty: '1 tsp' },
        { name: 'Roasted Cumin Seeds', qty: '1/2 tsp' },
        { name: 'Fresh Coriander & Curry Leaf', qty: 'handful' },
        { name: 'Rock Salt', qty: 'to taste' },
      ],
      steps: [
        {
          t: 4.90,
          title: 'Cook Ragi Slurry',
          desc: 'Combine 1/2 cup ragi flour with 2 cups water and a pinch of salt; stir on medium heat until smooth and glossy.',
        },
        {
          t: 9.20,
          title: 'Ferment Overnight',
          desc: 'Transfer the cooled ragi porridge into an earthen clay pot, cover with a lid, and ferment overnight for 8 hours.',
        },
        {
          t: 13.34,
          title: 'Whisk with Buttermilk',
          desc: 'Pour 1.5 cups chilled buttermilk into the fermented ragi and whisk until creamy, airy, and completely lump-free.',
        },
        {
          t: 18.60,
          title: 'Season with Aromatics',
          desc: 'Add finely diced red onion, sliced green chilli, roasted jeera (cumin), and salt to taste.',
        },
        {
          t: 21.50,
          title: 'Garnish & Serve Chilled',
          desc: 'Finish with fresh chopped coriander and fragrant curry leaves. Serve cool as a revitalising summer drink!',
        },
      ],
      benefits: [
        'Gut-friendly natural probiotic from overnight fermentation',
        'Deeply cooling and hydrating for warm summer days',
        'Rich in calcium, iron & steady slow-release energy',
      ],
      cta: 'Save & share this recipe · Follow @paramkisan',
      hashtags: [
        '#RagiAmbali', '#FingerMillet', '#ProbioticDrink', '#SouthIndianRecipes',
        '#TraditionalIndianFood', '#SummerCooler', '#GutHealth', '#ParamKisan',
      ],
    },
  };
})();

/* =============================================================================
   scenes/cook001.js — "Kanda Poha in five steps, served" (studio edition)
   -----------------------------------------------------------------------------
   A 20.6-second, square (1080 x 1080) top-down recipe, silent.

      0.0 - 2.6   intro  · ingredient card over the warm cooking set
      2.6 - 5.4   1 · heat ghee        (hand slides in, tips bowl, molten pool)
      5.4 - 8.2   2 · temper           (mustard, peanuts & curry leaf sizzle + stir)
      8.2 - 11.0  3 · onion            (slices tumble in, sauté to translucent gold)
     11.0 - 13.8  4 · poha + turmeric  (flakes & spice cascade, fold to golden bed)
     13.8 - 16.6  5 · finish           (double lemon squeeze + coriander flutter)
     16.6 - 20.6  6 · serve            (pan exits, plated steaming poha glides in)

   Pure function of time. Kit: engine/kitchen.js.
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;

  const CX = 540, CY = 508, R = 298;   // kadhai center & outer radius
  const IR = R * 0.868;                // cooking floor radius
  const PR = 318;                      // serving plate radius
  const INTRO = 2.6;
  const STEP = 2.8;
  const SERVE_T = 5 * STEP;            // 14.0 s after intro
  const BAR_Y = 928;
  const HS = 104;                      // hand scale

  const STEPS = [
    { label: 'Heat ghee', amount: '2 tbsp' },
    { label: 'Temper', amount: 'mustard, peanuts' },
    { label: 'Sauté onion', amount: '1 medium' },
    { label: 'Poha + turmeric', amount: '2 cups' },
    { label: 'Finish', amount: 'lemon + coriander' },
    { label: 'Serve', amount: 'hot, with lemon' },
  ];

  const LIST = [
    ['poha', 'POHA', '2 cups'],
    ['ghee', 'GHEE', '2 tbsp'],
    ['mustard', 'MUSTARD', '1 tsp'],
    ['peanut', 'PEANUTS', '2 tbsp'],
    ['leaf', 'CURRY LEAF', '1 sprig'],
    ['onion', 'ONION', '1 medium'],
    ['turmeric', 'TURMERIC', '½ tsp'],
    ['lemon', 'LEMON', '1'],
    ['coriander', 'CORIANDER', 'handful'],
  ];

  function stepAt(tt) {
    if (tt >= SERVE_T) return { k: 5, tk: tt - SERVE_T };
    const k = Math.floor(tt / STEP);
    return { k, tk: tt - k * STEP };
  }

  function built(j, cur, t0, t1) {
    if (j < cur.k) return 1;
    if (j > cur.k) return 0;
    return E.easeOut(E.seg(cur.tk, t0, t1));
  }

  /** Smooth enter/exit envelope for a hand during [a, b]. */
  function handEnv(tk, a, b, ramp) {
    const r = ramp || 0.32;
    const enter = E.easeOut(E.seg(tk, a, a + r));
    const exit = 1 - E.easeIn(E.seg(tk, b - r, b));
    return E.clamp(enter * exit, 0, 1);
  }

  /** Cumulative gentle swirl angle driven by active stirring beats. */
  function swirlAt(tt) {
    const s1 = E.ease(E.seg(tt, 1 * STEP + 0.85, 2 * STEP - 0.15)) * 0.65;
    const s2 = E.ease(E.seg(tt, 2 * STEP + 0.85, 3 * STEP - 0.15)) * 1.15;
    const s3 = E.ease(E.seg(tt, 3 * STEP + 0.95, 4 * STEP - 0.15)) * 1.35;
    return s1 + s2 + s3;
  }

  /* ----------------------------------------------------------- the pan */

  function drawPan(t, tt, cur, dx) {
    const c = E.ctx;
    const b0 = built(0, cur, 0.38, 1.85);   // ghee pool
    const b1 = built(1, cur, 0.25, 1.15);   // mustard, peanuts, curry leaves
    const b2 = built(2, cur, 0.25, 1.10);   // onions
    const b3 = built(3, cur, 0.22, 1.30);   // poha + turmeric
    const b4 = built(4, cur, 1.45, 2.35);   // coriander garnish

    /* Physical cooking transformations across time */
    const swirl = swirlAt(tt);
    const peanutToast = E.seg(tt, 1 * STEP + 0.7, 3 * STEP + 0.8);
    const onionCook = E.seg(tt, 2 * STEP + 0.9, 3 * STEP + 1.2);
    const turmericBlend = E.ease(E.seg(tt, 3 * STEP + 0.95, 4 * STEP - 0.15));
    const lemonGloss = built(4, cur, 0.45, 1.30);
    const flame = cur.k < 5 ? (cur.k === 4 ? 0.35 : 0.92) : 0;

    c.save();
    c.translate(dx, 0);

    /* Grounding stove burner beneath kadhai */
    E.burnerTop(CX, CY, R, { t, flame });
    E.kadhai(CX, CY, R, { seed: 400 });

    E.panClip(CX, CY, IR, () => {
      /* Step 1: molten golden ghee puddle (spreads out & absorbs as poha cooks) */
      if (b0 > 0.01) {
        const gheeFade = 1 - b3 * 0.68;
        const poolRad = E.lerp(0.46, 0.78, E.seg(tt, 1 * STEP, 2.5 * STEP)) * b0;
        E.panFill(CX, CY, IR, {
          fill: P.ghee, level: poolRad, seed: 300, alpha: 0.90 * gheeFade, t,
        });
      }

      /* Hot oil sizzle during temper & sauté */
      if (cur.k === 1 || cur.k === 2) {
        const sizInt = cur.k === 1 ? E.seg(cur.tk, 0.25, 0.75) : 0.72;
        E.sizzle(CX, CY, IR * 0.74, t, { n: 20, intensity: sizInt, seed: 865 });
      }

      /* Step 4 base: lush fluffy poha bed transitioning ivory -> golden yellow! */
      if (b3 > 0.01) {
        E.pohaBed(CX, CY, IR, {
          appear: b3, turmeric: turmericBlend, swirl, seed: 810,
        });
        E.flakes(CX, CY, IR, {
          n: 360, size: 22, appear: b3, seed: 820, spread: 0.88,
          turmeric: turmericBlend, swirl, radial: true,
        });
        /* Visible golden turmeric bloom before it fully folds in */
        const rawTurmeric = b3 * (1 - turmericBlend * 0.65);
        if (rawTurmeric > 0.03) {
          E.powder(CX, CY, IR * 0.72, {
            n: 210, size: 2.8, fill: P.turmeric, appear: rawTurmeric,
            seed: 860, spread: 0.75, alpha: 0.88 * rawTurmeric, swirl, radial: true,
          });
        }
      }

      /* Step 2: mustard seeds, toasted peanuts & glossy curry leaves (nestled on top) */
      if (b1 > 0.01) {
        E.grains(CX, CY, IR, {
          n: 150, size: 4.0, fill: '#422914', appear: b1, seed: 620,
          spread: 0.80, gloss: true, swirl, radial: true,
        });
        E.peanuts(CX, CY, IR, {
          n: 22, size: 25, appear: b1, seed: 635,
          spread: 0.76, toast: peanutToast, swirl, radial: true,
        });
        E.curryLeaves(CX, CY, IR, {
          n: 18, size: 40, appear: b1, seed: 640,
          spread: 0.76, crisp: peanutToast * 0.8, swirl, radial: true,
        });
      }

      /* Step 3: onion crescents softening & turning translucent golden */
      if (b2 > 0.01) {
        E.chunks(CX, CY, IR, {
          n: 44, size: 38, fill: P.onion, appear: b2, seed: 720,
          spread: 0.74, cook: onionCook, swirl, radial: true,
        });
      }

      /* Step 5: fresh chopped coriander + bright citrus sheen */
      if (b4 > 0.01) {
        E.flecks(CX, CY, IR, {
          n: 46, size: 24, appear: b4, seed: 900, spread: 0.74, radial: true,
        });
      }
      if (lemonGloss > 0.01) {
        E.sheen(CX, CY, IR * 0.86, { alpha: 0.28 * lemonGloss });
      }

      /* Hopping mustard seeds during hot tempering */
      if (cur.k === 1 || (cur.k === 2 && cur.tk < 1.2)) {
        E.splutter(CX, CY, IR * 0.72, t, { n: 8, size: 3.6, seed: 870 });
      }
    });

    /* Soft curling steam rising off the hot pan from Step 3 onward */
    if (cur.k >= 2) {
      const steamA = cur.k === 2 ? 0.16 : cur.k === 3 ? 0.24 : 0.28;
      E.steamTop(CX, CY, IR * 0.82, t, { n: 9, alpha: steamA, speed: 0.34 });
    }

    c.restore();
  }

  /* ----------------------------------------------------- the hands */

  /** Helper: animated circular/figure-8 stirring motion with wooden spatula. */
  function drawStirHand(tk, t0, t1, coat) {
    const env = handEnv(tk, t0, t1, 0.30);
    if (env <= 0.01) return;
    const phase = Math.max(0, tk - t0) * 3.8;
    /* Orbital tip path deep inside the pan */
    const tipX = CX + Math.cos(phase) * 112;
    const tipY = CY + Math.sin(phase) * 92;
    /* Wrist tracks smoothly from right edge of frame */
    const wxBase = 965 + Math.cos(phase) * 28;
    const wyBase = 480 + Math.sin(phase) * 44;
    const wx = E.lerp(1220, wxBase, env);
    const wy = E.lerp(520, wyBase, env);
    const ang = Math.atan2(tipY - wy, tipX - wx);
    const dist = Math.hypot(tipX - wx, tipY - wy);
    E.handSpatula(wx, wy, ang, HS, { reach: dist / HS, coat });
  }

  function drawHand(t, cur) {
    const tk = cur.tk;
    switch (cur.k) {
      case 0: {
        /* Hand slides in cupping ghee katori, tips to pour, tilts back, exits */
        const env = handEnv(tk, 0.0, 2.55, 0.36);
        if (env <= 0.01) break;
        const tip = E.ease(E.seg(tk, 0.30, 0.62)) * (1 - E.ease(E.seg(tk, 1.75, 2.15)));
        const wx = E.lerp(1210, 945 - tip * 34, env);
        const wy = E.lerp(520, 455 - tip * 12, env);
        const ang = Math.atan2(CY - wy, CX - wx);
        const bx = wx + Math.cos(ang) * 1.05 * HS;
        const by = wy + Math.sin(ang) * 1.05 * HS;
        const streamGrow = E.seg(tk, 0.36, 0.72);
        const streamTaper = 1 - E.seg(tk, 1.68, 2.02);
        if (streamGrow > 0.01 && streamTaper > 0.01) {
          E.pourStream(bx - 42, by + 4, CX + 30, CY - 10, streamGrow, {
            col: P.ghee, w: 14, t, taper: streamTaper,
          });
        }
        E.handBowl(wx, wy, ang, HS, { contents: P.ghee, tip });
        break;
      }
      case 1: {
        /* Beat A (0..1.05): tip mustard + peanuts into hot ghee */
        const envA = handEnv(tk, 0.0, 1.05, 0.24);
        if (envA > 0.01) {
          const tip = E.seg(tk, 0.18, 0.40) * (1 - E.seg(tk, 0.75, 0.95));
          const wx = E.lerp(1200, 930, envA);
          const wy = E.lerp(420, 440, envA);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.05 * HS;
          const by = wy + Math.sin(ang) * 1.05 * HS;
          E.spiceRain(bx - 36, by, CX + 20, CY, t, tip, { kind: 'mustard', n: 26, spread: 130 });
          E.handBowl(wx, wy, ang, HS, { contents: '#52341A', texture: 'grains', tip });
        }
        /* Beat B (0.95..2.75): wooden spatula stirs the spluttering temper */
        drawStirHand(tk, 0.95, 2.75, '#E9C25C');
        break;
      }
      case 2: {
        /* Beat A (0..1.0): bowl tips sliced onions into the pan */
        const envA = handEnv(tk, 0.0, 1.0, 0.24);
        if (envA > 0.01) {
          const tip = E.seg(tk, 0.18, 0.38) * (1 - E.seg(tk, 0.72, 0.92));
          const wx = E.lerp(1200, 935, envA);
          const wy = E.lerp(430, 450, envA);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.05 * HS;
          const by = wy + Math.sin(ang) * 1.05 * HS;
          E.spiceRain(bx - 36, by, CX + 30, CY, t, tip, { kind: 'onion', n: 18, spread: 140 });
          E.handBowl(wx, wy, ang, HS, { contents: '#F2E4DC', texture: 'grains', tip });
        }
        /* Beat B (0.90..2.75): wooden spatula sautés onions to golden translucence */
        drawStirHand(tk, 0.90, 2.75, '#E2B454');
        break;
      }
      case 3: {
        /* Beat A (0..1.10): poha flakes & turmeric shower into the pan */
        const envA = handEnv(tk, 0.0, 1.10, 0.24);
        if (envA > 0.01) {
          const tip = E.seg(tk, 0.18, 0.42) * (1 - E.seg(tk, 0.80, 1.02));
          const wx = E.lerp(1200, 930, envA);
          const wy = E.lerp(430, 445, envA);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.05 * HS;
          const by = wy + Math.sin(ang) * 1.05 * HS;
          E.spiceRain(bx - 36, by, CX + 30, CY, t, tip, { kind: 'poha', n: 22, spread: 150 });
          E.spiceRain(bx - 28, by + 10, CX + 10, CY + 10, t, tip, { kind: 'turmeric', n: 26, spread: 130 });
          E.handBowl(wx, wy, ang, HS, { contents: '#EFE3C6', texture: 'grains', tip });
        }
        /* Beat B (1.0..2.75): golden turmeric-coated spatula folds the poha! */
        drawStirHand(tk, 1.0, 2.75, P.turmeric);
        break;
      }
      case 4: {
        /* Beat A (0..1.45): hand squeezes lemon twice with bright citrus spritz */
        const envL = handEnv(tk, 0.0, 1.48, 0.28);
        if (envL > 0.01) {
          const sq1 = Math.sin(E.seg(tk, 0.32, 0.78) * Math.PI);
          const sq2 = Math.sin(E.seg(tk, 0.80, 1.24) * Math.PI);
          const sq = Math.max(sq1, sq2);
          const wx = E.lerp(1200, 745, envL);
          const wy = E.lerp(460, 455 + sq * 8, envL);
          const ang = Math.atan2(CY - wy, CX - wx);
          const lx = wx + Math.cos(ang) * 1.05 * HS;
          const ly = wy + Math.sin(ang) * 1.05 * HS;
          if (sq > 0.08) {
            E.lemonSpritz(lx - 18, ly + 10, CX - 10, CY + 10, t, sq, { n: 18 });
          }
          E.handLemon(wx, wy, ang, HS * 0.96, { squeeze: sq });
        }
        /* Beat B (1.35..2.70): pinching hand flutters fresh coriander over poha */
        const envC = handEnv(tk, 1.35, 2.70, 0.28);
        if (envC > 0.01) {
          const open = Math.sin(E.seg(tk, 1.55, 2.35) * Math.PI);
          const sway = Math.sin((tk - 1.35) * 6.5) * 32;
          const wx = E.lerp(1200, 760 + sway * 0.5, envC);
          const wy = E.lerp(360, 410 + sway, envC);
          const ang = Math.atan2(CY - wy, CX - wx);
          const px = wx + Math.cos(ang) * 0.92 * HS;
          const py = wy + Math.sin(ang) * 0.92 * HS;
          E.spiceRain(px, py, CX, CY, t, open, { kind: 'coriander', n: 18, spread: 140 });
          E.handPinch(wx, wy, ang, HS * 0.95, { contents: open > 0.2 ? '#4E8D2E' : null, open });
        }
        break;
      }
    }
  }

  /* --------------------------------------------------------- the serve */

  function drawServe(t, cur) {
    const c = E.ctx;
    const arrive = E.easeOut(E.seg(cur.tk, 0.42, 1.25));
    if (arrive <= 0.005) return;

    const px = CX + (1 - arrive) * 1140;
    const py = CY + 6;
    const push = 1 + 0.045 * E.ease(E.seg(cur.tk, 1.25, 4.0));

    c.save();
    c.translate(px, py);
    c.scale(push, push);
    c.translate(-px, -py);

    E.plateTop(px, py, PR, { seed: 460 });

    const img = E.IMG && E.IMG.poha_dish;
    const rad = PR * 0.742;

    if (!img) {
      E.pohaBed(px, py, rad, { appear: 1, turmeric: 1, seed: 1120 });
      E.flakes(px, py, rad, { n: 220, size: 24, appear: 1, turmeric: 1, seed: 1130 });
    } else {
      E.softShadow(px + 5, py + 12, rad * 1.05, rad * 1.00, 0.36);

      c.save();
      c.beginPath();
      c.arc(px, py, rad, 0, E.TAU);
      c.clip();
      c.drawImage(img, px - rad, py - rad, rad * 2, rad * 2);

      /* Seamless rim seating into the ceramic well */
      const vg = c.createRadialGradient(
        px - rad * 0.22, py - rad * 0.26, rad * 0.36,
        px, py, rad);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(0.76, 'rgba(62,32,8,0.08)');
      vg.addColorStop(1, 'rgba(38,18,4,0.48)');
      c.fillStyle = vg;
      c.fillRect(px - rad, py - rad, rad * 2, rad * 2);

      /* Warm studio light sweep across the plated poha */
      const k = E.seg(cur.tk, 1.55, 2.65);
      if (k > 0 && k < 1) {
        const sx = px - rad * 1.6 + k * rad * 3.2;
        const sg = c.createLinearGradient(sx - rad * 0.5, py - rad, sx + rad * 0.5, py + rad);
        sg.addColorStop(0, 'rgba(255,250,235,0)');
        sg.addColorStop(0.5, 'rgba(255,250,235,0.20)');
        sg.addColorStop(1, 'rgba(255,250,235,0)');
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = sg;
        c.fillRect(px - rad, py - rad, rad * 2, rad * 2);
        c.globalCompositeOperation = 'source-over';
      }
      c.restore();

      /* Soft porcelain catchlight where dish meets well */
      c.save();
      c.beginPath();
      c.arc(px, py, rad * 0.995, 0, E.TAU);
      c.lineWidth = 2.6;
      c.strokeStyle = 'rgba(255,248,228,0.34)';
      c.stroke();
      c.restore();
    }

    /* Fresh drawn lemon wedges resting naturally on the ceramic rim */
    const lem = E.backOut(E.seg(cur.tk, 1.25, 1.85));
    if (lem > 0.01) {
      for (const a of [-0.95, 2.20]) {
        E.lemonWedge(
          px + Math.cos(a) * PR * 0.79,
          py + Math.sin(a) * PR * 0.79,
          44 * lem, a
        );
      }
    }

    /* Gentle curling hot steam off the served poha! */
    E.steamTop(px, py - 10, rad * 0.75, t, { n: 8, alpha: 0.24 * arrive, speed: 0.30, seed: 1210 });

    c.restore();
  }

  /* ----------------------------------------------------- the shot */

  function draw(t) {
    E.woodTop();

    /* Subtle breathing studio camera across cooking steps */
    const inCooking = t >= INTRO;
    const tt = Math.max(0, t - INTRO);
    const cur = stepAt(tt);
    const serving = inCooking && cur.k === 5;
    const panLeave = serving ? E.easeIn(E.seg(cur.tk, 0, 0.62)) : 0;

    const camZoom = !inCooking
      ? 1.0
      : serving
        ? 1.0
        : 1.0 + 0.018 * Math.sin(tt * 0.45) + (cur.k === 1 ? 0.014 * Math.sin(cur.tk * 1.1) : 0);

    E.camBegin(E.W / 2, E.H / 2, camZoom, 0);

    /* Woven linen napkin peeking from bottom-left corner */
    E.tableAccents({ slide: panLeave });

    if (!inCooking) {
      /* Warm pan visible behind the translucent ingredient card */
      E.burnerTop(CX, CY, R, { t, flame: 0.25 });
      E.kadhai(CX, CY, R, { seed: 400 });
      E.camEnd();

      E.cookingHeader({
        title: 'KANDA POHA',
        titleAlpha: E.seg(t, 0.0, 0.35),
      });
      E.ingredientCard(t, {
        duration: INTRO,
        badge: 'PARAM KISAN KITCHEN',
        heading: 'INGREDIENTS',
        sub: 'Serves 2 · 10 mins · 5 easy steps',
        list: LIST,
        cols: 3,
      });
      return;
    }

    if (serving) {
      if (panLeave < 1) drawPan(t, tt, cur, -panLeave * 1160);
      drawServe(t, cur);
    } else {
      drawPan(t, tt, cur, 0);
      drawHand(t, cur);
    }

    E.camEnd();

    /* ---- Screen-space editorial UI ---- */
    const bar = STEPS[cur.k];
    const barA = E.easeOut(E.seg(cur.tk, 0, 0.25));
    const overallProg = serving
      ? (5 + E.seg(cur.tk, 0, 2.0)) / STEPS.length
      : (cur.k + E.clamp(cur.tk / STEP, 0, 1)) / STEPS.length;

    E.stepBar({
      y: BAR_Y, label: bar.label, amount: bar.amount,
      n: cur.k + 1, total: STEPS.length, alpha: barA, progress: overallProg,
    });

    const titleOut = 1 - E.seg(tt, 1.5, 2.2);
    const readyIn = serving ? E.seg(cur.tk, 1.65, 2.25) : 0;
    if (readyIn > 0.01) {
      E.cookingHeader({ title: 'POHA READY', titleAlpha: readyIn, celebrate: true });
    } else if (titleOut > 0.01) {
      E.cookingHeader({ title: 'KANDA POHA', titleAlpha: titleOut });
    } else {
      E.cookingHeader({ title: null });
    }
  }

  E.scene = {
    name: 'cook001',
    size: { w: 1080, h: 1080 },
    duration: INTRO + SERVE_T + 4.0,
    shots: [
      { t0: 0.0, t1: INTRO + SERVE_T + 4.0, draw },
    ],
  };
})();

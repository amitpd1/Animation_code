/* =============================================================================
   scenes/cook003.js — "Panchamrit in five steps, served" (studio edition)
   -----------------------------------------------------------------------------
   A 26.0-second, square (1080 x 1080) top-down no-cook recipe, silent.

      0.0 -  2.4   intro        · PANCHAMRIT title + finished plated dish preview
      2.4 -  7.6   1 · dairy    (1/2 cup fresh curd -> 1 cup chilled milk)
      7.6 - 13.0   2 · nectars  (1 tbsp pure ghee -> 1 tbsp raw honey -> 2 tbsp mishri)
     13.0 - 16.0   3 · whisk    (steel wire whisk blends creamy nectar)
     16.0 - 21.8   4 · garnish  (cardamom -> saffron -> almonds & pista -> tulsi)
     21.8 - 26.0   5 · serve    (mixing bowl exits, same plated dish returns + spoon)

   Pure function of time. Kit: engine/kitchen.js.
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;
  const TAU = E.TAU;

  const CX = 540, CY = 508, R = 298;   // brass mixing bowl center & outer radius
  const IR = R * 0.868;                // inner kalai mixing floor radius
  const PR = 304;                      // serving plate radius
  const INTRO = 2.4;
  const STEP_DURS = [5.2, 5.4, 3.0, 5.8, 4.2];
  const STEP_STARTS = [];
  {
    let acc = 0;
    for (const d of STEP_DURS) {
      STEP_STARTS.push(acc);
      acc += d;
    }
  }
  const TOTAL_COOK = STEP_DURS.reduce((a, b) => a + b, 0);
  const BAR_Y = 928;
  const HS = 104;

  function stepAt(tt) {
    for (let k = STEP_STARTS.length - 1; k >= 0; k--) {
      if (tt >= STEP_STARTS[k]) return { k, tk: tt - STEP_STARTS[k], dur: STEP_DURS[k] };
    }
    return { k: 0, tk: 0, dur: STEP_DURS[0] };
  }

  function built(j, cur, t0, t1) {
    if (j < cur.k) return 1;
    if (j > cur.k) return 0;
    return E.easeOut(E.seg(cur.tk, t0, t1));
  }

  function handEnv(tk, a, b, ramp) {
    const r = ramp || 0.28;
    const enter = E.easeOut(E.seg(tk, a, a + r));
    const exit = 1 - E.easeIn(E.seg(tk, b - r, b));
    return E.clamp(enter * exit, 0, 1);
  }

  function stepBarInfo(cur) {
    const tk = cur.tk;
    if (cur.k === 0) {
      return tk < 2.55
        ? { label: 'FRESH CURD', amount: '1/2 cup' }
        : { label: 'CHILLED MILK', amount: '1 cup' };
    }
    if (cur.k === 1) {
      if (tk < 1.82) return { label: 'PURE GHEE', amount: '1 tbsp' };
      if (tk < 3.68) return { label: 'RAW HONEY', amount: '1 tbsp' };
      return { label: 'MISHRI', amount: '2 tbsp crystals' };
    }
    if (cur.k === 2) {
      return { label: 'WHISK SMOOTH', amount: 'until velvety' };
    }
    if (cur.k === 3) {
      if (tk < 1.42) return { label: 'GARNISH', amount: '1/4 tsp cardamom powder' };
      if (tk < 2.82) return { label: 'GARNISH', amount: 'pinch of saffron' };
      if (tk < 4.28) return { label: 'GARNISH', amount: 'almonds, pista & raisins' };
      return { label: 'GARNISH', amount: '5 fresh tulsi leaves' };
    }
    return { label: 'SERVE', amount: 'sacred offering, chilled' };
  }

  /* --------------------------------------------------- custom pan visuals */

  /** Thick velvety dahi (curd) mound that softens smoothly into the milk when whisked. */
  function drawCurdMound(x, y, r, appear, blend) {
    if (appear <= 0.01) return;
    const vis = 1 - blend * 0.88;
    if (vis <= 0.02) return;
    const c = E.ctx;
    const rr = r * (0.44 + 0.14 * blend) * E.easeOut(appear);

    c.save();
    c.globalAlpha = E.clamp(appear * 1.15, 0, 1) * vis;
    E.softShadow(x + 4, y + 8, rr * 1.04, rr * 0.96, 0.20 * vis);

    const pts = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      const rad = rr * (0.86 + E.hash(210 + i * 2.1) * 0.24);
      pts.push([x + Math.cos(a) * rad, y + Math.sin(a) * rad]);
    }
    const cg = c.createRadialGradient(x - rr * 0.28, y - rr * 0.28, rr * 0.06, x, y, rr * 1.08);
    cg.addColorStop(0, '#FFFFFF');
    cg.addColorStop(0.58, '#F7F3E9');
    cg.addColorStop(1, '#DFD7C4');
    E._trace(c, pts, true, true);
    c.fillStyle = cg;
    c.fill();

    /* Sculpted creamy folds on curd before whisking */
    if (blend < 0.7) {
      c.save();
      E._trace(c, pts, true, true);
      c.clip();
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + 0.3;
        const rad = rr * (0.28 + (i % 3) * 0.14);
        c.strokeStyle = 'rgba(204,194,172,0.34)';
        c.lineWidth = 5;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(x + 4, y + 4, rad, a, a + 1.05);
        c.stroke();
        c.strokeStyle = 'rgba(255,255,255,0.72)';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(x, y, rad, a, a + 1.05);
        c.stroke();
      }
      c.restore();
    }
    c.restore();
  }

  /** Rich translucent amber honey ribbon & glossy amber droplets on milk. */
  function drawHoneyDrizzle(x, y, r, appear, blend, swirl) {
    if (appear <= 0.01) return;
    const vis = 1 - blend * 0.85;
    if (vis <= 0.02) return;
    const c = E.ctx;

    c.save();
    c.globalAlpha = vis;
    const pts = [
      [-0.48, -0.14], [-0.22, -0.34], [0.10, -0.18],
      [-0.08, 0.14], [0.22, 0.30], [0.46, 0.08],
    ];
    const rot = swirl * 0.55;
    const mapped = pts.map(([px, py]) => {
      const rx = px * Math.cos(rot) - py * Math.sin(rot);
      const ry = px * Math.sin(rot) + py * Math.cos(rot);
      return [x + rx * r, y + ry * r];
    });
    const k = E.easeOut(E.clamp(appear, 0, 1));
    const count = Math.max(2, Math.round(mapped.length * k));
    const sub = mapped.slice(0, count);
    if (sub.length >= 2) {
      E._trace(c, sub, false, true);
      c.strokeStyle = 'rgba(206,112,8,0.72)';
      c.lineWidth = 10.5 - blend * 4.5;
      c.lineCap = 'round';
      c.stroke();

      c.strokeStyle = 'rgba(255,212,96,0.74)';
      c.lineWidth = 4.2 - blend * 1.5;
      c.stroke();
    }

    for (let i = 0; i < 8; i++) {
      const pk = E.backOut(E.clamp((appear - i * 0.09) / 0.35, 0, 1));
      if (pk <= 0.05) continue;
      const a = E.hash(240 + i * 2.1) * TAU + swirl * 0.5;
      const d = (0.20 + E.hash(260 + i) * 0.52) * r;
      const hx = x + Math.cos(a) * d;
      const hy = y + Math.sin(a) * d;
      const hr = (5.5 + E.hash(280 + i) * 6.5) * pk;
      const hg = c.createRadialGradient(hx - hr * 0.3, hy - hr * 0.3, hr * 0.1, hx, hy, hr);
      hg.addColorStop(0, 'rgba(255,224,118,0.88)');
      hg.addColorStop(0.55, 'rgba(226,132,14,0.78)');
      hg.addColorStop(1, 'rgba(156,74,4,0.38)');
      c.fillStyle = hg;
      c.beginPath();
      c.arc(hx, hy, hr, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  /** Sparkling faceted mishri (rock sugar) crystals that dissolve smoothly when whisked. */
  function drawMishriInBowl(x, y, r, appear, blend, swirl) {
    if (appear <= 0.01) return;
    const vis = 1 - blend * 0.94;
    if (vis <= 0.02) return;
    const c = E.ctx;

    c.save();
    for (let i = 0; i < 24; i++) {
      const ord = i / 24;
      const sc = E.backOut(E.clamp((appear - ord * 0.72) / 0.28, 0, 1)) * vis;
      if (sc <= 0.05) continue;
      const a = E.hash(310 + i * 2.1) * TAU + swirl * (1.1 - i * 0.01);
      const d = Math.sqrt(E.hash(360 + i * 1.7)) * r * 0.74;
      const mx = x + Math.cos(a) * d;
      const my = y + Math.sin(a) * d;
      const sz = (5.5 + E.hash(410 + i) * 4.5) * sc;
      c.save();
      c.translate(mx, my);
      c.rotate(E.hash(460 + i) * TAU + swirl);
      E.softShadow(1.5, 2.5, sz * 1.15, sz * 0.95, 0.16 * vis);
      const cg = c.createLinearGradient(-sz, -sz, sz, sz);
      cg.addColorStop(0, 'rgba(255,255,255,0.96)');
      cg.addColorStop(0.55, 'rgba(232,238,242,0.88)');
      cg.addColorStop(1, 'rgba(196,204,210,0.82)');
      c.fillStyle = cg;
      c.strokeStyle = 'rgba(130,136,142,0.52)';
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(-sz, -sz * 0.35);
      c.lineTo(0, -sz * 0.88);
      c.lineTo(sz, 0);
      c.lineTo(sz * 0.25, sz * 0.82);
      c.lineTo(-sz * 0.75, sz * 0.50);
      c.closePath();
      c.fill();
      c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.9)';
      c.lineWidth = 1.0;
      c.beginPath();
      c.moveTo(-sz * 0.2, -sz * 0.75);
      c.lineTo(0, 0);
      c.lineTo(sz * 0.75, sz * 0.1);
      c.stroke();
      c.restore();
    }
    c.restore();
  }

  /** Soft creamy nectar vortex highlights & micro-foam bubbles while whisking. */
  function drawWhiskSwirl(x, y, r, mix, swirl, t) {
    if (mix <= 0.01) return;
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 6; i++) {
      const a0 = swirl * 1.1 + i * 1.05;
      const rad = r * (0.20 + i * 0.105);
      c.strokeStyle = i % 2 === 0
        ? `rgba(255,253,246,${0.42 * mix})`
        : `rgba(244,218,154,${0.26 * mix})`;
      c.lineWidth = 7;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(x, y, rad, a0, a0 + 1.35);
      c.stroke();
    }

    for (let i = 0; i < 18; i++) {
      const a = E.hash(510 + i * 2.3) * TAU + swirl * 0.4;
      const d = r * (0.34 + E.hash(560 + i) * 0.54);
      const bx = x + Math.cos(a) * d;
      const by = y + Math.sin(a) * d;
      const br = (2.2 + E.hash(610 + i) * 3.0) * mix * (0.9 + 0.1 * Math.sin(t * 4 + i));
      c.fillStyle = `rgba(255,255,252,${0.64 * mix})`;
      c.beginPath();
      c.arc(bx, by, br, 0, TAU);
      c.fill();
      c.strokeStyle = `rgba(196,184,158,${0.32 * mix})`;
      c.lineWidth = 0.8;
      c.stroke();
    }
    c.restore();
  }

  /** Scarlet saffron strands releasing warm golden halos into the creamy panchamrit. */
  function drawSaffronInBowl(x, y, r, appear, infuse) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 14; i++) {
      const ord = i / 14;
      const sc = E.backOut(E.clamp((appear - ord * 0.72) / 0.28, 0, 1));
      if (sc <= 0.05) continue;
      const a = E.hash(710 + i * 2.4) * TAU;
      const d = Math.sqrt(E.hash(750 + i * 1.9)) * r * 0.66;
      const sx = x + Math.cos(a) * d;
      const sy = y + Math.sin(a) * d;
      const rot = E.hash(790 + i) * TAU;

      const inf = E.clamp(infuse * (0.65 + E.hash(820 + i) * 0.35), 0, 1);
      if (inf > 0.04) {
        const hg = c.createRadialGradient(sx, sy, 2, sx, sy, 24 * sc * (0.5 + inf * 0.6));
        hg.addColorStop(0, `rgba(244,178,24,${0.46 * inf})`);
        hg.addColorStop(0.55, `rgba(244,196,58,${0.20 * inf})`);
        hg.addColorStop(1, 'rgba(244,196,58,0)');
        c.fillStyle = hg;
        c.beginPath();
        c.arc(sx, sy, 24 * sc * (0.5 + inf * 0.6), 0, TAU);
        c.fill();
      }

      c.save();
      c.translate(sx, sy);
      c.rotate(rot);
      const len = (11 + E.hash(860 + i) * 6) * sc;
      c.beginPath();
      c.moveTo(-len, 2);
      c.quadraticCurveTo(0, -4, len, 1);
      c.strokeStyle = i % 2 ? '#CE2214' : '#9E140B';
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      c.stroke();
      c.fillStyle = '#E84218';
      c.beginPath();
      c.arc(len, 1, 2.0, 0, TAU);
      c.fill();
      c.restore();
    }
    c.restore();
  }

  /** Slivered ivory almonds, vibrant green pistachio bits & plump golden raisins. */
  function drawDryFruitsInBowl(x, y, r, appear) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    c.save();
    for (let i = 0; i < 24; i++) {
      const ord = i / 24;
      const sc = E.backOut(E.clamp((appear - ord * 0.72) / 0.28, 0, 1));
      if (sc <= 0.05) continue;
      const a = E.hash(910 + i * 2.2) * TAU;
      const d = Math.sqrt(E.hash(950 + i * 1.8)) * r * 0.68;
      const gx = x + Math.cos(a) * d;
      const gy = y + Math.sin(a) * d;
      const rot = E.hash(990 + i) * TAU;
      const kind = i % 3;

      c.save();
      c.translate(gx, gy);
      c.rotate(rot);
      if (kind === 0) {
        const lw = (13 + E.hash(1030 + i) * 4) * sc;
        const lh = 6.8 * sc;
        E.softShadow(1.5, 2.5, lw * 1.05, lh * 1.15, 0.16);
        const ag = c.createLinearGradient(-lw, -lh, lw, lh);
        ag.addColorStop(0, '#FFFBF0');
        ag.addColorStop(0.65, '#F4DFBC');
        ag.addColorStop(1, '#BA7D3E');
        c.fillStyle = ag;
        c.beginPath();
        c.ellipse(0, 0, lw, lh, 0, 0, TAU);
        c.fill();
        c.strokeStyle = 'rgba(134,76,28,0.52)';
        c.lineWidth = 1.2;
        c.stroke();
      } else if (kind === 1) {
        const pw = (8.5 + E.hash(1060 + i) * 3) * sc;
        const ph = 4.8 * sc;
        const pg = c.createLinearGradient(-pw, -ph, pw, ph);
        pg.addColorStop(0, '#BCE67E');
        pg.addColorStop(0.55, '#6EAD36');
        pg.addColorStop(1, '#3D6E1B');
        c.fillStyle = pg;
        c.beginPath();
        c.ellipse(0, 0, pw, ph, 0, 0, TAU);
        c.fill();
        c.strokeStyle = 'rgba(34,62,14,0.38)';
        c.lineWidth = 0.9;
        c.stroke();
      } else {
        E.sphere3d(0, 0, 8.0 * sc, {
          fill: '#C6781E', ry: 5.6 * sc, gloss: true, shadow: true,
        });
      }
      c.restore();
    }
    c.restore();
  }

  /** Sacred fresh green Tulsi leaves arranged gently on center-top of Panchamrit. */
  function drawTulsiInBowl(x, y, r, appear) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    const leaves = [
      [-16, 10, -2.4, 28],
      [18, 14, 0.5, 26],
      [-14, -14, -1.2, 27],
      [16, -12, -0.4, 28],
      [0, 0, -0.75, 30],
    ];
    c.save();
    leaves.forEach(([dx, dy, rot, sz], idx) => {
      const k = E.backOut(E.clamp((appear - idx * 0.12) / 0.40, 0, 1));
      if (k <= 0.05) return;
      const s = sz * k;
      c.save();
      c.translate(x + dx, y + dy);
      c.rotate(rot);
      E.softShadow(2, 4, s * 0.62, s * 0.42, 0.20 * k);

      const pts = [
        [-s * 0.52, 0], [-s * 0.25, -s * 0.28], [0, -s * 0.33],
        [s * 0.26, -s * 0.24], [s * 0.54, 0],
        [s * 0.26, s * 0.24], [0, s * 0.33], [-s * 0.25, s * 0.28],
      ];
      const lg = c.createLinearGradient(-s * 0.4, -s * 0.3, s * 0.4, s * 0.3);
      lg.addColorStop(0, '#8AD058');
      lg.addColorStop(0.55, '#46842C');
      lg.addColorStop(1, '#224C16');
      E._trace(c, pts, true, true);
      c.fillStyle = lg;
      c.fill();
      c.strokeStyle = 'rgba(18,44,10,0.45)';
      c.lineWidth = 1.0;
      c.stroke();

      c.strokeStyle = 'rgba(220,246,190,0.52)';
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(-s * 0.36, 0);
      c.lineTo(s * 0.38, 0);
      c.stroke();
      c.restore();
    });
    c.restore();
  }

  /** Top-down steel wire balloon whisk held in hand for Step 3 smooth blending. */
  function drawHandWhisk(wx, wy, ang, s, reach, spin) {
    const c = E.ctx;
    const len = reach * s;
    const tipX = wx + Math.cos(ang) * len;
    const tipY = wy + Math.sin(ang) * len;

    c.save();
    c.translate(tipX, tipY);
    c.rotate(ang + Math.PI);

    E.softShadow(0.08 * s, 0.14 * s, 0.55 * s, 0.38 * s, 0.22);

    for (let i = 0; i < 4; i++) {
      const spread = (i - 1.5) * 0.14 + Math.sin(spin * 2 + i) * 0.03;
      c.save();
      c.scale(1, 0.65 + Math.abs(spread));
      c.strokeStyle = i % 2 === 0 ? '#D4DCE0' : '#9AA4AA';
      c.lineWidth = 2.4;
      c.beginPath();
      c.ellipse(0.08 * s, spread * 0.22 * s, 0.42 * s, 0.20 * s, spread * 0.4, 0, TAU);
      c.stroke();
      c.restore();
    }

    const hg = c.createLinearGradient(0, -0.09 * s, 0, 0.09 * s);
    hg.addColorStop(0, '#F0F4F6');
    hg.addColorStop(0.5, '#BDC7CB');
    hg.addColorStop(1, '#757E84');
    c.fillStyle = hg;
    c.beginPath();
    c.roundRect(0.42 * s, -0.085 * s, Math.max(0.4 * s, len - 0.68 * s), 0.17 * s, 0.08 * s);
    c.fill();
    c.strokeStyle = 'rgba(34,38,42,0.72)';
    c.lineWidth = 2;
    c.stroke();
    c.restore();

    E.handTop(wx, wy, s, { rot: ang + Math.PI / 2, pose: 'grip' });
  }

  /* ------------------------------------------------------------ the bowl */

  function drawBowl(t, tt, cur, dx) {
    const c = E.ctx;
    const bCurd = built(0, cur, 0.56, 2.25);
    const bMilk = built(0, cur, 2.82, 4.78);
    const bGhee = built(1, cur, 0.28, 1.55);
    const bHoney = built(1, cur, 2.08, 3.45);
    const bMishri = built(1, cur, 3.92, 5.15);
    const mix = built(2, cur, 0.35, 2.65);
    const swirl = cur.k >= 2 ? E.ease(E.seg(tt, STEP_STARTS[2] + 0.25, STEP_STARTS[3])) * 2.1 : 0;

    const bCard = built(3, cur, 0.22, 1.28);
    const bSaff = built(3, cur, 1.62, 2.65);
    const saffInf = built(3, cur, 2.15, 5.40);
    const bNuts = built(3, cur, 3.05, 4.15);
    const bTulsi = built(3, cur, 4.50, 5.60);

    c.save();
    c.translate(dx, 0);

    E.brassBowl(CX, CY, R, { seed: 420 });

    E.panClip(CX, CY, IR, () => {
      if (bCurd > 0.01 && bMilk < 0.99) {
        drawCurdMound(CX, CY, IR, bCurd, mix);
      }

      if (bMilk > 0.01) {
        const milkCol = mix > 0.01 ? E.mixHex('#FAF8F2', '#F8F0DA', mix * 0.72 + saffInf * 0.25) : '#FAF8F2';
        E.panFill(CX, CY, IR, {
          fill: milkCol, level: 0.88 * E.easeOut(bMilk), seed: 325, alpha: 0.96, t,
        });
      }

      if (bCurd > 0.01 && bMilk >= 0.01) {
        drawCurdMound(CX, CY, IR * 0.82, bCurd, mix);
      }

      if (bGhee > 0.01) {
        const gVis = 1 - mix * 0.65;
        if (gVis > 0.04) {
          c.save();
          c.globalAlpha = gVis;
          E.gheeDrizzle(CX, CY, IR * 0.78, bGhee, { seed: 1520 });
          c.restore();
        }
      }

      if (bHoney > 0.01) {
        drawHoneyDrizzle(CX, CY, IR * 0.78, bHoney, mix, swirl);
      }

      if (bMishri > 0.01) {
        drawMishriInBowl(CX, CY, IR * 0.78, bMishri, mix, swirl);
      }

      if (mix > 0.01) {
        drawWhiskSwirl(CX, CY, IR * 0.82, mix, swirl, t);
      }

      if (bCard > 0.01) {
        E.powder(CX, CY, IR * 0.72, {
          n: 150, size: 2.2, fill: '#A89E74', appear: bCard, seed: 1140,
          spread: 0.72, radial: true, halo: false, alpha: 0.78,
        });
        E.grains(CX, CY, IR * 0.68, {
          n: 12, size: 1.9, fill: '#4A331E', appear: bCard, seed: 1180,
          spread: 0.66, radial: true, gloss: true,
        });
      }

      if (bSaff > 0.01) {
        drawSaffronInBowl(CX, CY, IR * 0.78, bSaff, saffInf);
      }

      if (bNuts > 0.01) {
        drawDryFruitsInBowl(CX, CY, IR * 0.76, bNuts);
      }

      if (bTulsi > 0.01) {
        drawTulsiInBowl(CX, CY, IR, bTulsi);
      }

      E.sheen(CX, CY, IR * 0.84, { alpha: 0.24 * Math.max(bMilk, mix) });
    });

    c.restore();
  }

  /* ---------------------------------------------------------- the hands */

  function drawHand(t, cur) {
    const tk = cur.tk;
    switch (cur.k) {
      case 0: {
        /* Beat 1 (0.28..2.55): hand cups steel katori of thick curd & pours into bowl */
        const envC = handEnv(tk, 0.28, 2.55, 0.28);
        if (envC > 0.01) {
          const tip = E.ease(E.seg(tk, 0.52, 0.82)) * (1 - E.ease(E.seg(tk, 1.96, 2.28)));
          const wx = E.lerp(1190, 795 - tip * 18, envC);
          const wy = E.lerp(485, 466 - tip * 6, envC);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.02 * HS;
          const by = wy + Math.sin(ang) * 1.02 * HS;
          const lipX = bx + Math.cos(ang) * 0.44 * HS;
          const lipY = by + Math.sin(ang) * 0.44 * HS;
          const grow = E.seg(tk, 0.56, 0.86);
          const taper = 1 - E.seg(tk, 1.90, 2.20);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(lipX, lipY, CX + 14, CY, grow, {
              col: '#FAF7EF', w: 18, t, taper, droop: 7, wave: 2.5,
            });
          }
          E.spiceRain(lipX, lipY, CX + 8, CY, t, tip, { kind: 'curd', n: 10, spread: 70, speed: 1.8 });
          E.handBowl(wx, wy, ang, HS, { contents: '#FAF7EF', texture: 'grains', tip, reach: 1.02, seed: 340 });
        }

        /* Beat 2 (2.50..5.20): hand pours chilled milk from steel kettle (hand cleanly in-frame!) */
        const envM = handEnv(tk, 2.50, 5.20, 0.30);
        if (envM > 0.01) {
          const tip = E.ease(E.seg(tk, 2.74, 3.06)) * (1 - E.ease(E.seg(tk, 4.52, 4.88)));
          const wx = E.lerp(1220, 862 - tip * 22, envM);
          const wy = E.lerp(470, 468 - tip * 8, envM);
          const ang = Math.atan2(CY - wy, CX - wx);
          const kx = wx + Math.cos(ang) * 1.16 * HS;
          const ky = wy + Math.sin(ang) * 1.16 * HS;
          const spX = kx + Math.cos(ang) * 1.08 * HS;
          const spY = ky + Math.sin(ang) * 1.08 * HS;
          const grow = E.seg(tk, 2.78, 3.12);
          const taper = 1 - E.seg(tk, 4.46, 4.80);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(spX, spY, CX + 14, CY - 4, grow, {
              col: '#FAF7F0', w: 15, t, taper, droop: 6,
            });
          }
          E.handKettle(wx, wy, ang, HS, { reach: 1.16 });
        }
        break;
      }
      case 1: {
        /* Beat 1 (0.00..1.85): golden ghee pour from katori */
        const envG = handEnv(tk, 0.0, 1.85, 0.26);
        if (envG > 0.01) {
          const tip = E.ease(E.seg(tk, 0.22, 0.48)) * (1 - E.ease(E.seg(tk, 1.32, 1.62)));
          const wx = E.lerp(1185, 782 - tip * 18, envG);
          const wy = E.lerp(495, 468 - tip * 8, envG);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.02 * HS;
          const by = wy + Math.sin(ang) * 1.02 * HS;
          const lipX = bx + Math.cos(ang) * 0.44 * HS;
          const lipY = by + Math.sin(ang) * 0.44 * HS;
          const grow = E.seg(tk, 0.26, 0.54);
          const taper = 1 - E.seg(tk, 1.28, 1.56);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(lipX, lipY, CX + 14, CY - 4, grow, {
              col: P.ghee, w: 12, t, taper, droop: 5,
            });
          }
          E.handBowl(wx, wy, ang, HS, { contents: P.ghee, tip, reach: 1.02 });
        }

        /* Beat 2 (1.80..3.70): translucent amber honey pour from katori */
        const envH = handEnv(tk, 1.80, 3.70, 0.26);
        if (envH > 0.01) {
          const tip = E.ease(E.seg(tk, 2.02, 2.28)) * (1 - E.ease(E.seg(tk, 3.16, 3.46)));
          const sway = Math.sin((tk - 1.80) * 4.5) * 28;
          const wx = E.lerp(1185, 782 - tip * 18, envH);
          const wy = E.lerp(460, 462 + sway * 0.5, envH);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.02 * HS;
          const by = wy + Math.sin(ang) * 1.02 * HS;
          const lipX = bx + Math.cos(ang) * 0.44 * HS;
          const lipY = by + Math.sin(ang) * 0.44 * HS;
          const grow = E.seg(tk, 2.06, 2.34);
          const taper = 1 - E.seg(tk, 3.12, 3.40);
          if (grow > 0.01 && taper > 0.01) {
            E.pourStream(lipX, lipY, CX + 10, CY + sway * 0.45, grow, {
              col: '#E58A14', w: 12, t, taper, droop: 6, wave: 1.5,
            });
          }
          E.handBowl(wx, wy, ang, HS, { contents: '#E58A14', tip, reach: 1.02 });
        }

        /* Beat 3 (3.65..5.40): katori tips sparkling faceted mishri crystals */
        const envMi = handEnv(tk, 3.65, 5.40, 0.26);
        if (envMi > 0.01) {
          const tip = E.ease(E.seg(tk, 3.86, 4.10)) * (1 - E.ease(E.seg(tk, 4.90, 5.18)));
          const wx = E.lerp(1185, 860 - tip * 18, envMi);
          const wy = E.lerp(450, 458, envMi);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.02 * HS;
          const by = wy + Math.sin(ang) * 1.02 * HS;
          E.spiceRain(bx - 32, by, CX + 14, CY, t, tip, { kind: 'mishri', n: 24, spread: 130, speed: 2.0 });
          E.handBowl(wx, wy, ang, HS, { contents: '#F4F1EA', texture: 'grains', tip, reach: 1.02, seed: 480 });
        }
        break;
      }
      case 2: {
        const envW = handEnv(tk, 0.0, 3.0, 0.28);
        if (envW > 0.01) {
          const phase = Math.max(0, tk - 0.15) * 4.6;
          const tipX = CX + Math.cos(phase) * 95;
          const tipY = CY + Math.sin(phase) * 78;
          const wxBase = 945 + Math.cos(phase) * 24;
          const wyBase = 480 + Math.sin(phase) * 38;
          const wx = E.lerp(1220, wxBase, envW);
          const wy = E.lerp(520, wyBase, envW);
          const ang = Math.atan2(tipY - wy, tipX - wx);
          const dist = Math.hypot(tipX - wx, tipY - wy);
          drawHandWhisk(wx, wy, ang, HS, dist / HS, tk * 8);
        }
        break;
      }
      case 3: {
        const envCa = handEnv(tk, 0.0, 1.45, 0.24);
        if (envCa > 0.01) {
          const open = Math.sin(E.seg(tk, 0.20, 1.18) * Math.PI);
          const sway = Math.sin(tk * 6.0) * 24;
          const wx = E.lerp(1180, 758, envCa);
          const wy = E.lerp(410, 446 + sway, envCa);
          const ang = Math.atan2(CY - wy, CX - wx);
          const px = wx + Math.cos(ang) * 0.90 * HS;
          const py = wy + Math.sin(ang) * 0.90 * HS;
          E.spiceRain(px, py, CX + 8, CY, t, open, { kind: 'cardamom', n: 32, spread: 130 });
          E.handPinch(wx, wy, ang, HS * 0.95, { contents: open > 0.15 ? '#8E8A64' : null, open });
        }

        const envSa = handEnv(tk, 1.40, 2.85, 0.24);
        if (envSa > 0.01) {
          const open = Math.sin(E.seg(tk, 1.60, 2.58) * Math.PI);
          const sway = Math.sin((tk - 1.40) * 5.8) * 24;
          const wx = E.lerp(1180, 755, envSa);
          const wy = E.lerp(395, 440 + sway, envSa);
          const ang = Math.atan2(CY - wy, CX - wx);
          const px = wx + Math.cos(ang) * 0.90 * HS;
          const py = wy + Math.sin(ang) * 0.90 * HS;
          E.spiceRain(px, py, CX + 6, CY, t, open, { kind: 'saffron', n: 16, spread: 120, speed: 1.9, arc: 22 });
          E.handPinch(wx, wy, ang, HS * 0.95, { contents: open > 0.15 ? '#C42214' : null, open });
        }

        const envDr = handEnv(tk, 2.80, 4.30, 0.24);
        if (envDr > 0.01) {
          const tip = E.ease(E.seg(tk, 3.00, 3.24)) * (1 - E.ease(E.seg(tk, 3.84, 4.10)));
          const wx = E.lerp(1185, 858 - tip * 18, envDr);
          const wy = E.lerp(460, 462, envDr);
          const ang = Math.atan2(CY - wy, CX - wx);
          const bx = wx + Math.cos(ang) * 1.02 * HS;
          const by = wy + Math.sin(ang) * 1.02 * HS;
          E.spiceRain(bx - 32, by, CX + 10, CY, t, tip, { kind: 'dryfruits', n: 18, spread: 130, speed: 1.9 });
          E.handBowl(wx, wy, ang, HS, { contents: '#EEDAB8', texture: 'grains', tip, reach: 1.02, seed: 840 });
        }

        const envTu = handEnv(tk, 4.25, 5.80, 0.24);
        if (envTu > 0.01) {
          const open = Math.sin(E.seg(tk, 4.46, 5.48) * Math.PI);
          const sway = Math.sin((tk - 4.25) * 5.2) * 16;
          const wx = E.lerp(1180, 748, envTu);
          const wy = E.lerp(410, 452 + sway, envTu);
          const ang = Math.atan2(CY - wy, CX - wx);
          const px = wx + Math.cos(ang) * 0.90 * HS;
          const py = wy + Math.sin(ang) * 0.90 * HS;
          E.spiceRain(px, py, CX, CY, t, open, { kind: 'tulsi', n: 8, spread: 64, speed: 1.7, arc: 22 });
          E.handPinch(wx, wy, ang, HS * 0.95, { contents: open > 0.15 ? '#46842C' : null, open });
        }
        break;
      }
    }
  }

  /* ---------------------------------------------- shared hero dish & serve */

  /** Ceremonial brushed-brass prasad spoon resting beside the katori on the plate. */
  function drawBrassSpoon(x, y, ang, s) {
    const c = E.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    E.softShadow(4, 9, 0.95 * s, 0.28 * s, 0.28);

    const hg = c.createLinearGradient(0, -0.08 * s, 0, 0.08 * s);
    hg.addColorStop(0, '#FAEAAB');
    hg.addColorStop(0.5, '#D4A848');
    hg.addColorStop(1, '#8D6316');
    c.beginPath();
    c.moveTo(0.26 * s, -0.045 * s);
    c.lineTo(1.58 * s, -0.085 * s);
    c.arc(1.58 * s, 0, 0.085 * s, -Math.PI / 2, Math.PI / 2);
    c.lineTo(0.26 * s, 0.045 * s);
    c.closePath();
    c.fillStyle = hg;
    c.fill();
    c.lineWidth = 1.6;
    c.strokeStyle = 'rgba(66,42,8,0.60)';
    c.stroke();

    const bg = c.createLinearGradient(-0.36 * s, -0.26 * s, 0.32 * s, 0.26 * s);
    bg.addColorStop(0, '#FDF0BA');
    bg.addColorStop(0.5, '#D4A542');
    bg.addColorStop(1, '#7D5612');
    c.beginPath();
    c.ellipse(0, 0, 0.36 * s, 0.24 * s, 0, 0, TAU);
    c.fillStyle = bg;
    c.fill();
    c.strokeStyle = 'rgba(66,42,8,0.64)';
    c.stroke();

    c.fillStyle = 'rgba(255,250,224,0.45)';
    c.beginPath();
    c.ellipse(-0.08 * s, -0.06 * s, 0.16 * s, 0.08 * s, -0.3, 0, TAU);
    c.fill();
    c.restore();
  }

  /** Natural soft-matte rose petals scattered gracefully as auspicious prasad styling. */
  function drawRosePetals(cx, cy, appear) {
    if (appear <= 0.01) return;
    const c = E.ctx;
    const petals = [
      [-42, -24, -0.55, 29, '#DF627E', '#A12747'],
      [18, -32, 0.72, 25, '#E87690', '#B03455'],
      [34, 24, 2.05, 27, '#D45473', '#91203E'],
      [-26, 36, -1.85, 22, '#DF6480', '#9E2544'],
    ];
    c.save();
    petals.forEach(([dx, dy, rot, s, cHi, cDk], idx) => {
      const k = E.backOut(E.clamp((appear - idx * 0.12) / 0.45, 0, 1));
      if (k <= 0.05) return;
      c.save();
      c.translate(cx + dx, cy + dy);
      c.rotate(rot);
      const r = s * k;
      E.softShadow(2, 5, r * 0.92, r * 0.70, 0.22 * k);

      const pts = [
        [0, r * 0.62],
        [-r * 0.68, r * 0.34],
        [-r * 0.88, -r * 0.28],
        [-r * 0.22, -r * 0.74],
        [r * 0.30, -r * 0.68],
        [r * 0.86, -r * 0.18],
        [r * 0.64, r * 0.38],
      ];
      const pg = c.createLinearGradient(-r * 0.7, -r * 0.7, r * 0.7, r * 0.6);
      pg.addColorStop(0, cHi);
      pg.addColorStop(0.55, E.mixHex(cHi, cDk, 0.45));
      pg.addColorStop(1, cDk);
      E._trace(c, pts, true, true);
      c.fillStyle = pg;
      c.fill();
      c.strokeStyle = 'rgba(92,16,38,0.28)';
      c.lineWidth = 1.0;
      c.stroke();

      c.fillStyle = 'rgba(252,232,208,0.34)';
      c.beginPath();
      c.ellipse(0, r * 0.44, r * 0.18, r * 0.10, 0, 0, TAU);
      c.fill();
      c.strokeStyle = 'rgba(130,22,52,0.18)';
      c.lineWidth = 0.9;
      for (const vx of [-0.26, 0, 0.26]) {
        c.beginPath();
        c.moveTo(0, r * 0.48);
        c.quadraticCurveTo(vx * r * 0.7, 0, vx * r * 1.4, -r * 0.46);
        c.stroke();
      }
      c.restore();
    });
    c.restore();
  }

  /**
   * drawPlatedPanchamrit — the finished Panchamrit visual shared symmetrically
   * by both the Intro hero preview and the final Serve shot!
   */
  function drawPlatedPanchamrit(t, o) {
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

    const petalArr = o.petals == null ? 1 : o.petals;
    if (petalArr > 0.01) {
      drawRosePetals(888 + (1 - petalArr) * 280 - leave * 1160, 276, petalArr);
    }

    E.plateTop(px, py, PR, { seed: 470 });

    const img = E.IMG && E.IMG.panchamrit_dish;
    const rad = PR * 0.70;

    if (!img) {
      E.brassBowl(px, py, rad, { seed: 475, trivet: false });
      E.panClip(px, py, rad * 0.86, () => {
        E.panFill(px, py, rad * 0.86, { fill: '#F8F3E4', level: 0.92, t });
        drawSaffronInBowl(px, py, rad * 0.72, 1, 1);
        drawDryFruitsInBowl(px, py, rad * 0.68, 1);
        drawTulsiInBowl(px, py, rad * 0.8, 1);
      });
    } else {
      E.softShadow(px + 8, py + 15, rad * 1.10, rad * 1.05, 0.44);
      E.softShadow(px + 2, py + 5, rad * 1.02, rad * 1.00, 0.34);

      c.save();
      c.beginPath();
      c.arc(px, py, rad, 0, TAU);
      c.clip();
      const imgRad = rad * 1.372;
      c.drawImage(img, px - imgRad, py - imgRad - rad * 0.028, imgRad * 2, imgRad * 2);

      const vg = c.createRadialGradient(px, py, rad * 0.92, px, py, rad);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(32,18,6,0.18)');
      c.fillStyle = vg;
      c.fillRect(px - rad, py - rad, rad * 2, rad * 2);

      const k = o.sweep || 0;
      if (k > 0 && k < 1) {
        const sx = px - rad * 1.6 + k * rad * 3.2;
        const sg = c.createLinearGradient(sx - rad * 0.5, py - rad, sx + rad * 0.5, py + rad);
        sg.addColorStop(0, 'rgba(255,250,235,0)');
        sg.addColorStop(0.5, 'rgba(255,250,235,0.22)');
        sg.addColorStop(1, 'rgba(255,250,235,0)');
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = sg;
        c.fillRect(px - rad, py - rad, rad * 2, rad * 2);
        c.globalCompositeOperation = 'source-over';
      }
      c.restore();

      c.save();
      c.beginPath();
      c.arc(px, py, rad * 0.992, -2.55, -0.95);
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(255,248,216,0.48)';
      c.stroke();
      c.restore();
    }

    const sp = o.spoon == null ? 1 : o.spoon;
    if (sp > 0.01) {
      const spX = px + PR * 0.80 + (1 - sp) * 90;
      const spY = py + PR * 0.44;
      drawBrassSpoon(spX, spY, 1.24, 98 * sp);
    }

    c.restore();
  }

  /* ----------------------------------------------------- the shot */

  function draw(t) {
    E.woodTop();

    const inCooking = t >= INTRO;
    const tt = Math.max(0, t - INTRO);
    const cur = stepAt(tt);
    const serving = inCooking && cur.k === 4;

    const introLeave = !inCooking ? E.easeIn(E.seg(t, INTRO - 0.48, INTRO)) : 1;
    const bowlEnter = inCooking && cur.k === 0 ? E.easeOut(E.seg(tt, 0.0, 0.42)) : 1;
    const panLeave = serving ? E.easeIn(E.seg(cur.tk, 0, 0.62)) : 0;

    const camZoom = !inCooking
      ? 1.0 + 0.025 * E.ease(E.seg(t, 0.0, INTRO - 0.5))
      : serving
        ? 1.0
        : 1.0 + 0.016 * Math.sin(tt * 0.45);

    E.camBegin(E.W / 2, E.H / 2, camZoom, 0);
    E.tableAccents({ slide: Math.max(panLeave, 1 - bowlEnter) });

    if (!inCooking) {
      /* Intro: show finished end-result plated dish cleanly + dish title */
      const enter = E.easeOut(E.seg(t, 0.0, 0.42));
      drawPlatedPanchamrit(t, {
        arrive: 1,
        leave: introLeave,
        scale: 0.94 + 0.06 * enter,
        push: 1 + 0.028 * E.ease(E.seg(t, 0.3, INTRO - 0.4)),
        petals: enter,
        spoon: enter,
        sweep: E.seg(t, 0.65, 1.65),
      });
      E.camEnd();

      const introBarA = E.easeOut(E.seg(t, 0.15, 0.45)) * (1 - E.easeIn(E.seg(t, INTRO - 0.45, INTRO)));
      E.cookingHeader({
        title: 'PANCHAMRIT',
        titleAlpha: E.seg(t, 0.0, 0.35),
      });
      E.stepBar({
        y: BAR_Y,
        label: '5 INGREDIENTS',
        amount: '5 mins · No-cook sacred offering',
        alpha: introBarA,
        progress: 0,
      });
      return;
    }

    if (serving) {
      if (panLeave < 1) drawBowl(t, tt, cur, -panLeave * 1160);
      const arrive = E.easeOut(E.seg(cur.tk, 0.42, 1.25));
      drawPlatedPanchamrit(t, {
        arrive,
        leave: 0,
        push: 1 + 0.042 * E.ease(E.seg(cur.tk, 1.25, 4.2)),
        petals: E.backOut(E.seg(cur.tk, 0.78, 1.55)),
        spoon: E.backOut(E.seg(cur.tk, 1.15, 1.85)),
        sweep: E.seg(cur.tk, 1.55, 2.75),
      });
    } else {
      drawBowl(t, tt, cur, (1 - bowlEnter) * 1160);
      drawHand(t, cur);
    }

    E.camEnd();

    /* ---- Screen-space editorial UI ---- */
    const info = stepBarInfo(cur);
    const barA = E.easeOut(E.seg(cur.tk, 0, 0.25));
    const overallProg = serving
      ? (4 + E.seg(cur.tk, 0, 2.0)) / STEP_DURS.length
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
      E.cookingHeader({ title: 'PANCHAMRIT READY', titleAlpha: readyIn, celebrate: true });
    } else if (titleOut > 0.01) {
      E.cookingHeader({ title: 'PANCHAMRIT', titleAlpha: titleOut });
    } else {
      E.cookingHeader({ title: null });
    }
  }

  E.scene = {
    name: 'cook003',
    size: { w: 1080, h: 1080 },
    duration: INTRO + TOTAL_COOK,
    shots: [
      { t0: 0.0, t1: INTRO + TOTAL_COOK, draw },
    ],
  };
})();

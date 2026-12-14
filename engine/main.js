/* =============================================================================
   main.js — canvas bootstrap + the frame API the renderer talks to
   -----------------------------------------------------------------------------
   Loads AFTER core.js, cast.js, props.js and the scene file.

     window.__DURATION          seconds
     window.__renderFrame(t)    draw one frame into #stage
     window.__still(t)          render + return a PNG data URL
     window.__contactSheet(times, cols)  render + return a PNG data URL
   ========================================================================== */
(function () {
  const E = window.E;
  const P = E.PAL;

  const canvas = document.getElementById('stage');
  if (!canvas) throw new Error('main.js: no <canvas id="stage"> found');

  const scene = E.scene;
  if (!scene || !scene.shots) throw new Error('main.js: E.scene was never defined');

  /* A scene may declare its own frame, { size: { w, h } }. Default is 9:16. */
  const SIZE = scene.size || { w: 1080, h: 1920 };
  canvas.width = SIZE.w;
  canvas.height = SIZE.h;
  window.__SIZE = SIZE;
  const ctx = canvas.getContext('2d');
  E.init(ctx);

  window.__DURATION = scene.duration;
  window.__FPS = E.STAGE.fps;

  function pickShot(t) {
    const shots = scene.shots;
    for (let i = 0; i < shots.length; i++) {
      if (t >= shots[i].t0 && t < shots[i].t1) return shots[i];
    }
    return shots[shots.length - 1];
  }

  function drawFrame(t) {
    E.setTime(t);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (E.K3D) {
      E.K3D.beginFrame(t);
      ctx.clearRect(0, 0, E.W, E.H);
    } else {
      ctx.fillStyle = E.PAL.paper;
      ctx.fillRect(0, 0, E.W, E.H);
    }

    pickShot(t).draw(t);

    if (E.K3D && E.K3D.active) {
      /* GRADE_SHADER in kitchen3d already applies optical vignette + subtle film grain on GPU */
      E.K3D.compositeUnder(ctx);
    } else {
      if (E.K3D) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = E.PAL.paper;
        ctx.fillRect(0, 0, E.W, E.H);
        ctx.restore();
      }
      E.paper({ grain: 0.42 });
    }
  }

  window.__renderFrame = function (t) {
    drawFrame(t);
  };

  /* ---- bitmaps -------------------------------------------------------------
     render.mjs inlines every file in assets/manifest.json as a data URL in
     window.__ASSETS. Decode them all before the first frame, so a scene can
     rely on E.IMG.<name> being ready. */
  const IMG = (E.IMG = {});
  const manifest = window.__ASSETS || {};
  window.__assetsReady = false;
  Promise.all(Object.keys(manifest).map((key) => new Promise((resolve) => {
    const im = new Image();
    im.onload = () => { IMG[key] = im; resolve(); };
    im.onerror = () => { console.warn(`[assets] could not decode "${key}"`); resolve(); };
    im.src = manifest[key];
  }))).then(() => { window.__assetsReady = true; });

  window.__still = function (t) {
    drawFrame(t);
    return canvas.toDataURL('image/png');
  };

  window.__contactSheet = function (times, cols, tw) {    cols = cols || 4;
    tw = tw || 300;
    const th = Math.round((tw * E.H) / E.W);

    const off = document.createElement('canvas');
    off.width = cols * tw;
    off.height = Math.ceil(times.length / cols) * th;
    const c = off.getContext('2d');
    c.fillStyle = '#141210';
    c.fillRect(0, 0, off.width, off.height);

    for (let i = 0; i < times.length; i++) {
      drawFrame(times[i]);
      const dx = (i % cols) * tw;
      const dy = Math.floor(i / cols) * th;
      c.drawImage(canvas, 0, 0, E.W, E.H, dx, dy, tw, th);

      c.fillStyle = 'rgba(0,0,0,0.62)';
      c.fillRect(dx, dy, tw, 26);
      c.fillStyle = '#F1ECE2';
      c.font = '600 16px ui-monospace, Consolas, monospace';
      c.textBaseline = 'middle';
      c.fillText(times[i].toFixed(2) + 's', dx + 7, dy + 14);
    }

    drawFrame(0);
    return off.toDataURL('image/png');
  };

  /**
   * __castSheet — the character sheet, drawn by the SAME figure() the episodes
   * use. Regenerate it after any cast change and it can never drift.
   */
  window.__castSheet = function () {
    const W = 1600, H = 1120;
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const c = off.getContext('2d');

    const prevCtx = E.ctx, prevW = E.W, prevH = E.H;
    E.ctx = c;
    E.W = W;
    E.H = H;

    c.fillStyle = P.paper;
    c.fillRect(0, 0, W, H);

    /* header */
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    c.fillStyle = P.forest;
    c.font = '800 16px "Segoe UI", system-ui, Arial, sans-serif';
    c.fillText('PARAM KISAN  ·  CAST SHEET', 80, 64);
    c.fillStyle = P.ink;
    c.font = '800 42px "Segoe UI", system-ui, Arial, sans-serif';
    c.fillText('One figure, many characters', 80, 116);
    c.fillStyle = '#4B463D';
    c.font = '400 18px "Segoe UI", system-ui, Arial, sans-serif';
    c.fillText('Same skeleton, shirt and ink outline for everyone. Only the head shape, headwear and colours change.', 80, 148);

    c.strokeStyle = P.ink;
    c.lineWidth = 4;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(80, 172);
    c.lineTo(1520, 172);
    c.stroke();

    /* the floor line */
    c.save();
    c.setLineDash([14, 12]);
    c.strokeStyle = '#B9B2A4';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(80, 880);
    c.lineTo(1520, 880);
    c.stroke();
    c.restore();

    const GY = 880;
    const U = 85;

    /* Param, pointing */
    E.shadow(280, GY, U, 1.5);
    E.figure(280, GY, U, {
      ...E.POSE.point, head: 'triangle', col: P.forest, headCol: P.gold,
      shirtCol: P.forest, collarCol: P.cream,
      eyes: 'open', mouth: 'smile', brow: 0.22, seed: 7,
    });

    /* Param, waving */
    E.shadow(620, GY, U, 1.5);
    E.figure(620, GY, U, {
      ...E.POSE.wave, head: 'triangle', col: P.forest, headCol: P.gold,
      shirtCol: P.forest, collarCol: P.cream,
      eyes: 'happy', mouth: 'grin', blush: true, seed: 7,
    });

    /* Nani */
    E.shadow(960, GY, U, 1.5);
    E.figure(960, GY, U, {
      ...E.POSE.idle, head: 'round', col: P.jaggery, headCol: P.cream,
      shirtCol: P.chilli, collar: false, sash: true, sashCol: P.cream,
      eyes: 'happy', mouth: 'smile', look: 1, seed: 4,
      faceExtra: E.bindi, hat: E.scarf,
    });

    /* Milawat Man */
    E.shadow(1260, GY, U, 1.5);
    E.figure(1260, GY, U, {
      ...E.POSE.idle, head: 'round', col: P.muted, headCol: P.muted,
      shirtCol: P.grey, collarCol: P.cream,
      eyes: 'narrow', mouth: null, seed: 5,
      hat: (u) => E.flatCap(u, P.iron),
    });

    /* Guddu, the cube */
    E.shadow(1490, GY, 40, 2.2);
    E.propCube(1490, GY - 92, 184, { seed: 300 });

    /* labels */
    const label = (x, name, note) => {
      c.textAlign = 'center';
      c.fillStyle = P.ink;
      c.font = '800 22px "Segoe UI", system-ui, Arial, sans-serif';
      c.fillText(name, x, 940);
      c.fillStyle = '#4B463D';
      c.font = '400 16px "Segoe UI", system-ui, Arial, sans-serif';
      c.fillText(note, x, 966);
    };
    label(280, 'PARAM', 'inverted rounded wedge · gold');
    label(620, 'PARAM · WAVE', 'forest shirt · cream collar');
    label(960, 'NANI', 'round head · chilli dupatta');
    label(1260, 'MILAWAT MAN', 'round · grey · flat cap');
    label(1490, 'GUDDU', 'jaggery cube · never speaks');

    /* palette */
    c.strokeStyle = P.ink;
    c.lineWidth = 3;
    c.globalAlpha = 0.25;
    c.beginPath();
    c.moveTo(80, 1010);
    c.lineTo(1520, 1010);
    c.stroke();
    c.globalAlpha = 1;

    c.textAlign = 'left';
    c.fillStyle = P.forest;
    c.font = '800 16px "Segoe UI", system-ui, Arial, sans-serif';
    c.fillText('PALETTE  ·  E.PAL', 80, 1046);

    const swatches = [
      ['INK', P.ink], ['FOREST', P.forest], ['GOLD', P.gold], ['CREAM', P.cream],
      ['MINT', P.mint], ['MUTED', P.muted], ['JAGGERY', P.jaggery],
      ['TURMERIC', P.turmeric], ['CHILLI', P.chilli],
    ];
    swatches.forEach(([name, col], i) => {
      const x = 80 + i * 156;
      c.fillStyle = col;
      c.strokeStyle = P.ink;
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect ? c.roundRect(x, 1062, 132, 38, 6) : c.rect(x, 1062, 132, 38);
      c.fill();
      c.stroke();
      c.fillStyle = P.ink;
      c.font = '700 13px "Segoe UI", system-ui, Arial, sans-serif';
      c.fillText(`${name} ${col}`, x, 1120);
    });

    E.ctx = prevCtx;
    E.W = prevW;
    E.H = prevH;
    return off.toDataURL('image/png');
  };
})();

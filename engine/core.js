/* =============================================================================
   core.js — the Param Kisan animation engine
   -----------------------------------------------------------------------------
   Everything here is a PURE FUNCTION OF TIME. A frame drawn at t = 7.2 must look
   identical whether it was drawn first or last, in parallel or alone. No state
   carried between frames. No Math.random(). That is what lets the renderer run
   frames out of order and in parallel.

   Coordinates: 1080 x 1920, origin top-left, y grows downward.
   ========================================================================== */
(function () {
  const E = (window.E = window.E || {});

  /* ---------------------------------------------------------------- stage */
  E.STAGE = { w: 1080, h: 1920, fps: 30 };

  /* The floor line every scene is composed around. Keeps the cast standing on
     the same ground and keeps the lower third free for captions. */
  E.GROUND = 1400;

  E.PAL = {
    ink:      '#1B1915',
    forest:   '#2F5D46',
    forestDk: '#213F31',
    gold:     '#C9A24A',
    goldLt:   '#E0BE74',
    cream:    '#F1ECE2',
    paper:    '#F8F4EB',
    mint:     '#E6EEE9',
    muted:    '#B9B2A4',
    chilli:   '#B93A2B',
    chilliDk: '#8C3527',   // a dried chilli: deep brick, never poster red
    brick:    '#A5522F',   // real ground chilli — dull brown-red
    dye:      '#E23B2E',   // the colour that gets added. Too bright on purpose.
    turmeric: '#E0A63C',
    jaggery:  '#8B5A2B',
    sky:      '#DDE8E1',
    dusk:     '#C9B79A',
    grey:     '#8A8377',
    iron:     '#3B332B',   // material tone: pots, pans, kadhais

    /* ---- cooking kit (top-down shots) ---------------------------------- */
    wood:     '#B5834F',   // the table top every pan sits on
    woodDk:   '#96673B',
    woodLt:   '#C99B6B',
    skin:     '#E8B78F',   // the hands that cook
    skinDk:   '#D0976E',
    steel:    '#CBD2D5',   // bowls, ladles, lids
    steelDk:  '#8E979B',
    pan:      '#2B2B2E',   // non-stick body
    panIn:    '#3A3A3E',   // the cooking surface
    poha:     '#F0E2C0',
    leaf:     '#4F7A38',
    onion:    '#F2E6DA',
    water:    '#C3DCE6',
    ghee:     '#E9C25C',
    lemon:    '#E6C442',
    flame:    '#59A9E6',
  };

  /* ------------------------------------------------------------ time base */
  E.T = 0;
  E.setTime = (t) => { E.T = t; };

  /* --------------------------------------------------------------- maths */
  const TAU = Math.PI * 2;
  E.TAU = TAU;
  E.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  E.lerp = (a, b, k) => a + (b - a) * k;
  E.seg = (t, a, b) => E.clamp((t - a) / (b - a || 1e-6), 0, 1);
  E.frac = (v) => v - Math.floor(v);

  E.ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  E.easeIn = (k) => k * k * k;
  E.easeOut = (k) => 1 - Math.pow(1 - k, 3);
  E.backOut = (k) => {
    const c = 1.70158;
    return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2);
  };
  E.elasticOut = (k) =>
    k === 0 ? 0 : k === 1 ? 1
      : Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * (TAU / 3)) + 1;

  /* -------------------------------------------------------- determinism */
  E.hash = function (n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  };

  E.BOIL_FPS = 12;
  E.boilIndex = () => Math.floor(E.T * E.BOIL_FPS);

  /** Two deterministic offsets in [-1, 1] for a stable "hand-drawn" wobble. */
  E.jit = function (seed, i) {
    const b = E.boilIndex();
    const a = E.hash(seed * 7.13 + i * 3.71 + b * 0.911);
    const c = E.hash(seed * 13.7 + i * 5.31 + b * 1.337 + 99.7);
    return [(a - 0.5) * 2, (c - 0.5) * 2];
  };

  /* ------------------------------------------------------------- canvas */
  E.ctx = null;
  E.W = E.STAGE.w;
  E.H = E.STAGE.h;
  E.init = function (ctx) {
    E.ctx = ctx;
    E.W = ctx.canvas.width;
    E.H = ctx.canvas.height;
    E._paper = null;
    E._paperPattern = null;
    E._paperPatternCtx = null;
    E._vignetteGrad = null;
  };

  /* ------------------------------------------------------------ tracing */
  function trace(c, pts, close, smooth) {
    if (!pts || pts.length < 2) return;
    c.beginPath();
    if (smooth && pts.length > 2) {
      if (close) {
        const last = pts[pts.length - 1];
        c.moveTo((last[0] + pts[0][0]) / 2, (last[1] + pts[0][1]) / 2);
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const n = pts[(i + 1) % pts.length];
          c.quadraticCurveTo(p[0], p[1], (p[0] + n[0]) / 2, (p[1] + n[1]) / 2);
        }
      } else {
        /* open path — must NOT loop back to the first point, or every bent
           limb renders as a closed lens. */
        c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length - 1; i++) {
          const p = pts[i];
          const n = pts[i + 1];
          c.quadraticCurveTo(p[0], p[1], (p[0] + n[0]) / 2, (p[1] + n[1]) / 2);
        }
        const e = pts[pts.length - 1];
        c.lineTo(e[0], e[1]);
      }
    } else {
      c.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    }
    if (close) c.closePath();
  }
  E._trace = trace;

  function roughen(pts, seed, amp) {
    if (!amp) return pts;
    return pts.map((p, i) => {
      const j = E.jit(seed || 1, i);
      return [p[0] + j[0] * amp, p[1] + j[1] * amp];
    });
  }
  E.roughen = roughen;

  /**
   * poly — fill and/or ink a closed shape with a hand-drawn wobble.
   * { fill, ink, lw, amp, seed, smooth, alpha, shadow }
   */
  E.poly = function (pts, o) {
    o = o || {};
    const c = E.ctx;
    const seed = o.seed == null ? 1 : o.seed;
    const amp = o.amp == null ? 1.6 : o.amp;
    const p = o.smooth ? roughen(pts, seed, amp * 0.5) : roughen(pts, seed, amp);

    c.save();
    if (o.alpha != null) c.globalAlpha = o.alpha;

    trace(c, p, true, o.smooth);
    if (o.fill) { c.fillStyle = o.fill; c.fill(); }

    if (o.ink !== null && (o.ink || o.lw)) {
      trace(c, p, true, o.smooth);
      c.strokeStyle = o.ink || E.PAL.ink;
      c.lineWidth = o.lw == null ? 4 : o.lw;
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.stroke();
    }
    c.restore();
  };

  /**
   * stroke — an open, hand-drawn line. Used for stick limbs and ink lines.
   */
  E.stroke = function (pts, o) {
    o = o || {};
    const c = E.ctx;
    const seed = o.seed == null ? 1 : o.seed;
    const amp = o.amp == null ? 1.0 : o.amp;
    const p = o.smooth === false ? roughen(pts, seed, amp) : roughen(pts, seed, amp * 0.6);

    c.save();
    if (o.alpha != null) c.globalAlpha = o.alpha;
    trace(c, p, false, o.smooth !== false);
    c.strokeStyle = o.color || E.PAL.ink;
    c.lineWidth = o.w == null ? 6 : o.w;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.stroke();
    c.restore();
  };

  /** Ink-outlined shape built from a stroked path, for limbs that should read solid. */
  E.capsule = function (pts, w, fill, inkW, seed) {
    E.stroke(pts, { color: fill, w: w, seed: seed, smooth: true, amp: 0.8 });
    if (inkW) {
      E.stroke(pts, { color: E.PAL.ink, w: w + inkW * 2, seed: seed, smooth: true, amp: 0.8, alpha: 1 });
      E.stroke(pts, { color: fill, w: w, seed: seed, smooth: true, amp: 0.8 });
    }
  };

  /** Circle / ellipse with an ink outline. */
  E.circle = function (x, y, r, o) {
    o = o || {};
    const pts = [];
    const n = o.n || 26;
    const ry = o.ry == null ? r : o.ry;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      pts.push([x + Math.cos(a) * r, y + Math.sin(a) * ry]);
    }
    E.poly(pts, { ...o, smooth: true, amp: o.amp == null ? 1.3 : o.amp });
  };

  /** Rounded rectangle as a point list. */
  E.rrPts = function (x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    const pts = [];
    const corners = [
      [x + w - r, y + r, -Math.PI / 2, 0],
      [x + w - r, y + h - r, 0, Math.PI / 2],
      [x + r, y + h - r, Math.PI / 2, Math.PI],
      [x + r, y + r, Math.PI, Math.PI * 1.5],
    ];
    for (const [cx, cy, a0, a1] of corners) {
      for (let i = 0; i <= 5; i++) {
        const a = a0 + (a1 - a0) * (i / 5);
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
    }
    return pts;
  };

  /**
   * roundedPoly — rounds every vertex of a point list with a quadratic corner.
   * Used for Param's inverted-triangle head, torsos and the brand mark.
   */
  E.roundedPoly = function (pts, r, steps) {
    steps = steps || 6;
    const out = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const a = pts[(i - 1 + n) % n];
      const b = pts[(i + 1) % n];
      const v1 = [a[0] - p[0], a[1] - p[1]];
      const v2 = [b[0] - p[0], b[1] - p[1]];
      const l1 = Math.hypot(v1[0], v1[1]) || 1;
      const l2 = Math.hypot(v2[0], v2[1]) || 1;
      const rr = Math.min(r, l1 * 0.45, l2 * 0.45);
      const A = [p[0] + (v1[0] / l1) * rr, p[1] + (v1[1] / l1) * rr];
      const B = [p[0] + (v2[0] / l2) * rr, p[1] + (v2[1] / l2) * rr];
      for (let s = 0; s <= steps; s++) {
        const k = s / steps;
        const mk = 1 - k;
        out.push([
          mk * mk * A[0] + 2 * mk * k * p[0] + k * k * B[0],
          mk * mk * A[1] + 2 * mk * k * p[1] + k * k * B[1],
        ]);
      }
    }
    return out;
  };

  E.rect = function (x, y, w, h, o) {
    E.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { amp: 1.2, ...o });
  };

  E.rr = function (x, y, w, h, r, o) {
    E.poly(E.rrPts(x, y, w, h, r), { smooth: true, amp: 1.0, ...o });
  };

  /* -------------------------------------------------------------- camera */
  E._cam = null;
  E.camBegin = function (cx, cy, zoom, rot) {
    const c = E.ctx;
    c.save();
    c.translate(E.W / 2, E.H / 2);
    if (rot) c.rotate(rot);
    c.scale(zoom || 1, zoom || 1);
    c.translate(-cx, -cy);
    E._cam = { cx, cy, zoom: zoom || 1, rot: rot || 0 };
    if (E.K3D && E.K3D.active) E.K3D.setCamera(zoom || 1, rot || 0);
  };
  E.camEnd = function () {
    E.ctx.restore();
    E._cam = null;
    if (E.K3D && E.K3D.active) E.K3D.clearCamMatrix();
  };
  E.toScreen = function (x, y) {
    const k = E._cam;
    if (!k) return [x, y];
    let dx = (x - k.cx) * k.zoom;
    let dy = (y - k.cy) * k.zoom;
    if (k.rot) {
      const cos = Math.cos(k.rot), sin = Math.sin(k.rot);
      [dx, dy] = [dx * cos - dy * sin, dx * sin + dy * cos];
    }
    return [E.W / 2 + dx, E.H / 2 + dy];
  };

  /* --------------------------------------------------------------- paper */
  function buildPaper() {
    const size = 256;
    const off = document.createElement('canvas');
    off.width = off.height = size;
    const c = off.getContext('2d');
    const img = c.createImageData(size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 120 + Math.floor(E.hash(i * 0.017) * 135);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 26;
    }
    c.putImageData(img, 0, 0);
    return off;
  }

  /** Grain + vignette over the whole frame, drawn last (cached pattern & gradient). */
  E.paper = function (o) {
    o = o || {};
    if (!E._paper) E._paper = buildPaper();
    const c = E.ctx;
    const grain = o.grain == null ? 0.5 : o.grain;
    if (grain > 0.001) {
      if (!E._paperPattern || E._paperPatternCtx !== c) {
        E._paperPattern = c.createPattern(E._paper, 'repeat');
        E._paperPatternCtx = c;
      }
      c.save();
      c.globalAlpha = grain;
      c.fillStyle = E._paperPattern;
      c.fillRect(0, 0, E.W, E.H);
      c.restore();
    }

    if (o.vignette !== false) {
      if (!E._vignetteGrad || E._vignetteCtx !== c || E._vignetteW !== E.W || E._vignetteH !== E.H) {
        const g = c.createRadialGradient(E.W / 2, E.H * 0.45, E.H * 0.25, E.W / 2, E.H * 0.5, E.H * 0.78);
        g.addColorStop(0, 'rgba(27,25,21,0)');
        g.addColorStop(1, 'rgba(27,25,21,0.22)');
        E._vignetteGrad = g;
        E._vignetteCtx = c;
        E._vignetteW = E.W;
        E._vignetteH = E.H;
      }
      c.save();
      c.fillStyle = E._vignetteGrad;
      c.fillRect(0, 0, E.W, E.H);
      c.restore();
    }
  };

  /* ------------------------------------------------------------ captions */
  E.FONT = '800 64px "Segoe UI", system-ui, -apple-system, Arial, sans-serif';

  /**
   * caption — the headline that sits in the lower third. Max 2 lines.
   * Drawn in SCREEN space: call it after camEnd().
   */
  E.caption = function (text, o) {
    o = o || {};
    const c = E.ctx;
    const lines = Array.isArray(text) ? text : [text];
    const size = o.size || 64;
    const x = o.x == null ? E.W / 2 : o.x;
    const y = o.y == null ? 1560 : o.y;
    const lh = size * 1.24;

    c.save();
    c.textAlign = o.align || 'center';
    c.textBaseline = 'middle';
    c.font = `800 ${size}px "Segoe UI", system-ui, -apple-system, Arial, sans-serif`;
    c.lineJoin = 'round';
    c.miterLimit = 2;

    lines.forEach((ln, i) => {
      const yy = y + i * lh;
      const alpha = o.alpha == null ? 1 : o.alpha;
      c.globalAlpha = alpha;
      c.strokeStyle = o.stroke || E.PAL.ink;
      c.lineWidth = o.strokeW || 14;
      c.strokeText(ln, x, yy);
      c.fillStyle = o.fill || E.PAL.cream;
      c.fillText(ln, x, yy);
    });
    c.restore();
  };

  /** A small kicker / brand mark. */
  E.kicker = function (text, o) {
    o = o || {};
    const c = E.ctx;
    c.save();
    c.textAlign = o.align || 'center';
    c.textBaseline = 'middle';
    c.font = `800 ${o.size || 30}px "Segoe UI", system-ui, -apple-system, Arial, sans-serif`;
    if (o.spacing != null) c.letterSpacing = o.spacing + 'px';
    if (o.alpha != null) c.globalAlpha = o.alpha;
    c.fillStyle = o.fill || E.PAL.cream;
    if (o.stroke) {
      c.strokeStyle = o.stroke;
      c.lineWidth = o.strokeW || 8;
      c.strokeText(text, o.x == null ? E.W / 2 : o.x, o.y == null ? 1800 : o.y);
    }
    c.fillText(text, o.x == null ? E.W / 2 : o.x, o.y == null ? 1800 : o.y);
    c.restore();
  };

  /* --------------------------------------------------------------- props */
  /** Steam puffs rising from a point — deterministic, loops. */
  E.steam = function (x, y, u, t, o) {
    o = o || {};
    const n = o.n || 3;
    for (let i = 0; i < n; i++) {
      const ph = E.frac(t * (o.speed || 0.55) + i / n);
      const yy = y - ph * u * 2.2;
      const xx = x + Math.sin((ph + i) * 6.0) * u * 0.28;
      const r = u * (0.16 + ph * 0.28);
      const a = (1 - ph) * (o.alpha == null ? 0.55 : o.alpha);
      E.circle(xx, yy, r, { fill: o.fill || E.PAL.cream, ink: null, alpha: a, seed: 40 + i });
    }
  };

  /* ------------------------------------------------------------- helpers */
  E.rad = (d) => (d * Math.PI) / 180;

  /** Point at `len` from (x,y), `deg` from straight down, rotating toward +x. */
  E.joint = function (x, y, deg, len) {
    const a = E.rad(deg);
    return [x + Math.sin(a) * len, y + Math.cos(a) * len];
  };
})();

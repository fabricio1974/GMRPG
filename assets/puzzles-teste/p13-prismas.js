(() => {
  "use strict";

  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook } = CORE;

  const svg = $("pri-svg");
  const canvas = $("pri-canvas");
  if (!svg || !canvas) return;
  const ctx = canvas.getContext("2d");

  /* =========================================================================
     MATHEMATICAL INVARIANTS (VERIFIED UNIQUE OUT OF 64 STATES)
     ========================================================================= */
  const W = 960;
  const H = 640;

  const EMITTER_X = 92;
  const SPLITTER_X = 240;
  const GEM_X = 815;

  const EMITTERS = [
    {
      id: "R",
      name: "Vermelho",
      short: "V",
      y: 148,
      hex: "#ff4646",
      core: "#ffd4d0",
      deep: "#7a1212",
      rgb: [255, 36, 26],
      bloomRgb: [235, 22, 18]
    },
    {
      id: "G",
      name: "Verde",
      short: "Vd",
      y: 320,
      hex: "#32e685",
      core: "#d4ffe9",
      deep: "#0f6938",
      rgb: [24, 232, 82],
      bloomRgb: [16, 204, 68]
    },
    {
      id: "B",
      name: "Azul",
      short: "Az",
      y: 492,
      hex: "#3d9eff",
      core: "#d6ecff",
      deep: "#123b82",
      rgb: [48, 96, 255],
      bloomRgb: [30, 74, 240]
    }
  ];
  const EMITTER_BY_ID = Object.fromEntries(EMITTERS.map(e => [e.id, e]));

  const GEMS = [
    {
      index: 0,
      id: "ouro",
      name: "Ouro",
      label: "OURO",
      y: 148,
      target: { R: true, G: true, B: false },
      targetKey: "110",
      formula: ["R", "G"],
      formulaText: "Vermelho + Verde",
      ringHex: "#ffd24c",
      ringDeep: "#9e6312",
      haloRgb: [255, 214, 72]
    },
    {
      index: 1,
      id: "ciano",
      name: "Ciano",
      label: "CIANO",
      y: 320,
      target: { R: false, G: true, B: true },
      targetKey: "011",
      formula: ["G", "B"],
      formulaText: "Verde + Azul",
      ringHex: "#36f0e8",
      ringDeep: "#127585",
      haloRgb: [58, 244, 238]
    },
    {
      index: 2,
      id: "purpura",
      name: "Púrpura",
      label: "PÚRPURA",
      y: 492,
      target: { R: true, G: false, B: true },
      targetKey: "101",
      formula: ["R", "B"],
      formulaText: "Vermelho + Azul",
      ringHex: "#d95aff",
      ringDeep: "#6e1b9e",
      haloRgb: [222, 92, 255]
    }
  ];

  const DEFLECTORS = [
    { id: 0, color: "R", branch: 1, x: 420, y: 110, targets: [0, 1] },
    { id: 1, color: "R", branch: 2, x: 560, y: 198, targets: [1, 2] },
    { id: 2, color: "G", branch: 1, x: 420, y: 278, targets: [0, 2] },
    { id: 3, color: "G", branch: 2, x: 560, y: 366, targets: [1, 2] },
    { id: 4, color: "B", branch: 1, x: 420, y: 448, targets: [0, 1] },
    { id: 5, color: "B", branch: 2, x: 560, y: 534, targets: [0, 2] }
  ];

  // Exact verified unique solution: [0, 1, 0, 0, 1, 1]
  // Initial scrambled state (all 6 flipped from solution):
  const INIT_STATE = [1, 0, 1, 1, 0, 0];

  // True additive RGB palette for dynamic faceted altar gems
  const MIX_PALETTE = {
    "000": {
      name: "Apagada",
      table: "#1c232d",
      light: "#2d3746",
      mid: "#181f28",
      dark: "#0d1118",
      core: "#2c3645",
      stroke: "#485466",
      rgb: [36, 44, 58],
      intensity: 0
    },
    "100": {
      name: "Vermelho",
      table: "#ff726a",
      light: "#ff4842",
      mid: "#cc1e1e",
      dark: "#630b0e",
      core: "#ffd8d2",
      stroke: "#ff8c84",
      rgb: [255, 52, 42],
      intensity: 0.72
    },
    "010": {
      name: "Verde",
      table: "#6dffaf",
      light: "#32e884",
      mid: "#139c50",
      dark: "#094725",
      core: "#dcffec",
      stroke: "#82ffc0",
      rgb: [36, 236, 118],
      intensity: 0.72
    },
    "001": {
      name: "Azul",
      table: "#7cc0ff",
      light: "#3d9cff",
      mid: "#1a56cc",
      dark: "#0b2466",
      core: "#dceeff",
      stroke: "#8ecaff",
      rgb: [56, 134, 255],
      intensity: 0.72
    },
    "110": {
      name: "Ouro",
      table: "#fff199",
      light: "#ffd94a",
      mid: "#d69412",
      dark: "#6b4104",
      core: "#fffbe0",
      stroke: "#ffe885",
      rgb: [255, 220, 74],
      intensity: 0.96
    },
    "011": {
      name: "Ciano",
      table: "#a6fffb",
      light: "#38f5ec",
      mid: "#0fa4b8",
      dark: "#074b5c",
      core: "#e6fffe",
      stroke: "#9efcf8",
      rgb: [54, 245, 240],
      intensity: 0.96
    },
    "101": {
      name: "Púrpura",
      table: "#f2a8ff",
      light: "#dc5cff",
      mid: "#8f22c9",
      dark: "#420b66",
      core: "#fae6ff",
      stroke: "#eca1ff",
      rgb: [222, 86, 255],
      intensity: 0.96
    },
    "111": {
      name: "Branco (excesso)",
      table: "#ffffff",
      light: "#edf5ff",
      mid: "#b9cce0",
      dark: "#687a91",
      core: "#ffffff",
      stroke: "#ffffff",
      rgb: [255, 252, 248],
      intensity: 1.05
    }
  };

  const HINTS = [
    "Observe o que cada gema precisa evitar: o Ouro (Vermelho + Verde) rejeita o Azul; o Ciano (Verde + Azul) rejeita o Vermelho; e a Púrpura (Vermelho + Azul) rejeita o Verde.",
    "Pela regra de exclusão, os dois defletores azuis devem fugir do Ouro (apontando para Ciano e Púrpura), os dois vermelhos devem fugir do Ciano (Ouro e Púrpura) e os dois verdes devem fugir da Púrpura (Ouro e Ciano).",
    "Todos os seis defletores começam voltados para o alvo errado. Inverta cada um deles uma única vez: vermelhos para Ouro e Púrpura, verdes para Ouro e Ciano, e azuis para Ciano e Púrpura."
  ];

  const reducedMotionQuery = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => Boolean(reducedMotionQuery && reducedMotionQuery.matches);

  /* =========================================================================
     OPTICAL GEOMETRY HELPERS
     ========================================================================= */
  const RAD2DEG = 180 / Math.PI;

  function computeDeflectorAngles(def, stateBit) {
    const em = EMITTER_BY_ID[def.color];
    const gem = GEMS[def.targets[stateBit]];

    // Unit vector FROM splitter TO deflector
    const inDx = def.x - SPLITTER_X;
    const inDy = def.y - em.y;
    const inLen = Math.hypot(inDx, inDy) || 1;
    const uxIn = inDx / inLen;
    const uyIn = inDy / inLen;

    // Unit vector FROM deflector TO target gem
    const outDx = GEM_X - def.x;
    const outDy = gem.y - def.y;
    const outLen = Math.hypot(outDx, outDy) || 1;
    const uxOut = outDx / outLen;
    const uyOut = outDy / outLen;

    // Optical surface normal bisects (-uIn) and (uOut)
    const nx = uxOut - uxIn;
    const ny = uyOut - uyIn;
    const normalAngle = Math.atan2(ny, nx);
    // Mirror reflective plane is perpendicular to normal
    const mirrorDeg = (normalAngle + Math.PI / 2) * RAD2DEG;
    const outDeg = Math.atan2(uyOut, uxOut) * RAD2DEG;

    return {
      mirrorDeg,
      outDeg,
      outRad: Math.atan2(uyOut, uxOut),
      gemY: gem.y
    };
  }

  function shortestAngleDelta(fromDeg, toDeg) {
    let d = ((toDeg - fromDeg + 540) % 360) - 180;
    if (d < -180) d += 360;
    return d;
  }

  function easeOutBackSoft(t) {
    const c1 = 1.15;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function regularPolygonPoints(cx, cy, r, sides, rotDeg = 0) {
    const pts = [];
    const rot = (rotDeg * Math.PI) / 180;
    for (let i = 0; i < sides; i++) {
      const a = rot + (i * Math.PI * 2) / sides;
      pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
    }
    return pts.join(" ");
  }

  /* =========================================================================
     STATE
     ========================================================================= */
  let state = [...INIT_STATE];
  let moves = 0;
  let hintsShown = 0;
  let won = false;
  let prevMatched = [false, false, false];

  let gemEval = GEMS.map(() => ({
    counts: { R: 0, G: 0, B: 0 },
    key: "000",
    matched: false,
    palette: MIX_PALETTE["000"]
  }));

  // Persistent SVG element references
  const deflectorRefs = [];
  const gemRefs = [];

  // Canvas2D animation & atmospheric particle state
  let tabActive = false;
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;
  const ripples = [];
  const dustMotes = [];
  const gemSparks = [];

  function initParticles() {
    const rnd = mulberry32(130977);
    dustMotes.length = 0;
    for (let i = 0; i < 46; i++) {
      dustMotes.push({
        x: 78 + rnd() * (W - 156),
        y: 52 + rnd() * (H - 104),
        vx: (rnd() - 0.5) * 7.2,
        vy: (rnd() - 0.5) * 5.6,
        r: 1.0 + rnd() * 1.6,
        phase: rnd() * Math.PI * 2,
        speed: 0.8 + rnd() * 1.4
      });
    }

    gemSparks.length = 0;
    GEMS.forEach((gem, gi) => {
      for (let i = 0; i < 12; i++) {
        gemSparks.push(resetGemSpark({ gemIdx: gi, gx: GEM_X, gy: gem.y }, rnd, true));
      }
    });
  }

  function resetGemSpark(sp, rndFn, stagger = false) {
    const r = rndFn || Math.random;
    const ang = r() * Math.PI * 2;
    const rad = 18 + r() * 24;
    sp.x = sp.gx + Math.cos(ang) * rad;
    sp.y = sp.gy + Math.sin(ang) * rad;
    sp.vx = Math.cos(ang) * (8 + r() * 12);
    sp.vy = Math.sin(ang) * (8 + r() * 12) - (8 + r() * 14);
    sp.life = 0.85 + r() * 0.95;
    sp.age = stagger ? r() * sp.life : 0;
    sp.size = 1.2 + r() * 1.8;
    return sp;
  }

  /* =========================================================================
     EVALUATE OPTICAL STATE
     ========================================================================= */
  function evaluateGems() {
    const next = GEMS.map(() => ({
      counts: { R: 0, G: 0, B: 0 },
      key: "000",
      matched: false,
      palette: MIX_PALETTE["000"]
    }));

    DEFLECTORS.forEach((def, idx) => {
      const targetGemIdx = def.targets[state[idx]];
      next[targetGemIdx].counts[def.color]++;
    });

    next.forEach((entry, gi) => {
      const hasR = entry.counts.R > 0;
      const hasG = entry.counts.G > 0;
      const hasB = entry.counts.B > 0;
      entry.key = `${hasR ? 1 : 0}${hasG ? 1 : 0}${hasB ? 1 : 0}`;
      entry.palette = MIX_PALETTE[entry.key];
      const tgt = GEMS[gi].target;
      entry.matched = hasR === tgt.R && hasG === tgt.G && hasB === tgt.B;
    });

    return next;
  }

  /* =========================================================================
     BUILD STAINED-GLASS CATHEDRAL APSE SVG (BUILT ONCE)
     ========================================================================= */
  function buildDefs(defs) {
    const style = sv("style", {}, defs);
    style.textContent = `
      .pri-deflector { cursor: pointer; outline: none; }
      .pri-deflector .pri-hover-ring { opacity: 0; transition: opacity 160ms ease; }
      .pri-deflector:hover .pri-hover-ring,
      .pri-deflector:focus-visible .pri-hover-ring { opacity: 1; }
      .pri-deflector .pri-focus-ring { opacity: 0; transition: opacity 140ms ease; }
      .pri-deflector:focus-visible .pri-focus-ring { opacity: 1; }
      .pri-gem-halo { transition: opacity 320ms ease; }
      .pri-gem-seal { transition: opacity 280ms ease; }
      .pri-gem-facet { transition: fill 240ms ease, opacity 240ms ease; }
      .pri-detent-glow { transition: opacity 200ms ease; }
      @media (prefers-reduced-motion: reduce) {
        .pri-deflector .pri-hover-ring,
        .pri-gem-halo,
        .pri-gem-seal,
        .pri-gem-facet,
        .pri-detent-glow { transition: none !important; }
      }
    `;

    // Midnight-obsidian color-grading filter (~52% brightness with rich cool shadow depth)
    const obs = sv("filter", { id: "pri-obsidian-grade", x: "0%", y: "0%", width: "100%", height: "100%" }, defs);
    sv("feColorMatrix", {
      type: "matrix",
      values: "0.45 0 0 0 -0.025  0 0.48 0 0 -0.02  0 0 0.58 0 -0.01  0 0 0 1 0"
    }, obs);

    // Subtle crystal glow filter
    const cGlow = sv("filter", { id: "pri-crystal-glow", x: "-55%", y: "-55%", width: "210%", height: "210%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "4.5", result: "b" }, cGlow);
    const cgMerge = sv("feMerge", {}, cGlow);
    sv("feMergeNode", { in: "b" }, cgMerge);
    sv("feMergeNode", { in: "SourceGraphic" }, cgMerge);

    // Chamber chiaroscuro vignette
    const vig = sv("radialGradient", { id: "pri-vignette", cx: "50%", cy: "50%", r: "66%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#05070d", "stop-opacity": "0.14" }, vig);
    sv("stop", { offset: "68%", "stop-color": "#05070c", "stop-opacity": "0.34" }, vig);
    sv("stop", { offset: "100%", "stop-color": "#030408", "stop-opacity": "0.74" }, vig);

    // Dark obsidian stone wall gradient for left & right sanctuary recesses
    const wallL = sv("linearGradient", { id: "pri-wall-left", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#080b12", "stop-opacity": "0.92" }, wallL);
    sv("stop", { offset: "72%", "stop-color": "#111622", "stop-opacity": "0.78" }, wallL);
    sv("stop", { offset: "100%", "stop-color": "#111622", "stop-opacity": "0" }, wallL);

    const wallR = sv("linearGradient", { id: "pri-wall-right", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#101420", "stop-opacity": "0" }, wallR);
    sv("stop", { offset: "26%", "stop-color": "#0e121c", "stop-opacity": "0.76" }, wallR);
    sv("stop", { offset: "100%", "stop-color": "#06080e", "stop-opacity": "0.94" }, wallR);

    // Deflector recessed slate socket well
    const well = sv("radialGradient", { id: "pri-socket-well", cx: "50%", cy: "46%", r: "54%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#090d14" }, well);
    sv("stop", { offset: "68%", "stop-color": "#131b26" }, well);
    sv("stop", { offset: "92%", "stop-color": "#1f2a38" }, well);
    sv("stop", { offset: "100%", "stop-color": "#070a0f" }, well);

    // Polished silvered prism mirror blade gradient
    const silver = sv("linearGradient", { id: "pri-silver-blade", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffffff" }, silver);
    sv("stop", { offset: "28%", "stop-color": "#cde1f2" }, silver);
    sv("stop", { offset: "54%", "stop-color": "#f6fbff" }, silver);
    sv("stop", { offset: "80%", "stop-color": "#829bb0" }, silver);
    sv("stop", { offset: "100%", "stop-color": "#dceaf5" }, silver);

    // Hammered gold trim gradient
    const goldTrim = sv("linearGradient", { id: "pri-gold-trim", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f5d792" }, goldTrim);
    sv("stop", { offset: "48%", "stop-color": "#c98e38" }, goldTrim);
    sv("stop", { offset: "100%", "stop-color": "#6b4313" }, goldTrim);

    // Quartz splitter crystal facets
    const qzA = sv("linearGradient", { id: "pri-quartz-a", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f5fcff", "stop-opacity": "0.88" }, qzA);
    sv("stop", { offset: "55%", "stop-color": "#a8c9e0", "stop-opacity": "0.52" }, qzA);
    sv("stop", { offset: "100%", "stop-color": "#4c6c87", "stop-opacity": "0.62" }, qzA);

    const qzB = sv("linearGradient", { id: "pri-quartz-b", x1: "100%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#dff4ff", "stop-opacity": "0.78" }, qzB);
    sv("stop", { offset: "100%", "stop-color": "#2f475e", "stop-opacity": "0.72" }, qzB);

    // Clip all decorative cathedral apse floor inlays strictly inside the inner hammered-bronze sanctuary frame
    const apseClip = sv("clipPath", { id: "pri-apse-clip" }, defs);
    sv("rect", { x: 24, y: 24, width: W - 48, height: H - 48, rx: 4 }, apseClip);

    // Emitter stained-alabaster gradients + cabochon jewel gradients
    EMITTERS.forEach(em => {
      const eg = sv("radialGradient", { id: `pri-emit-${em.id}`, cx: "55%", cy: "50%", r: "65%" }, defs);
      sv("stop", { offset: "0%", "stop-color": em.core }, eg);
      sv("stop", { offset: "45%", "stop-color": em.hex }, eg);
      sv("stop", { offset: "100%", "stop-color": em.deep }, eg);

      const jg = sv("radialGradient", { id: `pri-jewel-${em.id}`, cx: "34%", cy: "30%", r: "68%" }, defs);
      sv("stop", { offset: "0%", "stop-color": "#ffffff" }, jg);
      sv("stop", { offset: "28%", "stop-color": em.core }, jg);
      sv("stop", { offset: "65%", "stop-color": em.hex }, jg);
      sv("stop", { offset: "100%", "stop-color": em.deep }, jg);
    });
  }

  function buildApseBackdrop(root) {
    const bgG = sv("g", { id: "pri-backdrop" }, root);

    // Obsidian-graded painted stone chamber
    sv("rect", { x: 0, y: 0, width: W, height: H, fill: "#070910" }, bgG);
    sv("image", {
      href: "./assets/puzzles-teste/camara-espelhos.jpg",
      x: 0,
      y: 0,
      width: W,
      height: H,
      preserveAspectRatio: "xMidYMid slice",
      filter: "url(#pri-obsidian-grade)"
    }, bgG);

    // Subtle dark apse shadow walls on left and right
    sv("rect", { x: 0, y: 0, width: 170, height: H, fill: "url(#pri-wall-left)" }, bgG);
    sv("rect", { x: 710, y: 0, width: 250, height: H, fill: "url(#pri-wall-right)" }, bgG);
    sv("rect", { x: 0, y: 0, width: W, height: H, fill: "url(#pri-vignette)" }, bgG);

    // Antique bronze geometric sanctuary floor inlays (strictly clipped inside the bronze sanctuary frame!)
    const inlay = sv("g", { opacity: "0.24", "clip-path": "url(#pri-apse-clip)" }, bgG);

    // Concentric sanctuary apse arcs radiating from the altar side
    [220, 340, 470, 610].forEach((rad, i) => {
      sv("circle", {
        cx: GEM_X + 60,
        cy: H / 2,
        r: rad,
        fill: "none",
        stroke: i % 2 === 0 ? "#c98d3c" : "#8a6834",
        "stroke-width": i === 1 ? "1.6" : "1",
        "stroke-dasharray": i === 2 ? "6 9" : "none"
      }, inlay);
    });

    // Subtle horizontal optical axis channels (left emitter to splitter)
    EMITTERS.forEach(em => {
      sv("line", {
        x1: EMITTER_X + 18,
        y1: em.y,
        x2: SPLITTER_X - 24,
        y2: em.y,
        stroke: "#c98d3c",
        "stroke-width": "2",
        "stroke-dasharray": "4 6",
        opacity: "0.55"
      }, inlay);
    });

    // Subtle brass floor grooves from splitters to deflectors
    DEFLECTORS.forEach(def => {
      const em = EMITTER_BY_ID[def.color];
      sv("line", {
        x1: SPLITTER_X,
        y1: em.y,
        x2: def.x,
        y2: def.y,
        stroke: "#c98d3c",
        "stroke-width": "1.25",
        "stroke-dasharray": "3 7",
        opacity: "0.45"
      }, inlay);
    });

    // Faint vertical bronze inlay bars connecting deflector columns & altar column
    sv("line", { x1: SPLITTER_X, y1: 58, x2: SPLITTER_X, y2: H - 58, stroke: "#9e7334", "stroke-width": "1", opacity: "0.38" }, inlay);
    sv("line", { x1: 420, y1: 44, x2: 420, y2: H - 44, stroke: "#8f6930", "stroke-width": "0.9", "stroke-dasharray": "2 8", opacity: "0.35" }, inlay);
    sv("line", { x1: 560, y1: 44, x2: 560, y2: H - 44, stroke: "#8f6930", "stroke-width": "0.9", "stroke-dasharray": "2 8", opacity: "0.35" }, inlay);
    sv("line", { x1: GEM_X, y1: 44, x2: GEM_X, y2: H - 44, stroke: "#c98d3c", "stroke-width": "1.3", opacity: "0.45" }, inlay);

    // Carved obsidian altar dais along right apse behind the 3 gems
    const dais = sv("g", { filter: "url(#f-cast-shadow)" }, bgG);
    sv("path", {
      d: `M 744,36 Q 718,${H / 2} 744,${H - 36} L 934,${H - 36} L 934,36 Z`,
      fill: "url(#pat-verdigris)",
      opacity: "0.32"
    }, dais);
    sv("path", {
      d: `M 744,36 Q 718,${H / 2} 744,${H - 36}`,
      fill: "none",
      stroke: "url(#pri-gold-trim)",
      "stroke-width": "2.4",
      opacity: "0.68"
    }, dais);
    sv("path", {
      d: `M 754,48 Q 731,${H / 2} 754,${H - 48}`,
      fill: "none",
      stroke: "#c98d3c",
      "stroke-width": "0.9",
      opacity: "0.38"
    }, dais);

    // Outer hammered-bronze cathedral sanctuary frame border
    sv("rect", {
      x: 16,
      y: 16,
      width: W - 32,
      height: H - 32,
      rx: 6,
      fill: "none",
      stroke: "url(#pri-gold-trim)",
      "stroke-width": "1.8",
      opacity: "0.52"
    }, bgG);
    sv("rect", {
      x: 24,
      y: 24,
      width: W - 48,
      height: H - 48,
      rx: 4,
      fill: "none",
      stroke: "#c98d3c",
      "stroke-width": "0.8",
      opacity: "0.28"
    }, bgG);

    // Decorative corner bronze bosses
    [[24, 24], [W - 24, 24], [24, H - 24], [W - 24, H - 24]].forEach(([bx, by]) => {
      sv("circle", { cx: bx, cy: by, r: 5.5, fill: "url(#pat-bronze)", stroke: "#e8be72", "stroke-width": "1" }, bgG);
      sv("circle", { cx: bx, cy: by, r: 2, fill: "#f5d792" }, bgG);
    });
  }

  function buildEmitters(root) {
    const g = sv("g", { id: "pri-emitters" }, root);

    EMITTERS.forEach(em => {
      const eg = sv("g", { transform: `translate(${EMITTER_X}, ${em.y})` }, g);

      // Architectural stone-and-bronze cathedral lancet arch housing
      const archG = sv("g", { filter: "url(#f-cast-shadow)" }, eg);

      // Outer bronze frame plate
      sv("path", {
        d: "M -46,-46 L 8,-46 Q 26,-46 26,-26 L 26,26 Q 26,46 8,46 L -46,46 Z",
        fill: "url(#pat-bronze)",
        stroke: "#e2b462",
        "stroke-width": "1.6",
        filter: "url(#f-bronze-bevel)"
      }, archG);

      // Dark carved recess around the alabaster lancet
      sv("path", {
        d: "M -38,-36 L 4,-36 Q 17,-36 17,-20 L 17,20 Q 17,36 4,36 L -38,36 Z",
        fill: "#090c12",
        stroke: "#422d14",
        "stroke-width": "1.4"
      }, archG);

      // Glowing stained-alabaster window crystal
      sv("path", {
        d: "M -31,-29 L 1,-29 Q 11,-29 11,-15 L 11,15 Q 11,29 1,29 L -31,29 Z",
        fill: `url(#pri-emit-${em.id})`,
        stroke: em.core,
        "stroke-width": "1.2",
        filter: "url(#pri-crystal-glow)"
      }, archG);

      // Subtle cathedral leaded-bronze lattice mullions over alabaster glass
      sv("path", {
        d: "M -18,-29 L -18,29 M -6,-29 L -6,29 M -31,-10 L 11,-10 M -31,10 L 11,10",
        stroke: "#261708",
        "stroke-width": "1.35",
        opacity: "0.52"
      }, archG);

      // Intense vertical optical aperture slit facing east toward the splitter
      sv("rect", {
        x: 6,
        y: -14,
        width: 7,
        height: 28,
        rx: 3.5,
        fill: em.core,
        opacity: "0.94"
      }, archG);

      // Bronze rivets on arch corners
      [[-39, -39], [-39, 39], [16, -38], [16, 38]].forEach(([rx, ry]) => {
        sv("circle", { cx: rx, cy: ry, r: 2.6, fill: "#f0ca7d", stroke: "#4a2e0d", "stroke-width": "0.8" }, archG);
      });

      // Clean widened carved plaque below arch (generous dot-to-text spacing + crisp 375px mobile legibility)
      const pl = sv("g", { transform: "translate(-2, 62)" }, eg);
      sv("rect", {
        x: -61,
        y: -14,
        width: 122,
        height: 28,
        rx: 4,
        fill: "#090d14",
        stroke: "#b8843a",
        "stroke-width": "1.3",
        opacity: "0.95"
      }, pl);
      sv("circle", { cx: -49, cy: 0, r: 4.4, fill: em.hex, stroke: em.core, "stroke-width": "0.8" }, pl);
      const txt = sv("text", {
        x: 9,
        y: 5,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "14",
        "font-weight": "700",
        "letter-spacing": "0.05em",
        fill: "#f5ead4"
      }, pl);
      txt.textContent = em.name.toUpperCase();
    });
  }

  function buildSplitters(root) {
    const g = sv("g", { id: "pri-splitters" }, root);

    EMITTERS.forEach(em => {
      const sg = sv("g", { transform: `translate(${SPLITTER_X}, ${em.y})` }, g);

      // Octagonal hammered-bronze floor plinth
      const plinth = sv("g", { filter: "url(#f-cast-shadow)" }, sg);
      sv("polygon", {
        points: regularPolygonPoints(0, 0, 34, 8, 22.5),
        fill: "url(#pat-bronze)",
        stroke: "#e6ba6b",
        "stroke-width": "1.4",
        filter: "url(#f-bronze-bevel)"
      }, plinth);
      sv("polygon", {
        points: regularPolygonPoints(0, 0, 27, 8, 22.5),
        fill: "#0b1018",
        stroke: "#5c3f1c",
        "stroke-width": "1.1"
      }, plinth);

      // 4 miniature bronze corner clamps gripping the quartz crystal
      [45, 135, 225, 315].forEach(deg => {
        const rad = (deg * Math.PI) / 180;
        const cx = Math.cos(rad) * 24.5;
        const cy = Math.sin(rad) * 24.5;
        sv("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: 3.1, fill: "#ebd094", stroke: "#523511", "stroke-width": "0.8" }, plinth);
      });

      // Sculpted hexagonal quartz crystal prism (6 beveled facets + inner table)
      const outerPts = [];
      const innerPts = [];
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        outerPts.push([Math.cos(a) * 23, Math.sin(a) * 23]);
        innerPts.push([Math.cos(a) * 11, Math.sin(a) * 11]);
      }

      const facetFills = [
        "url(#pri-quartz-a)",
        "url(#pri-quartz-b)",
        "url(#pri-quartz-a)",
        "url(#pri-quartz-b)",
        "url(#pri-quartz-a)",
        "url(#pri-quartz-b)"
      ];

      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6;
        const pts = [
          outerPts[i], outerPts[j], innerPts[j], innerPts[i]
        ].map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
        sv("polygon", {
          points: pts,
          fill: facetFills[i],
          stroke: "#d8f0ff",
          "stroke-width": "0.75",
          "stroke-opacity": "0.65"
        }, sg);
      }

      // Inner chromatic refraction core tinted by emitter color
      sv("polygon", {
        points: innerPts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" "),
        fill: em.hex,
        opacity: "0.72",
        stroke: "#ffffff",
        "stroke-width": "1",
        filter: "url(#pri-crystal-glow)"
      }, sg);

      // Specular highlight ridge across the quartz prism
      sv("polygon", {
        points: `${outerPts[5][0].toFixed(1)},${outerPts[5][1].toFixed(1)} ${outerPts[0][0].toFixed(1)},${outerPts[0][1].toFixed(1)} ${innerPts[0][0].toFixed(1)},${innerPts[0][1].toFixed(1)} ${innerPts[5][0].toFixed(1)},${innerPts[5][1].toFixed(1)}`,
        fill: "#ffffff",
        opacity: "0.28"
      }, sg);
      sv("circle", { cx: 0, cy: 0, r: 4.2, fill: em.core, opacity: "0.92" }, sg);
    });
  }

  function buildDeflectors(root) {
    const g = sv("g", { id: "pri-deflectors" }, root);
    deflectorRefs.length = 0;

    DEFLECTORS.forEach((def, idx) => {
      const em = EMITTER_BY_ID[def.color];
      const ang0 = computeDeflectorAngles(def, 0);
      const ang1 = computeDeflectorAngles(def, 1);
      const curBit = state[idx];
      const curAng = curBit === 0 ? ang0 : ang1;

      const dg = sv("g", {
        class: "pri-deflector",
        transform: `translate(${def.x}, ${def.y})`,
        tabindex: "0",
        role: "button"
      }, g);

      // Generous invisible touch hit target (r=58 => >=44px even on 360px mobile, zero overlap!)
      sv("circle", { cx: 0, cy: 0, r: 58, fill: "transparent" }, dg);

      // Hover & Focus gilded rings
      sv("circle", {
        class: "pri-hover-ring",
        cx: 0,
        cy: 0,
        r: 45,
        fill: "none",
        stroke: "#f6d78e",
        "stroke-width": "2.2",
        "stroke-dasharray": "5 4",
        opacity: "0"
      }, dg);
      sv("circle", {
        class: "pri-focus-ring",
        cx: 0,
        cy: 0,
        r: 49,
        fill: "none",
        stroke: "#fff2c6",
        "stroke-width": "2.4",
        opacity: "0"
      }, dg);

      // Fixed hammered-bronze floor socket
      const sock = sv("g", { filter: "url(#f-cast-shadow)" }, dg);
      sv("circle", {
        cx: 0,
        cy: 0,
        r: 38,
        fill: "url(#pat-bronze)",
        stroke: "#e8be70",
        "stroke-width": "1.6",
        filter: "url(#f-bronze-bevel)"
      }, sock);

      // Inner color-coded enamel whisper ring on the bronze rim
      sv("circle", {
        cx: 0,
        cy: 0,
        r: 31.5,
        fill: "none",
        stroke: em.hex,
        "stroke-width": "1.6",
        opacity: "0.52"
      }, sock);

      // Recessed dark slate rotary well
      sv("circle", {
        cx: 0,
        cy: 0,
        r: 29,
        fill: "url(#pri-socket-well)",
        stroke: "#3c2810",
        "stroke-width": "1.4"
      }, sock);

      // 8 engraved brass compass ticks inside the well
      for (let t = 0; t < 8; t++) {
        const a = (t * Math.PI) / 4;
        sv("line", {
          x1: (Math.cos(a) * 23).toFixed(1),
          y1: (Math.sin(a) * 23).toFixed(1),
          x2: (Math.cos(a) * 27.5).toFixed(1),
          y2: (Math.sin(a) * 27.5).toFixed(1),
          stroke: "#c98d3c",
          "stroke-width": "1",
          opacity: "0.42"
        }, sock);
      }

      // Two engraved rim detent stops marking the two exact target aim directions
      const detentStops = [ang0, ang1].map((ang, sIdx) => {
        const rx = Math.cos(ang.outRad) * 35.5;
        const ry = Math.sin(ang.outRad) * 35.5;
        const targetGem = GEMS[def.targets[sIdx]];

        // Small brass notch housing
        sv("circle", {
          cx: rx.toFixed(1),
          cy: ry.toFixed(1),
          r: 5.4,
          fill: "#121720",
          stroke: "#d8a450",
          "stroke-width": "1.1"
        }, sock);

        // Glowing target-tinted pip (lights up strongly when active!)
        const pip = sv("circle", {
          class: "pri-detent-glow",
          cx: rx.toFixed(1),
          cy: ry.toFixed(1),
          r: 3.4,
          fill: targetGem.ringHex,
          opacity: curBit === sIdx ? "1" : "0.34"
        }, sock);

        return { pip, rx, ry };
      });

      // Rotating bronze collimator pointer (points directly along outgoing ray toward target gem)
      const pointerG = sv("g", {
        transform: `rotate(${curAng.outDeg.toFixed(2)})`
      }, dg);

      // Aiming bronze beak / optical aperture fin
      sv("path", {
        d: "M 14,-5 L 32,0 L 14,5 L 18,0 Z",
        fill: "url(#pri-gold-trim)",
        stroke: "#fff0c4",
        "stroke-width": "0.8",
        opacity: "0.94"
      }, pointerG);

      // Subtle glowing guide tip on collimator beak
      sv("circle", {
        cx: 27,
        cy: 0,
        r: 2.3,
        fill: em.core,
        opacity: "0.95"
      }, pointerG);

      // Rotating silvered optical prism mirror blade (exact physical reflection bisector!)
      const mirrorG = sv("g", {
        transform: `rotate(${curAng.mirrorDeg.toFixed(2)})`
      }, dg);

      // Hammered bronze mirror backing cradle
      sv("rect", {
        x: -23.5,
        y: -5.4,
        width: 47,
        height: 10.8,
        rx: 3.2,
        fill: "url(#pat-bronze)",
        stroke: "#ecc476",
        "stroke-width": "1.1"
      }, mirrorG);

      // Silvered-crystal reflective face
      sv("rect", {
        x: -21,
        y: -2.4,
        width: 42,
        height: 4.8,
        rx: 1.8,
        fill: "url(#pri-silver-blade)",
        stroke: "#ffffff",
        "stroke-width": "0.7"
      }, mirrorG);

      // Chromatic sheen edge along reflective mirror face
      sv("line", {
        x1: -19,
        y1: -1.1,
        x2: 19,
        y2: -1.1,
        stroke: em.core,
        "stroke-width": "1.5",
        "stroke-linecap": "round",
        opacity: "0.85"
      }, mirrorG);

      // Central color-coded cabochon jewel pivot boss (stays upright on top of mirror)
      sv("circle", {
        cx: 0,
        cy: 0,
        r: 10.2,
        fill: "url(#pri-gold-trim)",
        stroke: "#472c0c",
        "stroke-width": "1.1"
      }, dg);
      sv("circle", {
        cx: 0,
        cy: 0,
        r: 7.4,
        fill: `url(#pri-jewel-${def.color})`,
        stroke: em.core,
        "stroke-width": "0.8"
      }, dg);
      sv("ellipse", {
        cx: -2.2,
        cy: -2.4,
        rx: 2.3,
        ry: 1.5,
        fill: "#ffffff",
        opacity: "0.78"
      }, dg);

      const ref = {
        idx,
        def,
        group: dg,
        mirrorG,
        pointerG,
        detentStops,
        ang0,
        ang1,
        // Current animated values
        curMirrorDeg: curAng.mirrorDeg,
        fromMirrorDeg: curAng.mirrorDeg,
        toMirrorDeg: curAng.mirrorDeg,
        curOutDeg: curAng.outDeg,
        fromOutDeg: curAng.outDeg,
        toOutDeg: curAng.outDeg,
        curGemY: curAng.gemY,
        fromGemY: curAng.gemY,
        toGemY: curAng.gemY,
        animStart: 0,
        animDur: 250,
        animating: false
      };

      dg.addEventListener("click", () => toggleDeflector(idx));
      dg.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          toggleDeflector(idx);
        } else if (ev.key === "ArrowDown" || ev.key === "ArrowRight") {
          ev.preventDefault();
          deflectorRefs[(idx + 1) % DEFLECTORS.length].group.focus();
        } else if (ev.key === "ArrowUp" || ev.key === "ArrowLeft") {
          ev.preventDefault();
          deflectorRefs[(idx + DEFLECTORS.length - 1) % DEFLECTORS.length].group.focus();
        }
      });

      deflectorRefs.push(ref);
    });
  }

  function buildAltarGems(root) {
    const g = sv("g", { id: "pri-gems" }, root);
    gemRefs.length = 0;

    GEMS.forEach((gem, gi) => {
      const gg = sv("g", { transform: `translate(${GEM_X}, ${gem.y})` }, g);

      // Radiant golden sacred halo (illuminates when gem matches target!)
      const haloG = sv("g", { class: "pri-gem-halo", opacity: "0", filter: "url(#f-gold-glow)" }, gg);
      sv("polygon", {
        points: regularPolygonPoints(0, 0, 54, 8, 22.5),
        fill: "none",
        stroke: gem.ringHex,
        "stroke-width": "2.4",
        opacity: "0.85"
      }, haloG);
      sv("circle", {
        cx: 0,
        cy: 0,
        r: 58,
        fill: "none",
        stroke: "#ffe596",
        "stroke-width": "1.5",
        "stroke-dasharray": "4 6",
        opacity: "0.9"
      }, haloG);

      // Ornate octagonal hammered-bronze altar bezel
      const bezelG = sv("g", { filter: "url(#f-cast-shadow)" }, gg);
      const outerBezel = sv("polygon", {
        points: regularPolygonPoints(0, 0, 46, 8, 22.5),
        fill: "url(#pat-bronze)",
        stroke: "#e8be72",
        "stroke-width": "1.8",
        filter: "url(#f-bronze-bevel)"
      }, bezelG);

      // 8 small embossed bronze rivets at octagon vertices
      for (let i = 0; i < 8; i++) {
        const a = ((22.5 + i * 45) * Math.PI) / 180;
        sv("circle", {
          cx: (Math.cos(a) * 41.2).toFixed(1),
          cy: (Math.sin(a) * 41.2).toFixed(1),
          r: 2.3,
          fill: "#f5d792",
          stroke: "#4c2f0c",
          "stroke-width": "0.7"
        }, bezelG);
      }

      // Colored Target-Ring Crown (permanent stained-enamel inlay showing required hue!)
      sv("polygon", {
        points: regularPolygonPoints(0, 0, 38.5, 8, 22.5),
        fill: "#0d111a",
        stroke: gem.ringHex,
        "stroke-width": "4.2"
      }, bezelG);
      sv("polygon", {
        points: regularPolygonPoints(0, 0, 35.5, 8, 22.5),
        fill: "none",
        stroke: "#fff7e0",
        "stroke-width": "0.8",
        opacity: "0.52"
      }, bezelG);

      // Two enlarged inlaid primary-color recipe jewels on the upper bronze crown (Red+Green / Green+Blue / Red+Blue)
      gem.formula.forEach((cid, pi) => {
        const em = EMITTER_BY_ID[cid];
        const px = pi === 0 ? -15 : 15;
        const py = -44;
        sv("circle", { cx: px, cy: py, r: 7.5, fill: "url(#pri-gold-trim)", stroke: "#3a2208", "stroke-width": "1.1" }, bezelG);
        sv("circle", { cx: px, cy: py, r: 5.2, fill: `url(#pri-jewel-${cid})`, stroke: em.core, "stroke-width": "0.8" }, bezelG);
      });

      // Dynamic 8-Faceted Stained-Glass Crystal Core
      const crystalG = sv("g", {}, gg);
      const outerPts = [];
      const innerPts = [];
      for (let i = 0; i < 8; i++) {
        const a = ((22.5 + i * 45) * Math.PI) / 180;
        outerPts.push([Math.cos(a) * 31, Math.sin(a) * 31]);
        innerPts.push([Math.cos(a) * 16.5, Math.sin(a) * 16.5]);
      }

      const facetPolys = [];
      const facetShades = ["light", "mid", "dark", "mid", "dark", "mid", "light", "light"];
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        const pts = [outerPts[i], outerPts[j], innerPts[j], innerPts[i]]
          .map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
        const poly = sv("polygon", {
          class: "pri-gem-facet",
          points: pts,
          fill: "#181f28",
          stroke: "#485466",
          "stroke-width": "0.8"
        }, crystalG);
        facetPolys.push({ poly, shade: facetShades[i] });
      }

      // Inner octagonal brilliant-cut table facet
      const tablePoly = sv("polygon", {
        class: "pri-gem-facet",
        points: innerPts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" "),
        fill: "#1c232d",
        stroke: "#ffffff",
        "stroke-width": "0.9",
        "stroke-opacity": "0.55"
      }, crystalG);

      // Luminous inner core glint
      const coreGlow = sv("circle", {
        class: "pri-gem-facet",
        cx: 0,
        cy: 0,
        r: 9,
        fill: "#2c3645",
        opacity: "0.75"
      }, crystalG);

      // Crisp crystal specular diagonal glint
      sv("polygon", {
        points: "-12,-14 -4,-16 -14,-5 -16,-11",
        fill: "#ffffff",
        opacity: "0.42"
      }, crystalG);

      // Matched golden seal badge on right shoulder of bezel
      const sealG = sv("g", { class: "pri-gem-seal", transform: "translate(42, -26)", opacity: "0" }, gg);
      sv("circle", {
        cx: 0,
        cy: 0,
        r: 11,
        fill: "url(#pri-gold-trim)",
        stroke: "#fff4d0",
        "stroke-width": "1.3"
      }, sealG);
      sv("path", {
        d: "M -4.6,0.4 L -1.2,3.8 L 5.2,-3.6",
        fill: "none",
        stroke: "#1d1103",
        "stroke-width": "2.3",
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      }, sealG);

      // Engraved widened bronze-rimmed nameplate cleanly below each bezel (generous dot padding, crisp on 375px mobile)
      const plaqueG = sv("g", { transform: `translate(0, ${gi === 2 ? 60 : 63})` }, gg);
      const plaqueRect = sv("rect", {
        x: -68,
        y: -15,
        width: 136,
        height: 30,
        rx: 4,
        fill: "#090c14",
        stroke: "#b8843a",
        "stroke-width": "1.4"
      }, plaqueG);
      const plaqueDot = sv("circle", {
        cx: -53,
        cy: 0,
        r: 4.8,
        fill: gem.ringHex,
        opacity: "0.92"
      }, plaqueG);
      const plaqueTxt = sv("text", {
        x: 9,
        y: 6,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "16.5",
        "font-weight": "700",
        "letter-spacing": "0.09em",
        fill: "#f9eed8"
      }, plaqueG);
      plaqueTxt.textContent = gem.label;

      gemRefs.push({
        gi,
        gem,
        group: gg,
        haloG,
        outerBezel,
        facetPolys,
        tablePoly,
        coreGlow,
        sealG,
        plaqueRect,
        plaqueDot,
        plaqueTxt
      });
    });
  }

  function buildScene() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);
    buildDefs(defs);
    buildApseBackdrop(svg);
    buildEmitters(svg);
    buildSplitters(svg);
    buildDeflectors(svg);
    buildAltarGems(svg);
  }

  /* =========================================================================
     INTERACTION & DYNAMIC SVG SYNC
     ========================================================================= */
  function updateDeflectorAria(idx) {
    const ref = deflectorRefs[idx];
    const def = ref.def;
    const em = EMITTER_BY_ID[def.color];
    const curGem = GEMS[def.targets[state[idx]]];
    const altGem = GEMS[def.targets[1 - state[idx]]];
    ref.group.setAttribute(
      "aria-label",
      `Defletor ${em.name} ${def.branch}: apontando para ${curGem.name}. Toque ou pressione Enter para apontar para ${altGem.name}.`
    );
  }

  function updateSvgDynamicState() {
    // 1. Update deflector detent highlights & ARIA labels
    deflectorRefs.forEach((ref, idx) => {
      const bit = state[idx];
      ref.detentStops[0].pip.setAttribute("opacity", bit === 0 ? "1" : "0.28");
      ref.detentStops[1].pip.setAttribute("opacity", bit === 1 ? "1" : "0.28");
      updateDeflectorAria(idx);
    });

    // 2. Update sculpted faceted altar gems with true RGB additive mix
    gemRefs.forEach((ref, gi) => {
      const ev = gemEval[gi];
      const pal = ev.palette;

      ref.facetPolys.forEach(({ poly, shade }) => {
        poly.setAttribute("fill", pal[shade]);
        poly.setAttribute("stroke", pal.stroke);
      });
      ref.tablePoly.setAttribute("fill", pal.table);
      ref.coreGlow.setAttribute("fill", pal.core);
      ref.coreGlow.setAttribute("opacity", ev.key === "000" ? "0.25" : "0.86");

      ref.haloG.setAttribute("opacity", ev.matched ? "1" : "0");
      ref.sealG.setAttribute("opacity", ev.matched ? "1" : "0");
      ref.outerBezel.setAttribute("stroke", ev.matched ? "#fff1b8" : "#e8be72");
      ref.plaqueRect.setAttribute("stroke", ev.matched ? ref.gem.ringHex : "#9c6e2c");
      ref.plaqueTxt.setAttribute("fill", ev.matched ? "#fff8e4" : "#e6d8be");
      ref.plaqueDot.setAttribute("opacity", ev.matched ? "1" : "0.55");
    });
  }

  function toggleDeflector(idx) {
    const ref = deflectorRefs[idx];
    const nextBit = 1 - state[idx];
    state[idx] = nextBit;
    moves++;

    const targetAng = nextBit === 0 ? ref.ang0 : ref.ang1;

    if (prefersReducedMotion()) {
      ref.curMirrorDeg = targetAng.mirrorDeg;
      ref.curOutDeg = targetAng.outDeg;
      ref.curGemY = targetAng.gemY;
      ref.animating = false;
      ref.mirrorG.setAttribute("transform", `rotate(${ref.curMirrorDeg.toFixed(2)})`);
      ref.pointerG.setAttribute("transform", `rotate(${ref.curOutDeg.toFixed(2)})`);
    } else {
      ref.fromMirrorDeg = ref.curMirrorDeg;
      ref.toMirrorDeg = ref.curMirrorDeg + shortestAngleDelta(ref.curMirrorDeg, targetAng.mirrorDeg);
      ref.fromOutDeg = ref.curOutDeg;
      ref.toOutDeg = ref.curOutDeg + shortestAngleDelta(ref.curOutDeg, targetAng.outDeg);
      ref.fromGemY = ref.curGemY;
      ref.toGemY = targetAng.gemY;
      ref.animStart = performance.now();
      ref.animating = true;
    }

    const em = EMITTER_BY_ID[ref.def.color];
    ripples.push({
      x: ref.def.x,
      y: ref.def.y,
      t: 0,
      dur: 0.48,
      maxR: 72,
      rgb: em.rgb
    });

    foley.stoneGrind();
    foley.crystalChime();
    recompute(false);
  }

  function updateHudAndStatus(isInitial = false) {
    const matchedCount = gemEval.filter(e => e.matched).length;
    $("pri-stat").textContent = `Gemas alinhadas: ${matchedCount}/3 · Toques: ${moves}`;

    if (matchedCount === 3) {
      setStatus(
        "pri-status",
        "ok",
        "Ouro, Ciano e Púrpura brilham em harmonia perfeita! A luz decomposta acendeu o mosaico dos prismas."
      );
      if (!won) {
        won = true;
        markSolved("prismas");
        spawnVictoryWave();
        renderVictory(
          "pri-victory",
          "prismas",
          "Mosaico dos Prismas Iluminado!",
          `Em ${moves} ${moves === 1 ? "ajuste" : "ajustes"}, você direcionou os seis ramos de luz sem misturar cores indesejadas, forjando Ouro (V+Vd), Ciano (Vd+Az) e Púrpura (V+Az) nas gemas do altar.\nAs três coroas de bronze giram em uníssono sob a abóbada, liberando o selo prismático.`,
          resetPuzzle
        );
      }
      return;
    }

    if (isInitial) {
      setStatus(
        "pri-status",
        "info",
        "Combine dois feixes puros em cada gema (sem derramar a terceira cor) para acender Ouro, Ciano e Púrpura ao mesmo tempo."
      );
      return;
    }

    const summary = GEMS.map((g, i) => {
      const ev = gemEval[i];
      return `${g.name}: ${ev.matched ? "OK" : ev.palette.name}`;
    }).join(" · ");

    const hasOvermix = gemEval.some(e => e.key === "111");
    if (matchedCount === 2) {
      setStatus("pri-status", "ok", `Duas gemas já alcançaram a cor exata! (${summary})`);
    } else if (hasOvermix) {
      setStatus("pri-status", "warn", `Atenção: três cores juntas queimam a gema em Branco! (${summary})`);
    } else if (matchedCount === 1) {
      setStatus("pri-status", "info", `Uma gema já está alinhada! Continue desviando os ramos. (${summary})`);
    } else {
      setStatus("pri-status", "info", `Ajuste os defletores para evitar a cor proibida em cada altar. (${summary})`);
    }
  }

  function spawnVictoryWave() {
    GEMS.forEach(gem => {
      ripples.push({
        x: GEM_X,
        y: gem.y,
        t: 0,
        dur: 1.15,
        maxR: 220,
        rgb: gem.haloRgb
      });
    });
    EMITTERS.forEach(em => {
      ripples.push({
        x: SPLITTER_X,
        y: em.y,
        t: 0,
        dur: 1.0,
        maxR: 180,
        rgb: em.rgb
      });
    });
  }

  function recompute(isInitial = false) {
    gemEval = evaluateGems();
    updateSvgDynamicState();

    if (!isInitial) {
      gemEval.forEach((ev, gi) => {
        if (ev.matched && !prevMatched[gi]) {
          ripples.push({
            x: GEM_X,
            y: GEMS[gi].y,
            t: 0,
            dur: 0.72,
            maxR: 108,
            rgb: GEMS[gi].haloRgb
          });
          foley.bronzeClink(1 + gi * 0.14);
        }
      });
    }

    prevMatched = gemEval.map(e => e.matched);
    updateHudAndStatus(isInitial);

    if (prefersReducedMotion()) {
      renderCanvas(0.016);
    }
  }

  function resetPuzzle() {
    state = [...INIT_STATE];
    moves = 0;
    won = false;
    prevMatched = [false, false, false];
    $("pri-victory").hidden = true;
    $("pri-victory").replaceChildren();

    deflectorRefs.forEach((ref, idx) => {
      const ang = state[idx] === 0 ? ref.ang0 : ref.ang1;
      ref.curMirrorDeg = ang.mirrorDeg;
      ref.fromMirrorDeg = ang.mirrorDeg;
      ref.toMirrorDeg = ang.mirrorDeg;
      ref.curOutDeg = ang.outDeg;
      ref.fromOutDeg = ang.outDeg;
      ref.toOutDeg = ang.outDeg;
      ref.curGemY = ang.gemY;
      ref.fromGemY = ang.gemY;
      ref.toGemY = ang.gemY;
      ref.animating = false;
      ref.mirrorG.setAttribute("transform", `rotate(${ang.mirrorDeg.toFixed(2)})`);
      ref.pointerG.setAttribute("transform", `rotate(${ang.outDeg.toFixed(2)})`);
    });

    foley.ratchetClick();
    recompute(true);
    if (!prefersReducedMotion()) {
      renderCanvas(0.016);
    }
  }

  /* =========================================================================
     ANIMATED DEFLECTOR ROTATION & CANVAS2D ADDITIVE CATHEDRAL BEAMS
     ========================================================================= */
  function stepDeflectorAnimations(now) {
    for (const ref of deflectorRefs) {
      if (!ref.animating) continue;
      const p = Math.min(1, (now - ref.animStart) / ref.animDur);
      const e = easeOutBackSoft(p);
      ref.curMirrorDeg = ref.fromMirrorDeg + (ref.toMirrorDeg - ref.fromMirrorDeg) * e;
      ref.curOutDeg = ref.fromOutDeg + (ref.toOutDeg - ref.fromOutDeg) * e;
      ref.curGemY = ref.fromGemY + (ref.toGemY - ref.fromGemY) * Math.min(1.06, Math.max(-0.06, e));

      if (p >= 1) {
        ref.curMirrorDeg = ref.toMirrorDeg;
        ref.curOutDeg = ref.toOutDeg;
        ref.curGemY = ref.toGemY;
        ref.animating = false;
      }

      ref.mirrorG.setAttribute("transform", `rotate(${ref.curMirrorDeg.toFixed(2)})`);
      ref.pointerG.setAttribute("transform", `rotate(${ref.curOutDeg.toFixed(2)})`);
    }
  }

  function drawBeamSegment(x1, y1, x2, y2, rgb, bloomRgb, widthScale, pulse, phaseOffset) {
    const [r, g, b] = rgb;
    const [br, bg, bb] = bloomRgb;

    ctx.lineCap = "round";

    // Pass 1: Wide atmospheric stained-glass bloom
    ctx.strokeStyle = `rgba(${br}, ${bg}, ${bb}, ${(0.17 * pulse).toFixed(3)})`;
    ctx.lineWidth = 28 * widthScale;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Pass 2: Medium luminous chromatic shaft
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(0.44 * pulse).toFixed(3)})`;
    ctx.lineWidth = 11.5 * widthScale;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Pass 3: Bright stained-glass core filament (keeps RGB pure for genuine additive mixing!)
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(0.88 * pulse).toFixed(3)})`;
    ctx.lineWidth = 4.2 * widthScale;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Subtle flowing light pulse riding along the beam
    if (!prefersReducedMotion()) {
      const u = (elapsed * 0.58 + phaseOffset) % 1;
      const px = x1 + (x2 - x1) * u;
      const py = y1 + (y2 - y1) * u;
      const glowR = 14 * widthScale;
      const pg = ctx.createRadialGradient(px, py, 0, px, py, glowR);
      pg.addColorStop(0, `rgba(${Math.min(255, r + 60)}, ${Math.min(255, g + 60)}, ${Math.min(255, b + 60)}, 0.42)`);
      pg.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(px, py, glowR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawStarFlare(x, y, radius, alpha, rgb, rotRad, rays = 8) {
    const [r, g, b] = rgb;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotRad);
    for (let i = 0; i < rays; i++) {
      const a = (i * Math.PI * 2) / rays;
      const len = i % 2 === 0 ? radius : radius * 0.56;
      const grad = ctx.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
      grad.addColorStop(0, `rgba(255, 255, 255, ${(alpha * 0.92).toFixed(3)})`);
      grad.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.62).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = i % 2 === 0 ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderCanvas(dt) {
    elapsed += dt;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    // Clip all optical beams & glows cleanly inside the hammered-bronze sanctuary frame
    ctx.beginPath();
    ctx.rect(20, 20, W - 40, H - 40);
    ctx.clip();
    // TRUE ADDITIVE LIGHT BLENDING: crossing R+G=Gold, G+B=Cyan, R+B=Purple, R+G+B=White!
    ctx.globalCompositeOperation = "lighter";

    const breathe = 0.94 + 0.06 * Math.sin(elapsed * 2.2);

    // Collect active beam segments for dust-mote chromatic sampling
    const activeSegments = [];

    // 1. Primary Emitter Beams (Emitter -> Splitter) & Emitter Wall Glow Pools
    EMITTERS.forEach((em, ei) => {
      const [r, g, b] = em.rgb;
      const pulse = 0.95 + 0.05 * Math.sin(elapsed * 2.6 + ei * 2.1);

      // Soft stained-glass aura at alabaster window
      const eg = ctx.createRadialGradient(EMITTER_X - 4, em.y, 4, EMITTER_X - 4, em.y, 68);
      eg.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(0.55 * pulse).toFixed(3)})`);
      eg.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${(0.18 * pulse).toFixed(3)})`);
      eg.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(EMITTER_X - 4, em.y, 68, 0, Math.PI * 2);
      ctx.fill();

      drawBeamSegment(EMITTER_X + 8, em.y, SPLITTER_X, em.y, em.rgb, em.bloomRgb, 1.12, pulse, ei * 0.31);
      activeSegments.push({ x1: EMITTER_X + 8, y1: em.y, x2: SPLITTER_X, y2: em.y, rgb: em.rgb });
    });

    // 2. Splitter Branches (Splitter -> Deflector) & Deflected Rays (Deflector -> Altar Gem)
    deflectorRefs.forEach((ref, idx) => {
      const def = ref.def;
      const em = EMITTER_BY_ID[def.color];
      const pulse = 0.94 + 0.06 * Math.sin(elapsed * 2.8 + idx * 1.15);

      // Branch from splitter to deflector
      drawBeamSegment(SPLITTER_X, em.y, def.x, def.y, em.rgb, em.bloomRgb, 0.92, pulse, idx * 0.17);
      activeSegments.push({ x1: SPLITTER_X, y1: em.y, x2: def.x, y2: def.y, rgb: em.rgb });

      // Smoothly sweeping deflected ray from deflector to target gem
      const targetY = ref.curGemY;
      drawBeamSegment(def.x, def.y, GEM_X, targetY, em.rgb, em.bloomRgb, 0.96, pulse, idx * 0.17 + 0.45);
      activeSegments.push({ x1: def.x, y1: def.y, x2: GEM_X, y2: targetY, rgb: em.rgb });

      // Specular reflection glint at deflector mirror center
      const [r, g, b] = em.rgb;
      const mg = ctx.createRadialGradient(def.x, def.y, 1, def.x, def.y, 26);
      mg.addColorStop(0, `rgba(255, 255, 255, ${(0.42 * pulse).toFixed(3)})`);
      mg.addColorStop(0.4, `rgba(${r}, ${g}, ${b}, ${(0.36 * pulse).toFixed(3)})`);
      mg.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(def.x, def.y, 26, 0, Math.PI * 2);
      ctx.fill();
    });

    // 3. Prismatic Quartz Splitter Star Refractions
    EMITTERS.forEach((em, ei) => {
      const [r, g, b] = em.rgb;
      const sg = ctx.createRadialGradient(SPLITTER_X, em.y, 2, SPLITTER_X, em.y, 48);
      sg.addColorStop(0, `rgba(255, 255, 255, ${(0.52 * breathe).toFixed(3)})`);
      sg.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, ${(0.42 * breathe).toFixed(3)})`);
      sg.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(SPLITTER_X, em.y, 48, 0, Math.PI * 2);
      ctx.fill();

      drawStarFlare(SPLITTER_X, em.y, 25 * breathe, 0.72, em.rgb, elapsed * 0.25 + ei, 6);
    });

    // 4. Faceted Altar Gem Volumetric Light Pools & Matched Crystal Flares
    GEMS.forEach((gem, gi) => {
      const ev = gemEval[gi];
      const pal = ev.palette;
      if (ev.key === "000") return;

      const [r, g, b] = pal.rgb;
      const pulse = ev.matched ? 0.92 + 0.08 * Math.sin(elapsed * 3.8 + gi * 1.4) : 0.92 + 0.05 * Math.sin(elapsed * 2.2 + gi);
      const poolR = ev.matched ? 92 * pulse : 66 * pulse;

      const gg = ctx.createRadialGradient(GEM_X, gem.y, 4, GEM_X, gem.y, poolR);
      gg.addColorStop(0, `rgba(255, 255, 255, ${(0.56 * pal.intensity * pulse).toFixed(3)})`);
      gg.addColorStop(0.32, `rgba(${r}, ${g}, ${b}, ${(0.52 * pal.intensity * pulse).toFixed(3)})`);
      gg.addColorStop(0.68, `rgba(${r}, ${g}, ${b}, ${(0.18 * pal.intensity * pulse).toFixed(3)})`);
      gg.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(GEM_X, gem.y, poolR, 0, Math.PI * 2);
      ctx.fill();

      if (ev.matched) {
        drawStarFlare(GEM_X, gem.y, 52 * pulse, 0.92, gem.haloRgb, elapsed * 0.42 + gi * 0.9, 8);
      }
    });

    // 5. Ascending crystalline micro-sparks on matched altar gems
    for (const sp of gemSparks) {
      const ev = gemEval[sp.gemIdx];
      if (!ev.matched) continue;
      if (!prefersReducedMotion()) {
        sp.age += dt;
        if (sp.age >= sp.life) resetGemSpark(sp, Math.random, false);
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
      }
      const p = sp.age / sp.life;
      const alpha = Math.sin(p * Math.PI) * 0.88;
      const [r, g, b] = GEMS[sp.gemIdx].haloRgb;
      const rad = sp.size * (1 - p * 0.35);
      const sg = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, rad * 3.2);
      sg.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
      sg.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.65).toFixed(3)})`);
      sg.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, rad * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Drifting cathedral dust motes that genuinely absorb additive RGB light from nearby beams
    for (const m of dustMotes) {
      if (!prefersReducedMotion()) {
        m.x += (m.vx + Math.sin(elapsed * 0.55 + m.phase) * 2.4) * dt;
        m.y += (m.vy + Math.cos(elapsed * 0.48 + m.phase) * 2.1) * dt;
        if (m.x < 70) m.x = W - 70;
        else if (m.x > W - 70) m.x = 70;
        if (m.y < 46) m.y = H - 46;
        else if (m.y > H - 46) m.y = 46;
      }

      let accR = 0;
      let accG = 0;
      let accB = 0;
      let totalBoost = 0;

      for (const seg of activeSegments) {
        const d = distToSegment(m.x, m.y, seg.x1, seg.y1, seg.x2, seg.y2);
        if (d < 30) {
          const w = Math.pow(1 - d / 30, 1.5);
          accR += seg.rgb[0] * w;
          accG += seg.rgb[1] * w;
          accB += seg.rgb[2] * w;
          totalBoost = Math.min(1.2, totalBoost + w);
        }
      }

      const twinkle = 0.72 + 0.28 * Math.sin(elapsed * m.speed * 3.1 + m.phase);

      if (totalBoost > 0.08) {
        const cr = Math.min(255, Math.round(accR / Math.max(0.55, totalBoost)));
        const cg = Math.min(255, Math.round(accG / Math.max(0.55, totalBoost)));
        const cb = Math.min(255, Math.round(accB / Math.max(0.55, totalBoost)));
        const alpha = Math.min(0.92, (0.14 + totalBoost * 0.78) * twinkle);
        const rad = m.r + totalBoost * 1.9;

        const mg = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, rad * 3.2);
        mg.addColorStop(0, `rgba(255, 255, 255, ${(alpha * 0.85).toFixed(3)})`);
        mg.addColorStop(0.4, `rgba(${cr}, ${cg}, ${cb}, ${(alpha * 0.75).toFixed(3)})`);
        mg.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(m.x, m.y, rad * 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(186, 198, 218, ${(0.07 * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 7. Expanding chromatic click & match ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.t += dt;
      if (rp.t >= rp.dur) {
        ripples.splice(i, 1);
        continue;
      }
      const p = rp.t / rp.dur;
      const easeOut = 1 - Math.pow(1 - p, 3);
      const r = 16 + (rp.maxR - 16) * easeOut;
      const alpha = (1 - p) * (1 - p) * 0.76;
      const [cr, cg, cb] = rp.rgb;

      ctx.lineWidth = Math.max(1.2, 3.8 * (1 - p));
      ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function loop(ts) {
    if (!tabActive || document.hidden) {
      rafId = 0;
      return;
    }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;

    stepDeflectorAnimations(ts);
    renderCanvas(dt);

    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (prefersReducedMotion()) {
      renderCanvas(0.016);
      return;
    }
    if (!rafId && tabActive && !document.hidden) {
      lastTs = 0;
      rafId = requestAnimationFrame(loop);
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopLoop();
    else if (tabActive) startLoop();
  });

  /* =========================================================================
     WIRE CONTROLS & INITIALIZE
     ========================================================================= */
  $("pri-hint").addEventListener("click", () => {
    if (hintsShown >= HINTS.length) return;
    hintsShown++;
    foley.paperLift();
    renderHints("pri-hints", "pri-hint", HINTS, hintsShown);
  });

  $("pri-reset").addEventListener("click", resetPuzzle);

  initParticles();
  buildScene();
  renderHints("pri-hints", "pri-hint", HINTS, 0);
  recompute(true);
  renderCanvas(0.016);

  registerTabHook("prismas", isActive => {
    tabActive = isActive;
    if (isActive) startLoop();
    else stopLoop();
  });
})();

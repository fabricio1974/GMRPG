/* Puzzle VIII — Os Sinos da Cisterna
 * Museum-grade subterranean vaulted cistern acoustic puzzle with 4 sculpted
 * hammered-bronze temple bells (A, B, C, D), 4-stop vertical brass resonance
 * tuning racks (220 / 330 / 440 / 660 Hz), glowing harmonic ratio bridges,
 * damped pendulum physics, and Canvas2D standing waves, water ripples & caustics.
 */
(() => {
  "use strict";

  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook } = CORE;

  /* ==================== MATHEMATICAL INVARIANTS ==================== */
  // Unique solution across 4 distinct frequencies {220, 330, 440, 660}:
  //   B = 2 * A,  C = (3/2) * A,  D = 2 * C
  //   => A = 220 Hz, B = 440 Hz, C = 330 Hz, D = 660 Hz
  const BELLS = [
    { id: "A", x: 210 },
    { id: "B", x: 390 },
    { id: "C", x: 570 },
    { id: "D", x: 750 }
  ];

  // Stop index 0 (lowest / deepest) -> 3 (highest / brightest)
  const STOPS = [
    { idx: 0, freq: 220, lobes: 2, note: "Lá grave",  shortNote: "Lá₂", y: 290, scale: 1.08 },
    { idx: 1, freq: 330, lobes: 3, note: "Mi (5ª)",   shortNote: "Mi₃", y: 244, scale: 1.01 },
    { idx: 2, freq: 440, lobes: 4, note: "Lá (8ª)",   shortNote: "Lá₃", y: 198, scale: 0.94 },
    { idx: 3, freq: 660, lobes: 6, note: "Mi agudo",  shortNote: "Mi₄", y: 152, scale: 0.87 }
  ];

  // Initial scrambled tuning: A=440, B=220, C=660, D=330 (stops [2, 0, 3, 1])
  const INITIAL_STOPS = [2, 0, 3, 1];
  const SOLUTION_STOPS = [0, 2, 1, 3]; // A=220, B=440, C=330, D=660

  const BEAM_Y = 86;
  const WATER_TOP_Y = 446;
  const WATER_BOTTOM_Y = 634;
  const RAIL_OFFSET_X = -62;

  const HINTS = [
    "As 4 frequências disponíveis são 220, 330, 440 e 660 Hz. Como B = 2×A e C = (3/2)×A, o sino A precisa admitir tanto o dobro quanto uma vez e meia dentro desse conjunto.",
    "Experimente afinar o sino A na nota mais grave (220 Hz): o dobro resulta em 440 Hz para o sino B, e a quinta justa (3/2 × 220) resulta exatamente em 330 Hz para o sino C.",
    "Com A = 220 Hz, B = 440 Hz e C = 330 Hz, resta apenas D = 2×C = 660 Hz. Posicione os quatro pinos nessa ordem e toque os 4 sinos para selar a harmonia."
  ];

  /* ==================== DOM REFERENCES ==================== */
  const svg = $("sin-svg");
  const canvas = $("sin-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  if (!svg) return;

  const statEl = $("sin-stat");
  const playBtn = $("sin-play");
  const hintBtn = $("sin-hint");
  const resetBtn = $("sin-reset");

  const reducedMotionMQ = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => !!(reducedMotionMQ && reducedMotionMQ.matches);

  /* ==================== STATE ==================== */
  const stopIdx = INITIAL_STOPS.slice(); // 0..3 per bell [A, B, C, D]
  let hintsShown = 0;
  let solvedNow = false;
  let playingArpeggio = false;
  let arpeggioTimers = [];

  // Smooth spring physics per bell
  const bellPhys = BELLS.map((_, i) => ({
    curY: STOPS[INITIAL_STOPS[i]].y,
    velY: 0,
    curScale: STOPS[INITIAL_STOPS[i]].scale,
    angle: 0,
    angVel: 0,
    clapperAngle: 0,
    clapperVel: 0,
    energy: 0,      // 0..1 acoustic ring glow & wave boost
    wavePhase: i * 1.15
  }));

  // Active vertical drag state
  let drag = null;
  // { bellIndex, pointerId, startClientY, startSvgY, moved, startStop }

  // Canvas2D animation & particle state
  let tabActive = false;
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;
  let solvePulse = 0;
  let arpeggioCausticBoost = 0;
  const ripples = [];       // { x, y, r, maxR, alpha, gold }
  const soundRings = [];    // { x, y, r, maxR, alpha, color }

  // Subterranean drifting mist/dust motes
  const motes = Array.from({ length: 16 }, (_, i) => ({
    x: 90 + ((i * 59.3) % 780),
    y: 120 + ((i * 37.7) % 290),
    r: 1.1 + ((i * 7) % 4) * 0.42,
    vx: (((i * 13) % 11) - 5) * 1.4,
    vy: -3.5 - ((i * 5) % 5) * 1.2,
    phase: i * 1.43,
    warm: i % 4 === 0
  }));

  /* ==================== SVG ELEMENT HANDLES ==================== */
  const bellEls = [];        // per-bell SVG handles
  const reflectEls = [];     // per-bell inverted water reflection handles
  const bridgeEls = {};      // ab, ac, cd -> { glowPath, badgeBg, badgeText, dots }
  const friezeRuleEls = {};  // ab, ac, cd, distinct -> { bg, text, gem }

  /* ==================== HELPERS ==================== */
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function clientToSvg(clientX, clientY) {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 480, y: 320 };
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  function getFreqs() {
    return stopIdx.map(s => STOPS[s].freq);
  }

  function evaluateHarmonics() {
    const [fA, fB, fC, fD] = getFreqs();
    const distinct = new Set([fA, fB, fC, fD]).size === 4;
    const relAB = fB === 2 * fA;
    const relAC = 2 * fC === 3 * fA;
    const relCD = fD === 2 * fC;
    const count = (relAB ? 1 : 0) + (relAC ? 1 : 0) + (relCD ? 1 : 0);
    const exactSolution = distinct && relAB && relAC && relCD;
    return { fA, fB, fC, fD, distinct, relAB, relAC, relCD, count, exactSolution };
  }

  function cancelArpeggio() {
    arpeggioTimers.forEach(t => clearTimeout(t));
    arpeggioTimers = [];
    playingArpeggio = false;
    if (playBtn) playBtn.disabled = false;
  }

  /* ==================== SVG DEFS & ATMOSPHERIC MATERIALS ==================== */
  function buildDefs(defs) {
    // Deep candlelit subterranean blue-slate cistern color grading on camara-balanca.jpg
    const grade = sv("filter", { id: "sin-cistern-grade", x: "0%", y: "0%", width: "100%", height: "100%" }, defs);
    sv("feColorMatrix", {
      type: "matrix",
      values:
        "0.21 0.13 0.08 0 -0.02 " +
        "0.17 0.35 0.23 0  0.00 " +
        "0.20 0.40 0.58 0  0.03 " +
        "0    0    0    1  0"
    }, grade);

    // Subtle acoustic turquoise-gold glow
    const tealGlow = sv("filter", { id: "sin-teal-glow", x: "-45%", y: "-45%", width: "190%", height: "190%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "4.5", result: "b" }, tealGlow);
    const m = sv("feMerge", {}, tealGlow);
    sv("feMergeNode", { in: "b" }, m);
    sv("feMergeNode", { in: "SourceGraphic" }, m);

    // Soft rippled water reflection filter
    const refl = sv("filter", { id: "sin-water-reflect", x: "-12%", y: "-12%", width: "124%", height: "124%" }, defs);
    sv("feTurbulence", { type: "fractalNoise", baseFrequency: "0.016 0.11", numOctaves: "2", seed: "19", result: "wNoise" }, refl);
    sv("feDisplacementMap", { in: "SourceGraphic", in2: "wNoise", scale: "3.4", xChannelSelector: "R", yChannelSelector: "G", result: "wDisp" }, refl);
    sv("feGaussianBlur", { in: "wDisp", stdDeviation: "1.1" }, refl);

    // Vaulted chamber vignette
    const vig = sv("radialGradient", { id: "sin-vault-vignette", cx: "50%", cy: "42%", r: "64%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#0d2832", "stop-opacity": "0.06" }, vig);
    sv("stop", { offset: "58%", "stop-color": "#07151c", "stop-opacity": "0.42" }, vig);
    sv("stop", { offset: "100%", "stop-color": "#03090d", "stop-opacity": "0.86" }, vig);

    // Warm oil-lamp wall sconce glow (contrasts the cool midnight-slate vault)
    const lamp = sv("radialGradient", { id: "sin-lantern-glow", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffcf78", "stop-opacity": "0.52" }, lamp);
    sv("stop", { offset: "38%", "stop-color": "#d97d2b", "stop-opacity": "0.20" }, lamp);
    sv("stop", { offset: "100%", "stop-color": "#8c3d0c", "stop-opacity": "0" }, lamp);

    // Carved stone frieze gradient
    const frieze = sv("linearGradient", { id: "sin-frieze-grad", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#28393e", "stop-opacity": "0.94" }, frieze);
    sv("stop", { offset: "52%", "stop-color": "#182428", "stop-opacity": "0.96" }, frieze);
    sv("stop", { offset: "100%", "stop-color": "#0e1619", "stop-opacity": "0.98" }, frieze);

    // Heavy riveted verdigris-bronze crossbeam shading
    const beam = sv("linearGradient", { id: "sin-beam-shade", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#d8ae66", "stop-opacity": "0.48" }, beam);
    sv("stop", { offset: "22%", "stop-color": "#608e80", "stop-opacity": "0.34" }, beam);
    sv("stop", { offset: "58%", "stop-color": "#2f2213", "stop-opacity": "0.56" }, beam);
    sv("stop", { offset: "100%", "stop-color": "#0e0a06", "stop-opacity": "0.88" }, beam);

    // Turned brass rod shading
    const rod = sv("linearGradient", { id: "sin-rod-grad", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#6a471b" }, rod);
    sv("stop", { offset: "34%", "stop-color": "#f1cd82" }, rod);
    sv("stop", { offset: "65%", "stop-color": "#a8722d" }, rod);
    sv("stop", { offset: "100%", "stop-color": "#3d250c" }, rod);

    // Sculpted hammered-bronze bell directional chiaroscuro + cistern turquoise rim bounce
    const bShade = sv("linearGradient", { id: "sin-bell-shade", x1: "0%", y1: "12%", x2: "100%", y2: "26%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#2d1a08", "stop-opacity": "0.62" }, bShade);
    sv("stop", { offset: "22%", "stop-color": "#ffe8ad", "stop-opacity": "0.56" }, bShade);
    sv("stop", { offset: "44%", "stop-color": "#d69a43", "stop-opacity": "0.18" }, bShade);
    sv("stop", { offset: "72%", "stop-color": "#2b1707", "stop-opacity": "0.64" }, bShade);
    sv("stop", { offset: "91%", "stop-color": "#4fa69d", "stop-opacity": "0.32" }, bShade);
    sv("stop", { offset: "100%", "stop-color": "#1a1109", "stop-opacity": "0.74" }, bShade);

    // Oxidized verdigris crown patina overlay
    const bVerd = sv("linearGradient", { id: "sin-bell-verdigris", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#5ca391", "stop-opacity": "0.62" }, bVerd);
    sv("stop", { offset: "32%", "stop-color": "#3f7d6e", "stop-opacity": "0.26" }, bVerd);
    sv("stop", { offset: "65%", "stop-color": "#274e47", "stop-opacity": "0" }, bVerd);
    sv("stop", { offset: "100%", "stop-color": "#274e47", "stop-opacity": "0" }, bVerd);

    // Bell hollow interior cavity
    const bInner = sv("radialGradient", { id: "sin-bell-inner", cx: "50%", cy: "36%", r: "65%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#2c1a0a" }, bInner);
    sv("stop", { offset: "65%", "stop-color": "#130b04" }, bInner);
    sv("stop", { offset: "100%", "stop-color": "#070402" }, bInner);

    // Bell sound-bow bottom bounce highlight
    const bRim = sv("linearGradient", { id: "sin-bell-rim", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#875921" }, bRim);
    sv("stop", { offset: "28%", "stop-color": "#ffe9b2" }, bRim);
    sv("stop", { offset: "62%", "stop-color": "#c98b3a" }, bRim);
    sv("stop", { offset: "88%", "stop-color": "#80cfc4" }, bRim);
    sv("stop", { offset: "100%", "stop-color": "#4f3414" }, bRim);

    // Cistern carved limestone coping lip
    const lip = sv("linearGradient", { id: "sin-water-lip", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#648285" }, lip);
    sv("stop", { offset: "26%", "stop-color": "#3e5559" }, lip);
    sv("stop", { offset: "72%", "stop-color": "#1e2e32" }, lip);
    sv("stop", { offset: "100%", "stop-color": "#0d171b" }, lip);

    // Deep translucent turquoise-indigo cistern basin water
    const water = sv("linearGradient", { id: "sin-water-grad", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#12424f", "stop-opacity": "0.95" }, water);
    sv("stop", { offset: "24%", "stop-color": "#0c303d", "stop-opacity": "0.96" }, water);
    sv("stop", { offset: "68%", "stop-color": "#071d29", "stop-opacity": "0.98" }, water);
    sv("stop", { offset: "100%", "stop-color": "#030e16", "stop-opacity": "1" }, water);

    // Horizontal water surface sheen
    const sheen = sv("linearGradient", { id: "sin-water-sheen", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#5bc4be", "stop-opacity": "0.08" }, sheen);
    sv("stop", { offset: "25%", "stop-color": "#94e3d8", "stop-opacity": "0.34" }, sheen);
    sv("stop", { offset: "50%", "stop-color": "#ffe29c", "stop-opacity": "0.28" }, sheen);
    sv("stop", { offset: "75%", "stop-color": "#94e3d8", "stop-opacity": "0.34" }, sheen);
    sv("stop", { offset: "100%", "stop-color": "#5bc4be", "stop-opacity": "0.08" }, sheen);

    // Glowing harmonic bridge gradient
    const brOn = sv("linearGradient", { id: "sin-bridge-on", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#6cd4be" }, brOn);
    sv("stop", { offset: "50%", "stop-color": "#ffe596" }, brOn);
    sv("stop", { offset: "100%", "stop-color": "#6cd4be" }, brOn);

    // Water clip path for reflections
    const wClip = sv("clipPath", { id: "sin-water-clip" }, defs);
    sv("rect", { x: "30", y: String(WATER_TOP_Y), width: "900", height: String(WATER_BOTTOM_Y - WATER_TOP_Y) }, wClip);
  }

  /* ==================== ARCHITECTURE & CISTERN SCENE ==================== */
  function buildArchitecture(root) {
    // 1. Color-graded subterranean vaulted chamber background
    sv("image", {
      href: "./assets/puzzles-teste/camara-balanca.jpg",
      x: "0", y: "0", width: "960", height: "640",
      preserveAspectRatio: "xMidYMid slice",
      filter: "url(#sin-cistern-grade)"
    }, root);

    // Subtle stone slate texture blend over the vault
    sv("rect", {
      x: "0", y: "0", width: "960", height: "440",
      fill: "url(#pat-verdigris)", opacity: "0.24"
    }, root);

    // Deep atmospheric vault vignette
    sv("rect", {
      x: "0", y: "0", width: "960", height: "640",
      fill: "url(#sin-vault-vignette)"
    }, root);

    // 2. Sculpted subterranean stone archway ribs & side piers
    const piers = sv("g", { class: "sin-piers" }, root);
    // Left pier + arch spandrel
    sv("path", {
      d: "M0,0 L146,0 C92,28 74,78 72,148 L72,438 L0,438 Z",
      fill: "url(#pat-verdigris)", opacity: "0.86"
    }, piers);
    sv("path", {
      d: "M0,0 L146,0 C92,28 74,78 72,148 L72,438 L0,438 Z",
      fill: "#071319", opacity: "0.52"
    }, piers);
    sv("path", {
      d: "M146,0 C92,28 74,78 72,148 L72,438",
      fill: "none", stroke: "#4f777a", "stroke-width": "2.2", opacity: "0.5"
    }, piers);

    // Right pier + arch spandrel
    sv("path", {
      d: "M960,0 L814,0 C868,28 886,78 888,148 L888,438 L960,438 Z",
      fill: "url(#pat-verdigris)", opacity: "0.86"
    }, piers);
    sv("path", {
      d: "M960,0 L814,0 C868,28 886,78 888,148 L888,438 L960,438 Z",
      fill: "#071319", opacity: "0.52"
    }, piers);
    sv("path", {
      d: "M814,0 C868,28 886,78 888,148 L888,438",
      fill: "none", stroke: "#4f777a", "stroke-width": "2.2", opacity: "0.5"
    }, piers);

    // Recessed subterranean masonry joints on side piers
    for (let y = 135; y <= 405; y += 54) {
      sv("line", { x1: "0", y1: String(y), x2: "70", y2: String(y), stroke: "#050d11", "stroke-width": "1.6", opacity: "0.7" }, piers);
      sv("line", { x1: "890", y1: String(y), x2: "960", y2: String(y), stroke: "#050d11", "stroke-width": "1.6", opacity: "0.7" }, piers);
    }

    // Distant vaulted stone arches echoing behind the bells
    const bgArches = sv("g", { opacity: "0.30" }, root);
    BELLS.forEach(b => {
      sv("path", {
        d: `M${b.x - 66},432 L${b.x - 66},198 A66,64 0 0,1 ${b.x + 66},198 L${b.x + 66},432`,
        fill: "#040e14", stroke: "#4d787b", "stroke-width": "1.6"
      }, bgArches);
    });

    // Twin warm candlelit wall sconces on the left & right piers
    [
      { x: 56, dir: 1 },
      { x: 904, dir: -1 }
    ].forEach(sc => {
      const lx = sc.x + sc.dir * 14;
      const ly = 212;
      sv("circle", { cx: String(lx), cy: String(ly - 8), r: "86", fill: "url(#sin-lantern-glow)" }, root);
      const sg = sv("g", {}, root);
      sv("path", {
        d: `M${sc.x},${ly + 20} L${sc.x + sc.dir * 16},${ly + 4} L${sc.x + sc.dir * 16},${ly}`,
        fill: "none", stroke: "#8a6230", "stroke-width": "3.2", "stroke-linecap": "round"
      }, sg);
      sv("path", {
        d: `M${lx - 9},${ly} Q${lx},${ly + 8} ${lx + 9},${ly} L${lx + 6},${ly - 3} L${lx - 6},${ly - 3} Z`,
        fill: "url(#pat-bronze)", stroke: "#d9a95c", "stroke-width": "1"
      }, sg);
      sv("ellipse", { cx: String(lx), cy: String(ly - 10), rx: "3.4", ry: "7.5", fill: "#ffcf70", opacity: "0.9" }, sg);
      sv("ellipse", { cx: String(lx), cy: String(ly - 9), rx: "1.6", ry: "4.2", fill: "#fff7dc" }, sg);
    });
  }

  /* ==================== CLASSICAL CROSSBEAM (CLEAN VAULT ABOVE) ==================== */
  function buildFriezeAndBeam(root) {
    // 1. Heavy Riveted Verdigris-Bronze Crossbeam (y = 74..98, centered y = 86)
    // Top vault remains open and authentic — formulas live cleanly on the 3 harmonic bronze bridges below!
    const bm = sv("g", { filter: "url(#f-cast-shadow)" }, root);

    // Pier anchor gusset brackets
    sv("path", { d: "M42,70 L108,70 L108,104 L68,124 L42,124 Z", fill: "url(#pat-verdigris)", stroke: "#5a7e77", "stroke-width": "1.3" }, bm);
    sv("path", { d: "M918,70 L852,70 L852,104 L892,124 L918,124 Z", fill: "url(#pat-verdigris)", stroke: "#5a7e77", "stroke-width": "1.3" }, bm);

    // Main bronze girder
    sv("rect", {
      x: "48", y: "74", width: "864", height: "24", rx: "2",
      fill: "url(#pat-bronze)", stroke: "#3a250d", "stroke-width": "1.6"
    }, bm);
    sv("rect", {
      x: "48", y: "74", width: "864", height: "24", rx: "2",
      fill: "url(#sin-beam-shade)"
    }, bm);

    // Top specular ridge & lower flange lip
    sv("line", { x1: "50", y1: "76", x2: "910", y2: "76", stroke: "#f3d188", "stroke-width": "1.6", opacity: "0.7" }, bm);
    sv("line", { x1: "50", y1: "96", x2: "910", y2: "96", stroke: "#0c0703", "stroke-width": "2" }, bm);
    sv("line", { x1: "56", y1: "86", x2: "904", y2: "86", stroke: "#69a899", "stroke-width": "1", opacity: "0.45", "stroke-dasharray": "8 6" }, bm);

    // Rivets along crossbeam
    for (let rx = 74; rx <= 886; rx += 58) {
      sv("circle", { cx: String(rx), cy: "86", r: "3.4", fill: "#d8a85a", stroke: "#281706", "stroke-width": "1.1" }, bm);
      sv("circle", { cx: String(rx - 0.8), cy: "85", r: "1.1", fill: "#fff2cc", opacity: "0.8" }, bm);
    }

    // 4 Sculpted suspension pillow-blocks above each bell
    BELLS.forEach(b => {
      sv("rect", {
        x: String(b.x - 24), y: "71", width: "48", height: "34", rx: "4",
        fill: "url(#pat-bronze)", stroke: "#e4b96c", "stroke-width": "1.3",
        filter: "url(#f-bronze-bevel)"
      }, bm);
      sv("circle", { cx: String(b.x), cy: "88", r: "7.5", fill: "#28190b", stroke: "#ecc273", "stroke-width": "1.8" }, bm);
      sv("circle", { cx: String(b.x), cy: "88", r: "3", fill: "#ffe4a3" }, bm);
    });
  }

  /* ==================== CISTERN WATER BASIN & REFLECTIONS ==================== */
  function buildWaterBasin(root) {
    const wg = sv("g", { class: "sin-water-basin" }, root);

    // Deep translucent turquoise-indigo water fill
    sv("rect", {
      x: "26", y: String(WATER_TOP_Y), width: "908", height: String(WATER_BOTTOM_Y - WATER_TOP_Y),
      fill: "url(#sin-water-grad)"
    }, wg);

    // Submerged stone slab patina
    sv("rect", {
      x: "26", y: String(WATER_TOP_Y), width: "908", height: String(WATER_BOTTOM_Y - WATER_TOP_Y),
      fill: "url(#pat-verdigris)", opacity: "0.14"
    }, wg);

    // Subtle perspective masonry grid underwater
    const uGrid = sv("g", { stroke: "#58a8a8", "stroke-width": "1", opacity: "0.09" }, wg);
    [484, 526, 574].forEach(y => {
      sv("line", { x1: "32", y1: String(y), x2: "928", y2: String(y) }, uGrid);
    });
    [120, 300, 480, 660, 840].forEach(x => {
      sv("line", { x1: String(x), y1: String(WATER_TOP_Y), x2: String(x + (x - 480) * 0.12), y2: String(WATER_BOTTOM_Y) }, uGrid);
    });

    // Clipped bell reflections layer (updated live every frame)
    const reflLayer = sv("g", { "clip-path": "url(#sin-water-clip)", opacity: "0.34", filter: "url(#sin-water-reflect)" }, wg);
    BELLS.forEach((b, i) => {
      const rg = sv("g", {}, reflLayer);
      // Simplified mirrored bronze bell silhouette
      sv("path", {
        d: "M-11,4 C-14,18 -26,24 -32,46 C-37,65 -42,78 -48,89 C-49,92 -45,95 -40,95 L40,95 C45,95 49,92 48,89 C42,78 37,65 32,46 C26,24 14,18 11,4 Z",
        fill: "#d39b48", opacity: "0.78"
      }, rg);
      sv("ellipse", { cx: "0", cy: "92", rx: "38", ry: "6", fill: "#5ab3a8", opacity: "0.45" }, rg);
      sv("circle", { cx: "0", cy: "102", r: "6.5", fill: "#e6b868", opacity: "0.7" }, rg);
      reflectEls[i] = rg;
    });

    // Water surface horizontal sheen right beneath lip
    sv("rect", {
      x: "30", y: String(WATER_TOP_Y), width: "900", height: "14",
      fill: "url(#sin-water-sheen)"
    }, wg);

    // Subtle standing-wave submerged bronze node pins (framing each bell's Canvas2D wave)
    BELLS.forEach(b => {
      sv("line", {
        x1: String(b.x - 66), y1: "524", x2: String(b.x + 66), y2: "524",
        stroke: "rgba(130,214,204,0.22)", "stroke-width": "1.2", "stroke-dasharray": "4 4"
      }, wg);
      [-66, 66].forEach(dx => {
        sv("circle", {
          cx: String(b.x + dx), cy: "524", r: "4",
          fill: "#1a3b42", stroke: "#c4964c", "stroke-width": "1.3"
        }, wg);
      });
    });

    // Carved wet limestone cistern lip (y = 432..448)
    sv("rect", {
      x: "16", y: "432", width: "928", height: "16", rx: "2",
      fill: "url(#sin-water-lip)", stroke: "#0b1417", "stroke-width": "1.5"
    }, wg);
    sv("line", { x1: "22", y1: "434", x2: "938", y2: "434", stroke: "#9bc6c4", "stroke-width": "1.2", opacity: "0.55" }, wg);

    // Side & bottom dark stone cistern containment walls
    sv("rect", { x: "0", y: "432", width: "30", height: "208", fill: "#101b1f", stroke: "#283e42", "stroke-width": "1" }, wg);
    sv("rect", { x: "930", y: "432", width: "30", height: "208", fill: "#101b1f", stroke: "#283e42", "stroke-width": "1" }, wg);
    sv("rect", { x: "0", y: "630", width: "960", height: "10", fill: "#0a1317" }, wg);

    // 4 Carved Hammered-Bronze Rim Plates along the lower cistern lip (clean, warm antique contrast)
    BELLS.forEach((b, i) => {
      const pg = sv("g", { class: "sin-plaque" }, wg);
      const px = b.x - 78;
      const py = 576;
      const bg = sv("rect", {
        x: String(px), y: String(py), width: "156", height: "48", rx: "4",
        fill: "rgba(16,14,10,0.92)", stroke: "#b88940", "stroke-width": "1.6"
      }, pg);
      sv("rect", {
        x: String(px + 3), y: String(py + 3), width: "150", height: "42", rx: "2.5",
        fill: "none", stroke: "rgba(240,198,118,0.28)", "stroke-width": "1"
      }, pg);
      // Corner bronze rivets
      [[px + 7, py + 7], [px + 149, py + 7], [px + 7, py + 41], [px + 149, py + 41]].forEach(([rx, ry]) => {
        sv("circle", { cx: String(rx), cy: String(ry), r: "1.8", fill: "#d9a95b" }, pg);
      });

      const mainTxt = sv("text", {
        x: String(b.x), y: String(py + 23),
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "20",
        "font-weight": "700",
        fill: "#f9e7be"
      }, pg);

      const subTxt = sv("text", {
        x: String(b.x), y: String(py + 40),
        "text-anchor": "middle",
        "font-family": '"Alegreya Sans", sans-serif',
        "font-size": "14.5",
        "font-weight": "700",
        fill: "#d4b782"
      }, pg);

      bellEls[i] = bellEls[i] || {};
      bellEls[i].plaqueBg = bg;
      bellEls[i].plaqueMain = mainTxt;
      bellEls[i].plaqueSub = subTxt;
    });
  }

  /* ==================== HARMONIC BRIDGE ARCS (AB, AC, CD) ==================== */
  function buildHarmonicBridges(root) {
    const bg = sv("g", { class: "sin-bridges" }, root);

    // 4 small bronze acoustic terminal lugs seated along the carved limestone lip
    BELLS.forEach(b => {
      sv("circle", {
        cx: String(b.x), cy: "434", r: "6.5",
        fill: "url(#pat-bronze)", stroke: "#d9ac60", "stroke-width": "1.4"
      }, bg);
      sv("circle", { cx: String(b.x), cy: "434", r: "2.4", fill: "#1d2d30" }, bg);
    });

    // Bridge geometry — enlarged carved bronze ratio medallions cleanly spaced between bells
    const specs = [
      {
        key: "ab",
        d: "M210,432 Q300,388 390,432",
        bx: 300, by: 403, bw: 94,
        label: "B = 2×A"
      },
      {
        key: "ac",
        d: "M210,436 C305,412 475,412 570,436",
        bx: 480, by: 422, bw: 108,
        label: "C = 3/2×A"
      },
      {
        key: "cd",
        d: "M570,432 Q660,388 750,432",
        bx: 660, by: 403, bw: 94,
        label: "D = 2×C"
      }
    ];

    specs.forEach(sp => {
      const g = sv("g", {}, bg);
      // Base recessed bronze track
      sv("path", {
        d: sp.d, fill: "none",
        stroke: "rgba(186,140,70,0.42)", "stroke-width": "3.4", "stroke-linecap": "round"
      }, g);

      // Glowing active harmonic arc
      const glowPath = sv("path", {
        d: sp.d, fill: "none",
        stroke: "url(#sin-bridge-on)", "stroke-width": "3.6", "stroke-linecap": "round",
        filter: "url(#f-gold-glow)", opacity: "0"
      }, g);

      // Carved hammered-bronze & slate ratio medallion
      const badgeBg = sv("rect", {
        x: String(sp.bx - sp.bw / 2), y: String(sp.by - 14),
        width: String(sp.bw), height: "28", rx: "14",
        fill: "#18140e", stroke: "#a87c3e", "stroke-width": "1.7"
      }, g);

      const badgeText = sv("text", {
        x: String(sp.bx), y: String(sp.by + 6),
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "16",
        "font-weight": "700",
        fill: "#e0cca4"
      }, g);
      badgeText.textContent = sp.label;

      bridgeEls[sp.key] = { glowPath, badgeBg, badgeText };
    });
  }

  /* ==================== 4 SCULPTED BRONZE BELLS & TUNING RACKS ==================== */
  function buildBells(root) {
    BELLS.forEach((b, i) => {
      const col = sv("g", { class: "sin-bell-col" }, root);
      const railX = b.x + RAIL_OFFSET_X;

      // 1. Vertical graduated brass tuning rail (offset cleanly to left of bell)
      sv("line", {
        x1: String(railX), y1: "98", x2: String(railX), y2: "348",
        stroke: "#231608", "stroke-width": "9", "stroke-linecap": "round"
      }, col);
      sv("line", {
        x1: String(railX), y1: "98", x2: String(railX), y2: "348",
        stroke: "url(#sin-rod-grad)", "stroke-width": "5.5", "stroke-linecap": "round"
      }, col);

      // Subtle brass rail end cap
      sv("circle", {
        cx: String(railX), cy: "350", r: "6",
        fill: "url(#pat-bronze)", stroke: "#c99b50", "stroke-width": "1.2"
      }, col);

      // Engraved graduation tick marks between stops
      for (let ty = 138; ty <= 306; ty += 12) {
        sv("line", {
          x1: String(railX + 5), y1: String(ty),
          x2: String(railX + 10), y2: String(ty),
          stroke: "rgba(220,178,104,0.34)", "stroke-width": "1"
        }, col);
      }

      // 2. Four Large Sculpted Hammered-Bronze Stop-Pegs (220, 330, 440, 660 Hz) — zero tiny ▲/▼ clutter!
      const pegHandles = [];
      STOPS.forEach(st => {
        const pg = sv("g", {
          role: "button",
          tabindex: "0",
          "aria-label": `Afinar sino ${b.id} para ${st.freq} Hz (${st.note})`,
          style: "cursor:pointer"
        }, col);

        // Generous touch target (88 x 44 SVG units)
        sv("rect", {
          x: String(railX - 58), y: String(st.y - 22), width: "88", height: "44",
          fill: "transparent"
        }, pg);

        // Warm engraved bronze frequency tag to the left of the brass rod (no neon cyan!)
        const tagBg = sv("rect", {
          x: String(railX - 54), y: String(st.y - 13), width: "41", height: "26", rx: "13",
          fill: "rgba(22,18,12,0.88)", stroke: "rgba(186,140,72,0.52)", "stroke-width": "1.3"
        }, pg);
        const tagTxt = sv("text", {
          x: String(railX - 33.5), y: String(st.y + 5.5),
          "text-anchor": "middle",
          "font-family": "Marcellus, Georgia, serif",
          "font-size": "15",
          "font-weight": "700",
          fill: "#d4c29e"
        }, pg);
        tagTxt.textContent = String(st.freq);

        // Warm golden active halo behind peg
        const halo = sv("circle", {
          cx: String(railX), cy: String(st.y), r: "16",
          fill: "rgba(244,198,108,0.34)", filter: "url(#f-gold-glow)", opacity: "0"
        }, pg);

        // Large sculpted hammered-bronze stop-peg knob (r = 11.5)
        const knob = sv("circle", {
          cx: String(railX), cy: String(st.y), r: "11.5",
          fill: "url(#pat-bronze)", stroke: "#d9ac60", "stroke-width": "1.8"
        }, pg);
        const centerDot = sv("circle", {
          cx: String(railX), cy: String(st.y), r: "4.4",
          fill: "#2a1b0a"
        }, pg);

        const selectStop = e => {
          e.stopPropagation();
          setBellStop(i, st.idx, true);
        };
        pg.addEventListener("click", selectStop);
        pg.addEventListener("keydown", e => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setBellStop(i, st.idx, true); }
        });

        pegHandles[st.idx] = { root: pg, tagBg, tagTxt, halo, knob, centerDot };
      });

      // 4. Vertical resonance suspension rod (from crossbeam down to bell crown)
      const rodShadow = sv("line", {
        x1: String(b.x + 2), y1: "98", x2: String(b.x + 2), y2: "206",
        stroke: "rgba(4,9,12,0.65)", "stroke-width": "8"
      }, col);
      const rodLine = sv("line", {
        x1: String(b.x), y1: "98", x2: String(b.x), y2: "206",
        stroke: "url(#sin-rod-grad)", "stroke-width": "6"
      }, col);

      // 5. Horizontal sliding bronze clasp connecting tuning peg to bell yoke
      const claspGroup = sv("g", {}, col);
      sv("line", {
        x1: String(railX + 6), y1: "0", x2: String(b.x - 10), y2: "0",
        stroke: "#231608", "stroke-width": "7", "stroke-linecap": "round"
      }, claspGroup);
      sv("line", {
        x1: String(railX + 6), y1: "0", x2: String(b.x - 10), y2: "0",
        stroke: "url(#sin-rod-grad)", "stroke-width": "4", "stroke-linecap": "round"
      }, claspGroup);
      sv("rect", {
        x: String(b.x - 14), y: "-7", width: "28", height: "14", rx: "3",
        fill: "url(#pat-bronze)", stroke: "#ecc071", "stroke-width": "1.3"
      }, claspGroup);

      // 6. Sculpted Hammered-Bronze Temple Bell (pivots around (b.x, curY))
      const pivotG = sv("g", {
        role: "button",
        tabindex: "0",
        "aria-label": `Sino ${b.id}`,
        style: "cursor:grab"
      }, col);

      const scaleG = sv("g", {}, pivotG);

      // Expanding warm acoustic glow behind bell when struck
      const aura = sv("ellipse", {
        cx: "0", cy: "56", rx: "56", ry: "58",
        fill: "rgba(246,204,118,0.34)", filter: "url(#f-gold-glow)", opacity: "0"
      }, scaleG);

      // Cast-bronze shadow behind bell
      const bodyWrap = sv("g", { filter: "url(#f-cast-shadow)" }, scaleG);

      // Hollow recessed interior mouth (behind clapper)
      sv("ellipse", {
        cx: "0", cy: "90", rx: "44", ry: "10.5",
        fill: "url(#sin-bell-inner)", stroke: "#694519", "stroke-width": "1.5"
      }, bodyWrap);

      // Articulated swinging bronze clapper tongue (rotates with lag)
      const clapperG = sv("g", { transform: "translate(0, 62)" }, bodyWrap);
      sv("line", { x1: "0", y1: "0", x2: "0", y2: "36", stroke: "#40260b", "stroke-width": "5", "stroke-linecap": "round" }, clapperG);
      sv("line", { x1: "0", y1: "0", x2: "0", y2: "36", stroke: "#d49b46", "stroke-width": "2.6", "stroke-linecap": "round" }, clapperG);
      sv("circle", { cx: "0", cy: "39", r: "8.2", fill: "url(#pat-bronze)", stroke: "#f0c678", "stroke-width": "1.4" }, clapperG);
      sv("circle", { cx: "-2.4", cy: "36.5", r: "2.4", fill: "#fff2c6", opacity: "0.8" }, clapperG);

      // Bell crown cannon loops (top yoke)
      sv("path", {
        d: "M-14,8 C-14,-4 -5,-10 0,-10 C5,-10 14,-4 14,8 Z",
        fill: "url(#pat-bronze)", stroke: "#d4a254", "stroke-width": "1.4"
      }, bodyWrap);
      sv("circle", { cx: "0", cy: "-2", r: "4.2", fill: "#132227", stroke: "#ecc274", "stroke-width": "1.2" }, bodyWrap);

      // Main classical temple bell outer profile
      const bellPathD =
        "M-16,7 " +
        "C-22,12 -28,22 -30,38 " +
        "C-32,56 -39,72 -49,86 " +
        "C-51,89 -48,93 -42,93 " +
        "C-20,97 20,97 42,93 " +
        "C48,93 51,89 49,86 " +
        "C39,72 32,56 30,38 " +
        "C28,22 22,12 16,7 Z";

      // Layer 1: Hammered bronze base texture
      sv("path", { d: bellPathD, fill: "url(#pat-bronze)" }, bodyWrap);
      // Layer 2: Cylindrical 3D metallic chiaroscuro + cistern turquoise bounce light
      sv("path", { d: bellPathD, fill: "url(#sin-bell-shade)" }, bodyWrap);
      // Layer 3: Oxidized verdigris crown patina
      sv("path", { d: bellPathD, fill: "url(#sin-bell-verdigris)" }, bodyWrap);
      // Outer metallic edge contour
      sv("path", { d: bellPathD, fill: "none", stroke: "#41270c", "stroke-width": "1.6" }, bodyWrap);

      // Ornate shoulder & sound-bow cast bronze relief moldings
      sv("path", { d: "M-26,25 Q0,30 26,25", fill: "none", stroke: "#f0ca7d", "stroke-width": "1.7", opacity: "0.72" }, bodyWrap);
      sv("path", { d: "M-27,28 Q0,33 27,28", fill: "none", stroke: "#291605", "stroke-width": "1.3", opacity: "0.7" }, bodyWrap);
      sv("path", { d: "M-41,76 Q0,82 41,76", fill: "none", stroke: "#f4d28b", "stroke-width": "2.1", opacity: "0.75" }, bodyWrap);
      sv("path", { d: "M-43,79.5 Q0,85.5 43,79.5", fill: "none", stroke: "#281505", "stroke-width": "1.4", opacity: "0.75" }, bodyWrap);

      // Specular vertical hammered highlight on left waist
      sv("path", {
        d: "M-16,18 C-21,34 -24,56 -33,79",
        fill: "none", stroke: "#fff2cc", "stroke-width": "3.2", "stroke-linecap": "round", opacity: "0.42"
      }, bodyWrap);

      // Sound-bow bottom glowing rim
      sv("path", {
        d: "M-45,90 Q0,98 45,90",
        fill: "none", stroke: "url(#sin-bell-rim)", "stroke-width": "2.4", "stroke-linecap": "round"
      }, bodyWrap);

      // Engraved bronze medallion cartouche for Bell Letter (A, B, C, D)
      sv("circle", {
        cx: "0", cy: "54", r: "16.5",
        fill: "rgba(22,14,7,0.68)", stroke: "#e8be70", "stroke-width": "1.5"
      }, bodyWrap);
      const letterTxt = sv("text", {
        x: "0", y: "62.5",
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "24",
        "font-weight": "700",
        fill: "#fff0cb",
        filter: "url(#f-carved-stone)"
      }, bodyWrap);
      letterTxt.textContent = b.id;

      // Generous invisible drag/tap hit zone covering bell body
      sv("rect", {
        x: "-52", y: "-12", width: "104", height: "120",
        fill: "transparent"
      }, scaleG);

      // Pointer drag & tap interactions on bell body
      pivotG.addEventListener("pointerdown", e => onBellPointerDown(e, i));
      pivotG.addEventListener("keydown", e => {
        if (e.key === "ArrowUp") { e.preventDefault(); stepBell(i, 1); }
        else if (e.key === "ArrowDown") { e.preventDefault(); stepBell(i, -1); }
        else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ringBell(i, 1.0); }
      });

      bellEls[i] = Object.assign(bellEls[i] || {}, {
        col, pivotG, scaleG, clapperG, aura,
        rodLine, rodShadow, claspGroup,
        pegs: pegHandles
      });
    });
  }

  /* ==================== BELL INTERACTION & PHYSICS ==================== */
  function spawnRipple(x, gold = false) {
    for (let k = 0; k < 3; k++) {
      ripples.push({
        x,
        y: WATER_TOP_Y + 18 + k * 2,
        r: 8 + k * 7,
        maxR: 92 + k * 28,
        alpha: 0.72 - k * 0.14,
        speed: 58 + k * 14,
        gold
      });
    }
  }

  function spawnSoundRing(x, y, gold = false) {
    soundRings.push({
      x, y,
      r: 22,
      maxR: 112,
      alpha: 0.75,
      gold
    });
  }

  function ringBell(idx, intensity = 1.0, gold = false) {
    const st = STOPS[stopIdx[idx]];
    const p = bellPhys[idx];
    const b = BELLS[idx];

    foley.bellTone(st.freq);

    const dir = (idx % 2 === 0 ? 1 : -1) * (Math.random() < 0.5 ? 1 : -1);
    p.angVel += dir * (82 + intensity * 46);
    p.clapperVel -= dir * (135 + intensity * 65);
    p.energy = Math.min(1, p.energy + 0.85 * intensity);

    spawnRipple(b.x, gold || solvedNow);
    spawnSoundRing(b.x, p.curY + 86 * p.curScale, gold || solvedNow);
  }

  function setBellStop(idx, newStop, fromUser = true) {
    newStop = clamp(newStop, 0, STOPS.length - 1);
    if (playingArpeggio) cancelArpeggio();

    const changed = stopIdx[idx] !== newStop;
    stopIdx[idx] = newStop;

    if (fromUser) {
      if (changed) foley.ratchetClick();
      ringBell(idx, changed ? 0.95 : 0.75);
    }

    syncUI(fromUser);
  }

  function stepBell(idx, delta) {
    const next = clamp(stopIdx[idx] + delta, 0, STOPS.length - 1);
    if (next === stopIdx[idx]) {
      ringBell(idx, 0.55);
      return;
    }
    setBellStop(idx, next, true);
  }

  function onBellPointerDown(e, idx) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    if (playingArpeggio) cancelArpeggio();

    const pt = clientToSvg(e.clientX, e.clientY);
    drag = {
      bellIndex: idx,
      pointerId: e.pointerId,
      startClientY: e.clientY,
      startSvgY: pt.y,
      moved: false,
      startStop: stopIdx[idx]
    };

    try { bellEls[idx].pivotG.setPointerCapture(e.pointerId); } catch {}
    bellEls[idx].pivotG.style.cursor = "grabbing";
  }

  function onSvgPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    const dy = pt.y - drag.startSvgY;
    if (Math.abs(e.clientY - drag.startClientY) > 7 || Math.abs(dy) > 12) {
      drag.moved = true;
    }
    if (!drag.moved) return;

    const idx = drag.bellIndex;
    const targetY = clamp(STOPS[drag.startStop].y + dy, STOPS[3].y - 8, STOPS[0].y + 8);
    // Find closest stop magnetically
    let bestStop = 0;
    let bestDist = Infinity;
    STOPS.forEach(st => {
      const d = Math.abs(targetY - st.y);
      if (d < bestDist) { bestDist = d; bestStop = st.idx; }
    });

    if (bestStop !== stopIdx[idx]) {
      stopIdx[idx] = bestStop;
      foley.ratchetClick();
      ringBell(idx, 0.85);
      syncUI(true);
    }
  }

  function onSvgPointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const idx = drag.bellIndex;
    const wasMoved = drag.moved;
    try { bellEls[idx].pivotG.releasePointerCapture(e.pointerId); } catch {}
    bellEls[idx].pivotG.style.cursor = "grab";
    drag = null;

    // Pure tap on bell body rings current frequency without altering pitch
    if (!wasMoved) {
      ringBell(idx, 1.0);
      const b = BELLS[idx];
      const st = STOPS[stopIdx[idx]];
      setStatus("sin-status", "info", `Sino ${b.id} soa em ${st.freq} Hz (${st.note} · ${st.lobes} ondas estacionárias na água).`);
    }
  }

  svg.addEventListener("pointermove", onSvgPointerMove);
  svg.addEventListener("pointerup", onSvgPointerUp);
  svg.addEventListener("pointercancel", onSvgPointerUp);

  /* ==================== PLAY ARPEGGIO & SOLUTION CHECK ==================== */
  function playAllBells() {
    cancelArpeggio();
    playingArpeggio = true;
    if (playBtn) playBtn.disabled = true;
    arpeggioCausticBoost = 1.0;

    const ev = evaluateHarmonics();
    setStatus("sin-status", "info", "Os quatro sinos ecoam pela abóbada da cisterna (A → B → C → D)...");

    BELLS.forEach((_, idx) => {
      const t = setTimeout(() => {
        ringBell(idx, 1.15, ev.exactSolution);
        arpeggioCausticBoost = Math.max(arpeggioCausticBoost, 0.85);
      }, idx * 260);
      arpeggioTimers.push(t);
    });

    const finishTimer = setTimeout(() => {
      playingArpeggio = false;
      if (playBtn) playBtn.disabled = false;
      const check = evaluateHarmonics();

      if (check.exactSolution) {
        // Gentle full-chord resonant bloom
        [220, 330, 440, 660].forEach((f, k) => {
          const ct = setTimeout(() => foley.bellTone(f), k * 35);
          arpeggioTimers.push(ct);
        });
        BELLS.forEach((b, idx) => {
          bellPhys[idx].energy = 1.0;
          spawnRipple(b.x, true);
        });
        solvePulse = 1.0;
        solvedNow = true;
        markSolved("sinos");
        syncUI(false);
        setStatus("sin-status", "ok", "Harmonia perfeita! A (220 Hz) · B (440 Hz) · C (330 Hz) · D (660 Hz) despertam a ressonância da cisterna.");
        renderVictory(
          "sin-victory",
          "sinos",
          "O Acorde da Cisterna Ressoa",
          "As quatro ondas estacionárias alinharam-se na razão exata 2 : 4 : 3 : 6 (220 · 440 · 330 · 660 Hz).\nO travessão de bronze vibra em consonância pura e o selo acústico da câmara cede com um eco dourado.",
          resetPuzzle
        );
      } else {
        const problems = [];
        if (!check.distinct) problems.push("há frequências repetidas (precisam ser 4 notas distintas)");
        if (!check.relAB) problems.push(`B (${check.fB} Hz) precisa ser o dobro de A (${check.fA} Hz)`);
        if (!check.relAC) problems.push(`C (${check.fC} Hz) precisa ser 3/2 de A (${check.fA} Hz)`);
        if (!check.relCD) problems.push(`D (${check.fD} Hz) precisa ser o dobro de C (${check.fC} Hz)`);
        setStatus("sin-status", "warn", `Acorde dissonante — ${problems.join(" · ")}.`);
      }
    }, 4 * 260 + 180);
    arpeggioTimers.push(finishTimer);
  }

  /* ==================== UI & VISUAL SYNC ==================== */
  function syncUI(announceHint = false) {
    const ev = evaluateHarmonics();

    // 1. Update top stat pill
    if (statEl) {
      if (solvedNow && ev.exactSolution) {
        statEl.textContent = "Acorde: Harmônico ✓";
      } else if (ev.exactSolution) {
        statEl.textContent = "Relações: 3/3 · Toque os 4 sinos!";
      } else {
        const dupTag = ev.distinct ? "4 notas distintas" : "notas repetidas";
        statEl.textContent = `Relações: ${ev.count}/3 · ${dupTag}`;
      }
    }

    // 2. Update frieze law tablets
    const ruleStates = {
      ab: ev.relAB,
      ac: ev.relAC,
      cd: ev.relCD,
      distinct: ev.distinct
    };
    Object.entries(ruleStates).forEach(([key, ok]) => {
      const el = friezeRuleEls[key];
      if (!el) return;
      if (ok) {
        el.bg.setAttribute("fill", "rgba(22,62,56,0.82)");
        el.bg.setAttribute("stroke", "#7cd6c1");
        el.gem.setAttribute("fill", "#8cf0d8");
        el.gem.setAttribute("stroke", "#fff2c6");
        el.txt.setAttribute("fill", "#fff2cc");
      } else {
        const warnDup = key === "distinct" && !ok;
        el.bg.setAttribute("fill", warnDup ? "rgba(58,24,18,0.72)" : "rgba(8,16,19,0.72)");
        el.bg.setAttribute("stroke", warnDup ? "rgba(218,104,82,0.65)" : "rgba(176,136,74,0.40)");
        el.gem.setAttribute("fill", warnDup ? "#c74c38" : "#3c2e1c");
        el.gem.setAttribute("stroke", warnDup ? "#f0a08e" : "#876a3c");
        el.txt.setAttribute("fill", warnDup ? "#f3c5b8" : "#c4b69a");
      }
    });

    // 3. Update 3 harmonic bridge arcs
    [
      ["ab", ev.relAB],
      ["ac", ev.relAC],
      ["cd", ev.relCD]
    ].forEach(([key, ok]) => {
      const br = bridgeEls[key];
      if (!br) return;
      br.glowPath.setAttribute("opacity", ok ? "0.94" : "0");
      br.badgeBg.setAttribute("fill", ok ? "#143835" : "#101b1f");
      br.badgeBg.setAttribute("stroke", ok ? "#86e4ce" : "#6f5633");
      br.badgeText.setAttribute("fill", ok ? "#fff0c2" : "#9c8f77");
    });

    // 4. Update each bell's pegs, plaques, nudge states, and ARIA label
    const freqCounts = {};
    getFreqs().forEach(f => { freqCounts[f] = (freqCounts[f] || 0) + 1; });

    BELLS.forEach((b, i) => {
      const sIdx = stopIdx[i];
      const st = STOPS[sIdx];
      const els = bellEls[i];
      const isDup = freqCounts[st.freq] > 1;

      els.pivotG.setAttribute("aria-label", `Sino ${b.id} — ${st.freq} Hz (${st.note}). Toque para ouvir ou arraste para afinar.`);

      // Update stop pegs (warm hammered-gold active resonance, zero neon cyan!)
      els.pegs.forEach((peg, idx) => {
        const active = idx === sIdx;
        peg.halo.setAttribute("opacity", active ? "0.95" : "0");
        peg.knob.setAttribute("stroke", active ? "#fff2c2" : "#b88a46");
        peg.knob.setAttribute("stroke-width", active ? "2.4" : "1.5");
        peg.centerDot.setAttribute("fill", active ? "#ffe394" : "#2a1b0a");
        peg.tagBg.setAttribute("fill", active ? (isDup ? "rgba(92,30,20,0.95)" : "rgba(74,48,18,0.95)") : "rgba(18,16,12,0.82)");
        peg.tagBg.setAttribute("stroke", active ? (isDup ? "#ea7d64" : "#f5cf7a") : "rgba(176,134,68,0.42)");
        peg.tagTxt.setAttribute("fill", active ? "#fff8df" : "#bba98a");
      });

      // Update submerged Hz & wave-count bronze rim plaque
      els.plaqueMain.textContent = `${b.id} · ${st.freq} Hz`;
      els.plaqueSub.textContent = `${st.note} · ${st.lobes} ondas`;
      els.plaqueBg.setAttribute("stroke", isDup ? "rgba(220,104,80,0.8)" : (ev.exactSolution ? "#9ef0d8" : "#c49448"));
      els.plaqueMain.setAttribute("fill", isDup ? "#f6c9bc" : "#fae9c2");
    });

    // 5. Status prompt when user hits the exact tuning before clicking Play
    if (announceHint && ev.exactSolution && !solvedNow) {
      setStatus("sin-status", "ok", "Todas as relações harmônicas brilham em consonância! Pressione \"♪ Tocar os 4 Sinos (Conferir)\" para selar o acorde.");
    }
  }

  /* ==================== ANIMATION LOOP (PHYSICS + CANVAS2D) ==================== */
  function stepPhysics(dt) {
    const reduced = prefersReducedMotion();

    BELLS.forEach((b, i) => {
      const st = STOPS[stopIdx[i]];
      const p = bellPhys[i];
      const els = bellEls[i];

      if (reduced) {
        p.curY = st.y;
        p.curScale = st.scale;
        p.angle = 0;
        p.clapperAngle = 0;
      } else {
        // Vertical spring smoothly gliding bell & clasp to target stop
        const kY = 175;
        const dY = 19;
        const accY = (st.y - p.curY) * kY - p.velY * dY;
        p.velY += accY * dt;
        p.curY += p.velY * dt;

        // Smooth scale transition
        p.curScale += (st.scale - p.curScale) * Math.min(1, dt * 11);

        // Underdamped pendulum swing for bell body
        const kA = 56;
        const dA = 2.6;
        const accA = -p.angle * kA - p.angVel * dA;
        p.angVel += accA * dt;
        p.angle = clamp(p.angle + p.angVel * dt, -22, 22);

        // Secondary lagging clapper pendulum
        const kC = 82;
        const dC = 3.2;
        const accC = (p.angle * 0.45 - p.clapperAngle) * kC - p.clapperVel * dC;
        p.clapperVel += accC * dt;
        p.clapperAngle = clamp(p.clapperAngle + p.clapperVel * dt, -26, 26);
      }

      // Acoustic ring glow & standing wave boost decay
      p.energy = Math.max(0, p.energy - dt * 0.68);
      p.wavePhase += dt * (2.6 + st.lobes * 0.85);

      // Update SVG transforms
      els.rodLine.setAttribute("y2", p.curY.toFixed(1));
      els.rodShadow.setAttribute("y2", p.curY.toFixed(1));
      els.claspGroup.setAttribute("transform", `translate(0, ${p.curY.toFixed(1)})`);
      els.pivotG.setAttribute("transform", `translate(${b.x}, ${p.curY.toFixed(1)}) rotate(${p.angle.toFixed(2)})`);
      els.scaleG.setAttribute("transform", `scale(${p.curScale.toFixed(3)})`);
      els.clapperG.setAttribute("transform", `translate(0, 62) rotate(${p.clapperAngle.toFixed(2)})`);
      els.aura.setAttribute("opacity", (p.energy * 0.72 + solvePulse * 0.35).toFixed(3));

      // Update inverted cistern water reflection cleanly mirrored below WATER_TOP_Y
      const refl = reflectEls[i];
      if (refl) {
        const distAboveWater = Math.max(12, WATER_TOP_Y - (p.curY + 94 * p.curScale));
        const reflY = WATER_TOP_Y + 12 + distAboveWater * 0.34 + 92 * p.curScale;
        refl.setAttribute(
          "transform",
          `translate(${b.x}, ${reflY.toFixed(1)}) scale(${p.curScale.toFixed(3)}, ${(-p.curScale * 0.72).toFixed(3)}) rotate(${(-p.angle * 0.8).toFixed(2)})`
        );
      }
    });

    // Update expanding water ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += rp.speed * dt;
      rp.alpha -= dt * 0.56;
      if (rp.alpha <= 0.01 || rp.r >= rp.maxR) ripples.splice(i, 1);
    }

    // Update rising bell soundwave rings
    for (let i = soundRings.length - 1; i >= 0; i--) {
      const sr = soundRings[i];
      sr.r += 118 * dt;
      sr.alpha -= dt * 0.95;
      if (sr.alpha <= 0.01 || sr.r >= sr.maxR) soundRings.splice(i, 1);
    }

    // Update atmospheric motes
    if (!reduced) {
      motes.forEach(m => {
        m.x += (m.vx + Math.sin(elapsed * 0.8 + m.phase) * 3.5) * dt;
        m.y += m.vy * dt;
        if (m.y < 105) { m.y = 420; m.x = 100 + ((m.x + 173) % 760); }
        if (m.x < 85) m.x = 875;
        if (m.x > 875) m.x = 85;
      });
    }

    solvePulse = Math.max(0, solvePulse - dt * 0.42);
    arpeggioCausticBoost = Math.max(0, arpeggioCausticBoost - dt * 0.55);
  }

  function renderCanvas() {
    if (!ctx) return;
    ctx.clearRect(0, 0, 960, 640);
    const reduced = prefersReducedMotion();
    const ev = evaluateHarmonics();

    // 1. Subtle oil-lamp warm flicker halos on left & right stone piers
    const flick = reduced ? 1 : (0.92 + 0.08 * Math.sin(elapsed * 7.3) + 0.05 * Math.sin(elapsed * 13.7));
    [70, 890].forEach(lx => {
      const g = ctx.createRadialGradient(lx, 202, 2, lx, 202, 58 * flick);
      g.addColorStop(0, "rgba(255, 224, 150, 0.24)");
      g.addColorStop(0.45, "rgba(232, 146, 56, 0.09)");
      g.addColorStop(1, "rgba(232, 146, 56, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, 202, 58 * flick, 0, Math.PI * 2);
      ctx.fill();
    });

    // 2. Drifting subterranean vault dust/mist motes
    motes.forEach(m => {
      const a = 0.16 + 0.14 * Math.sin(elapsed * 1.6 + m.phase);
      ctx.fillStyle = m.warm
        ? `rgba(255, 220, 142, ${a.toFixed(3)})`
        : `rgba(142, 222, 214, ${(a * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    });

    // 3. Expanding golden sound rings from struck bells
    soundRings.forEach(sr => {
      ctx.save();
      ctx.strokeStyle = sr.gold
        ? `rgba(255, 228, 146, ${(sr.alpha * 0.62).toFixed(3)})`
        : `rgba(130, 226, 210, ${(sr.alpha * 0.52).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sr.x, sr.y, sr.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });

    // 4. Clipped Cistern Water Surface & Underwater Resonance Layer
    ctx.save();
    ctx.beginPath();
    ctx.rect(28, WATER_TOP_Y, 904, WATER_BOTTOM_Y - WATER_TOP_Y);
    ctx.clip();

    // 4a. Shimmering harmonic water caustics (intensifies on arpeggio & solve!)
    const causticStrength = 0.075 + arpeggioCausticBoost * 0.14 + solvePulse * 0.24 + (ev.exactSolution ? 0.045 : 0);
    for (let band = 0; band < 5; band++) {
      const by = WATER_TOP_Y + 26 + band * 34;
      ctx.beginPath();
      for (let x = 32; x <= 928; x += 24) {
        const wave = Math.sin(x * 0.018 + elapsed * (0.9 + band * 0.22) + band * 1.4) * 5.5
          + Math.cos(x * 0.031 - elapsed * 0.7 + band) * 3.2;
        if (x === 32) ctx.moveTo(x, by + wave);
        else ctx.lineTo(x, by + wave);
      }
      ctx.strokeStyle = (arpeggioCausticBoost > 0.2 || solvePulse > 0.1 || ev.exactSolution)
        ? `rgba(244, 218, 140, ${(causticStrength * 0.9).toFixed(3)})`
        : `rgba(116, 216, 208, ${causticStrength.toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // 4b. Expanding concentric elliptical water ripples from bell strikes
    ripples.forEach(rp => {
      const rx = rp.r;
      const ry = rp.r * 0.26;
      ctx.strokeStyle = rp.gold
        ? `rgba(255, 224, 138, ${rp.alpha.toFixed(3)})`
        : `rgba(136, 232, 218, ${rp.alpha.toFixed(3)})`;
      ctx.lineWidth = rp.gold ? 2.2 : 1.7;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    });

    // 4c. Live Harmonic Standing Waves beneath each bell (exact 2 : 3 : 4 : 6 lobes!)
    const waveY = 524;
    const halfW = 64;
    BELLS.forEach((b, i) => {
      const st = STOPS[stopIdx[i]];
      const p = bellPhys[i];
      const lobes = st.lobes; // 2, 3, 4, or 6 exact half-waves
      const baseAmp = 16 + p.energy * 13 + solvePulse * 7;
      const osc = reduced ? 0.85 : Math.cos(p.wavePhase);

      // Soft translucent standing-wave envelope (shows exact lobes clearly even at zero-crossing!)
      ctx.beginPath();
      for (let step = 0; step <= 64; step++) {
        const u = step / 64;
        const x = b.x - halfW + u * (halfW * 2);
        const env = Math.sin(lobes * Math.PI * u) * baseAmp;
        if (step === 0) ctx.moveTo(x, waveY - env);
        else ctx.lineTo(x, waveY - env);
      }
      for (let step = 64; step >= 0; step--) {
        const u = step / 64;
        const x = b.x - halfW + u * (halfW * 2);
        const env = Math.sin(lobes * Math.PI * u) * baseAmp;
        ctx.lineTo(x, waveY + env);
      }
      ctx.closePath();
      const envAlpha = 0.12 + p.energy * 0.16 + solvePulse * 0.12;
      ctx.fillStyle = (p.energy > 0.35 || ev.exactSolution)
        ? `rgba(246, 212, 128, ${envAlpha.toFixed(3)})`
        : `rgba(104, 212, 198, ${envAlpha.toFixed(3)})`;
      ctx.fill();

      // Ghost opposite-phase standing wave silhouette
      ctx.beginPath();
      for (let step = 0; step <= 64; step++) {
        const u = step / 64;
        const x = b.x - halfW + u * (halfW * 2);
        const y = waveY - Math.sin(lobes * Math.PI * u) * baseAmp * (-osc);
        if (step === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(128, 224, 210, ${(0.28 + p.energy * 0.25).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Primary glowing standing wave
      ctx.save();
      ctx.beginPath();
      for (let step = 0; step <= 64; step++) {
        const u = step / 64;
        const x = b.x - halfW + u * (halfW * 2);
        const y = waveY - Math.sin(lobes * Math.PI * u) * baseAmp * osc;
        if (step === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = (p.energy > 0.28 || ev.exactSolution) ? "#ffe596" : "#86ebd8";
      ctx.lineWidth = 2.4 + p.energy * 1.2;
      ctx.shadowColor = (p.energy > 0.28 || ev.exactSolution) ? "rgba(255,216,112,0.85)" : "rgba(104,226,208,0.8)";
      ctx.shadowBlur = 8 + p.energy * 10;
      ctx.stroke();
      ctx.restore();

      // Crisp standing-wave node markers along axis (makes 2/3/4/6 lobe count effortless to count!)
      for (let n = 1; n < lobes; n++) {
        const nx = b.x - halfW + (n / lobes) * (halfW * 2);
        ctx.fillStyle = "rgba(255, 240, 196, 0.72)";
        ctx.beginPath();
        ctx.arc(nx, waveY, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    ctx.restore();
  }

  function loop(ts) {
    if (!tabActive) {
      rafId = 0;
      return;
    }
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    elapsed += dt;

    stepPhysics(dt);
    renderCanvas();

    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (rafId) return;
    lastTs = 0;
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (!rafId) return;
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  /* ==================== CONTROLS & RESET ==================== */
  function resetPuzzle() {
    cancelArpeggio();
    solvedNow = false;
    solvePulse = 0;
    arpeggioCausticBoost = 0;
    ripples.length = 0;
    soundRings.length = 0;

    INITIAL_STOPS.forEach((s, i) => {
      stopIdx[i] = s;
      bellPhys[i].velY = 0;
      bellPhys[i].angVel = (i % 2 === 0 ? 1 : -1) * 28;
      bellPhys[i].energy = 0.25;
    });

    const vBox = $("sin-victory");
    if (vBox) {
      vBox.hidden = true;
      vBox.replaceChildren();
    }

    foley.bronzeClink(0.95);
    syncUI(false);
    setStatus("sin-status", "info", "Toque nos pinos de ajuste de cada sino para alterar o nível/frequência (ou toque no sino para ouvir sua nota) e depois toque o acorde.");
  }

  if (playBtn) {
    playBtn.addEventListener("click", () => {
      playAllBells();
    });
  }

  if (hintBtn) {
    hintBtn.addEventListener("click", () => {
      if (hintsShown < HINTS.length) {
        hintsShown++;
        foley.paperLift();
        renderHints("sin-hints", "sin-hint", HINTS, hintsShown);
      }
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      resetPuzzle();
    });
  }

  /* ==================== BOOTSTRAP ==================== */
  function init() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);
    buildDefs(defs);

    const sceneRoot = sv("g", {}, svg);
    buildArchitecture(sceneRoot);
    buildWaterBasin(sceneRoot);
    buildFriezeAndBeam(sceneRoot);
    buildHarmonicBridges(sceneRoot);
    buildBells(sceneRoot);

    renderHints("sin-hints", "sin-hint", HINTS, hintsShown);
    syncUI(false);
    stepPhysics(0.016);
    renderCanvas();

    registerTabHook("sinos", active => {
      tabActive = active;
      if (active) {
        startLoop();
      } else {
        cancelArpeggio();
        stopLoop();
      }
    });
  }

  init();
})();

/* Puzzle VII — As Polias do Cais
 * Museum-grade ancient Greek harbor gantry hoist with authentic mechanical-advantage
 * block-and-tackle rigs (×1, ×2, ×3, ×4), rising weathered Pentelic marble statue,
 * chiseled bronze Force Dial, sculpted hammered-bronze counterweights resting on
 * the stone quay, spring-damped hoist physics, drag + tap controls, and Canvas2D
 * shimmering Aegean water reflections & droplets.
 */
(() => {
  "use strict";

  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook } = CORE;

  /* ==================== MATHEMATICAL INVARIANTS ==================== */
  // Verified unique solution out of 24 permutations:
  // Rig 0 (×1) <- 15, Rig 1 (×2) <- 25, Rig 2 (×3) <- 65, Rig 3 (×4) <- 40
  // 1×15 + 2×25 + 3×65 + 4×40 = 15 + 50 + 195 + 160 = 420 kg
  const RIGS = [
    { idx: 0, mult: 1, x: 215, name: "Roldana fixa", strands: 1 },
    { idx: 1, mult: 2, x: 390, name: "Roldana móvel", strands: 2 },
    { idx: 2, mult: 3, x: 565, name: "Talha tripla", strands: 3 },
    { idx: 3, mult: 4, x: 740, name: "Talha quádrupla", strands: 4 }
  ];

  const WEIGHTS = [15, 25, 40, 65];
  const QUAY_XS = [265, 405, 555, 695];
  const QUAY_Y = 546;
  const TARGET_FORCE = 420;

  const WEIGHT_SCALE = { 15: 0.84, 25: 0.93, 40: 1.03, 65: 1.14 };
  const WEIGHT_DROP = { 15: 20, 25: 27, 40: 36, 65: 46 };

  // Spatial landmarks matched to bg-polias.jpg (960 × 660)
  const BEAM_TOP_Y = 78;
  const BEAM_MID_Y = 107;
  const BEAM_BOT_Y = 134;
  const HOOK_REST_Y = 278;       // S-hook crook Y when rig is unloaded
  const STATUE_X = 478;          // Open Aegean harbor bay center between Rig 1 & Rig 2
  const WATERLINE_Y = 502;       // Exact stone quay / Aegean sea boundary in bg-polias.jpg
  const LATCH_RING_Y = 242;      // Exact bronze hoist latch lock height for 420 kg
  const DIAL_X = 88;
  const DIAL_Y = 275;
  const GAUGE_X = 874;

  const HINTS = [
    "Cada conjunto multiplica o contrapeso pelo número de cabos que sustentam a carga: Força = (×1)·P₁ + (×2)·P₂ + (×3)·P₃ + (×4)·P₄. Note que pendurar 65 kg na talha ×4 já gera 260 kg — e com {15, 25, 40} nas demais talhas nunca se obtém exatamente os 160 kg restantes.",
    "Experimente colocar o contrapeso de 65 kg na talha ×3 (195 kg) e o de 40 kg na talha ×4 (160 kg). Juntos, eles já erguem 355 kg, faltando exatamente 65 kg para travar a estátua em 420 kg.",
    "Com 65 kg em ×3 e 40 kg em ×4, resta combinar 15 kg e 25 kg em ×1 e ×2 para somar 65 kg: pendure 25 kg em ×2 (50 kg) e 15 kg em ×1 (15 kg) — total exato de 420 kg!"
  ];

  /* ==================== DOM REFERENCES ==================== */
  const svg = $("pol-svg");
  const canvas = $("pol-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  if (!svg) return;

  const reducedMotionMQ = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => !!(reducedMotionMQ && reducedMotionMQ.matches);

  /* ==================== PUZZLE & SPRING PHYSICS STATE ==================== */
  const placement = [null, null, null, null]; // rigIdx -> weight | null
  let selectedWeight = null;
  let hintsShown = 0;
  let solvedNow = false;
  let everSolved = false;
  let lastTotalForce = 0;

  // Per-rig vertical hook drop & micro-sway springs
  const rigDrop = [0, 0, 0, 0];
  const rigDropVel = [0, 0, 0, 0];
  const rigTargetDrop = [0, 0, 0, 0];
  const rigSwing = [0, 0, 0, 0];
  const rigSwingVel = [0, 0, 0, 0];

  // Statue vertical ringY spring (418 submerged -> 242 exact latch -> 210..226 over-strain)
  let curRingY = 418;
  let targetRingY = 418;
  let ringVel = 0;

  // Force dial needle spring (displayed force in kg)
  let curDialForce = 0;
  let targetDialForce = 0;
  let dialVel = 0;

  // Pointer drag state
  let drag = null;

  // Animation & harbor Canvas2D atmosphere state
  let tabActive = false;
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;
  let solvePulse = 0;
  let splashRipples = [];
  let waterDrops = [];
  let goldSparks = [];

  // Gentle sunlit sea-breeze dust / sun-glint motes
  const sunMotes = Array.from({ length: 20 }, (_, i) => ({
    x: 155 + ((i * 197.3) % 650),
    y: 145 + ((i * 89.7) % 335),
    r: 1.1 + (i % 4) * 0.42,
    vx: 4 + (i % 5) * 1.8,
    vy: -1.4 + (i % 3) * 1.1,
    phase: i * 1.41,
    alpha: 0.24 + (i % 4) * 0.11
  }));

  // Horizontal Aegean sea shimmer bands (background bay & foreground water)
  const shimmerBands = [
    ...Array.from({ length: 14 }, (_, i) => ({
      zone: "bay",
      x: 175 + ((i * 131) % 580),
      y: 432 + (i * 4.9),
      w: 26 + (i % 4) * 16,
      phase: i * 0.93,
      speed: 0.9 + (i % 5) * 0.22
    })),
    ...Array.from({ length: 12 }, (_, i) => ({
      zone: "fore",
      x: 65 + ((i * 149) % 810),
      y: 604 + (i * 4.2),
      w: 34 + (i % 4) * 20,
      phase: i * 1.17,
      speed: 1.15 + (i % 4) * 0.25
    }))
  ];

  /* ==================== SVG ELEMENT HANDLES ==================== */
  const rigEls = [];          // per rig: { upperWheels, lowerGroup, lowerWheels, ropesGroup, hookSlot, glow, hitArea, tensionOverlay }
  const socketEls = {};       // weight -> { glow, markGroup }
  let quayWeightsLayer = null;
  let dragLayer = null;
  let statueGroup = null;
  let statueCableLine = null;
  let statueCableBorder = null;
  let statueCableDash = null;
  let collectorLines = [];
  let latchLeftJaw = null;
  let latchRightJaw = null;
  let latchJewel = null;
  let latchHalo = null;
  let dialNeedle = null;
  let dialValueText = null;
  let dialTargetJewel = null;
  let gaugePointer = null;
  let gaugeReadout = null;
  let waterlineFoamGroup = null;

  /* ==================== GEOMETRY & MATH HELPERS ==================== */
  function weightHeight(w) {
    return 66 * WEIGHT_SCALE[w];
  }

  function isWeightPlaced(w) {
    return placement.includes(w);
  }

  function findRigOfWeight(w) {
    const idx = placement.indexOf(w);
    return idx >= 0 ? idx : null;
  }

  function placedCount() {
    let n = 0;
    for (let i = 0; i < 4; i++) if (placement[i] != null) n++;
    return n;
  }

  function computeTotalForce() {
    let sum = 0;
    for (let i = 0; i < 4; i++) {
      if (placement[i] != null) sum += RIGS[i].mult * placement[i];
    }
    return sum;
  }

  function computeTargetRingY(force, count) {
    if (force <= 0) return 418;
    if (force === TARGET_FORCE && count === 4) return LATCH_RING_Y;
    if (force < TARGET_FORCE) {
      // Clear visual gap (>= 16px below latch even at 415 kg)
      return 418 - (force / TARGET_FORCE) * 160;
    }
    // Over-tensioned (> 420 kg): visibly pulled past latch toward beam
    const over = Math.min(1, (force - TARGET_FORCE) / 30);
    return LATCH_RING_Y - 16 - over * 16;
  }

  function hookWorldPos(rigIdx) {
    return {
      x: RIGS[rigIdx].x,
      y: HOOK_REST_Y + rigDrop[rigIdx]
    };
  }

  function clientToSvg(clientX, clientY) {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 480, y: 330 };
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  /* ==================== SVG DEFS (PAINTERLY MATERIALS) ==================== */
  function buildDefs(defs) {
    // Sunlit bronze 3D directional lighting overlay (keeps url(#pat-bronze) grain vivid)
    const brShade = sv("linearGradient", { id: "pol-bronze-shade", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2c6", "stop-opacity": "0.42" }, brShade);
    sv("stop", { offset: "30%", "stop-color": "#d9a24b", "stop-opacity": "0.10" }, brShade);
    sv("stop", { offset: "65%", "stop-color": "#3d230c", "stop-opacity": "0.30" }, brShade);
    sv("stop", { offset: "88%", "stop-color": "#26463d", "stop-opacity": "0.34" }, brShade);
    sv("stop", { offset: "100%", "stop-color": "#3c695d", "stop-opacity": "0.24" }, brShade);

    // Cylindrical bronze highlight (for medallions, sheaves, straps)
    const brCyl = sv("linearGradient", { id: "pol-bronze-cyl", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffefc2", "stop-opacity": "0.44" }, brCyl);
    sv("stop", { offset: "34%", "stop-color": "#cf943e", "stop-opacity": "0.08" }, brCyl);
    sv("stop", { offset: "72%", "stop-color": "#2c1808", "stop-opacity": "0.38" }, brCyl);
    sv("stop", { offset: "100%", "stop-color": "#1e3730", "stop-opacity": "0.42" }, brCyl);

    // Recessed concave shade for beam multiplier medallions
    const medShade = sv("radialGradient", { id: "pol-med-shade", cx: "36%", cy: "30%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2c8", "stop-opacity": "0.24" }, medShade);
    sv("stop", { offset: "55%", "stop-color": "#3c230d", "stop-opacity": "0.38" }, medShade);
    sv("stop", { offset: "100%", "stop-color": "#211206", "stop-opacity": "0.66" }, medShade);

    // Forged bright brass (S-hooks, wheel spokes, axles, needle)
    const brass = sv("linearGradient", { id: "pol-brass", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f9da92" }, brass);
    sv("stop", { offset: "48%", "stop-color": "#c98b37" }, brass);
    sv("stop", { offset: "100%", "stop-color": "#643c11" }, brass);

    // Sculpted counterweight translucent waist patina band
    const wBand = sv("linearGradient", { id: "pol-w-band", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#5e3d1c", "stop-opacity": "0.30" }, wBand);
    sv("stop", { offset: "50%", "stop-color": "#361f0b", "stop-opacity": "0.44" }, wBand);
    sv("stop", { offset: "100%", "stop-color": "#243d35", "stop-opacity": "0.52" }, wBand);

    // Soft watercolor contact shadow blur
    const softSh = sv("filter", { id: "pol-soft-shadow", x: "-30%", y: "-50%", width: "160%", height: "200%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "3.0" }, softSh);

    // Contact shadow radial gradient for weights on stone quay
    const qSh = sv("radialGradient", { id: "pol-quay-sh", cx: "46%", cy: "50%", r: "52%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#2c1b0b", "stop-opacity": "0.52" }, qSh);
    sv("stop", { offset: "60%", "stop-color": "#452e17", "stop-opacity": "0.24" }, qSh);
    sv("stop", { offset: "100%", "stop-color": "#452e17", "stop-opacity": "0" }, qSh);

    // Carved stone socket recessed dish gradient
    const sockDish = sv("radialGradient", { id: "pol-sock-dish", cx: "42%", cy: "36%", r: "64%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#c5b293", "stop-opacity": "0.44" }, sockDish);
    sv("stop", { offset: "70%", "stop-color": "#8b7454", "stop-opacity": "0.52" }, sockDish);
    sv("stop", { offset: "100%", "stop-color": "#5d4930", "stop-opacity": "0.62" }, sockDish);

    // Hook & socket golden magnetic target glow
    const hookGlow = sv("radialGradient", { id: "pol-hook-glow", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffefc0", "stop-opacity": "0.78" }, hookGlow);
    sv("stop", { offset: "58%", "stop-color": "#e5aa46", "stop-opacity": "0.32" }, hookGlow);
    sv("stop", { offset: "100%", "stop-color": "#e5aa46", "stop-opacity": "0" }, hookGlow);

    // Weathered classical Pentelic marble statue shading
    const marble = sv("linearGradient", { id: "pol-marble", x1: "12%", y1: "4%", x2: "88%", y2: "92%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fffbf1" }, marble);
    sv("stop", { offset: "32%", "stop-color": "#f1e7d3" }, marble);
    sv("stop", { offset: "68%", "stop-color": "#cec0a6" }, marble);
    sv("stop", { offset: "100%", "stop-color": "#9b8d75" }, marble);

    // Wet sea-moss verdigris patina creeping up lower marble folds
    const marbleWet = sv("linearGradient", { id: "pol-marble-wet", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#4f8d82", "stop-opacity": "0" }, marbleWet);
    sv("stop", { offset: "58%", "stop-color": "#4f8d82", "stop-opacity": "0.14" }, marbleWet);
    sv("stop", { offset: "100%", "stop-color": "#2b6761", "stop-opacity": "0.48" }, marbleWet);

    // Force dial warm aged parchment-bronze face
    const dialFace = sv("radialGradient", { id: "pol-dial-face", cx: "44%", cy: "38%", r: "62%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f8edd3" }, dialFace);
    sv("stop", { offset: "68%", "stop-color": "#e4cfa6" }, dialFace);
    sv("stop", { offset: "100%", "stop-color": "#bfa170" }, dialFace);

    // Jewel states for Force Dial & Hoist Latch
    const jewelOff = sv("radialGradient", { id: "pol-jewel-off", cx: "36%", cy: "32%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#80b4a6" }, jewelOff);
    sv("stop", { offset: "55%", "stop-color": "#37645b" }, jewelOff);
    sv("stop", { offset: "100%", "stop-color": "#16302a" }, jewelOff);

    const jewelOn = sv("radialGradient", { id: "pol-jewel-on", cx: "38%", cy: "34%", r: "66%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fffce4" }, jewelOn);
    sv("stop", { offset: "32%", "stop-color": "#9bf4c6" }, jewelOn);
    sv("stop", { offset: "72%", "stop-color": "#2eb582" }, jewelOn);
    sv("stop", { offset: "100%", "stop-color": "#156348" }, jewelOn);

    const jewelWarn = sv("radialGradient", { id: "pol-jewel-warn", cx: "38%", cy: "34%", r: "66%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffe1d4" }, jewelWarn);
    sv("stop", { offset: "40%", "stop-color": "#e0583c" }, jewelWarn);
    sv("stop", { offset: "100%", "stop-color": "#7b1d12" }, jewelWarn);

    const latchHaloG = sv("radialGradient", { id: "pol-latch-halo", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff5c2", "stop-opacity": "0.95" }, latchHaloG);
    sv("stop", { offset: "42%", "stop-color": "#f0bd5e", "stop-opacity": "0.48" }, latchHaloG);
    sv("stop", { offset: "100%", "stop-color": "#f0bd5e", "stop-opacity": "0" }, latchHaloG);

    // Harbor bay clipPath: statue emerges seamlessly from the Aegean sea right at y = 502!
    const bayClip = sv("clipPath", { id: "pol-bay-clip" }, defs);
    sv("rect", { x: 400, y: 134, width: 156, height: WATERLINE_Y - 134 }, bayClip);
  }

  /* ==================== SCULPTED BRONZE COUNTERWEIGHT GRAPHIC ==================== */
  // Local coords: top bail eye center at (0, 0), flat bronze foot at (0, 66 * scale)
  function buildWeightGraphic(w, opts = {}) {
    const s = WEIGHT_SCALE[w];
    const g = sv("g", { class: "pol-weight-art" });
    const inner = sv("g", { transform: `scale(${s.toFixed(3)})` }, g);

    // 1. Forged upper bronze lifting ring (hooks seamlessly into S-hook crook at 0,0)
    sv("circle", {
      cx: 0, cy: 1.5, r: 8.6,
      fill: "none", stroke: "#2f1e0e", "stroke-width": "5.2"
    }, inner);
    sv("circle", {
      cx: 0, cy: 1.5, r: 8.6,
      fill: "none", stroke: "url(#pol-brass)", "stroke-width": "3.0"
    }, inner);
    sv("path", {
      d: "M -6,-4.2 A 8.4,8.4 0 0,1 2,-6.5",
      fill: "none", stroke: "#fff2c6", "stroke-width": "1.1", "stroke-linecap": "round", opacity: "0.78"
    }, inner);

    // 2. Stepped bronze collar lug connecting ring to weight shoulders
    sv("path", {
      d: "M -10,14 C -10,9 -6,7 0,7 C 6,7 10,9 10,14 Z",
      fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.5"
    }, inner);
    sv("path", {
      d: "M -10,14 C -10,9 -6,7 0,7 C 6,7 10,9 10,14 Z",
      fill: "url(#pol-bronze-shade)"
    }, inner);

    // 3. Heavy naval bell-weight cast-bronze body (trapezoidal Greek harbor counterweight)
    const bodyD = "M -14,14 C -20,16 -23,25 -25,40 L -27,57 C -27,63 -23,66 -17,66 L 17,66 C 23,66 27,63 27,57 L 25,40 C 23,25 20,16 14,14 Z";
    sv("path", { d: bodyD, fill: "url(#pat-bronze)" }, inner);
    sv("path", { d: bodyD, fill: "url(#pol-bronze-shade)" }, inner);

    // Subtle recessed patina waist belt
    const beltD = "M -24.2,33 L 24.2,33 L 25.4,49 L -25.4,49 Z";
    sv("path", { d: beltD, fill: "url(#pol-w-band)" }, inner);
    sv("line", { x1: -24.0, y1: 33, x2: 24.0, y2: 33, stroke: "#2f1e0e", "stroke-width": "1.25", opacity: "0.72" }, inner);
    sv("line", { x1: -24.2, y1: 34.1, x2: 24.2, y2: 34.1, stroke: "#f6d486", "stroke-width": "0.8", opacity: "0.52" }, inner);
    sv("line", { x1: -25.2, y1: 49, x2: 25.2, y2: 49, stroke: "#2f1e0e", "stroke-width": "1.25", opacity: "0.72" }, inner);
    sv("line", { x1: -25.4, y1: 50.1, x2: 25.4, y2: 50.1, stroke: "#f6d486", "stroke-width": "0.75", opacity: "0.45" }, inner);

    // Riveted shoulder molding
    sv("path", {
      d: "M -15,18.5 Q 0,21 15,18.5",
      fill: "none", stroke: "#2f1e0e", "stroke-width": "1.1", opacity: "0.6"
    }, inner);
    sv("path", {
      d: "M -15,17.4 Q 0,19.8 15,17.4",
      fill: "none", stroke: "#ffedc0", "stroke-width": "0.9", opacity: "0.58"
    }, inner);

    // Sunlit left rim highlight
    sv("path", {
      d: "M -13,16 C -18,19 -20.5,27 -22.2,40 L -23.6,55",
      fill: "none", stroke: "#fff1c4", "stroke-width": "1.6", "stroke-linecap": "round", opacity: "0.62"
    }, inner);

    // Bottom beveled foot groove
    sv("path", {
      d: "M -26,58.5 L 26,58.5",
      fill: "none", stroke: "#2f1e0e", "stroke-width": "1.2", opacity: "0.7"
    }, inner);

    // Crisp warm dark-sepia hand-inked outer contour
    sv("path", {
      d: bodyD,
      fill: "none",
      stroke: opts.selected ? "#ffe296" : "#2f1e0e",
      "stroke-width": opts.selected ? "2.4" : "1.85",
      "stroke-linejoin": "round"
    }, inner);

    if (opts.selected) {
      sv("path", {
        d: bodyD,
        fill: "none", stroke: "#2f1e0e", "stroke-width": "1.0", "stroke-linejoin": "round"
      }, inner);
    }

    // Bold chiseled Marcellus numeral (NO tiny "kg" text)
    const numSh = sv("text", {
      x: 0.9, y: 47.4,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "22",
      "font-weight": "700",
      fill: "#221205",
      opacity: "0.86"
    }, inner);
    numSh.textContent = String(w);

    const numTxt = sv("text", {
      x: 0, y: 46.2,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "22",
      "font-weight": "700",
      fill: "#fce6a8",
      stroke: "#2f1e0e",
      "stroke-width": "0.65",
      "paint-order": "stroke"
    }, inner);
    numTxt.textContent = String(w);

    return g;
  }

  /* ==================== SPOKED BRONZE SHEAVE WHEEL BUILDER ==================== */
  function buildSheaveWheel(parent, cx, cy, r) {
    const g = sv("g", { transform: `translate(${cx}, ${cy})` }, parent);
    const rotG = sv("g", { class: "pol-wheel-rot" }, g);

    // Deep rope groove rim
    sv("circle", { cx: 0, cy: 0, r: r, fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.65" }, rotG);
    sv("circle", { cx: 0, cy: 0, r: r, fill: "url(#pol-bronze-shade)", opacity: "0.7" }, rotG);
    sv("circle", { cx: 0, cy: 0, r: (r - 3.2).toFixed(1), fill: "#382411", stroke: "#2f1e0e", "stroke-width": "1.1", opacity: "0.85" }, rotG);

    // 4 forged bronze spokes
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 4;
      const dx = Math.cos(a) * (r - 3.5);
      const dy = Math.sin(a) * (r - 3.5);
      sv("line", {
        x1: (-dx).toFixed(1), y1: (-dy).toFixed(1),
        x2: dx.toFixed(1), y2: dy.toFixed(1),
        stroke: "url(#pol-brass)", "stroke-width": "2.4", "stroke-linecap": "round"
      }, rotG);
    }

    // Inner bright rim bevel
    sv("circle", {
      cx: 0, cy: 0, r: (r - 2.2).toFixed(1),
      fill: "none", stroke: "#f7d78b", "stroke-width": "0.9", opacity: "0.65"
    }, rotG);

    // Central axle pin
    sv("circle", { cx: 0, cy: 0, r: 3.6, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.2" }, g);
    sv("circle", { cx: -0.9, cy: -0.9, r: 1.1, fill: "#fff2c6", opacity: "0.85" }, g);

    return rotG;
  }

  /* ==================== STONE QUAY SOCKETS (y = 546) ==================== */
  function buildQuaySockets(parent) {
    WEIGHTS.forEach((w, i) => {
      const cx = QUAY_XS[i];
      const s = WEIGHT_SCALE[w];
      const rx = 29 * s;
      const ry = 9.5;
      const g = sv("g", { class: "pol-quay-socket" }, parent);

      // Magnetic target halo (visible when returning a weight to quay)
      const glow = sv("ellipse", {
        cx, cy: QUAY_Y + 1,
        rx: rx + 12, ry: ry + 7,
        fill: "url(#pol-hook-glow)",
        stroke: "#f6cf78",
        "stroke-width": "1.6",
        opacity: "0"
      }, g);

      // Subtle recessed limestone socket dish
      sv("ellipse", {
        cx, cy: QUAY_Y + 1,
        rx, ry,
        fill: "url(#pol-sock-dish)",
        stroke: "#5b482e",
        "stroke-width": "1.2",
        opacity: "0.78"
      }, g);
      sv("path", {
        d: `M ${(cx - rx + 4).toFixed(1)},${(QUAY_Y + 2).toFixed(1)} A ${(rx - 4).toFixed(1)},${(ry - 1.5).toFixed(1)} 0 0,0 ${(cx + rx - 4).toFixed(1)},${(QUAY_Y + 2).toFixed(1)}`,
        fill: "none", stroke: "#f7ebd3", "stroke-width": "1.0", opacity: "0.52"
      }, g);

      // Faint chiseled numeral ONLY visible when socket is EMPTY (hidden when weight rests here!)
      const markGroup = sv("g", { opacity: "0" }, g);
      const t = sv("text", {
        x: cx, y: QUAY_Y + 5,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "14.5",
        "font-weight": "700",
        fill: "#5b4428",
        opacity: "0.72"
      }, markGroup);
      t.textContent = String(w);

      // Invisible tap target on empty socket to return a selected hanging weight
      const hit = sv("ellipse", {
        cx, cy: QUAY_Y,
        rx: rx + 18, ry: 24,
        fill: "transparent",
        cursor: "pointer"
      }, g);
      hit.addEventListener("click", () => {
        if (selectedWeight != null && findRigOfWeight(selectedWeight) != null) {
          returnWeightToQuay(selectedWeight);
        }
      });

      socketEls[w] = { glow, markGroup };
    });
  }

  /* ==================== CENTRAL SUNKEN MARBLE STATUE & HOIST LATCH ==================== */
  function buildCentralHoistAndStatue(parent) {
    // 1. Master collector ropes running beneath oak beam from all 4 rigs to central hoist x=478
    const collectorG = sv("g", { id: "pol-collector-cables" }, parent);
    collectorLines = [];
    RIGS.forEach(rig => {
      const yBeam = BEAM_BOT_Y + 4;
      const bLine = sv("line", {
        x1: rig.x, y1: yBeam, x2: STATUE_X, y2: yBeam,
        stroke: "#362310", "stroke-width": "4.2", "stroke-linecap": "round"
      }, collectorG);
      const cLine = sv("line", {
        x1: rig.x, y1: yBeam, x2: STATUE_X, y2: yBeam,
        stroke: "#d8ba82", "stroke-width": "2.2", "stroke-linecap": "round"
      }, collectorG);
      const dLine = sv("line", {
        x1: rig.x, y1: yBeam, x2: STATUE_X, y2: yBeam,
        stroke: "#8b6633", "stroke-width": "1.2", "stroke-dasharray": "4 4"
      }, collectorG);
      collectorLines.push({ bLine, cLine, dLine });
    });

    // 2. Central Master Bronze Hoist Block bolted at center of oak beam (x = 478)
    const centerStrap = sv("g", { filter: "url(#f-cast-shadow)" }, parent);
    sv("rect", {
      x: STATUE_X - 18, y: BEAM_TOP_Y - 2, width: 36, height: BEAM_BOT_Y - BEAM_TOP_Y + 6,
      rx: 3, fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.7"
    }, centerStrap);
    sv("rect", {
      x: STATUE_X - 18, y: BEAM_TOP_Y - 2, width: 36, height: BEAM_BOT_Y - BEAM_TOP_Y + 6,
      rx: 3, fill: "url(#pol-bronze-cyl)", opacity: "0.78"
    }, centerStrap);
    // 4 bronze strap rivets
    [[-11, BEAM_TOP_Y + 7], [11, BEAM_TOP_Y + 7], [-11, BEAM_BOT_Y - 5], [11, BEAM_BOT_Y - 5]].forEach(([dx, y]) => {
      sv("circle", { cx: STATUE_X + dx, cy: y, r: 2.6, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "0.9" }, centerStrap);
    });
    // Embossed laurel-wreath anchor boss on center strap
    sv("circle", { cx: STATUE_X, cy: BEAM_MID_Y, r: 11, fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.3" }, centerStrap);
    sv("circle", { cx: STATUE_X, cy: BEAM_MID_Y, r: 7.5, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.0" }, centerStrap);

    // Master collector bronze sheave beneath beam
    buildSheaveWheel(parent, STATUE_X, BEAM_BOT_Y + 14, 14);

    // 3. Central Hoist Cable descending from master sheave to statue lifting ring
    statueCableBorder = sv("line", {
      x1: STATUE_X, y1: BEAM_BOT_Y + 24, x2: STATUE_X, y2: curRingY,
      stroke: "#2f1e0e", "stroke-width": "6.2", "stroke-linecap": "round"
    }, parent);
    statueCableLine = sv("line", {
      x1: STATUE_X, y1: BEAM_BOT_Y + 24, x2: STATUE_X, y2: curRingY,
      stroke: "#dfc38d", "stroke-width": "3.6", "stroke-linecap": "round"
    }, parent);
    statueCableDash = sv("line", {
      x1: STATUE_X, y1: BEAM_BOT_Y + 24, x2: STATUE_X, y2: curRingY,
      stroke: "#8a6532", "stroke-width": "1.6", "stroke-dasharray": "4 5"
    }, parent);

    // 4. Forged Bronze Harbor Hoist Latch suspended cleanly at y = LATCH_RING_Y (242)
    const latchG = sv("g", { id: "pol-hoist-latch" }, parent);
    // Slender twin vertical bronze guide rods holding latch collar from the beam
    [-22, 22].forEach(dx => {
      sv("line", {
        x1: STATUE_X + dx, y1: BEAM_BOT_Y + 4,
        x2: STATUE_X + dx, y2: LATCH_RING_Y - 12,
        stroke: "#2f1e0e", "stroke-width": "3.6"
      }, latchG);
      sv("line", {
        x1: STATUE_X + dx, y1: BEAM_BOT_Y + 4,
        x2: STATUE_X + dx, y2: LATCH_RING_Y - 12,
        stroke: "url(#pol-brass)", "stroke-width": "1.8"
      }, latchG);
    });

    // Radiant golden aura behind latch when locked at 420 kg
    latchHalo = sv("circle", {
      cx: STATUE_X, cy: LATCH_RING_Y, r: 44,
      fill: "url(#pol-latch-halo)", opacity: "0"
    }, latchG);

    // Forged bronze latch yoke arch
    sv("path", {
      d: `M ${STATUE_X - 27},${LATCH_RING_Y - 14} C ${STATUE_X - 27},${LATCH_RING_Y - 26} ${STATUE_X + 27},${LATCH_RING_Y - 26} ${STATUE_X + 27},${LATCH_RING_Y - 14} L ${STATUE_X + 24},${LATCH_RING_Y - 6} L ${STATUE_X - 24},${LATCH_RING_Y - 6} Z`,
      fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.6"
    }, latchG);
    sv("path", {
      d: `M ${STATUE_X - 27},${LATCH_RING_Y - 14} C ${STATUE_X - 27},${LATCH_RING_Y - 26} ${STATUE_X + 27},${LATCH_RING_Y - 26} ${STATUE_X + 27},${LATCH_RING_Y - 14} L ${STATUE_X + 24},${LATCH_RING_Y - 6} L ${STATUE_X - 24},${LATCH_RING_Y - 6} Z`,
      fill: "url(#pol-bronze-cyl)", opacity: "0.65"
    }, latchG);

    // Left & right hinged bronze caliper jaws that snap closed at exact 420 kg
    latchLeftJaw = sv("path", {
      d: "M 0,0 C -11,4 -14,18 -4,25 L 0,22 C -6,17 -6,8 2,5 Z",
      transform: `translate(${STATUE_X - 18}, ${LATCH_RING_Y - 10}) rotate(18)`,
      fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.45"
    }, latchG);
    latchRightJaw = sv("path", {
      d: "M 0,0 C 11,4 14,18 4,25 L 0,22 C 6,17 6,8 -2,5 Z",
      transform: `translate(${STATUE_X + 18}, ${LATCH_RING_Y - 10}) rotate(-18)`,
      fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.45"
    }, latchG);

    // Central lock cabochon jewel on the latch arch
    sv("circle", { cx: STATUE_X, cy: LATCH_RING_Y - 15, r: 7.2, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.3" }, latchG);
    latchJewel = sv("circle", { cx: STATUE_X, cy: LATCH_RING_Y - 15, r: 5.0, fill: "url(#pol-jewel-off)" }, latchG);

    // 5. Weathered Classical Greek Marble Statue (clipped cleanly at Aegean sea waterline y = 502!)
    const bayWrap = sv("g", { "clip-path": "url(#pol-bay-clip)" }, parent);
    statueGroup = sv("g", {
      id: "pol-marble-statue",
      transform: `translate(${STATUE_X}, ${curRingY})`,
      filter: "url(#f-cast-shadow)"
    }, bayWrap);

    // Local coordinates of statue: lifting ring center at (0, 0), statue head at y≈34, plinth foot at y≈196
    // Forged bronze lifting ring at top of naval harness
    sv("circle", { cx: 0, cy: 0, r: 10, fill: "none", stroke: "#2f1e0e", "stroke-width": "5.4" }, statueGroup);
    sv("circle", { cx: 0, cy: 0, r: 10, fill: "none", stroke: "url(#pol-brass)", "stroke-width": "3.0" }, statueGroup);
    sv("path", { d: "M -6,-6.5 A 9.5,9.5 0 0,1 3,-8.8", fill: "none", stroke: "#fff4ca", "stroke-width": "1.1", "stroke-linecap": "round" }, statueGroup);

    // Twin braided hemp sling straps descending from ring to marble statue's shoulders & cradle
    [[-1, -24], [1, 24]].forEach(([dir, sx]) => {
      sv("path", {
        d: `M ${dir * 4},9 Q ${dir * 20},42 ${sx},82 L ${dir * 21},150`,
        fill: "none", stroke: "#3b2612", "stroke-width": "4.6", "stroke-linecap": "round"
      }, statueGroup);
      sv("path", {
        d: `M ${dir * 4},9 Q ${dir * 20},42 ${sx},82 L ${dir * 21},150`,
        fill: "none", stroke: "#d9bb84", "stroke-width": "2.4", "stroke-linecap": "round"
      }, statueGroup);
    });

    // Sculpted Classical Winged Athena / Harbor Nike Marble Statue
    const stArt = sv("g", {}, statueGroup);

    // Subtle carved marble wings folded gracefully behind shoulders
    sv("path", {
      d: "M -12,62 C -34,48 -38,68 -31,94 C -27,108 -20,118 -14,122 Z",
      fill: "url(#pol-marble)", stroke: "#4a3a26", "stroke-width": "1.45", "stroke-linejoin": "round"
    }, stArt);
    sv("path", {
      d: "M 12,62 C 34,48 38,68 31,94 C 27,108 20,118 14,122 Z",
      fill: "url(#pol-marble)", stroke: "#4a3a26", "stroke-width": "1.45", "stroke-linejoin": "round"
    }, stArt);
    // Delicate carved feather ink lines
    [-1, 1].forEach(d => {
      sv("path", { d: `M ${d * 18},68 Q ${d * 30},76 ${d * 27},92`, fill: "none", stroke: "#7a6852", "stroke-width": "0.95", opacity: "0.7" }, stArt);
      sv("path", { d: `M ${d * 17},80 Q ${d * 28},88 ${d * 23},104`, fill: "none", stroke: "#7a6852", "stroke-width": "0.95", opacity: "0.65" }, stArt);
    });

    // Fluted classical pedestal base + draped Doric peplos gown silhouette
    const bodyPath = "M -13,56 C -21,60 -25,74 -23,92 L -20,130 L -25,174 L -29,181 L -29,192 L 29,192 L 29,181 L 25,174 L 20,130 L 23,92 C 25,74 21,60 13,56 C 9,53 6,51 6,46 L -6,46 C -6,51 -9,53 -13,56 Z";
    sv("path", { d: bodyPath, fill: "url(#pol-marble)" }, stArt);
    sv("path", { d: bodyPath, fill: "url(#pol-marble-wet)" }, stArt);
    sv("path", { d: bodyPath, fill: "none", stroke: "#3c2c1b", "stroke-width": "1.75", "stroke-linejoin": "round" }, stArt);

    // Classical chiseled head & Corinthian helmet / laurel crown (y = 22..48)
    // Helmet crest
    sv("path", {
      d: "M -3,21 C -14,16 -16,28 -11,35 L 11,35 C 16,28 14,16 3,21 Z",
      fill: "url(#pol-marble)", stroke: "#3c2c1b", "stroke-width": "1.45"
    }, stArt);
    // Classical oval face & serene brow
    sv("ellipse", { cx: 0, cy: 36, rx: 10.5, ry: 12.5, fill: "url(#pol-marble)", stroke: "#3c2c1b", "stroke-width": "1.6" }, stArt);
    // Sculpted gilded laurel diadem band across brow
    sv("path", { d: "M -10,32 Q 0,27 10,32", fill: "none", stroke: "#c49442", "stroke-width": "2.2", "stroke-linecap": "round" }, stArt);
    // Subtle classical facial features (nose bridge, brow shadow, serene lips)
    sv("path", { d: "M -5,34 Q -2.5,33 0,34 Q 2.5,33 5,34", fill: "none", stroke: "#6a5842", "stroke-width": "1.0", opacity: "0.75" }, stArt);
    sv("path", { d: "M 0,34 L 0,39.5", fill: "none", stroke: "#6a5842", "stroke-width": "0.9", opacity: "0.65" }, stArt);
    sv("path", { d: "M -2.6,42.5 Q 0,43.6 2.6,42.5", fill: "none", stroke: "#6a5842", "stroke-width": "0.95", opacity: "0.65" }, stArt);

    // Chiseled classical peplos drapery folds & sunlit marble highlights
    const folds = [
      "M -15,64 Q -4,76 15,66",
      "M -17,76 Q -2,90 17,80",
      "M -14,96 C -13,124 -16,152 -19,174",
      "M -6,94 C -6,125 -8,154 -9,175",
      "M 3,95 C 4,126 5,154 7,175",
      "M 12,96 C 14,124 16,152 18,174"
    ];
    folds.forEach(d => {
      sv("path", { d, fill: "none", stroke: "#6c5b45", "stroke-width": "1.15", opacity: "0.68" }, stArt);
    });
    // Sunlit marble edge gleam on left shoulder & drapery
    sv("path", { d: "M -16,60 C -21,68 -21,82 -19,108 L -22,172", fill: "none", stroke: "#ffffff", "stroke-width": "1.5", opacity: "0.65" }, stArt);

    // Plinth carved step & horizontal groove
    sv("line", { x1: -27, y1: 181, x2: 27, y2: 181, stroke: "#3c2c1b", "stroke-width": "1.3" }, stArt);
    sv("line", { x1: -28, y1: 186.5, x2: 28, y2: 186.5, stroke: "#6f5d47", "stroke-width": "0.95", opacity: "0.65" }, stArt);

    // Naval rope-and-leather lifting harness bands wrapped securely across marble waist & base
    [88, 146].forEach(by => {
      const bw = by === 88 ? 23.5 : 23;
      sv("path", {
        d: `M ${-bw},${by} Q 0,${by + 6} ${bw},${by}`,
        fill: "none", stroke: "#3a2511", "stroke-width": "6.2", "stroke-linecap": "round"
      }, statueGroup);
      sv("path", {
        d: `M ${-bw},${by} Q 0,${by + 6} ${bw},${by}`,
        fill: "none", stroke: "#cfa96b", "stroke-width": "3.4", "stroke-linecap": "round"
      }, statueGroup);
      sv("path", {
        d: `M ${-bw},${by} Q 0,${by + 6} ${bw},${by}`,
        fill: "none", stroke: "#7e5928", "stroke-width": "1.4", "stroke-dasharray": "4 4"
      }, statueGroup);
    });

    // Subtle sea-foam splash crest right along the harbor waterline (y = 500)
    waterlineFoamGroup = sv("g", { id: "pol-water-foam" }, parent);
    sv("ellipse", {
      cx: STATUE_X, cy: WATERLINE_Y - 1, rx: 40, ry: 4.5,
      fill: "#edf9f7", opacity: "0.72", filter: "url(#pol-soft-shadow)"
    }, waterlineFoamGroup);
    sv("ellipse", {
      cx: STATUE_X, cy: WATERLINE_Y - 2, rx: 28, ry: 2.5,
      fill: "#ffffff", opacity: "0.85"
    }, waterlineFoamGroup);
  }

  /* ==================== LEFT PIER CHISELED BRONZE FORCE DIAL ==================== */
  function buildForceDial(parent) {
    const g = sv("g", {
      id: "pol-force-dial",
      transform: `translate(${DIAL_X}, ${DIAL_Y})`,
      filter: "url(#f-cast-shadow)"
    }, parent);

    // Cast hammered-bronze octagonal-rimmed mounting flange bolted to stone column
    sv("circle", { cx: 0, cy: 0, r: 48, fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.9" }, g);
    sv("circle", { cx: 0, cy: 0, r: 48, fill: "url(#pol-bronze-shade)", opacity: "0.78" }, g);
    // 4 corner mounting rivets
    [45, 135, 225, 315].forEach(deg => {
      const a = (deg * Math.PI) / 180;
      sv("circle", {
        cx: (Math.cos(a) * 42.5).toFixed(1),
        cy: (Math.sin(a) * 42.5).toFixed(1),
        r: 2.6, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "0.95"
      }, g);
    });

    // Recessed warm parchment-bronze gauge face
    sv("circle", { cx: 0, cy: 0, r: 37.5, fill: "url(#pol-dial-face)", stroke: "#2f1e0e", "stroke-width": "1.5" }, g);
    sv("circle", { cx: 0, cy: 0, r: 35.2, fill: "none", stroke: "#9d7640", "stroke-width": "0.8", opacity: "0.65" }, g);

    // Subtle crimson over-strain arc from 420 to 500 kg (-130° .. +130° maps 0 .. 500)
    const forceToRad = f => ((-130 + (clamp(f, 0, 500) / 500) * 260) - 90) * (Math.PI / 180);
    const a420 = forceToRad(420);
    const a500 = forceToRad(500);
    const rArc = 30.5;
    sv("path", {
      d: `M ${(Math.cos(a420) * rArc).toFixed(1)},${(Math.sin(a420) * rArc).toFixed(1)} A ${rArc},${rArc} 0 0,1 ${(Math.cos(a500) * rArc).toFixed(1)},${(Math.sin(a500) * rArc).toFixed(1)}`,
      fill: "none", stroke: "#b83a28", "stroke-width": "4.2", "stroke-linecap": "round", opacity: "0.65"
    }, g);

    // Graduated bronze tick marks every 20 kg (0..500)
    for (let f = 0; f <= 500; f += 20) {
      const a = forceToRad(f);
      const isMajor = (f % 100 === 0) || f === 420;
      const rIn = isMajor ? 25.5 : 28.5;
      const rOut = 33.2;
      sv("line", {
        x1: (Math.cos(a) * rIn).toFixed(1), y1: (Math.sin(a) * rIn).toFixed(1),
        x2: (Math.cos(a) * rOut).toFixed(1), y2: (Math.sin(a) * rOut).toFixed(1),
        stroke: f === 420 ? "#1f7a58" : (f > 420 ? "#9c2f1f" : "#3a2510"),
        "stroke-width": f === 420 ? "2.4" : (isMajor ? "1.6" : "0.95"),
        opacity: isMajor ? "0.92" : "0.62"
      }, g);
    }

    // Target 420 jewel stud right on the dial rim
    dialTargetJewel = sv("circle", {
      cx: (Math.cos(a420) * 33.5).toFixed(1),
      cy: (Math.sin(a420) * 33.5).toFixed(1),
      r: 4.2, fill: "url(#pol-jewel-off)", stroke: "#2f1e0e", "stroke-width": "1.1"
    }, g);

    // Subtle upper title "FORÇA"
    const titleT = sv("text", {
      x: 0, y: -14.5,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "10.5",
      "font-weight": "700",
      "letter-spacing": "0.1em",
      fill: "#3a240e"
    }, g);
    titleT.textContent = "FORÇA";

    // Lower chiseled bronze readout aperture (enlarged for mobile clarity)
    sv("rect", {
      x: -29, y: 10, width: 58, height: 27, rx: 4,
      fill: "#221509", stroke: "#d6a04c", "stroke-width": "1.3"
    }, g);
    dialValueText = sv("text", {
      x: 0, y: 24.5,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "16",
      "font-weight": "700",
      fill: "#ffeeb8"
    }, g);
    dialValueText.textContent = "0";

    const tgtSub = sv("text", {
      x: 0, y: 34.8,
      "text-anchor": "middle",
      "font-family": "Alegreya Sans, sans-serif",
      "font-size": "10",
      "font-weight": "700",
      fill: "#e6c894"
    }, g);
    tgtSub.textContent = "alvo 420";

    // Forged brass swinging pointer needle
    dialNeedle = sv("g", { transform: "rotate(-130)" }, g);
    sv("path", {
      d: "M -2.6,6 L 0,-29 L 2.6,6 L 0,10 Z",
      fill: "#8f2c1e", stroke: "#241307", "stroke-width": "1.1", "stroke-linejoin": "round"
    }, dialNeedle);
    sv("circle", { cx: 0, cy: 0, r: 5.4, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.3" }, g);
    sv("circle", { cx: -1.4, cy: -1.4, r: 1.5, fill: "#fff2c6", opacity: "0.8" }, g);
  }

  /* ==================== RIGHT PIER VERTICAL ALIGNMENT PLUMB ==================== */
  function buildRightAlignmentPlumb(parent) {
    const g = sv("g", {
      id: "pol-align-plumb",
      filter: "url(#f-cast-shadow)"
    }, parent);

    // Slender bronze rail bolted to right limestone column (x = 874, y = 200..428)
    sv("rect", {
      x: GAUGE_X - 16, y: 198, width: 32, height: 232, rx: 5,
      fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.6"
    }, g);
    sv("rect", {
      x: GAUGE_X - 16, y: 198, width: 32, height: 232, rx: 5,
      fill: "url(#pol-bronze-cyl)", opacity: "0.7"
    }, g);

    // Recessed vertical bronze track slot
    sv("rect", {
      x: GAUGE_X - 5, y: 210, width: 10, height: 208, rx: 5,
      fill: "#26180b", stroke: "#9c7238", "stroke-width": "0.9"
    }, g);

    // Crimson over-tension zone at top of track (above y = 242)
    sv("rect", {
      x: GAUGE_X - 3.5, y: 211, width: 7, height: LATCH_RING_Y - 216, rx: 3,
      fill: "#a43222", opacity: "0.75"
    }, g);

    // Golden exact-lock notch right at y = LATCH_RING_Y (242)
    sv("line", {
      x1: GAUGE_X - 18, y1: LATCH_RING_Y, x2: GAUGE_X + 18, y2: LATCH_RING_Y,
      stroke: "#2f1e0e", "stroke-width": "4.2", "stroke-linecap": "round"
    }, g);
    sv("line", {
      x1: GAUGE_X - 17, y1: LATCH_RING_Y, x2: GAUGE_X + 17, y2: LATCH_RING_Y,
      stroke: "#f6cf78", "stroke-width": "2.0", "stroke-linecap": "round"
    }, g);

    // Riveted hammered-bronze "420" crown plaque mounted cleanly at top of right rail
    sv("rect", {
      x: GAUGE_X - 24, y: 173, width: 48, height: 23, rx: 4,
      fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.5"
    }, g);
    sv("rect", {
      x: GAUGE_X - 21.5, y: 175.5, width: 43, height: 18, rx: 2.5,
      fill: "#24160a", stroke: "#d49f4c", "stroke-width": "0.9"
    }, g);
    sv("circle", { cx: GAUGE_X - 18.5, cy: 184.5, r: 1.5, fill: "#f2cc7c" }, g);
    sv("circle", { cx: GAUGE_X + 18.5, cy: 184.5, r: 1.5, fill: "#f2cc7c" }, g);
    const lbl = sv("text", {
      x: GAUGE_X, y: 189.5,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "14.5",
      "font-weight": "700",
      fill: "#ffeab0"
    }, g);
    lbl.textContent = "420";

    // Moving brass pointer bead tracking statue's exact height
    gaugePointer = sv("g", { transform: `translate(${GAUGE_X}, ${curRingY})` }, g);
    sv("path", {
      d: "M -13,0 L -6,-6 L 10,-6 L 10,6 L -6,6 Z",
      fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.35", "stroke-linejoin": "round"
    }, gaugePointer);
    gaugeReadout = sv("circle", { cx: 2, cy: 0, r: 2.8, fill: "#70b2a2" }, gaugePointer);
  }

  /* ==================== 4 AUTHENTIC MECHANICAL-ADVANTAGE PULLEY RIGS ==================== */
  function buildPulleyRigs(parent) {
    rigEls.length = 0;

    RIGS.forEach((rig, idx) => {
      const { x, mult } = rig;
      const rigG = sv("g", { class: "pol-rig", "data-rig": idx }, parent);

      // 1. Heavy Hammered-Bronze Beam Collar Strap bolted onto the oak gantry beam (y = 76..137)
      const strapG = sv("g", { filter: "url(#f-cast-shadow)" }, rigG);
      sv("rect", {
        x: x - 28, y: BEAM_TOP_Y - 2, width: 56, height: BEAM_BOT_Y - BEAM_TOP_Y + 6, rx: 3.5,
        fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.75"
      }, strapG);
      sv("rect", {
        x: x - 28, y: BEAM_TOP_Y - 2, width: 56, height: BEAM_BOT_Y - BEAM_TOP_Y + 6, rx: 3.5,
        fill: "url(#pol-bronze-cyl)", opacity: "0.75"
      }, strapG);
      // 4 forged bronze corner rivets on oak beam strap
      [[-21, BEAM_TOP_Y + 7], [21, BEAM_TOP_Y + 7], [-21, BEAM_BOT_Y - 5], [21, BEAM_BOT_Y - 5]].forEach(([dx, ry]) => {
        sv("circle", { cx: x + dx, cy: ry, r: 2.8, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.0" }, strapG);
        sv("circle", { cx: x + dx - 0.8, cy: ry - 0.8, r: 0.9, fill: "#fff2c6", opacity: "0.8" }, strapG);
      });

      // 2. Enlarged Circular Hammered-Bronze Multiplier Medallion (×1, ×2, ×3, ×4) bolted on oak beam
      const medG = sv("g", {}, strapG);
      sv("circle", { cx: x, cy: BEAM_MID_Y, r: 24, fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.8" }, medG);
      sv("circle", { cx: x, cy: BEAM_MID_Y, r: 24, fill: "url(#pol-bronze-shade)", opacity: "0.52" }, medG);
      sv("circle", { cx: x, cy: BEAM_MID_Y, r: 19.5, fill: "url(#pat-bronze)" }, medG);
      sv("circle", { cx: x, cy: BEAM_MID_Y, r: 19.5, fill: "url(#pol-med-shade)" }, medG);
      sv("circle", { cx: x, cy: BEAM_MID_Y, r: 19.5, fill: "none", stroke: "#2f1e0e", "stroke-width": "1.2", opacity: "0.85" }, medG);
      sv("circle", { cx: x, cy: BEAM_MID_Y, r: 21.0, fill: "none", stroke: "#f5d284", "stroke-width": "0.9", opacity: "0.68" }, medG);
      // Sunlit rim glint
      sv("path", {
        d: `M ${(x - 18).toFixed(1)},${(BEAM_MID_Y - 2).toFixed(1)} A 18,18 0 0,1 ${(x - 2).toFixed(1)},${(BEAM_MID_Y - 18).toFixed(1)}`,
        fill: "none", stroke: "#fff2c6", "stroke-width": "1.3", "stroke-linecap": "round", opacity: "0.7"
      }, medG);

      // Bold chiseled Marcellus multiplier label directly on bronze medallion
      const mSh = sv("text", {
        x: x + 0.8, y: BEAM_MID_Y + 8.5,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "22.5",
        "font-weight": "700",
        fill: "#221205",
        opacity: "0.9"
      }, medG);
      mSh.textContent = `×${mult}`;

      const mTxt = sv("text", {
        x, y: BEAM_MID_Y + 7.5,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "22.5",
        "font-weight": "700",
        fill: "#fff0be",
        stroke: "#2f1e0e",
        "stroke-width": "0.7",
        "paint-order": "stroke"
      }, medG);
      mTxt.textContent = `×${mult}`;

      // 3. Ropes layer (drawn behind bronze block cheek plates, updated dynamically per frame)
      const ropesGroup = sv("g", { class: "pol-rig-ropes" }, rigG);

      // 4. Upper Fixed Pulley Block (visually authentic per mechanical advantage!)
      const upperG = sv("g", { filter: "url(#f-cast-shadow)" }, rigG);
      const upperWheels = [];

      // Clevis lug hanging under beam strap
      sv("rect", {
        x: x - 6, y: BEAM_BOT_Y + 2, width: 12, height: 12, rx: 3,
        fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.4"
      }, upperG);

      if (mult === 1) {
        // ×1: Single fixed bronze sheave wheel inside a forged open-cheek yoke
        upperWheels.push(buildSheaveWheel(upperG, x, 164, 18));
        sv("path", {
          d: `M ${x - 7},143 L ${x - 7},166 C ${x - 7},171 ${x + 7},171 ${x + 7},166 L ${x + 7},143 Z`,
          fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.45"
        }, upperG);
        sv("circle", { cx: x, cy: 164, r: 4.0, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.2" }, upperG);
      } else if (mult === 2) {
        // ×2: Upper bronze anchor yoke with guide sheave (left) + fixed tie-off eye (right) for 2 parallel strands
        upperWheels.push(buildSheaveWheel(upperG, x - 11, 160, 14));
        sv("path", {
          d: `M ${x - 20},144 L ${x + 20},144 L ${x + 17},168 L ${x - 17},168 Z`,
          fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.45", opacity: "0.94"
        }, upperG);
        sv("path", {
          d: `M ${x - 20},144 L ${x + 20},144 L ${x + 17},168 L ${x - 17},168 Z`,
          fill: "url(#pol-bronze-cyl)", opacity: "0.65"
        }, upperG);
        sv("circle", { cx: x - 11, cy: 159, r: 3.6, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.1" }, upperG);
        // Right dead-end anchor shackle
        sv("circle", { cx: x + 11, cy: 164, r: 4.8, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.25" }, upperG);
        sv("circle", { cx: x + 11, cy: 164, r: 2.0, fill: "#2f1e0e" }, upperG);
      } else if (mult === 3) {
        // ×3: Double upper sheave block (2 bronze sheaves) feeding 3 parallel vertical strands
        upperWheels.push(buildSheaveWheel(upperG, x - 14, 159, 13.5));
        upperWheels.push(buildSheaveWheel(upperG, x + 14, 165, 13.5));
        sv("path", {
          d: `M ${x - 24},143 L ${x + 24},143 L ${x + 22},178 L ${x - 22},178 Z`,
          fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.5"
        }, upperG);
        sv("path", {
          d: `M ${x - 24},143 L ${x + 24},143 L ${x + 22},178 L ${x - 22},178 Z`,
          fill: "url(#pol-bronze-cyl)", opacity: "0.62"
        }, upperG);
        // Double axle pins + decorative bronze straps
        sv("circle", { cx: x - 14, cy: 159, r: 3.5, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.1" }, upperG);
        sv("circle", { cx: x + 14, cy: 165, r: 3.5, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.1" }, upperG);
        sv("line", { x1: x, y1: 145, x2: x, y2: 176, stroke: "#2f1e0e", "stroke-width": "1.3", opacity: "0.7" }, upperG);
      } else {
        // ×4: Heavy naval compound double-sheave upper block (4 parallel vertical strands!)
        upperWheels.push(buildSheaveWheel(upperG, x - 15, 160, 14.5));
        upperWheels.push(buildSheaveWheel(upperG, x + 15, 160, 14.5));
        sv("path", {
          d: `M ${x - 28},143 L ${x + 28},143 L ${x + 26},178 L ${x - 26},178 Z`,
          fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.55"
        }, upperG);
        sv("path", {
          d: `M ${x - 28},143 L ${x + 28},143 L ${x + 26},178 L ${x - 26},178 Z`,
          fill: "url(#pol-bronze-cyl)", opacity: "0.66"
        }, upperG);
        // Twin axle pins + central bronze rib
        sv("rect", { x: x - 2.5, y: 144, width: 5, height: 33, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "0.95" }, upperG);
        sv("circle", { cx: x - 15, cy: 160, r: 3.8, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.1" }, upperG);
        sv("circle", { cx: x + 15, cy: 160, r: 3.8, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.1" }, upperG);
      }

      // 5. Lower Traveling Assembly (lower pulley block + forged brass S-hook + hung counterweight slot)
      const lowerGroup = sv("g", {
        class: "pol-lower-assembly",
        transform: `translate(${x}, ${HOOK_REST_Y})`
      }, rigG);
      const lowerWheels = [];

      // Warm golden target halo around hook when dragging / selecting
      const glow = sv("circle", {
        cx: 0, cy: 0, r: 30,
        fill: "url(#pol-hook-glow)",
        stroke: "#f6cf78",
        "stroke-width": "1.9",
        "stroke-opacity": "0",
        opacity: "0"
      }, lowerGroup);

      // Lower traveling pulley block directly above the S-hook (y = -58..-24)
      if (mult === 1) {
        // ×1: Simple bronze rope thimble & swivel collar
        sv("path", {
          d: "M -6,-36 L 6,-36 L 4,-22 L -4,-22 Z",
          fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.35"
        }, lowerGroup);
      } else if (mult === 2) {
        // ×2: Moving single-sheave bronze block (2 strands!)
        lowerWheels.push(buildSheaveWheel(lowerGroup, 0, -40, 14.5));
        sv("path", {
          d: "M -13,-54 L 13,-54 L 11,-24 L -11,-24 Z",
          fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.45"
        }, lowerGroup);
        sv("path", {
          d: "M -13,-54 L 13,-54 L 11,-24 L -11,-24 Z",
          fill: "url(#pol-bronze-cyl)", opacity: "0.62"
        }, lowerGroup);
        sv("circle", { cx: 0, cy: -40, r: 3.6, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.1" }, lowerGroup);
      } else if (mult === 3) {
        // ×3: Moving sheave + lower becket tie-off block (3 strands!)
        lowerWheels.push(buildSheaveWheel(lowerGroup, -6, -42, 14.5));
        sv("path", {
          d: "M -20,-56 L 20,-56 L 16,-24 L -16,-24 Z",
          fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.45"
        }, lowerGroup);
        sv("path", {
          d: "M -20,-56 L 20,-56 L 16,-24 L -16,-24 Z",
          fill: "url(#pol-bronze-cyl)", opacity: "0.64"
        }, lowerGroup);
        sv("circle", { cx: -6, cy: -42, r: 3.6, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.1" }, lowerGroup);
        sv("circle", { cx: 13, cy: -44, r: 4.0, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.15" }, lowerGroup);
      } else {
        // ×4: Heavy compound double-sheave moving lower block (4 strands!)
        lowerWheels.push(buildSheaveWheel(lowerGroup, -13, -43, 13.5));
        lowerWheels.push(buildSheaveWheel(lowerGroup, 13, -43, 13.5));
        sv("path", {
          d: "M -26,-58 L 26,-58 L 22,-24 L -22,-24 Z",
          fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.55"
        }, lowerGroup);
        sv("path", {
          d: "M -26,-58 L 26,-58 L 22,-24 L -22,-24 Z",
          fill: "url(#pol-bronze-cyl)", opacity: "0.66"
        }, lowerGroup);
        sv("rect", { x: -2.2, y: -57, width: 4.4, height: 32, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "0.9" }, lowerGroup);
        sv("circle", { cx: -13, cy: -43, r: 3.5, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.1" }, lowerGroup);
        sv("circle", { cx: 13, cy: -43, r: 3.5, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.1" }, lowerGroup);
      }

      // Forged curved brass S-hook (top swivel at 0,-24 -> crook at 0,0)
      const sHookD = "M 0,-24 L 0,-15 C 0,-9 -8.5,-7 -8.5,-0.5 C -8.5,6.5 1.5,9 6.5,4 C 9.5,1 8,-4.5 4.8,-5";
      sv("path", { d: sHookD, fill: "none", stroke: "#2f1e0e", "stroke-width": "6.0", "stroke-linecap": "round" }, lowerGroup);
      sv("path", { d: sHookD, fill: "none", stroke: "url(#pol-brass)", "stroke-width": "3.5", "stroke-linecap": "round" }, lowerGroup);
      sv("path", {
        d: "M -0.8,-23 L -0.8,-15 C -0.8,-9 -9,-7 -9,-0.5",
        fill: "none", stroke: "#fff2c6", "stroke-width": "1.1", "stroke-linecap": "round", opacity: "0.78"
      }, lowerGroup);
      sv("ellipse", { cx: 0, cy: -22, rx: 4.2, ry: 2.6, fill: "url(#pol-brass)", stroke: "#2f1e0e", "stroke-width": "1.1" }, lowerGroup);

      // Slot where any hung sculpted bronze counterweight attaches seamlessly at (0, 2)
      const hookSlot = sv("g", { class: "pol-hook-weight-slot" }, lowerGroup);

      // Generous accessible hit target (132×168 SVG units >= 45×57px even on 375px mobile!)
      const hitArea = sv("rect", {
        x: -66, y: -74, width: 132, height: 170,
        fill: "transparent",
        cursor: "pointer",
        tabindex: "0",
        role: "button"
      }, lowerGroup);

      hitArea.addEventListener("pointerdown", e => onRigPointerDown(e, idx));
      hitArea.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleRigTap(idx);
        }
      });

      rigEls.push({
        idx,
        mult,
        x,
        upperWheels,
        lowerGroup,
        lowerWheels,
        ropesGroup,
        hookSlot,
        glow,
        hitArea
      });
    });
  }

  /* ==================== DYNAMIC ROPE & PULLEY GEOMETRY UPDATE ==================== */
  function getStrandOffsets(mult) {
    if (mult === 1) return [0];
    if (mult === 2) return [-11, 11];
    if (mult === 3) return [-15, 0, 15];
    return [-18, -6, 6, 18];
  }

  function updateRopesAndTransforms(timeSec) {
    const force = computeTotalForce();
    const isOver = force > TARGET_FORCE;
    const isSolved = placedCount() === 4 && force === TARGET_FORCE;
    const vibrate = (isOver && !prefersReducedMotion()) ? Math.sin(timeSec * 52) * 1.15 : 0;

    // 1. Update all 4 pulley rigs (ropes, lower block travel, sheave wheel rotation)
    rigEls.forEach((rEl, idx) => {
      const drop = rigDrop[idx];
      const swing = rigSwing[idx];
      const hookY = HOOK_REST_Y + drop;
      const topY = rEl.mult === 1 ? 164 : 168;
      const botY = rEl.mult === 1 ? (hookY - 34) : (hookY - 46);
      const offsets = getStrandOffsets(rEl.mult);

      // Rebuild taut parallel braided hemp rope strands
      rEl.ropesGroup.replaceChildren();
      const loaded = placement[idx] != null;
      const ropeCoreColor = isOver && loaded ? "#df7a56" : (isSolved ? "#ecd08b" : "#d8ba82");
      const ropeBorderColor = isOver && loaded ? "#5a1a0e" : "#3a2612";
      const ropeDashColor = isOver && loaded ? "#9c2f1a" : "#8b6633";

      offsets.forEach((dx, sIdx) => {
        const vx = isOver && loaded ? vibrate * (sIdx % 2 === 0 ? 1 : -1) : 0;
        const xTop = rEl.x + dx;
        const xBot = rEl.x + dx + Math.sin((swing * Math.PI) / 180) * 14 + vx;

        sv("line", {
          x1: xTop.toFixed(1), y1: topY.toFixed(1),
          x2: xBot.toFixed(1), y2: botY.toFixed(1),
          stroke: ropeBorderColor, "stroke-width": "4.8", "stroke-linecap": "round"
        }, rEl.ropesGroup);
        sv("line", {
          x1: xTop.toFixed(1), y1: topY.toFixed(1),
          x2: xBot.toFixed(1), y2: botY.toFixed(1),
          stroke: ropeCoreColor, "stroke-width": "2.6", "stroke-linecap": "round"
        }, rEl.ropesGroup);
        sv("line", {
          x1: xTop.toFixed(1), y1: topY.toFixed(1),
          x2: xBot.toFixed(1), y2: botY.toFixed(1),
          stroke: ropeDashColor, "stroke-width": "1.35", "stroke-dasharray": "3 4.5"
        }, rEl.ropesGroup);
      });

      // Lower traveling block + hook transform
      rEl.lowerGroup.setAttribute(
        "transform",
        `translate(${(rEl.x + (isOver && loaded ? vibrate * 0.7 : 0)).toFixed(1)}, ${hookY.toFixed(1)}) rotate(${swing.toFixed(2)})`
      );

      // Rotate bronze sheave wheels physically proportionally to rope travel!
      const wheelDeg = drop * (2.6 + rEl.mult * 0.65);
      rEl.upperWheels.forEach((wEl, wi) => {
        wEl.setAttribute("transform", `rotate(${(wheelDeg * (wi % 2 === 0 ? 1 : -1)).toFixed(1)})`);
      });
      rEl.lowerWheels.forEach((wEl, wi) => {
        wEl.setAttribute("transform", `rotate(${(-wheelDeg * (wi % 2 === 0 ? 1 : -1)).toFixed(1)})`);
      });
    });

    // 2. Update Central Collector Cables, Marble Statue, and Harbor Hoist Latch
    const cableX = STATUE_X + (isOver ? vibrate : 0);
    statueCableBorder.setAttribute("x2", cableX.toFixed(1));
    statueCableBorder.setAttribute("y2", curRingY.toFixed(1));
    statueCableBorder.setAttribute("stroke", isOver ? "#5b1a0e" : "#2f1e0e");
    statueCableLine.setAttribute("x2", cableX.toFixed(1));
    statueCableLine.setAttribute("y2", curRingY.toFixed(1));
    statueCableLine.setAttribute("stroke", isOver ? "#e47d58" : (isSolved ? "#f2d68d" : "#dfc38d"));
    statueCableDash.setAttribute("x2", cableX.toFixed(1));
    statueCableDash.setAttribute("y2", curRingY.toFixed(1));

    collectorLines.forEach(({ bLine, cLine, dLine }) => {
      bLine.setAttribute("stroke", isOver ? "#5b1a0e" : "#362310");
      cLine.setAttribute("stroke", isOver ? "#e47d58" : (isSolved ? "#f2d68d" : "#d8ba82"));
      dLine.setAttribute("stroke", isOver ? "#a1331e" : "#8b6633");
    });

    // Subtle sea-breeze sway on suspended marble statue
    const stSway = prefersReducedMotion() ? 0 : Math.sin(timeSec * 1.45) * (isSolved ? 0.35 : 0.9) + (isOver ? vibrate * 0.65 : 0);
    statueGroup.setAttribute(
      "transform",
      `translate(${cableX.toFixed(1)}, ${curRingY.toFixed(1)}) rotate(${stSway.toFixed(2)})`
    );

    // Waterline foam reacts to whether statue touches the sea (plinth bottom is curRingY + 192)
    const statueBottomY = curRingY + 192;
    const submerged = statueBottomY >= WATERLINE_Y - 4;
    if (waterlineFoamGroup) {
      waterlineFoamGroup.setAttribute("opacity", submerged ? "0.95" : "0.28");
    }

    // Hoist latch jaws snap cleanly around bronze ring at exact 420 kg
    const jawDeg = isSolved ? -4 : (isOver ? 28 : 18);
    latchLeftJaw.setAttribute("transform", `translate(${STATUE_X - 18}, ${LATCH_RING_Y - 10}) rotate(${jawDeg})`);
    latchRightJaw.setAttribute("transform", `translate(${STATUE_X + 18}, ${LATCH_RING_Y - 10}) rotate(${-jawDeg})`);
    if (isSolved) {
      latchJewel.setAttribute("fill", "url(#pol-jewel-on)");
      latchJewel.setAttribute("filter", "url(#f-gold-glow)");
      latchHalo.setAttribute("opacity", "0.92");
    } else if (isOver) {
      latchJewel.setAttribute("fill", "url(#pol-jewel-warn)");
      latchJewel.removeAttribute("filter");
      latchHalo.setAttribute("opacity", "0");
    } else {
      latchJewel.setAttribute("fill", "url(#pol-jewel-off)");
      latchJewel.removeAttribute("filter");
      latchHalo.setAttribute("opacity", "0");
    }

    // 3. Update Left Pier Force Dial needle & readout
    const dialAngle = -130 + (clamp(curDialForce, 0, 500) / 500) * 260;
    dialNeedle.setAttribute("transform", `rotate(${dialAngle.toFixed(1)})`);
    const dispVal = Math.round(curDialForce);
    dialValueText.textContent = String(dispVal);
    dialValueText.setAttribute("fill", isSolved ? "#9ef8cb" : (isOver ? "#ff9b82" : "#fce6a8"));

    if (isSolved) {
      dialTargetJewel.setAttribute("fill", "url(#pol-jewel-on)");
      dialTargetJewel.setAttribute("filter", "url(#f-gold-glow)");
    } else if (isOver) {
      dialTargetJewel.setAttribute("fill", "url(#pol-jewel-warn)");
      dialTargetJewel.removeAttribute("filter");
    } else {
      dialTargetJewel.setAttribute("fill", "url(#pol-jewel-off)");
      dialTargetJewel.removeAttribute("filter");
    }

    // 4. Update Right Pier Vertical Alignment Plumb pointer
    const gaugeY = clamp(curRingY, 212, 416);
    gaugePointer.setAttribute("transform", `translate(${GAUGE_X}, ${gaugeY.toFixed(1)})`);
    gaugeReadout.setAttribute("fill", isSolved ? "#8bf2bf" : (isOver ? "#e0583c" : "#70b2a2"));
  }

  /* ==================== ASSEMBLE COMPLETE HARBOR SCENE ==================== */
  function buildScene() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);
    buildDefs(defs);

    // 1. Hand-painted Greek harbor pier background cropped cleanly edge-to-edge (zero white watercolor margins)
    sv("image", {
      href: "./assets/puzzles-teste/bg-polias.jpg",
      x: -38, y: -26, width: 1036, height: 712,
      preserveAspectRatio: "xMidYMid slice"
    }, svg);

    // Subtle tap-return zone across the stone quay ledge
    const quayReturnZone = sv("rect", {
      x: 170, y: 496, width: 620, height: 98,
      fill: "transparent"
    }, svg);
    quayReturnZone.addEventListener("click", () => {
      if (selectedWeight != null && findRigOfWeight(selectedWeight) != null) {
        returnWeightToQuay(selectedWeight);
      }
    });

    // 2. Central master hoist + weathered classical marble statue rising from Aegean sea
    buildCentralHoistAndStatue(svg);

    // 3. Left pier chiseled bronze Force Dial + right pier vertical alignment plumb
    buildForceDial(svg);
    buildRightAlignmentPlumb(svg);

    // 4. Four mechanically authentic hammered-bronze pulley rigs suspended from oak beam
    buildPulleyRigs(svg);

    // 5. Four carved stone resting sockets along the sunlit quay ledge (y = 546)
    const socketsLayer = sv("g", { id: "pol-sockets-layer" }, svg);
    buildQuaySockets(socketsLayer);

    // 6. Unhung hammered-bronze counterweights resting physically on the stone quay
    quayWeightsLayer = sv("g", { id: "pol-quay-weights" }, svg);

    // 7. Topmost floating layer for actively dragged counterweight
    dragLayer = sv("g", { id: "pol-drag-layer", "pointer-events": "none" }, svg);
  }

  /* ==================== RENDERING WEIGHTS & TARGET HALOS ==================== */
  function renderWeightsAndSlots() {
    // 1. Unhung counterweights resting physically on the stone quay (y = 546)
    quayWeightsLayer.replaceChildren();

    WEIGHTS.forEach((w, i) => {
      const placed = isWeightPlaced(w);
      const draggingThis = drag && drag.active && drag.weight === w;
      const isResting = !placed && !draggingThis;

      // ONLY display faint chiseled stone numeral when that socket is EMPTY (ZERO ghost duplicates!)
      if (socketEls[w] && socketEls[w].markGroup) {
        socketEls[w].markGroup.setAttribute("opacity", isResting ? "0" : "1");
      }

      if (!isResting) return;

      const cx = QUAY_XS[i];
      const wh = weightHeight(w);
      const isSel = selectedWeight === w;
      const liftY = isSel ? -8 : 0;

      const wrap = sv("g", {
        class: "pol-quay-weight",
        "data-weight": w,
        cursor: "grab",
        tabindex: "0",
        role: "button",
        "aria-label": `Contrapeso de bronze de ${w} kg sobre o cais${isSel ? " (selecionado)" : ""}`
      }, quayWeightsLayer);

      // Soft watercolor contact shadow on sunlit flagstone quay
      sv("ellipse", {
        cx: cx + (isSel ? 8 : 5),
        cy: QUAY_Y + (isSel ? 4 : 2),
        rx: (26 * WEIGHT_SCALE[w]) + (isSel ? 3 : 0),
        ry: isSel ? 7 : 8.5,
        fill: "url(#pol-quay-sh)",
        filter: "url(#pol-soft-shadow)",
        opacity: isSel ? "0.7" : "0.95"
      }, wrap);

      if (!isSel) {
        sv("ellipse", {
          cx: cx + 1,
          cy: QUAY_Y + 0.8,
          rx: 21 * WEIGHT_SCALE[w],
          ry: 3.3,
          fill: "#261608",
          filter: "url(#pol-soft-shadow)",
          opacity: "0.46"
        }, wrap);
      }

      const art = buildWeightGraphic(w, { selected: isSel });
      art.setAttribute("transform", `translate(${cx}, ${(QUAY_Y - wh + liftY).toFixed(1)})`);
      if (isSel) art.setAttribute("filter", "url(#f-cast-shadow-deep)");
      wrap.appendChild(art);

      // Generous invisible touch target (130×128 SVG units >= 44px even on 375px mobile!)
      sv("rect", {
        x: cx - 65, y: QUAY_Y - wh - 34,
        width: 130, height: wh + 58,
        fill: "transparent"
      }, wrap);

      wrap.addEventListener("pointerdown", e => onQuayWeightPointerDown(e, w));
      wrap.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleQuayWeightTap(w);
        }
      });
    });

    // 2. Counterweights currently hung on the 4 brass S-hooks
    rigEls.forEach((rEl, idx) => {
      rEl.hookSlot.replaceChildren();
      const w = placement[idx];
      const draggingThis = drag && drag.active && drag.weight === w;
      const rigInfo = RIGS[idx];

      if (w != null && !draggingThis) {
        const isSel = selectedWeight === w;
        const art = buildWeightGraphic(w, { selected: isSel });
        art.setAttribute("transform", "translate(0, 2)");
        art.setAttribute("filter", isSel ? "url(#f-cast-shadow-deep)" : "url(#f-cast-shadow)");
        rEl.hookSlot.appendChild(art);
        rEl.hitArea.setAttribute(
          "aria-label",
          `Talha ×${rigInfo.mult} (${rigInfo.name}) — contrapeso de ${w} kg, força ${w * rigInfo.mult} kg${isSel ? " (selecionado)" : ""}`
        );
      } else {
        rEl.hitArea.setAttribute(
          "aria-label",
          `Talha ×${rigInfo.mult} (${rigInfo.name}) — gancho vazio`
        );
      }
    });

    // 3. Actively dragged counterweight
    renderDraggedWeight();
    updateTargetGlows();
  }

  function renderDraggedWeight() {
    dragLayer.replaceChildren();
    if (!drag || !drag.active) return;
    const w = drag.weight;
    const wh = weightHeight(w);
    const holder = sv("g", {
      transform: `translate(${drag.svgX.toFixed(1)}, ${(drag.svgY - wh * 0.45).toFixed(1)}) scale(1.06) rotate(${drag.tilt.toFixed(1)})`,
      filter: "url(#f-cast-shadow-deep)"
    }, dragLayer);
    holder.appendChild(buildWeightGraphic(w, { selected: true }));
  }

  function updateTargetGlows() {
    const dragging = !!(drag && drag.active);
    const hasSel = selectedWeight != null;

    rigEls.forEach((rEl, idx) => {
      const g = rEl.glow;
      if (dragging && drag.snapRig === idx) {
        g.setAttribute("opacity", "1");
        g.setAttribute("stroke-opacity", "0.95");
        g.setAttribute("r", "33");
      } else if (dragging || hasSel) {
        const isOrigin = hasSel && placement[idx] === selectedWeight;
        g.setAttribute("opacity", isOrigin ? "0.18" : "0.56");
        g.setAttribute("stroke-opacity", isOrigin ? "0.2" : "0.55");
        g.setAttribute("r", "28");
      } else {
        g.setAttribute("opacity", "0");
        g.setAttribute("stroke-opacity", "0");
      }
    });

    const highlightQuay = (dragging && drag.overQuay) || (hasSel && findRigOfWeight(selectedWeight) != null);
    WEIGHTS.forEach(w => {
      const isThisTarget =
        (dragging && drag.overQuay && drag.weight === w) ||
        (hasSel && selectedWeight === w && findRigOfWeight(w) != null);
      socketEls[w].glow.setAttribute("opacity", isThisTarget ? "0.88" : (highlightQuay && !isWeightPlaced(w) ? "0.22" : "0"));
    });
  }

  /* ==================== GAME EVALUATION & FEEDBACK ==================== */
  function spawnSplash(intensity = 1) {
    if (prefersReducedMotion()) return;
    splashRipples.push({
      rx: 22,
      ry: 3.5,
      maxRx: 52 + intensity * 26,
      alpha: 0.78
    });
    const dropCount = Math.min(10, 4 + Math.round(intensity * 4));
    const baseBot = Math.min(WATERLINE_Y - 4, curRingY + 188);
    for (let i = 0; i < dropCount; i++) {
      waterDrops.push({
        x: STATUE_X + (Math.random() - 0.5) * 44,
        y: baseBot - Math.random() * 24,
        vx: (Math.random() - 0.5) * 32,
        vy: -16 - Math.random() * 26,
        r: 1.5 + Math.random() * 1.4,
        alpha: 0.85
      });
    }
  }

  function triggerSolveCelebration() {
    solvePulse = 1.0;
    goldSparks = Array.from({ length: 18 }, (_, i) => {
      const a = (i / 18) * Math.PI * 2 + (i % 2) * 0.16;
      return {
        x: STATUE_X,
        y: LATCH_RING_Y,
        vx: Math.cos(a) * (42 + (i % 4) * 18),
        vy: Math.sin(a) * (34 + (i % 3) * 16) - 18,
        life: 1.0,
        r: 2.0 + (i % 3) * 0.9
      };
    });
  }

  function evaluateHoist(justDroppedRig = null, droppedWeight = null) {
    const count = placedCount();
    const total = computeTotalForce();
    const forceChanged = total !== lastTotalForce;
    const prevForce = lastTotalForce;
    lastTotalForce = total;

    // Update target vertical travel for all 4 rigs
    for (let i = 0; i < 4; i++) {
      const w = placement[i];
      rigTargetDrop[i] = w != null ? WEIGHT_DROP[w] : 0;
    }

    // Physical impulse on dropped rig
    if (justDroppedRig != null && !prefersReducedMotion()) {
      const mf = droppedWeight != null ? droppedWeight : 25;
      rigDropVel[justDroppedRig] += 4.2 + mf * 0.08;
      rigSwingVel[justDroppedRig] += (justDroppedRig < 2 ? 1 : -1) * (2.0 + mf * 0.04);
    }

    // Update statue & dial targets
    targetRingY = computeTargetRingY(total, count);
    targetDialForce = total;

    if (forceChanged && !prefersReducedMotion()) {
      const delta = Math.abs(total - prevForce);
      if (delta >= 15) {
        spawnSplash(Math.min(1.6, delta / 120));
        if (prevForce === 0 || total === 0 || (prevForce < 320 && total >= 320)) {
          foley.waterSplash();
        }
      }
    }

    if (prefersReducedMotion()) {
      for (let i = 0; i < 4; i++) {
        rigDrop[i] = rigTargetDrop[i];
        rigDropVel[i] = 0;
        rigSwing[i] = 0;
        rigSwingVel[i] = 0;
      }
      curRingY = targetRingY;
      ringVel = 0;
      curDialForce = targetDialForce;
      dialVel = 0;
      updateRopesAndTransforms(0);
    }

    const isSolved = count === 4 && total === TARGET_FORCE;
    const isOver = total > TARGET_FORCE;

    // Update top-right stat pill & diegetic status strip
    const statEl = $("pol-stat");
    if (isSolved) {
      if (statEl) statEl.textContent = `Força: 420 / 420 kg · Travada!`;
      setStatus(
        "pol-status",
        "ok",
        "Trava exata em 420 kg! As quatro talhas ergueram a estátua de mármore com precisão até o fecho de bronze do pórtico."
      );
      if (!solvedNow) {
        solvedNow = true;
        triggerSolveCelebration();
        if (!everSolved) {
          everSolved = true;
          markSolved("polias");
        } else {
          foley.lockRelease();
        }
        renderVictory(
          "pol-victory",
          "polias",
          "A estátua emergiu e travou no pórtico do cais!",
          "Talha ×1: 15 kg (15) · Talha ×2: 25 kg (50) · Talha ×3: 65 kg (195) · Talha ×4: 40 kg (160).\nForça total = 15 + 50 + 195 + 160 = 420 kg exatos!\nAs tenazes de bronze fecham-se sobre a argola da estátua enquanto a água do Egeu escorre pelo mármore restaurado.",
          resetPuzzle
        );
      }
    } else {
      solvedNow = false;
      if (statEl) {
        const diff = total - TARGET_FORCE;
        const suffix = count === 0 ? "" : (diff > 0 ? ` (+${diff} kg excesso)` : ` (faltam ${-diff} kg)`);
        statEl.textContent = `Força: ${total} / 420 kg${suffix}`;
      }

      if (count === 0) {
        if (selectedWeight != null) {
          setStatus("pol-status", "info", `Contrapeso de ${selectedWeight} kg selecionado — toque em uma das 4 talhas (×1 a ×4) para pendurá-lo.`);
        } else {
          setStatus("pol-status", "info", "Arraste ou toque nos contrapesos de bronze sobre o cais e pendure cada um numa das 4 talhas.");
        }
      } else if (isOver) {
        setStatus(
          "pol-status",
          "warn",
          `Tensão excessiva (${total} kg — ${total - TARGET_FORCE} kg acima do alvo)! Os cabos vibram além da trava; troque contrapesos mais pesados para talhas menores.`
        );
      } else if (count === 4) {
        setStatus(
          "pol-status",
          "warn",
          `Todos os 4 contrapesos estão pendurados, mas somam ${total} kg (faltam ${TARGET_FORCE - total} kg). Troque os pesos entre as talhas para atingir exatamente 420 kg.`
        );
      } else {
        setStatus(
          "pol-status",
          "info",
          `${count} de 4 contrapesos pendurados — força atual de ${total} kg (faltam ${TARGET_FORCE - total} kg). A estátua sobe conforme a soma se aproxima de 420 kg.`
        );
      }
    }

    if (prefersReducedMotion()) drawAtmosphereFrame(0);
  }

  /* ==================== MUTATION ACTIONS ==================== */
  function placeWeightOnRig(weight, targetRig, originRig = null) {
    const displaced = placement[targetRig];
    for (let i = 0; i < 4; i++) {
      if (placement[i] === weight) placement[i] = null;
    }
    placement[targetRig] = weight;

    // Swap seamlessly when dragging/tapping between two occupied rigs
    if (displaced != null && displaced !== weight && originRig != null && originRig !== targetRig) {
      placement[originRig] = displaced;
      if (!prefersReducedMotion()) {
        rigDropVel[originRig] += 3.0;
        rigSwingVel[originRig] += (originRig < 2 ? -1.6 : 1.6);
      }
    }

    selectedWeight = null;
    foley.bronzeClink(1.18 - weight * 0.0055);
    renderWeightsAndSlots();
    evaluateHoist(targetRig, weight);
  }

  function returnWeightToQuay(weight) {
    const idx = findRigOfWeight(weight);
    if (idx != null) {
      placement[idx] = null;
      if (!prefersReducedMotion()) {
        rigDropVel[idx] -= 3.5;
        rigSwingVel[idx] += (idx < 2 ? -1.8 : 1.8);
      }
    }
    selectedWeight = null;
    foley.stoneThud();
    renderWeightsAndSlots();
    evaluateHoist();
  }

  /* ==================== TAP INTERACTION HANDLERS ==================== */
  function handleQuayWeightTap(w) {
    if (selectedWeight === w) {
      selectedWeight = null;
      foley.stoneThud();
      renderWeightsAndSlots();
      evaluateHoist();
      return;
    }
    selectedWeight = w;
    foley.bronzeClink(1.18 - w * 0.0055);
    renderWeightsAndSlots();
    setStatus("pol-status", "info", `Contrapeso de ${w} kg selecionado — toque em uma das 4 talhas (×1, ×2, ×3 ou ×4) para pendurá-lo.`);
  }

  function handleRigTap(idx) {
    const current = placement[idx];
    if (selectedWeight != null) {
      const originRig = findRigOfWeight(selectedWeight);
      if (originRig === idx) {
        returnWeightToQuay(selectedWeight);
      } else {
        placeWeightOnRig(selectedWeight, idx, originRig);
      }
      return;
    }

    if (current != null) {
      selectedWeight = current;
      foley.bronzeClink(1.18 - current * 0.0055);
      if (!prefersReducedMotion()) rigSwingVel[idx] += (idx < 2 ? 1.5 : -1.5);
      renderWeightsAndSlots();
      setStatus(
        "pol-status",
        "info",
        `Contrapeso de ${current} kg selecionado (talha ×${RIGS[idx].mult}) — toque noutra talha para trocar, ou toque novamente nele (ou no cais) para devolver.`
      );
    } else {
      foley.bronzeClink(1.25);
      if (!prefersReducedMotion()) rigSwingVel[idx] += 2.2;
      setStatus(
        "pol-status",
        "info",
        `Talha ×${RIGS[idx].mult} (${RIGS[idx].name}) vazia — toque ou arraste um contrapeso de bronze do cais até este gancho.`
      );
    }
  }

  /* ==================== POINTER DRAG-AND-DROP ==================== */
  function startPointerTracking(e, weight, fromRig) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    const pt = clientToSvg(e.clientX, e.clientY);

    drag = {
      pointerId: e.pointerId,
      weight,
      fromRig,
      startClientX: e.clientX,
      startClientY: e.clientY,
      active: false,
      svgX: pt.x,
      svgY: pt.y,
      prevSvgX: pt.x,
      tilt: 0,
      snapRig: null,
      overQuay: false
    };

    try { svg.setPointerCapture(e.pointerId); } catch {}
  }

  function onQuayWeightPointerDown(e, w) {
    startPointerTracking(e, w, null);
  }

  function onRigPointerDown(e, idx) {
    const w = placement[idx];
    if (w != null && selectedWeight == null) {
      startPointerTracking(e, w, idx);
    } else {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      handleRigTap(idx);
    }
  }

  function findSnapTarget(svgX, svgY) {
    let bestRig = null;
    let bestDist = 104;
    for (let i = 0; i < 4; i++) {
      const pos = hookWorldPos(i);
      const d = Math.hypot(svgX - pos.x, svgY - (pos.y + 18));
      if (d < bestDist) {
        bestDist = d;
        bestRig = i;
      }
    }
    if (bestRig != null) return { snapRig: bestRig, overQuay: false };

    const overQuay = svgY >= 470 && svgX >= 155 && svgX <= 805;
    return { snapRig: null, overQuay };
  }

  svg.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const distPx = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
    if (!drag.active && distPx >= 6) {
      drag.active = true;
      selectedWeight = null;
      foley.bronzeClink(1.18 - drag.weight * 0.0055);
    }
    if (!drag.active) return;

    const pt = clientToSvg(e.clientX, e.clientY);
    const vx = pt.x - drag.prevSvgX;
    drag.prevSvgX = pt.x;
    drag.svgX = clamp(pt.x, 48, 912);
    drag.svgY = clamp(pt.y, 120, 620);
    drag.tilt = clamp(drag.tilt * 0.72 + vx * 0.85, -18, 18);

    const tgt = findSnapTarget(drag.svgX, drag.svgY);
    drag.snapRig = tgt.snapRig;
    drag.overQuay = tgt.overQuay;
    renderWeightsAndSlots();
  });

  function finishPointerDrag(e, cancelled = false) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    try { svg.releasePointerCapture(e.pointerId); } catch {}

    if (cancelled) {
      renderWeightsAndSlots();
      return;
    }

    if (!d.active) {
      // Short click/tap without dragging
      if (d.fromRig == null) handleQuayWeightTap(d.weight);
      else handleRigTap(d.fromRig);
      return;
    }

    if (d.snapRig != null) {
      placeWeightOnRig(d.weight, d.snapRig, d.fromRig);
    } else if (d.overQuay) {
      returnWeightToQuay(d.weight);
    } else if (d.fromRig != null) {
      // Dropped in midair away from hooks -> return gently to its previous hook
      foley.bronzeClink(1.1);
      renderWeightsAndSlots();
    } else {
      foley.stoneThud();
      renderWeightsAndSlots();
    }
  }

  svg.addEventListener("pointerup", e => finishPointerDrag(e, false));
  svg.addEventListener("pointercancel", e => finishPointerDrag(e, true));

  /* ==================== CLEAR & RESET CONTROLS ==================== */
  function clearWeights() {
    const hadAny = placedCount() > 0;
    for (let i = 0; i < 4; i++) placement[i] = null;
    selectedWeight = null;
    if (hadAny) {
      foley.stoneThud();
      foley.waterSplash();
    } else {
      foley.ratchetClick();
    }
    renderWeightsAndSlots();
    evaluateHoist();
  }

  function resetPuzzle() {
    for (let i = 0; i < 4; i++) {
      placement[i] = null;
      rigTargetDrop[i] = 0;
      rigDropVel[i] = 0;
      rigSwingVel[i] = 0;
    }
    selectedWeight = null;
    hintsShown = 0;
    solvedNow = false;
    lastTotalForce = 0;
    solvePulse = 0;
    goldSparks = [];
    const vic = $("pol-victory");
    if (vic) vic.hidden = true;
    renderHints("pol-hints", "pol-hint", HINTS, hintsShown);
    foley.ratchetClick();
    renderWeightsAndSlots();
    evaluateHoist();
  }

  const clearBtn = $("pol-clear");
  if (clearBtn) clearBtn.addEventListener("click", clearWeights);

  const hintBtn = $("pol-hint");
  if (hintBtn) {
    hintBtn.addEventListener("click", () => {
      if (hintsShown < HINTS.length) {
        hintsShown++;
        foley.paperLift();
        renderHints("pol-hints", "pol-hint", HINTS, hintsShown);
      }
    });
  }

  const resetBtn = $("pol-reset");
  if (resetBtn) resetBtn.addEventListener("click", resetPuzzle);

  /* ==================== CANVAS2D AEGEAN HARBOR ATMOSPHERE ==================== */
  function drawAtmosphereFrame(dt) {
    if (!ctx) return;
    ctx.clearRect(0, 0, 960, 660);

    // 1. Subtle shimmering Aegean sunlight ribbons on background sea & foreground harbor water
    ctx.save();
    shimmerBands.forEach(b => {
      const wave = Math.sin(elapsed * b.speed + b.phase);
      const alpha = (b.zone === "bay" ? 0.14 : 0.22) + (wave * 0.5 + 0.5) * (b.zone === "bay" ? 0.18 : 0.24);
      const xOff = Math.cos(elapsed * 0.55 + b.phase) * 8;
      const w = b.w * (0.82 + (wave * 0.5 + 0.5) * 0.36);

      const grad = ctx.createLinearGradient(b.x + xOff - w * 0.5, b.y, b.x + xOff + w * 0.5, b.y);
      grad.addColorStop(0, "rgba(255, 246, 212, 0)");
      grad.addColorStop(0.5, `rgba(255, 246, 212, ${alpha.toFixed(3)})`);
      grad.addColorStop(1, "rgba(255, 246, 212, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(b.x + xOff - w * 0.5, b.y, w, b.zone === "bay" ? 2.2 : 3.0);
    });
    ctx.restore();

    // 2. Gentle warm afternoon sun sparkles drifting across the harbor sky
    ctx.save();
    sunMotes.forEach(m => {
      if (dt > 0) {
        m.x += m.vx * dt;
        m.y += (m.vy + Math.sin(elapsed * 0.9 + m.phase) * 2.2) * dt;
        if (m.x > 815) m.x = 150;
        if (m.y < 140) m.y = 465;
        if (m.y > 475) m.y = 148;
      }
      const twinkle = 0.55 + 0.45 * Math.sin(elapsed * 2.1 + m.phase);
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 244, 206, ${(m.alpha * twinkle).toFixed(3)})`;
      ctx.fill();
    });
    ctx.restore();

    // 3. Ambient dripping water droplets from rising marble statue when elevated above sea
    const statueBottom = curRingY + 190;
    if (dt > 0 && curRingY < 370 && Math.random() < dt * (solvedNow ? 3.2 : 4.6)) {
      waterDrops.push({
        x: STATUE_X + (Math.random() - 0.5) * 34,
        y: Math.min(WATERLINE_Y - 10, statueBottom - Math.random() * 14),
        vx: (Math.random() - 0.5) * 6,
        vy: 18 + Math.random() * 18,
        r: 1.4 + Math.random() * 1.0,
        alpha: 0.78
      });
    }

    // Update & render droplets falling into Aegean harbor waterline
    ctx.save();
    for (let i = waterDrops.length - 1; i >= 0; i--) {
      const p = waterDrops[i];
      if (dt > 0) {
        p.vy += 170 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      if (p.y >= WATERLINE_Y) {
        splashRipples.push({ rx: 6, ry: 1.6, maxRx: 24 + Math.random() * 14, alpha: 0.55 });
        waterDrops.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r * 0.75, p.r * 1.45, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(218, 248, 246, ${p.alpha.toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();

    // Expanding translucent turquoise-white water ripples at harbor waterline y = 500
    ctx.save();
    for (let i = splashRipples.length - 1; i >= 0; i--) {
      const rp = splashRipples[i];
      if (dt > 0) {
        rp.rx += 34 * dt;
        rp.ry += 4.2 * dt;
        rp.alpha *= Math.pow(0.18, dt);
      }
      if (rp.rx >= rp.maxRx || rp.alpha < 0.03) {
        splashRipples.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.ellipse(STATUE_X, WATERLINE_Y - 1, rp.rx, rp.ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(236, 252, 250, ${rp.alpha.toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();

    // 4. Golden celebration bloom & glints around Harbor Hoist Latch upon exact 420 kg solve
    if (solvePulse > 0.01 || goldSparks.length > 0) {
      if (dt > 0) solvePulse = Math.max(0, solvePulse - dt * 0.62);
      if (solvePulse > 0.01) {
        const rad = 28 + (1 - solvePulse) * 95;
        const g = ctx.createRadialGradient(STATUE_X, LATCH_RING_Y, 4, STATUE_X, LATCH_RING_Y, rad);
        g.addColorStop(0, `rgba(255, 248, 206, ${(solvePulse * 0.72).toFixed(3)})`);
        g.addColorStop(0.5, `rgba(240, 194, 96, ${(solvePulse * 0.34).toFixed(3)})`);
        g.addColorStop(1, "rgba(240, 194, 96, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(STATUE_X, LATCH_RING_Y, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      for (let i = goldSparks.length - 1; i >= 0; i--) {
        const sp = goldSparks[i];
        if (dt > 0) {
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vy += 44 * dt;
          sp.life -= dt * 0.85;
        }
        if (sp.life <= 0) {
          goldSparks.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * sp.life, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 236, 168, ${(sp.life * 0.92).toFixed(3)})`;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /* ==================== ANIMATION LOOP (SPRING PHYSICS + ATMOSPHERE) ==================== */
  function stepPhysics(dt) {
    // 1. Per-rig hook vertical drop & gentle swing springs
    for (let i = 0; i < 4; i++) {
      const kDrop = 48;
      const cDrop = 8.4;
      const accD = kDrop * (rigTargetDrop[i] - rigDrop[i]) - cDrop * rigDropVel[i];
      rigDropVel[i] += accD * dt;
      rigDrop[i] += rigDropVel[i] * dt;

      const kSw = 26;
      const cSw = 4.2;
      const accS = -kSw * rigSwing[i] - cSw * rigSwingVel[i];
      rigSwingVel[i] += accS * dt;
      rigSwing[i] += rigSwingVel[i] * dt;
    }

    // 2. Heavy marble statue hoist spring (stately underwater inertia)
    const kStat = 24;
    const cStat = 6.8;
    const accStat = kStat * (targetRingY - curRingY) - cStat * ringVel;
    ringVel += accStat * dt;
    curRingY += ringVel * dt;

    // 3. Force dial bronze needle spring
    const kDial = 38;
    const cDial = 7.4;
    const accDial = kDial * (targetDialForce - curDialForce) - cDial * dialVel;
    dialVel += accDial * dt;
    curDialForce += dialVel * dt;
    if (Math.abs(targetDialForce - curDialForce) < 0.08 && Math.abs(dialVel) < 0.2) {
      curDialForce = targetDialForce;
      dialVel = 0;
    }
  }

  function tick(ts) {
    if (!tabActive) {
      rafId = 0;
      return;
    }
    const rawDt = lastTs ? (ts - lastTs) / 1000 : 0.016;
    lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    elapsed += dt;

    if (!prefersReducedMotion()) {
      stepPhysics(dt);
      updateRopesAndTransforms(elapsed);
      drawAtmosphereFrame(dt);
    }

    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (rafId) return;
    lastTs = 0;
    if (prefersReducedMotion()) {
      updateRopesAndTransforms(0);
      drawAtmosphereFrame(0);
      return;
    }
    rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  /* ==================== INITIALIZATION ==================== */
  buildScene();
  renderHints("pol-hints", "pol-hint", HINTS, hintsShown);
  renderWeightsAndSlots();
  evaluateHoist();
  updateRopesAndTransforms(0);

  registerTabHook("polias", active => {
    tabActive = active;
    if (active) startLoop();
    else stopLoop();
  });
})();

/* Puzzle II — A Balança de Arquimedes
 * Museum-grade antique Greek sanctuary balance with hammered-bronze metalwork,
 * carved limestone altar sockets, drag-and-drop + tap controls, underdamped
 * spring-pendulum physics, and Canvas2D sunlight / oil-lamp atmosphere.
 */
(() => {
  "use strict";

  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook, registerConfigHook, getConfig, mulberry32, hashSeed } = CORE;

  /* ==================== SEEDED GENERATOR & EXACT 5! SOLVER ==================== */
  const ALL_MARKS = [-4, -3, -2, -1, 1, 2, 3, 4];
  const ALTAR_XS = [268, 374, 480, 586, 692];
  const ALTAR_Y = 626;
  const SCALE_LADDER = [0.84, 0.90, 0.96, 1.05, 1.15];

  const PIVOT_X = 480;
  const PIVOT_Y = 272;
  const UNIT_PX = 74;
  const HOOK_LUG_Y = 11;
  const HOOK_CROOK_Y = 29;
  const JEWEL_X = 480;
  const JEWEL_Y = 184;

  function solveBalanca(hooks, weights) {
    const used = [false, false, false, false, false];
    const perm = [0, 0, 0, 0, 0];
    const solutions = [];
    function rec(idx) {
      if (idx === 5) {
        let left = 0, right = 0;
        for (let i = 0; i < 5; i++) {
          const h = hooks[i], w = perm[i];
          if (h < 0) left += (-h) * w;
          else right += h * w;
        }
        if (left === right) {
          const map = {};
          for (let i = 0; i < 5; i++) map[hooks[i]] = perm[i];
          solutions.push({ map, torque: left });
        }
        return;
      }
      for (let i = 0; i < 5; i++) {
        if (used[i]) continue;
        used[i] = true;
        perm[idx] = weights[i];
        rec(idx + 1);
        used[i] = false;
        if (solutions.length > 2) return;
      }
    }
    rec(0);
    return solutions;
  }

  function generateBalancaConfig(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `balanca:n${nivel}`));
    const hookTrios = [
      [-4, -2, -1], [-4, -3, -1], [-4, -3, -2], [-3, -2, -1]
    ];
    const hookPairs = [
      [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]
    ];
    const minW = nivel === 1 ? 1 : nivel === 2 ? 2 : 3;
    const maxW = nivel === 1 ? 9 : nivel === 2 ? 13 : 19;

    const pickDistinct = (count, lo, hi) => {
      const pool = [];
      for (let v = lo; v <= hi; v++) pool.push(v);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      return pool.slice(0, count).sort((a, b) => a - b);
    };

    for (let attempt = 0; attempt < 900; attempt++) {
      const flip = rng() < 0.5;
      const trio = hookTrios[Math.floor(rng() * hookTrios.length)];
      const pair = hookPairs[Math.floor(rng() * hookPairs.length)];
      const hooks = (flip
        ? [...pair.map(x => -x).reverse(), ...trio.map(x => -x).reverse()]
        : [...trio, ...pair]
      ).sort((a, b) => a - b);

      const weights = pickDistinct(5, minW, maxW);
      const sols = solveBalanca(hooks, weights);
      if (sols.length === 1) {
        const sol = sols[0];
        const leftHooks = hooks.filter(h => h < 0);
        const rightHooks = hooks.filter(h => h > 0);
        const maxWeight = weights[weights.length - 1];
        const maxHook = hooks.find(h => sol.map[h] === maxWeight);
        const sideOf = h => h < 0 ? "esquerda" : "direita";
        const pairSideHooks = leftHooks.length === 2 ? leftHooks : rightHooks;
        const pairSideName = leftHooks.length === 2 ? "esquerda" : "direita";
        const pairDesc = pairSideHooks.map(h => `${sol.map[h]} na posição ${Math.abs(h)}`).join(" e ");

        const hints = [
          `Cada peso produz torque igual à massa vezes a distância do centro. A esquerda (posições ${leftHooks.map(h => Math.abs(h)).join(", ")}) precisa empatar com a direita (posições ${rightHooks.map(h => Math.abs(h)).join(", ")}).`,
          `Os ganchos mais distantes multiplicam muito o peso. Experimente pendurar o maior peso (${maxWeight}) no gancho ${Math.abs(maxHook)} da ${sideOf(maxHook)}.`,
          `No lado da ${pairSideName}, pendure ${pairDesc} (torque = ${sol.torque}). Depois distribua os outros três pesos no lado oposto para somar exatamente ${sol.torque}.`
        ];
        return { hooks, weights, torque: sol.torque, hints };
      }
    }
    // Guaranteed deterministic fallback (classic unique arrangement)
    const fbHooks = [-4, -2, -1, 2, 3];
    const fbWeights = [2, 3, 4, 7, 11];
    return {
      hooks: fbHooks,
      weights: fbWeights,
      torque: 27,
      hints: [
        "Cada peso produz torque igual à massa vezes a distância do centro. A esquerda (4, 2 e 1) precisa empatar com a direita (2 e 3).",
        "Pendure o maior peso (11) no gancho 1 da esquerda para não desequilibrar o braço.",
        "Na direita, pendure 7 na posição 3 e 3 na posição 2 (torque = 27); depois feche 27 na esquerda."
      ]
    };
  }

  let activeCfg = { seed: 4821, nivel: 2, dica: 0 };
  let HOOKS = [-4, -2, -1, 2, 3];
  let WEIGHTS = [2, 3, 4, 7, 11];
  let WEIGHT_SCALE = {};
  let HINTS = [];

  function rebuildScaleMap() {
    WEIGHT_SCALE = {};
    WEIGHTS.forEach((w, i) => { WEIGHT_SCALE[w] = SCALE_LADDER[i] || 1; });
  }

  /* ==================== DOM REFERENCES ==================== */
  const svg = $("bal-svg");
  const canvas = $("bal-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  if (!svg) return;

  const reducedMotionMQ = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => !!(reducedMotionMQ && reducedMotionMQ.matches);

  /* ==================== PUZZLE & PHYSICS STATE ==================== */
  const placement = {}; // hook -> weight | null
  HOOKS.forEach(h => { placement[h] = null; });

  let selectedWeight = null; // weight number currently selected in tap mode
  let hintsShown = 0;
  let solvedNow = false;
  let everSolved = false;

  // Underdamped harmonic spring state for beam tilt (degrees, + = clockwise / right down)
  let curAngle = 0;
  let targetAngle = 0;
  let angularVel = 0;
  let prevAngularVel = 0;

  // Secondary micro-pendulum swing for each hook
  const hookSwing = {};
  const hookSwingVel = {};
  HOOKS.forEach(h => {
    hookSwing[h] = 0;
    hookSwingVel[h] = 0;
  });

  // Active pointer drag state
  let drag = null;
  // {
  //   pointerId, weight, fromHook: number|null,
  //   startClientX, startClientY, active: boolean,
  //   svgX, svgY, prevSvgX, velX, tilt,
  //   snapHook: number|null, overAltar: boolean
  // }

  // Atmospheric animation & solve celebration state
  let tabActive = false;
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;
  let solvePulse = 0; // 1 -> 0 decaying burst on solve
  let sparkParticles = [];

  // 18 sunlit golden dust motes drifting through the left window sunbeam
  const dustMotes = Array.from({ length: 18 }, (_, i) => ({
    t: (i * 0.6180339887) % 1,          // progress along shaft (0..1)
    s: ((i * 0.371 + 0.13) % 1) - 0.5,  // lateral offset across shaft (-0.5..0.5)
    r: 1.2 + ((i * 7) % 5) * 0.38,
    speed: 0.011 + ((i * 11) % 7) * 0.0022,
    drift: 0.55 + ((i * 13) % 5) * 0.22,
    phase: i * 1.37,
    alpha: 0.32 + ((i * 5) % 4) * 0.14
  }));

  /* ==================== SVG ELEMENT HANDLES ==================== */
  let beamGroup = null;
  let jewelCore = null;
  let jewelHalo = null;
  let jewelRays = null;
  let altarWeightsLayer = null;
  let dragLayer = null;
  const socketEls = {}; // weight -> { root, glow, markGroup }
  const hookEls = {};   // hook -> { assembly, glow, weightSlot, hitArea }

  /* ==================== MATH & GEOMETRY HELPERS ==================== */
  function weightBottomY(w) {
    return 66 * WEIGHT_SCALE[w];
  }

  function isWeightPlaced(w) {
    return HOOKS.some(h => placement[h] === w);
  }

  function findHookOfWeight(w) {
    for (const h of HOOKS) {
      if (placement[h] === w) return h;
    }
    return null;
  }

  function placedCount() {
    let n = 0;
    for (const h of HOOKS) if (placement[h] != null) n++;
    return n;
  }

  function computeTorques() {
    let left = 0;
    let right = 0;
    for (const h of HOOKS) {
      const w = placement[h];
      if (w == null) continue;
      if (h < 0) left += Math.abs(h) * w;
      else right += h * w;
    }
    return { left, right, net: right - left };
  }

  function computeTargetAngle(net) {
    if (net === 0) return 0;
    const mag = Math.min(17.5, 1.45 * Math.pow(Math.abs(net), 0.72));
    return Math.sign(net) * mag;
  }

  function hookWorldPos(h) {
    const rad = (curAngle * Math.PI) / 180;
    const lx = h * UNIT_PX;
    const ly = HOOK_LUG_Y;
    const lugX = PIVOT_X + lx * Math.cos(rad) - ly * Math.sin(rad);
    const lugY = PIVOT_Y + lx * Math.sin(rad) + ly * Math.cos(rad);
    return { x: lugX, y: lugY + 34, lugX, lugY };
  }

  function clientToSvg(clientX, clientY) {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 480, y: 360 };
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  /* ==================== SVG DEFS & SCULPTED ARTWORK ==================== */
  function buildDefs(defs) {
    // Directional left-window lighting overlay for cylindrical Doric pedestal
    const pedShade = sv("linearGradient", { id: "bal-ped-shade", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffe9b0", "stop-opacity": "0.52" }, pedShade);
    sv("stop", { offset: "24%", "stop-color": "#e0ad58", "stop-opacity": "0.18" }, pedShade);
    sv("stop", { offset: "58%", "stop-color": "#3f240c", "stop-opacity": "0.34" }, pedShade);
    sv("stop", { offset: "86%", "stop-color": "#1c0e04", "stop-opacity": "0.68" }, pedShade);
    sv("stop", { offset: "100%", "stop-color": "#382210", "stop-opacity": "0.52" }, pedShade);

    // Top-left lit bevel overlay for horizontal beam
    const beamShade = sv("linearGradient", { id: "bal-beam-shade", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffefc2", "stop-opacity": "0.55" }, beamShade);
    sv("stop", { offset: "28%", "stop-color": "#d49b46", "stop-opacity": "0.12" }, beamShade);
    sv("stop", { offset: "68%", "stop-color": "#2f1907", "stop-opacity": "0.38" }, beamShade);
    sv("stop", { offset: "100%", "stop-color": "#160b03", "stop-opacity": "0.72" }, beamShade);

    // Left-to-right ambient warmth across beam span
    const beamLR = sv("linearGradient", { id: "bal-beam-lr", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffe8ad", "stop-opacity": "0.26" }, beamLR);
    sv("stop", { offset: "48%", "stop-color": "#c98f3b", "stop-opacity": "0.04" }, beamLR);
    sv("stop", { offset: "100%", "stop-color": "#1b0f05", "stop-opacity": "0.32" }, beamLR);

    // Soft watercolor-style ambient contact shadow blur for weights resting on limestone
    const softSh = sv("filter", { id: "bal-soft-shadow", x: "-30%", y: "-50%", width: "160%", height: "200%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "3.2" }, softSh);

    // Sculpted amphora weight directional 3D lighting: soft left sunlight + right verdigris patina
    // Kept translucent so url(#pat-bronze) hammered texture reads vividly across the whole body
    const wShade = sv("linearGradient", { id: "bal-w-shade", x1: "4%", y1: "10%", x2: "96%", y2: "86%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2c4", "stop-opacity": "0.36" }, wShade);
    sv("stop", { offset: "26%", "stop-color": "#e5b562", "stop-opacity": "0.08" }, wShade);
    sv("stop", { offset: "58%", "stop-color": "#3d240d", "stop-opacity": "0.26" }, wShade);
    sv("stop", { offset: "82%", "stop-color": "#2f4e45", "stop-opacity": "0.38" }, wShade);
    sv("stop", { offset: "100%", "stop-color": "#4f7f72", "stop-opacity": "0.28" }, wShade);

    // Translucent aged-patina waist band (multiplied so hammered bronze grain shines through)
    const wBand = sv("linearGradient", { id: "bal-w-band", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#5e3d1d", "stop-opacity": "0.34" }, wBand);
    sv("stop", { offset: "45%", "stop-color": "#3a220c", "stop-opacity": "0.46" }, wBand);
    sv("stop", { offset: "85%", "stop-color": "#263b34", "stop-opacity": "0.52" }, wBand);
    sv("stop", { offset: "100%", "stop-color": "#354e46", "stop-opacity": "0.44" }, wBand);

    // Recessed concave shade for circular hammered-bronze beam medallions
    const medShade = sv("radialGradient", { id: "bal-med-shade", cx: "36%", cy: "32%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0c2", "stop-opacity": "0.24" }, medShade);
    sv("stop", { offset: "55%", "stop-color": "#3b230c", "stop-opacity": "0.36" }, medShade);
    sv("stop", { offset: "100%", "stop-color": "#231407", "stop-opacity": "0.62" }, medShade);

    // Forged brass gradient for S-hooks, needle & bezels
    const brass = sv("linearGradient", { id: "bal-hook-brass", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f6d285" }, brass);
    sv("stop", { offset: "48%", "stop-color": "#c68937" }, brass);
    sv("stop", { offset: "100%", "stop-color": "#613a10" }, brass);

    // Recessed jade cabochon (unsolved — antique deep verdigris)
    const jadeOff = sv("radialGradient", { id: "bal-jade-off", cx: "36%", cy: "32%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#73a89a" }, jadeOff);
    sv("stop", { offset: "45%", "stop-color": "#356157" }, jadeOff);
    sv("stop", { offset: "85%", "stop-color": "#19352f" }, jadeOff);
    sv("stop", { offset: "100%", "stop-color": "#0d1f1b" }, jadeOff);

    // Partial-zero subtle amber-jade glow
    const jadeWarm = sv("radialGradient", { id: "bal-jade-warm", cx: "38%", cy: "34%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#c5ecd6" }, jadeWarm);
    sv("stop", { offset: "45%", "stop-color": "#5ca68d" }, jadeWarm);
    sv("stop", { offset: "85%", "stop-color": "#265548" }, jadeWarm);
    sv("stop", { offset: "100%", "stop-color": "#132d26" }, jadeWarm);

    // Ignited emerald-gold jade jewel (solved!)
    const jadeOn = sv("radialGradient", { id: "bal-jade-on", cx: "38%", cy: "35%", r: "65%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fffbe0" }, jadeOn);
    sv("stop", { offset: "28%", "stop-color": "#9ef8cb" }, jadeOn);
    sv("stop", { offset: "66%", "stop-color": "#2eb985" }, jadeOn);
    sv("stop", { offset: "100%", "stop-color": "#14664a" }, jadeOn);

    // Radiant solved halo behind jewel
    const jewelHaloGrad = sv("radialGradient", { id: "bal-jewel-halo", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff5be", "stop-opacity": "0.95" }, jewelHaloGrad);
    sv("stop", { offset: "38%", "stop-color": "#6ce7b2", "stop-opacity": "0.62" }, jewelHaloGrad);
    sv("stop", { offset: "72%", "stop-color": "#e8ba58", "stop-opacity": "0.24" }, jewelHaloGrad);
    sv("stop", { offset: "100%", "stop-color": "#e8ba58", "stop-opacity": "0" }, jewelHaloGrad);

    // Directional altar cast shadow (soft warm umber toward lower-right)
    const altarSh = sv("radialGradient", { id: "bal-altar-shadow", cx: "45%", cy: "50%", r: "52%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#241508", "stop-opacity": "0.52" }, altarSh);
    sv("stop", { offset: "58%", "stop-color": "#382411", "stop-opacity": "0.28" }, altarSh);
    sv("stop", { offset: "100%", "stop-color": "#382411", "stop-opacity": "0" }, altarSh);

    // Carved stone socket recessed dish gradient
    const sockGrad = sv("radialGradient", { id: "bal-socket-dish", cx: "46%", cy: "34%", r: "60%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#4f3e2a", "stop-opacity": "0.54" }, sockGrad);
    sv("stop", { offset: "62%", "stop-color": "#7b664b", "stop-opacity": "0.34" }, sockGrad);
    sv("stop", { offset: "100%", "stop-color": "#c9b694", "stop-opacity": "0.08" }, sockGrad);

    // Warm sunlit brass ring glow for active/hovered hooks
    const hookGlow = sv("radialGradient", { id: "bal-hook-glow", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffe8a4", "stop-opacity": "0.55" }, hookGlow);
    sv("stop", { offset: "58%", "stop-color": "#e5a946", "stop-opacity": "0.26" }, hookGlow);
    sv("stop", { offset: "100%", "stop-color": "#d18f2b", "stop-opacity": "0" }, hookGlow);

    // Weight cast shadow on limestone altar
    const wAltarSh = sv("radialGradient", { id: "bal-w-altar-sh", cx: "42%", cy: "50%", r: "54%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#241608", "stop-opacity": "0.56" }, wAltarSh);
    sv("stop", { offset: "65%", "stop-color": "#3a2612", "stop-opacity": "0.24" }, wAltarSh);
    sv("stop", { offset: "100%", "stop-color": "#3a2612", "stop-opacity": "0" }, wAltarSh);
  }

  /* Sculpted Classical Greek Steelyard / Amphora Bronze Weight
   * Local origin (0, 0) = inside top of suspension ring (exact S-hook contact point).
   * Base foot rests at y = 66 * scale.
   */
  function buildWeightGraphic(w, opts = {}) {
    const s = WEIGHT_SCALE[w];
    const g = sv("g", { class: "bal-weight-art" });

    // Optional selection aura ring
    if (opts.selected) {
      sv("ellipse", {
        cx: 0, cy: 38 * s, rx: 32 * s, ry: 34 * s,
        fill: "url(#bal-hook-glow)", opacity: "0.9"
      }, g);
    }

    // 1. Forged suspension loop at top (catches S-hook at y=0)
    sv("circle", {
      cx: 0, cy: 5.5 * s, r: 6.8 * s,
      fill: "none", stroke: "#2f1e0e", "stroke-width": 4.4 * s
    }, g);
    sv("circle", {
      cx: 0, cy: 5.5 * s, r: 6.8 * s,
      fill: "none", stroke: "url(#bal-hook-brass)", "stroke-width": 2.7 * s
    }, g);
    // Sunlit left glint on loop
    sv("path", {
      d: `M ${-4.8 * s},${2.2 * s} A ${6.8 * s},${6.8 * s} 0 0,0 ${-4.5 * s},${9.2 * s}`,
      fill: "none", stroke: "#fff0c4", "stroke-width": 1.1 * s, "stroke-linecap": "round"
    }, g);

    // 2. Sculpted amphora/bell bronze body silhouette
    const bodyPath = [
      `M ${-7.5 * s},${12 * s}`,
      `L ${7.5 * s},${12 * s}`,
      // Neck collar flare & archaic shoulder lugs
      `C ${10 * s},${15 * s} ${15.5 * s},${17 * s} ${19 * s},${22 * s}`,
      // Swelling amphora belly
      `C ${23.8 * s},${28.5 * s} ${25 * s},${40 * s} ${22.2 * s},${51 * s}`,
      // Tapered lower waist to turned bronze foot
      `C ${20.4 * s},${57 * s} ${22.5 * s},${61.5 * s} ${23.2 * s},${64.5 * s}`,
      `Q ${23.2 * s},${66.5 * s} ${19.5 * s},${66.5 * s}`,
      `L ${-19.5 * s},${66.5 * s}`,
      `Q ${-23.2 * s},${66.5 * s} ${-23.2 * s},${64.5 * s}`,
      `C ${-22.5 * s},${61.5 * s} ${-20.4 * s},${57 * s} ${-22.2 * s},${51 * s}`,
      `C ${-25 * s},${40 * s} ${-23.8 * s},${28.5 * s} ${-19 * s},${22 * s}`,
      `C ${-15.5 * s},${17 * s} ${-10 * s},${15 * s} ${-7.5 * s},${12 * s}`,
      "Z"
    ].join(" ");

    // Hammered antique bronze base fill + soft left-sunlight & right-verdigris shading
    sv("path", { d: bodyPath, fill: "url(#pat-bronze)" }, g);
    sv("path", { d: bodyPath, fill: "url(#bal-w-shade)" }, g);

    // Archaic decorative shoulder collar moldings
    sv("path", {
      d: `M ${-11.5 * s},${15.2 * s} Q 0,${17.2 * s} ${11.5 * s},${15.2 * s}`,
      fill: "none", stroke: "#f5d48a", "stroke-width": 1.15 * s, opacity: "0.72"
    }, g);
    sv("path", {
      d: `M ${-16 * s},${19.8 * s} Q 0,${22.2 * s} ${16 * s},${19.8 * s}`,
      fill: "none", stroke: "#2f1e0e", "stroke-width": 1.25 * s, opacity: "0.68"
    }, g);

    // 3. Translucent patinated waist band with twin engraved bronze fillets (texture breathes through)
    const waistPath = [
      `M ${-23.2 * s},${30 * s}`,
      `Q 0,${32.8 * s} ${23.2 * s},${30 * s}`,
      `C ${24.5 * s},${38.5 * s} ${23.9 * s},${47.5 * s} ${22.1 * s},${54.2 * s}`,
      `Q 0,${57 * s} ${-22.1 * s},${54.2 * s}`,
      `C ${-23.9 * s},${47.5 * s} ${-24.5 * s},${38.5 * s} ${-23.2 * s},${30 * s}`,
      "Z"
    ].join(" ");
    sv("path", { d: waistPath, fill: "url(#bal-w-band)", style: "mix-blend-mode:multiply" }, g);

    sv("path", {
      d: `M ${-23.1 * s},${30 * s} Q 0,${32.8 * s} ${23.1 * s},${30 * s}`,
      fill: "none", stroke: "#ebc06d", "stroke-width": 1.15 * s, opacity: "0.78"
    }, g);
    sv("path", {
      d: `M ${-22 * s},${54.2 * s} Q 0,${57 * s} ${22 * s},${54.2 * s}`,
      fill: "none", stroke: "#d6a754", "stroke-width": 1.1 * s, opacity: "0.72"
    }, g);

    // 4. Turned foot ring & left sunlit specular rim highlight
    sv("path", {
      d: `M ${-21.5 * s},${61.8 * s} Q 0,${63.8 * s} ${21.5 * s},${61.8 * s}`,
      fill: "none", stroke: "#2f1e0e", "stroke-width": 1.15 * s, opacity: "0.72"
    }, g);
    sv("path", {
      d: `M ${-16.2 * s},${23 * s} C ${-20.2 * s},${30 * s} ${-20.8 * s},${41 * s} ${-18.5 * s},${51 * s}`,
      fill: "none", stroke: "#fff5d2", "stroke-width": 2 * s, "stroke-linecap": "round", opacity: "0.48"
    }, g);

    // 5. Warm dark-sepia hand-inked contour with organic reed-pen ink bleed (no harsh black stroke)
    const contourAttrs = {
      d: bodyPath,
      fill: "none",
      stroke: opts.selected ? "#f8d483" : "#2f1e0e",
      "stroke-width": opts.selected ? 2.1 : 1.8,
      "stroke-linejoin": "round"
    };
    if (!opts.selected) contourAttrs.filter = "url(#f-ink-bleed)";
    sv("path", contourAttrs, g);

    // 6. Bold classic chiseled Marcellus numeral ONLY (no tiny 'kg' suffix)
    const numSize = w >= 10 ? 21.5 * s : 23.5 * s;
    const numY = 48.2 * s;
    const numShadow = sv("text", {
      x: 0.9, y: numY + 1.1,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": numSize.toFixed(1),
      "font-weight": "700",
      fill: "#261507",
      opacity: "0.86"
    }, g);
    numShadow.textContent = String(w);

    const numTxt = sv("text", {
      x: 0, y: numY,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": numSize.toFixed(1),
      "font-weight": "700",
      fill: "#fff0c0",
      stroke: "#2f1e0e",
      "stroke-width": (0.85 * s).toFixed(2),
      "paint-order": "stroke",
      "letter-spacing": w >= 10 ? "-0.03em" : "0"
    }, g);
    numTxt.textContent = String(w);

    return g;
  }

  /* Build the Carved Limestone Altar Sockets along y = 626 */
  function buildAltarSockets(parent) {
    WEIGHTS.forEach((w, i) => {
      const cx = ALTAR_XS[i];
      const cy = ALTAR_Y;
      const g = sv("g", { class: "bal-altar-socket", "data-weight": w }, parent);

      // Faint recessed niche arch shadow softly multiplied onto painted stone panel
      sv("path", {
        d: `M ${cx - 26},${cy - 2} L ${cx - 26},${cy - 46} A 26,22 0 0,1 ${cx + 26},${cy - 46} L ${cx + 26},${cy - 2} Z`,
        fill: "#5b472f",
        opacity: "0.11",
        style: "mix-blend-mode:multiply"
      }, g);

      // Carved shallow limestone socket dish at y = 626
      sv("ellipse", {
        cx, cy: cy + 1, rx: 32, ry: 9,
        fill: "url(#bal-socket-dish)",
        stroke: "#685239",
        "stroke-width": "1.1",
        "stroke-opacity": "0.55"
      }, g);
      // Sunlit front lip bevel of carved stone socket
      sv("path", {
        d: `M ${cx - 28},${cy + 4.5} Q ${cx},${cy + 11.5} ${cx + 28},${cy + 4.5}`,
        fill: "none",
        stroke: "#f6ebd4",
        "stroke-width": "1.2",
        opacity: "0.65"
      }, g);

      // Subtle warm glow ring (illuminates when returning a weight to the altar)
      const glow = sv("ellipse", {
        cx, cy: cy + 1, rx: 36, ry: 12,
        fill: "none",
        stroke: "#f3c768",
        "stroke-width": "2.2",
        opacity: "0"
      }, g);

      // Faint chiseled mass mark inside the recessed stone niche — ONLY visible when socket is EMPTY!
      const markGroup = sv("g", { class: "bal-socket-mark", opacity: "0" }, g);
      const markHi = sv("text", {
        x: cx + 0.7, y: cy - 17,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "16",
        fill: "#f7ecd6",
        opacity: "0.72"
      }, markGroup);
      markHi.textContent = String(w);

      const mark = sv("text", {
        x: cx, y: cy - 18,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "16",
        fill: "#6a543b",
        opacity: "0.62"
      }, markGroup);
      mark.textContent = String(w);

      // Transparent hit area on empty socket to allow tapping to return a selected hanging weight
      const hit = sv("rect", {
        x: cx - 38, y: cy - 66, width: 76, height: 96,
        fill: "transparent",
        cursor: "pointer"
      }, g);
      hit.addEventListener("click", () => {
        if (selectedWeight != null && findHookOfWeight(selectedWeight) != null) {
          returnWeightToAltar(selectedWeight);
        }
      });

      socketEls[w] = { root: g, glow, markGroup };
    });
  }

  /* Build Ornate Engraved Brass Zenith Degree Arc & Recessed Jade Jewel Socket */
  function buildZenithArc(parent) {
    const g = sv("g", { id: "bal-zenith-arc", filter: "url(#f-cast-shadow)" }, parent);

    // Delicate bronze volute support struts connecting fulcrum shoulder to degree arc
    const leftStrut = "M 462,270 C 446,248 430,234 422,208";
    const rightStrut = "M 498,270 C 514,248 530,234 538,208";
    [leftStrut, rightStrut].forEach(d => {
      sv("path", { d, fill: "none", stroke: "#241406", "stroke-width": "7.5", "stroke-linecap": "round" }, g);
      sv("path", { d, fill: "none", stroke: "url(#pat-bronze)", "stroke-width": "4.5", "stroke-linecap": "round" }, g);
      sv("path", { d, fill: "none", stroke: "#f0c878", "stroke-width": "1.1", "stroke-linecap": "round", opacity: "0.55" }, g);
    });

    // Main curved brass degree arc band (-40° to +40° around vertical up, r=76..95)
    const arcPt = (deg, r) => {
      const a = ((deg - 90) * Math.PI) / 180;
      return [PIVOT_X + Math.cos(a) * r, PIVOT_Y + Math.sin(a) * r];
    };
    const [ox1, oy1] = arcPt(-40, 96);
    const [ox2, oy2] = arcPt(40, 96);
    const [ix2, iy2] = arcPt(40, 76);
    const [ix1, iy1] = arcPt(-40, 76);
    const arcBandD = `M ${ox1.toFixed(1)},${oy1.toFixed(1)} A 96,96 0 0,1 ${ox2.toFixed(1)},${oy2.toFixed(1)} L ${ix2.toFixed(1)},${iy2.toFixed(1)} A 76,76 0 0,0 ${ix1.toFixed(1)},${iy1.toFixed(1)} Z`;

    sv("path", { d: arcBandD, fill: "url(#pat-bronze)" }, g);
    sv("path", { d: arcBandD, fill: "url(#bal-ped-shade)", opacity: "0.75" }, g);
    // Recessed inner engraved track line
    const [tx1, ty1] = arcPt(-38, 86);
    const [tx2, ty2] = arcPt(38, 86);
    sv("path", {
      d: `M ${tx1.toFixed(1)},${ty1.toFixed(1)} A 86,86 0 0,1 ${tx2.toFixed(1)},${ty2.toFixed(1)}`,
      fill: "none", stroke: "#281506", "stroke-width": "1.1", opacity: "0.55"
    }, g);
    // Sunlit outer brass lip highlight
    sv("path", {
      d: `M ${ox1.toFixed(1)},${oy1.toFixed(1)} A 96,96 0 0,1 ${ox2.toFixed(1)},${oy2.toFixed(1)}`,
      fill: "none", stroke: "#fce4a8", "stroke-width": "1.4", opacity: "0.6"
    }, g);
    sv("path", { d: arcBandD, fill: "none", stroke: "#2a1a0a", "stroke-width": "1.8", "stroke-linejoin": "round" }, g);

    // Fine engraved degree tick marks
    for (let deg = -36; deg <= 36; deg += 3) {
      if (Math.abs(deg) <= 6) continue; // clear room for central jade jewel bezel
      const major = deg % 9 === 0;
      const [p1x, p1y] = arcPt(deg, 77);
      const [p2x, p2y] = arcPt(deg, major ? 89 : 83.5);
      sv("line", {
        x1: p1x.toFixed(1), y1: p1y.toFixed(1),
        x2: p2x.toFixed(1), y2: p2y.toFixed(1),
        stroke: major ? "#211205" : "#3d240d",
        "stroke-width": major ? "1.6" : "1.0"
      }, g);
      if (major) {
        sv("line", {
          x1: (p1x - 0.8).toFixed(1), y1: p1y.toFixed(1),
          x2: (p2x - 0.8).toFixed(1), y2: p2y.toFixed(1),
          stroke: "#f6d790", "stroke-width": "0.7", opacity: "0.55"
        }, g);
      }
    }

    // Small decorative finials at arc ends
    [-40, 40].forEach(deg => {
      const [fx, fy] = arcPt(deg, 86);
      sv("circle", { cx: fx.toFixed(1), cy: fy.toFixed(1), r: "4.5", fill: "url(#bal-hook-brass)", stroke: "#2a1a0a", "stroke-width": "1.4" }, g);
    });

    // Recessed Jade / Verdigris Jewel Socket at 0° zenith (480, 184)
    const jg = sv("g", { id: "bal-jewel-socket" }, g);

    // Solved glowing aura behind bezel (hidden until solved)
    jewelHalo = sv("circle", {
      cx: JEWEL_X, cy: JEWEL_Y, r: "34",
      fill: "url(#bal-jewel-halo)",
      opacity: "0"
    }, jg);

    // Decorative golden sunburst rays behind jewel (visible when solved)
    jewelRays = sv("g", { opacity: "0", filter: "url(#f-gold-glow)" }, jg);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      sv("line", {
        x1: (JEWEL_X + Math.cos(a) * 16).toFixed(1),
        y1: (JEWEL_Y + Math.sin(a) * 16).toFixed(1),
        x2: (JEWEL_X + Math.cos(a) * 28).toFixed(1),
        y2: (JEWEL_Y + Math.sin(a) * 28).toFixed(1),
        stroke: "#ffe89e",
        "stroke-width": i % 2 === 0 ? "2" : "1.3",
        "stroke-linecap": "round"
      }, jewelRays);
    }

    // Cast bronze scalloped bezel ring
    sv("circle", { cx: JEWEL_X, cy: JEWEL_Y, r: "16.5", fill: "url(#pat-bronze)", stroke: "#2a1a0a", "stroke-width": "1.8" }, jg);
    sv("circle", { cx: JEWEL_X, cy: JEWEL_Y, r: "16.5", fill: "url(#bal-ped-shade)", opacity: "0.55" }, jg);
    sv("circle", { cx: JEWEL_X, cy: JEWEL_Y, r: "13", fill: "#1a1107", stroke: "#d9a34c", "stroke-width": "0.9", opacity: "0.9" }, jg);

    // Cabochon jade gemstone
    jewelCore = sv("circle", {
      cx: JEWEL_X, cy: JEWEL_Y, r: "10.6",
      fill: "url(#bal-jade-off)",
      stroke: "#1c2d27",
      "stroke-width": "1.1"
    }, jg);

    // Subtle specular crescent glint on cabochon (left window reflection)
    sv("path", {
      d: `M ${JEWEL_X - 6.5},${JEWEL_Y - 1.5} A 7.2,7.2 0 0,1 ${JEWEL_X - 0.5},${JEWEL_Y - 7}`,
      fill: "none", stroke: "#ffffff", "stroke-width": "2.1", "stroke-linecap": "round", opacity: "0.62"
    }, jg);

    // 4 tiny bronze setting prongs clasping the jewel
    [45, 135, 225, 315].forEach(deg => {
      const a = (deg * Math.PI) / 180;
      sv("circle", {
        cx: (JEWEL_X + Math.cos(a) * 12).toFixed(1),
        cy: (JEWEL_Y + Math.sin(a) * 12).toFixed(1),
        r: "2.1",
        fill: "#e7b963",
        stroke: "#2a1a0a",
        "stroke-width": "0.9"
      }, jg);
    });
  }

  /* Build Fluted Doric Hammered-Bronze Fulcrum Pedestal resting on y = 504 */
  function buildDoricPedestal(parent) {
    const g = sv("g", { id: "bal-pedestal" }, parent);

    // Directional shadow cast toward lower-right onto the painted limestone altar top
    sv("ellipse", { cx: 498, cy: 508, rx: 112, ry: 15, fill: "url(#bal-altar-shadow)" }, g);
    sv("ellipse", { cx: 482, cy: 505, rx: 74, ry: 8.5, fill: "rgba(26,14,4,0.52)" }, g);

    // Pedestal group with subtle cast shadow
    const col = sv("g", { filter: "url(#f-cast-shadow)" }, g);

    // 1. Stepped Base Plinth resting cleanly on y = 504
    const plinth = "M 408,504 L 552,504 L 548,490 L 412,490 Z";
    sv("path", { d: plinth, fill: "url(#pat-bronze)" }, col);
    sv("path", { d: plinth, fill: "url(#bal-ped-shade)" }, col);
    sv("line", { x1: 413, y1: 491.2, x2: 547, y2: 491.2, stroke: "#f8dc98", "stroke-width": "1.3", opacity: "0.6" }, col);
    sv("path", { d: plinth, fill: "none", stroke: "#2a1a0a", "stroke-width": "1.9", "stroke-linejoin": "round" }, col);

    // 2. Ogee / Torus Base Molding (y = 468..490)
    const torus = "M 420,490 C 420,478 432,475 438,468 L 522,468 C 528,475 540,478 540,490 Z";
    sv("path", { d: torus, fill: "url(#pat-bronze)" }, col);
    sv("path", { d: torus, fill: "url(#bal-ped-shade)" }, col);
    sv("path", { d: "M 426,482 Q 480,485 534,482", fill: "none", stroke: "#2a1a0a", "stroke-width": "1.3", opacity: "0.7" }, col);
    sv("path", { d: torus, fill: "none", stroke: "#2a1a0a", "stroke-width": "1.8", "stroke-linejoin": "round" }, col);

    // Base collar ring (y = 458..468)
    sv("rect", { x: 444, y: 458, width: 72, height: 10, rx: 3, fill: "url(#pat-bronze)", stroke: "#2a1a0a", "stroke-width": "1.7" }, col);
    sv("rect", { x: 444, y: 458, width: 72, height: 10, rx: 3, fill: "url(#bal-ped-shade)" }, col);

    // 3. Tapered Fluted Doric Shaft (y = 318..458)
    const shaft = "M 451,458 L 458,318 L 502,318 L 509,458 Z";
    sv("path", { d: shaft, fill: "url(#pat-bronze)" }, col);
    sv("path", { d: shaft, fill: "url(#bal-ped-shade)" }, col);

    // 5 carved vertical Doric flutes catching left sunlight & right shadow
    const fluteOffsets = [-18, -9, 0, 9, 18];
    fluteOffsets.forEach((off, idx) => {
      const topX = 480 + off * 0.82;
      const botX = 480 + off * 1.12;
      // Dark carved flute trough
      sv("path", {
        d: `M ${(topX - 2.6).toFixed(1)},326 L ${(botX - 3.2).toFixed(1)},452 Q ${botX.toFixed(1)},455 ${(botX + 3.2).toFixed(1)},452 L ${(topX + 2.6).toFixed(1)},326 Q ${topX.toFixed(1)},322 ${(topX - 2.6).toFixed(1)},326 Z`,
        fill: idx < 2 ? "rgba(42,24,8,0.34)" : "rgba(20,11,4,0.48)"
      }, col);
      // Left-lit golden arris ridge next to flute
      sv("line", {
        x1: (topX - 2.8).toFixed(1), y1: 326,
        x2: (botX - 3.4).toFixed(1), y2: 451,
        stroke: idx < 3 ? "#f6d78f" : "#9c6d2f",
        "stroke-width": idx < 2 ? "1.35" : "0.9",
        opacity: idx < 2 ? "0.68" : "0.4"
      }, col);
    });

    // Subtle verdigris patina whisper in right shadow crease
    sv("path", {
      d: "M 498,332 L 504,450 L 508,450 L 501,332 Z",
      fill: "#53877b", opacity: "0.18"
    }, col);
    sv("path", { d: shaft, fill: "none", stroke: "#2a1a0a", "stroke-width": "1.85", "stroke-linejoin": "round" }, col);

    // 4. Doric Echinus & Abacus Capital (y = 296..320)
    const echinus = "M 455,320 C 452,310 442,306 438,300 L 522,300 C 518,306 508,310 505,320 Z";
    sv("path", { d: echinus, fill: "url(#pat-bronze)" }, col);
    sv("path", { d: echinus, fill: "url(#bal-ped-shade)" }, col);
    sv("path", { d: echinus, fill: "none", stroke: "#2a1a0a", "stroke-width": "1.8" }, col);

    sv("rect", { x: 435, y: 292, width: 90, height: 9, rx: 2, fill: "url(#pat-bronze)", stroke: "#2a1a0a", "stroke-width": "1.8" }, col);
    sv("rect", { x: 435, y: 292, width: 90, height: 9, rx: 2, fill: "url(#bal-ped-shade)" }, col);
    sv("line", { x1: 437, y1: 293.5, x2: 523, y2: 293.5, stroke: "#fce4a8", "stroke-width": "1.1", opacity: "0.6" }, col);

    // 5. Bifurcated Bronze Fulcrum Saddle / Yoke cradling Pivot (480, 272)
    const yoke = "M 454,292 C 454,274 462,258 480,258 C 498,258 506,274 506,292 Z";
    sv("path", { d: yoke, fill: "url(#pat-bronze)" }, col);
    sv("path", { d: yoke, fill: "url(#bal-ped-shade)" }, col);
    sv("path", { d: yoke, fill: "none", stroke: "#2a1a0a", "stroke-width": "1.9" }, col);

    // Decorative left-lit scroll volutes flanking the yoke
    [-1, 1].forEach(dir => {
      const vx = 480 + dir * 27;
      sv("circle", { cx: vx, cy: 286, r: 6.2, fill: "url(#bal-hook-brass)", stroke: "#2a1a0a", "stroke-width": "1.5" }, col);
      sv("circle", { cx: vx, cy: 286, r: 2.3, fill: "#2a1a0a" }, col);
    });
  }

  /* Build Graduated Bronze Balance Beam, Acanthus Tips, Numerals & Forged S-Hooks */
  function buildBeam(parent) {
    beamGroup = sv("g", {
      id: "bal-beam-group",
      transform: `translate(${PIVOT_X}, ${PIVOT_Y}) rotate(0)`
    }, parent);

    // 1. Forged Brass Zenith Pointer Needle rising straight up from pivot (0, 0) to (0, -77)
    const needleG = sv("g", { id: "bal-needle" }, beamGroup);
    const needlePath = "M -5.5,-10 L -2.6,-52 L -6,-58 L 0,-77 L 6,-58 L 2.6,-52 L 5.5,-10 Z";
    sv("path", { d: needlePath, fill: "url(#bal-hook-brass)", stroke: "#2f1e0e", "stroke-width": "1.6", "stroke-linejoin": "round" }, needleG);
    // Sunlit left ridge on needle
    sv("path", { d: "M -2.2,-14 L -1.3,-52 L 0,-74", fill: "none", stroke: "#fff3c8", "stroke-width": "1.1", opacity: "0.75" }, needleG);
    // Pierced diamond eye in needle finial
    sv("polygon", { points: "0,-63 2.2,-58 0,-53 -2.2,-58", fill: "#2f1e0e" }, needleG);

    // 2. Main Sculpted Hammered-Bronze Beam Body (x = -322..+322; units -4..+4 at ±296)
    const beamBodyG = sv("g", { filter: "url(#f-cast-shadow)" }, beamGroup);
    const beamPath = [
      "M -322,-2",
      // Sleek left classical scroll finial (clear of -4 medallion at -296, ending at -322)
      "C -325,-9 -319,-15 -313,-11",
      "C -311,-10 -311,-8 -308,-9",
      // Tapered upper edge to central hub crest
      "L -40,-12 C -21,-13 -15,-19 0,-19 C 15,-19 21,-13 40,-12",
      "L 308,-9",
      // Sleek right classical scroll finial (generous breathing room from right oil lamp)
      "C 311,-8 311,-10 313,-11",
      "C 319,-15 325,-9 322,-2",
      "C 324,4 320,10 313,10",
      "C 310,10 308,8 304,9",
      // Tapered lower edge to central belly
      "L 38,11 C 20,12 14,17 0,17 C -14,17 -20,12 -38,11",
      "L -304,9",
      "C -308,8 -310,10 -313,10",
      "C -320,10 -324,4 -322,-2 Z"
    ].join(" ");

    sv("path", { d: beamPath, fill: "url(#pat-bronze)" }, beamBodyG);
    sv("path", { d: beamPath, fill: "url(#bal-beam-shade)" }, beamBodyG);
    sv("path", { d: beamPath, fill: "url(#bal-beam-lr)" }, beamBodyG);

    // Recessed horizontal engraved flute groove along both arms
    sv("line", { x1: -304, y1: 0, x2: -22, y2: 0, stroke: "#2f1e0e", "stroke-width": "1.5", opacity: "0.68" }, beamBodyG);
    sv("line", { x1: -304, y1: 1.5, x2: -22, y2: 1.5, stroke: "#f3cd7e", "stroke-width": "0.8", opacity: "0.45" }, beamBodyG);
    sv("line", { x1: 22, y1: 0, x2: 304, y2: 0, stroke: "#2f1e0e", "stroke-width": "1.5", opacity: "0.68" }, beamBodyG);
    sv("line", { x1: 22, y1: 1.5, x2: 304, y2: 1.5, stroke: "#f3cd7e", "stroke-width": "0.8", opacity: "0.45" }, beamBodyG);

    // Sunlit top bevel rim across beam
    sv("path", {
      d: "M -306,-8 L -40,-11 C -21,-12 -15,-17.5 0,-17.5 C 15,-17.5 21,-12 40,-11 L 306,-8",
      fill: "none", stroke: "#ffedc0", "stroke-width": "1.35", opacity: "0.62"
    }, beamBodyG);

    // Subtle finial beads at beam ends (±322)
    [-1, 1].forEach(dir => {
      sv("circle", { cx: dir * 316, cy: -8, r: 2.3, fill: "url(#bal-hook-brass)", stroke: "#2f1e0e", "stroke-width": "1.0" }, beamBodyG);
      sv("circle", { cx: dir * 322, cy: 0, r: 3.1, fill: "url(#bal-hook-brass)", stroke: "#2f1e0e", "stroke-width": "1.1" }, beamBodyG);
    });

    // Crisp warm dark-sepia hand-inked contour of beam
    sv("path", { d: beamPath, fill: "none", stroke: "#2f1e0e", "stroke-width": "1.85", "stroke-linejoin": "round" }, beamBodyG);

    // 3. True Physical Graduated Ruler Scale along the bronze beam (-4..+4 + half-unit ticks)
    for (let half = -7; half <= 7; half += 2) {
      const hx = (half * 0.5) * UNIT_PX;
      sv("line", {
        x1: hx.toFixed(1), y1: -8.5,
        x2: hx.toFixed(1), y2: -3.2,
        stroke: "#2f1e0e", "stroke-width": "1.1", opacity: "0.55"
      }, beamBodyG);
      sv("line", {
        x1: (hx - 0.9).toFixed(1), y1: -8.2,
        x2: (hx - 0.9).toFixed(1), y2: -3.5,
        stroke: "#f6d892", "stroke-width": "0.65", opacity: "0.35"
      }, beamBodyG);
    }

    ALL_MARKS.forEach(u => {
      const ux = u * UNIT_PX;
      const active = HOOKS.includes(u);
      // Incised vertical graduation notch at every integer distance
      sv("line", {
        x1: ux, y1: -9.5,
        x2: ux, y2: active ? 9.5 : 8.5,
        stroke: "#2f1e0e",
        "stroke-width": active ? "2.1" : "1.6",
        opacity: active ? "0.86" : "0.72"
      }, beamBodyG);
      sv("line", {
        x1: ux - 1.2, y1: -9,
        x2: ux - 1.2, y2: active ? 8.5 : 7.8,
        stroke: "#f6d892",
        "stroke-width": "0.85",
        opacity: active ? "0.58" : "0.45"
      }, beamBodyG);

      // Subtle engraved brass rivet/dot at unused integer marks (-3, +1, +4) to make lever spacing obvious
      if (!active) {
        sv("circle", {
          cx: ux, cy: 0, r: 2.8,
          fill: "url(#bal-hook-brass)",
          stroke: "#2f1e0e",
          "stroke-width": "1.05"
        }, beamBodyG);
        sv("circle", {
          cx: ux - 0.8, cy: -0.8, r: 0.9,
          fill: "#fff0c4", opacity: "0.75"
        }, beamBodyG);
      }
    });

    // 4. Circular Hammered-Bronze Distance Medallions (r=14) integrated directly onto the beam collar
    HOOKS.forEach(h => {
      const ux = h * UNIT_PX;
      const dist = Math.abs(h);
      const medY = -14;

      const med = sv("g", {}, beamBodyG);
      // Cast hammered-bronze circular medallion fused into upper beam spine
      sv("circle", { cx: ux, cy: medY, r: 14, fill: "url(#pat-bronze)" }, med);
      sv("circle", { cx: ux, cy: medY, r: 14, fill: "url(#bal-ped-shade)", opacity: "0.48" }, med);
      sv("circle", { cx: ux, cy: medY, r: 14, fill: "none", stroke: "#2f1e0e", "stroke-width": "1.65" }, med);

      // Recessed circular hammered-bronze inner dish with warm sepia ring
      sv("circle", { cx: ux, cy: medY, r: 10.6, fill: "url(#pat-bronze)" }, med);
      sv("circle", { cx: ux, cy: medY, r: 10.6, fill: "url(#bal-med-shade)" }, med);
      sv("circle", { cx: ux, cy: medY, r: 10.6, fill: "none", stroke: "#2f1e0e", "stroke-width": "1.1", opacity: "0.82" }, med);
      sv("circle", { cx: ux, cy: medY, r: 11.7, fill: "none", stroke: "#f4cf80", "stroke-width": "0.75", opacity: "0.62" }, med);

      // Top-left sunlit rim glint matching left window
      sv("path", {
        d: `M ${(ux - 9.8).toFixed(1)},${(medY - 1.5).toFixed(1)} A 10,10 0 0,1 ${(ux - 1).toFixed(1)},${(medY - 10).toFixed(1)}`,
        fill: "none", stroke: "#fff0c4", "stroke-width": "1.1", "stroke-linecap": "round", opacity: "0.65"
      }, med);

      // Bold chiseled Marcellus numeral cleanly centered in bronze medallion
      const nSh = sv("text", {
        x: ux + 0.6, y: medY + 6.1,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "15.5",
        "font-weight": "700",
        fill: "#261507",
        opacity: "0.85"
      }, med);
      nSh.textContent = String(dist);

      const nTxt = sv("text", {
        x: ux, y: medY + 5.3,
        "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "15.5",
        "font-weight": "700",
        fill: "#fce6a8",
        stroke: "#2f1e0e",
        "stroke-width": "0.55",
        "paint-order": "stroke"
      }, med);
      nTxt.textContent = String(dist);

      // Forged bronze eyelet lug beneath beam at (ux, HOOK_LUG_Y)
      sv("circle", {
        cx: ux, cy: HOOK_LUG_Y, r: 5.5,
        fill: "url(#bal-hook-brass)", stroke: "#2f1e0e", "stroke-width": "1.5"
      }, beamBodyG);
      sv("circle", { cx: ux, cy: HOOK_LUG_Y, r: 2.1, fill: "#2f1e0e" }, beamBodyG);
    });

    // 5. Central Pivot Rosette Boss (0, 0)
    const boss = sv("g", {}, beamBodyG);
    sv("circle", { cx: 0, cy: 0, r: 19, fill: "url(#pat-bronze)", stroke: "#2f1e0e", "stroke-width": "1.9" }, boss);
    sv("circle", { cx: 0, cy: 0, r: 19, fill: "url(#bal-ped-shade)", opacity: "0.52" }, boss);
    sv("circle", { cx: 0, cy: 0, r: 13.5, fill: "none", stroke: "#e5b45c", "stroke-width": "1.1", "stroke-dasharray": "2.4 2.4", opacity: "0.8" }, boss);
    sv("circle", { cx: 0, cy: 0, r: 8.5, fill: "url(#bal-hook-brass)", stroke: "#2f1e0e", "stroke-width": "1.5" }, boss);
    sv("circle", { cx: -2.2, cy: -2.2, r: 2.5, fill: "#fff2c9", opacity: "0.75" }, boss);

    // 6. Five Counter-Rotating Forged Curved Brass S-Hooks
    HOOKS.forEach(h => {
      const ux = h * UNIT_PX;
      const assembly = sv("g", {
        class: "bal-hook-assembly",
        "data-hook": h,
        transform: `translate(${ux}, ${HOOK_LUG_Y}) rotate(0)`
      }, beamGroup);

      // Warm sunlit brass target ring glow (appears on selection / drag near hook)
      const glow = sv("circle", {
        cx: 0, cy: 26, r: 25,
        fill: "url(#bal-hook-glow)",
        stroke: "#f6cf78",
        "stroke-width": "1.8",
        "stroke-opacity": "0",
        opacity: "0"
      }, assembly);

      // Forged brass S-hook geometry (top loop at 0,0 -> crook at 0,29)
      const sHookD = "M 0,1 L 0,10 C 0,16 -8.5,18 -8.5,24.5 C -8.5,31.5 1.5,34 6.5,29 C 9.5,26 8,20.5 4.8,20";
      sv("path", { d: sHookD, fill: "none", stroke: "#2f1e0e", "stroke-width": "5.8", "stroke-linecap": "round" }, assembly);
      sv("path", { d: sHookD, fill: "none", stroke: "url(#bal-hook-brass)", "stroke-width": "3.5", "stroke-linecap": "round" }, assembly);
      sv("path", {
        d: "M -0.8,2 L -0.8,10 C -0.8,16 -9,18 -9,24.5",
        fill: "none", stroke: "#fff1c6", "stroke-width": "1.1", "stroke-linecap": "round", opacity: "0.78"
      }, assembly);
      // Small brass swivel collar at top of S-hook
      sv("ellipse", { cx: 0, cy: 6.5, rx: 3.4, ry: 2.1, fill: "url(#bal-hook-brass)", stroke: "#2f1e0e", "stroke-width": "1.1" }, assembly);

      // Slot where any hung sculpted weight attaches seamlessly at (0, HOOK_CROOK_Y)
      const weightSlot = sv("g", { class: "bal-hook-weight-slot" }, assembly);

      // Large accessible hit target (>= 44px even on 360px mobile!)
      const hitArea = sv("circle", {
        cx: 0, cy: 36, r: 38,
        fill: "transparent",
        cursor: "pointer",
        tabindex: "0",
        role: "button"
      }, assembly);

      hitArea.addEventListener("pointerdown", e => onHookPointerDown(e, h));
      hitArea.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleHookTap(h);
        }
      });

      hookEls[h] = { assembly, glow, weightSlot, hitArea };
    });
  }

  /* Assemble Entire Sanctuary Scene inside #bal-svg */
  function buildScene() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);
    buildDefs(defs);

    // 1. Hand-painted Greek limestone sanctuary background
    sv("image", {
      href: "./assets/puzzles-teste/camara-balanca.jpg",
      x: 0, y: 0, width: 960, height: 720,
      preserveAspectRatio: "xMidYMid slice"
    }, svg);

    // Subtle tap-return zone over the front stone altar panel (active when a hanging weight is selected)
    const altarReturnZone = sv("rect", {
      x: 230, y: 518, width: 500, height: 158,
      fill: "transparent"
    }, svg);
    altarReturnZone.addEventListener("click", () => {
      if (selectedWeight != null && findHookOfWeight(selectedWeight) != null) {
        returnWeightToAltar(selectedWeight);
      }
    });

    // 2. Carved stone niches/sockets along altar front ledge (y = 626)
    const socketsLayer = sv("g", { id: "bal-sockets-layer" }, svg);
    buildAltarSockets(socketsLayer);

    // 3. Ornate zenith degree arc + jade jewel socket behind pivot
    buildZenithArc(svg);

    // 4. Sculpted fluted Doric bronze pedestal on limestone altar top (y = 504)
    buildDoricPedestal(svg);

    // 5. Rotating bronze beam + pointer needle + 5 forged S-hooks
    buildBeam(svg);

    // 6. Unhung bronze amphora weights sitting physically on the stone altar
    altarWeightsLayer = sv("g", { id: "bal-altar-weights" }, svg);

    // 7. Topmost floating layer for currently dragged weight
    dragLayer = sv("g", { id: "bal-drag-layer", "pointer-events": "none" }, svg);
  }

  /* ==================== RENDERING WEIGHTS & VISUAL STATE ==================== */
  function renderWeightsAndSlots() {
    // 1. Render unhung weights sitting on the stone altar + toggle empty-socket chiseled marks
    altarWeightsLayer.replaceChildren();
    WEIGHTS.forEach((w, i) => {
      const placed = isWeightPlaced(w);
      const draggingThis = drag && drag.active && drag.weight === w;
      const isResting = !placed && !draggingThis;

      // ONLY show the faint chiseled stone numeral when that socket is EMPTY (zero ghost duplicates!)
      if (socketEls[w] && socketEls[w].markGroup) {
        socketEls[w].markGroup.setAttribute("opacity", isResting ? "0" : "1");
      }

      if (!isResting) return;

      const cx = ALTAR_XS[i];
      const by = weightBottomY(w);
      const isSel = selectedWeight === w;
      const liftY = isSel ? -7 : 0;

      const wrap = sv("g", {
        class: "bal-altar-weight",
        "data-weight": w,
        cursor: "grab",
        tabindex: "0",
        role: "button",
        "aria-label": `Peso de ${w} kg sobre o altar${isSel ? " (selecionado)" : ""}`
      }, altarWeightsLayer);

      // Soft blurred watercolor-style ambient contact shadow on limestone altar (toward lower-right)
      sv("ellipse", {
        cx: cx + (isSel ? 9 : 6),
        cy: ALTAR_Y + (isSel ? 4 : 2),
        rx: (26 * WEIGHT_SCALE[w]) + (isSel ? 3 : 0),
        ry: isSel ? 7.5 : 8.5,
        fill: "url(#bal-w-altar-sh)",
        filter: "url(#bal-soft-shadow)",
        opacity: isSel ? "0.72" : "0.95"
      }, wrap);
      // Tight warm ambient contact occlusion directly under the flat bronze foot
      if (!isSel) {
        sv("ellipse", {
          cx: cx + 1,
          cy: ALTAR_Y + 0.8,
          rx: 20 * WEIGHT_SCALE[w],
          ry: 3.4,
          fill: "#261608",
          filter: "url(#bal-soft-shadow)",
          opacity: "0.48"
        }, wrap);
      }

      // Weight artwork placed so flat foot rests cleanly on y = 626
      const art = buildWeightGraphic(w, { selected: isSel });
      art.setAttribute("transform", `translate(${cx}, ${(ALTAR_Y - by + liftY).toFixed(1)})`);
      if (isSel) art.setAttribute("filter", "url(#f-cast-shadow-deep)");
      wrap.appendChild(art);

      // Generous invisible touch target (>= 44px on mobile)
      sv("rect", {
        x: cx - 36, y: ALTAR_Y - by - 14,
        width: 72, height: by + 26,
        fill: "transparent"
      }, wrap);

      wrap.addEventListener("pointerdown", e => onAltarWeightPointerDown(e, w));
      wrap.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleAltarWeightTap(w);
        }
      });
    });

    // 2. Render weights currently hung on the 5 S-hooks
    HOOKS.forEach(h => {
      const slot = hookEls[h].weightSlot;
      slot.replaceChildren();
      const w = placement[h];
      const draggingThis = drag && drag.active && drag.weight === w;
      const sideLabel = h < 0 ? `esquerdo, distância ${Math.abs(h)}` : `direito, distância ${h}`;

      if (w != null && !draggingThis) {
        const isSel = selectedWeight === w;
        const art = buildWeightGraphic(w, { selected: isSel });
        art.setAttribute("transform", `translate(0, ${HOOK_CROOK_Y})`);
        art.setAttribute("filter", isSel ? "url(#f-cast-shadow-deep)" : "url(#f-cast-shadow)");
        slot.appendChild(art);
        hookEls[h].hitArea.setAttribute("aria-label", `Gancho ${sideLabel} — peso de ${w} kg${isSel ? " (selecionado)" : ""}`);
      } else {
        hookEls[h].hitArea.setAttribute("aria-label", `Gancho ${sideLabel} — vazio`);
      }
    });

    // 3. Render floating dragged weight if actively dragging
    renderDraggedWeight();
    updateTargetGlows();
  }

  function renderDraggedWeight() {
    dragLayer.replaceChildren();
    if (!drag || !drag.active) return;
    const w = drag.weight;
    const by = weightBottomY(w);
    const holder = sv("g", {
      transform: `translate(${drag.svgX.toFixed(1)}, ${(drag.svgY - by * 0.48).toFixed(1)}) scale(1.06) rotate(${drag.tilt.toFixed(1)})`,
      filter: "url(#f-cast-shadow-deep)"
    }, dragLayer);
    holder.appendChild(buildWeightGraphic(w, { selected: true }));
  }

  function updateTargetGlows() {
    const dragging = !!(drag && drag.active);
    const hasSel = selectedWeight != null;

    HOOKS.forEach(h => {
      const g = hookEls[h].glow;
      if (dragging && drag.snapHook === h) {
        g.setAttribute("opacity", "1");
        g.setAttribute("stroke-opacity", "0.95");
        g.setAttribute("r", "28");
      } else if (dragging || hasSel) {
        const isOrigin = (hasSel && placement[h] === selectedWeight);
        g.setAttribute("opacity", isOrigin ? "0.18" : "0.55");
        g.setAttribute("stroke-opacity", isOrigin ? "0.2" : "0.52");
        g.setAttribute("r", "24");
      } else {
        g.setAttribute("opacity", "0");
        g.setAttribute("stroke-opacity", "0");
      }
    });

    // Highlight altar socket when returning a hanging weight
    const highlightAltar = (dragging && drag.overAltar) || (hasSel && findHookOfWeight(selectedWeight) != null);
    WEIGHTS.forEach(w => {
      const isThisTarget = (dragging && drag.overAltar && drag.weight === w) || (hasSel && selectedWeight === w && findHookOfWeight(w) != null);
      socketEls[w].glow.setAttribute("opacity", isThisTarget ? "0.88" : (highlightAltar && !isWeightPlaced(w) ? "0.22" : "0"));
    });
  }

  /* ==================== GAME LOGIC & STATE EVALUATION ==================== */
  function evaluateBalance(justDroppedHook = null, droppedWeight = null) {
    const count = placedCount();
    const { left, right, net } = computeTorques();
    targetAngle = computeTargetAngle(net);

    // Physical impulse on beam & hook when a weight drops onto a hook
    if (justDroppedHook != null && !prefersReducedMotion()) {
      const massFactor = droppedWeight != null ? droppedWeight : 4;
      angularVel += Math.sign(justDroppedHook) * (0.42 + massFactor * 0.085);
      hookSwingVel[justDroppedHook] += (justDroppedHook > 0 ? -1 : 1) * (2.2 + massFactor * 0.18);
    }

    if (prefersReducedMotion()) {
      curAngle = targetAngle;
      angularVel = 0;
      HOOKS.forEach(h => { hookSwing[h] = 0; hookSwingVel[h] = 0; });
      applyBeamTransforms();
    }

    // Update zenith jade jewel state
    const isBalancedSolved = count === 5 && net === 0;
    const isPartialZero = count > 0 && count < 5 && net === 0;

    if (isBalancedSolved) {
      jewelCore.setAttribute("fill", "url(#bal-jade-on)");
      jewelCore.setAttribute("filter", "url(#f-gold-glow)");
      jewelHalo.setAttribute("opacity", "0.95");
      jewelRays.setAttribute("opacity", "0.92");
    } else if (isPartialZero) {
      jewelCore.setAttribute("fill", "url(#bal-jade-warm)");
      jewelCore.removeAttribute("filter");
      jewelHalo.setAttribute("opacity", "0.28");
      jewelRays.setAttribute("opacity", "0");
    } else {
      jewelCore.setAttribute("fill", "url(#bal-jade-off)");
      jewelCore.removeAttribute("filter");
      jewelHalo.setAttribute("opacity", "0");
      jewelRays.setAttribute("opacity", "0");
    }

    // Update top-right stat pill & chiseled status strip
    const statEl = $("bal-stat");
    if (isBalancedSolved) {
      if (statEl) statEl.textContent = "Pesos: 5/5 · Equilíbrio exato!";
      setStatus("bal-status", "ok", `Equilíbrio exato! Torque esquerdo (${left}) = Torque direito (${right}). A joia de jade acendeu no zênite!`);
      if (!solvedNow) {
        solvedNow = true;
        triggerSolveCelebration();
        if (!everSolved) {
          everSolved = true;
          markSolved("balanca");
        } else {
          foley.lockRelease();
        }
        const leftEq = HOOKS.filter(h => h < 0).map(h => `(${placement[h]} × ${Math.abs(h)})`).join(" + ");
        const rightEq = HOOKS.filter(h => h > 0).map(h => `(${placement[h]} × ${h})`).join(" + ");
        renderVictory(
          "bal-victory",
          "balanca",
          "A Balança de Arquimedes atingiu o equilíbrio!",
          `Torque à esquerda: ${leftEq} = ${left}.\nTorque à direita: ${rightEq} = ${right}.\nA joia de jade irradia no zênite do arco e um clique profundo destrava o segredo sob o altar.`,
          resetPuzzle
        );
      }
    } else {
      solvedNow = false;
      if (count === 0) {
        if (statEl) statEl.textContent = "Pesos: 0/5";
        if (selectedWeight != null) {
          setStatus("bal-status", "info", `Peso de ${selectedWeight} kg selecionado — toque em qualquer gancho do travessão para pendurá-lo.`);
        } else {
          setStatus("bal-status", "info", "Arraste um peso de bronze da base do altar para qualquer gancho, ou toque no peso e depois no gancho.");
        }
      } else if (isPartialZero) {
        if (statEl) statEl.textContent = `Pesos: ${count}/5 · Nivelado`;
        setStatus("bal-status", "info", `O travessão nivelou parcialmente (${left} = ${right}), mas ainda faltam ${5 - count} peso${5 - count > 1 ? "s" : ""} no altar. Todos os 5 devem ser pendurados.`);
      } else {
        const tiltDir = net < 0 ? "pende à esquerda" : "pende à direita";
        if (statEl) statEl.textContent = `Pesos: ${count}/5 · ${net < 0 ? "Esquerda pesa" : "Direita pesa"}`;
        if (count === 5) {
          setStatus("bal-status", "warn", `Todos os 5 pesos estão pendurados, mas a balança ${tiltDir}. Troque os pesos entre os ganchos para zerar o torque.`);
        } else {
          setStatus("bal-status", "info", `${count} de 5 pesos pendurados — a balança ${tiltDir}. Continue distribuindo ou troque pesos entre os ganchos.`);
        }
      }
    }

    if (prefersReducedMotion()) drawAtmosphereFrame(0);
  }

  function triggerSolveCelebration() {
    solvePulse = 1.0;
    sparkParticles = Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2 + (i % 2) * 0.18;
      return {
        x: JEWEL_X,
        y: JEWEL_Y,
        vx: Math.cos(a) * (1.2 + (i % 3) * 0.55),
        vy: Math.sin(a) * (1.1 + (i % 3) * 0.45) - 0.35,
        life: 1.0,
        r: 2.2 + (i % 3) * 0.9
      };
    });
  }

  /* ==================== MUTATION ACTIONS ==================== */
  function placeWeightOnHook(weight, targetHook, originHook = null) {
    const displaced = placement[targetHook];
    // Clear weight from any previous hook
    for (const h of HOOKS) {
      if (placement[h] === weight) placement[h] = null;
    }
    placement[targetHook] = weight;

    // If dragging/swapping between two hooks and targetHook was occupied, swap!
    if (displaced != null && displaced !== weight && originHook != null && originHook !== targetHook) {
      placement[originHook] = displaced;
      hookSwingVel[originHook] += (originHook > 0 ? 1 : -1) * 1.8;
    }

    selectedWeight = null;
    foley.bronzeClink(1.15 - weight * 0.04);
    renderWeightsAndSlots();
    evaluateBalance(targetHook, weight);
  }

  function returnWeightToAltar(weight) {
    const h = findHookOfWeight(weight);
    if (h != null) {
      placement[h] = null;
      if (!prefersReducedMotion()) {
        angularVel -= Math.sign(h) * (0.28 + weight * 0.05);
        hookSwingVel[h] += (h > 0 ? 1 : -1) * 2.4;
      }
    }
    selectedWeight = null;
    foley.stoneThud();
    renderWeightsAndSlots();
    evaluateBalance();
  }

  /* ==================== TAP INTERACTION HANDLERS ==================== */
  function handleAltarWeightTap(w) {
    if (selectedWeight === w) {
      selectedWeight = null;
      foley.stoneThud();
      renderWeightsAndSlots();
      evaluateBalance();
      return;
    }
    selectedWeight = w;
    foley.bronzeClink(1.15 - w * 0.04);
    renderWeightsAndSlots();
    setStatus("bal-status", "info", `Peso de ${w} kg selecionado — toque em qualquer gancho do travessão para pendurá-lo.`);
  }

  function handleHookTap(h) {
    const current = placement[h];
    if (selectedWeight != null) {
      const originHook = findHookOfWeight(selectedWeight);
      if (originHook === h) {
        // Second tap on the same selected hanging weight returns it to the altar
        returnWeightToAltar(selectedWeight);
      } else {
        placeWeightOnHook(selectedWeight, h, originHook);
      }
      return;
    }

    // Nothing selected yet
    if (current != null) {
      selectedWeight = current;
      foley.bronzeClink(1.15 - current * 0.04);
      if (!prefersReducedMotion()) hookSwingVel[h] += (h > 0 ? -1.4 : 1.4);
      renderWeightsAndSlots();
      setStatus("bal-status", "info", `Peso de ${current} kg selecionado — toque em outro gancho para mover/trocar, ou toque novamente nele (ou no altar) para devolver.`);
    } else {
      // Gentle tactile jiggle on empty hook
      foley.bronzeClink(1.22);
      if (!prefersReducedMotion()) hookSwingVel[h] += 2.2;
      setStatus("bal-status", "info", "Selecione primeiro um peso de bronze sobre o altar (ou arraste-o diretamente até este gancho).");
    }
  }

  /* ==================== DIRECT POINTER DRAG-AND-DROP ==================== */
  function startPointerTracking(e, weight, fromHook) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    const pt = clientToSvg(e.clientX, e.clientY);

    drag = {
      pointerId: e.pointerId,
      weight,
      fromHook,
      startClientX: e.clientX,
      startClientY: e.clientY,
      active: false,
      svgX: pt.x,
      svgY: pt.y,
      prevSvgX: pt.x,
      velX: 0,
      tilt: 0,
      snapHook: null,
      overAltar: false
    };

    try { svg.setPointerCapture(e.pointerId); } catch {}
  }

  function onAltarWeightPointerDown(e, w) {
    startPointerTracking(e, w, null);
  }

  function onHookPointerDown(e, h) {
    const w = placement[h];
    if (w != null && selectedWeight == null) {
      startPointerTracking(e, w, h);
    } else {
      // If hook is empty or user already has a weight selected, handle cleanly as tap
      if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      handleHookTap(h);
    }
  }

  function findSnapTarget(svgX, svgY) {
    // Check proximity to the 5 hooks first
    let bestHook = null;
    let bestDist = 96; // generous magnetic drop zone
    for (const h of HOOKS) {
      const pos = hookWorldPos(h);
      const d = Math.hypot(svgX - pos.x, svgY - pos.y);
      if (d < bestDist) {
        bestDist = d;
        bestHook = h;
      }
    }
    if (bestHook != null) return { snapHook: bestHook, overAltar: false };

    // Check if hovering over the limestone altar return zone
    const overAltar = svgY > 490;
    return { snapHook: null, overAltar };
  }

  svg.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const distScreen = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);

    if (!drag.active && distScreen > 7) {
      drag.active = true;
      selectedWeight = null;
      // Temporarily lift off hook so the beam physically responds right away
      if (drag.fromHook != null) {
        placement[drag.fromHook] = null;
        if (!prefersReducedMotion()) {
          angularVel -= Math.sign(drag.fromHook) * (0.22 + drag.weight * 0.04);
          hookSwingVel[drag.fromHook] += 2.0;
        }
        evaluateBalance();
      }
      foley.bronzeClink(1.18 - drag.weight * 0.035);
      renderWeightsAndSlots();
    }

    if (!drag.active) return;

    const pt = clientToSvg(e.clientX, e.clientY);
    drag.velX = clamp(pt.x - drag.svgX, -40, 40);
    drag.prevSvgX = drag.svgX;
    drag.svgX = clamp(pt.x, 30, 930);
    drag.svgY = clamp(pt.y, 40, 690);
    drag.tilt = clamp(drag.tilt * 0.7 + drag.velX * 0.65, -18, 18);

    const { snapHook, overAltar } = findSnapTarget(drag.svgX, drag.svgY);
    drag.snapHook = snapHook;
    drag.overAltar = overAltar;

    renderDraggedWeight();
    updateTargetGlows();
  });

  function finishPointerDrag(e, cancelled = false) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    try { svg.releasePointerCapture(e.pointerId); } catch {}

    if (!d.active) {
      // Short click/tap without dragging
      if (!cancelled) {
        if (d.fromHook != null) handleHookTap(d.fromHook);
        else handleAltarWeightTap(d.weight);
      }
      return;
    }

    // Active drag completed
    if (cancelled) {
      if (d.fromHook != null) placement[d.fromHook] = d.weight;
      renderWeightsAndSlots();
      evaluateBalance();
      return;
    }

    if (d.snapHook != null) {
      placeWeightOnHook(d.weight, d.snapHook, d.fromHook);
    } else if (d.overAltar || d.fromHook == null) {
      // Dropped onto altar or released from altar outside hooks -> rest on altar
      foley.stoneThud();
      renderWeightsAndSlots();
      evaluateBalance();
    } else {
      // Lifted from a hook and released in mid-air above altar -> return cleanly to altar
      foley.stoneThud();
      renderWeightsAndSlots();
      evaluateBalance();
    }
  }

  svg.addEventListener("pointerup", e => finishPointerDrag(e, false));
  svg.addEventListener("pointercancel", e => finishPointerDrag(e, true));

  /* ==================== SPRING-PENDULUM PHYSICS STEP ==================== */
  function applyBeamTransforms() {
    if (!beamGroup) return;
    beamGroup.setAttribute("transform", `translate(${PIVOT_X}, ${PIVOT_Y}) rotate(${curAngle.toFixed(3)})`);
    HOOKS.forEach(h => {
      const ux = h * UNIT_PX;
      const counter = -curAngle + hookSwing[h];
      hookEls[h].assembly.setAttribute("transform", `translate(${ux}, ${HOOK_LUG_Y}) rotate(${counter.toFixed(3)})`);
    });
  }

  function stepPhysics(dtMs) {
    const dtScale = clamp(dtMs / 16.667, 0.2, 2.2);

    // Real underdamped harmonic spring physics for the beam
    prevAngularVel = angularVel;
    angularVel += (targetAngle - curAngle) * 0.065 * dtScale;
    angularVel *= Math.pow(0.84, dtScale);
    curAngle += angularVel * dtScale;

    // Tiny settle snap when essentially stationary
    if (Math.abs(targetAngle - curAngle) < 0.01 && Math.abs(angularVel) < 0.01) {
      curAngle = targetAngle;
      angularVel = 0;
    }

    const beamAccel = (angularVel - prevAngularVel) / dtScale;

    // Secondary micro-pendulum inertia on each hanging hook/weight
    HOOKS.forEach(h => {
      const hasW = placement[h] != null;
      const stiffness = hasW ? 0.13 : 0.18;
      const damping = hasW ? 0.88 : 0.85;
      const coupling = -beamAccel * (0.45 + Math.abs(h) * 0.14);
      hookSwingVel[h] += (-hookSwing[h] * stiffness + coupling) * dtScale;
      hookSwingVel[h] *= Math.pow(damping, dtScale);
      hookSwing[h] = clamp(hookSwing[h] + hookSwingVel[h] * dtScale, -16, 16);
      if (Math.abs(hookSwing[h]) < 0.01 && Math.abs(hookSwingVel[h]) < 0.01) {
        hookSwing[h] = 0;
        hookSwingVel[h] = 0;
      }
    });

    // Decay drag tilt gently if pointer pauses mid-drag
    if (drag && drag.active && Math.abs(drag.tilt) > 0.15) {
      drag.tilt *= Math.pow(0.84, dtScale);
      renderDraggedWeight();
    }

    applyBeamTransforms();
  }

  /* ==================== CANVAS2D ATMOSPHERE OVERLAY ==================== */
  function drawAtmosphereFrame(dtSec) {
    if (!ctx) return;
    ctx.clearRect(0, 0, 960, 720);

    const t = elapsed;

    // 1. Diagonal golden sunlight beam streaming from left arched window (70,150) -> (600,560)
    ctx.save();
    ctx.globalCompositeOperation = "screen";

    const breathe = 0.92 + 0.08 * Math.sin(t * 0.45);
    // Primary broad sunbeam polygon from window arch across fulcrum & altar
    const gradMain = ctx.createLinearGradient(70, 150, 620, 580);
    gradMain.addColorStop(0, `rgba(255, 238, 184, ${(0.17 * breathe).toFixed(4)})`);
    gradMain.addColorStop(0.38, `rgba(255, 226, 154, ${(0.105 * breathe).toFixed(4)})`);
    gradMain.addColorStop(0.75, `rgba(255, 214, 132, ${(0.042 * breathe).toFixed(4)})`);
    gradMain.addColorStop(1, "rgba(255, 210, 120, 0)");

    ctx.fillStyle = gradMain;
    ctx.beginPath();
    ctx.moveTo(62, 122);
    ctx.lineTo(148, 148);
    ctx.lineTo(665, 515);
    ctx.lineTo(425, 655);
    ctx.lineTo(58, 435);
    ctx.closePath();
    ctx.fill();

    // Secondary soft inner crepuscular ray kissing the left beam & bronze pedestal
    const gradRay = ctx.createLinearGradient(76, 175, 560, 520);
    gradRay.addColorStop(0, `rgba(255, 246, 206, ${(0.12 * breathe).toFixed(4)})`);
    gradRay.addColorStop(0.55, `rgba(255, 228, 160, ${(0.055 * breathe).toFixed(4)})`);
    gradRay.addColorStop(1, "rgba(255, 220, 140, 0)");

    ctx.fillStyle = gradRay;
    ctx.beginPath();
    ctx.moveTo(74, 168);
    ctx.lineTo(132, 186);
    ctx.lineTo(590, 500);
    ctx.lineTo(475, 565);
    ctx.lineTo(66, 305);
    ctx.closePath();
    ctx.fill();

    // 2. ~18 slow-drifting sunlit golden dust motes floating through the shaft
    for (let i = 0; i < dustMotes.length; i++) {
      const m = dustMotes[i];
      if (dtSec > 0) {
        m.t += m.speed * dtSec;
        if (m.t > 1) m.t -= 1;
      }
      // Parametric shaft axis from (90, 215) to (575, 545)
      const baseX = 90 + m.t * 485;
      const baseY = 215 + m.t * 330;
      const spread = 55 + m.t * 115;
      const swayX = Math.sin(t * m.drift + m.phase) * 14;
      const swayY = Math.cos(t * (m.drift * 0.8) + m.phase) * 10;
      const x = baseX + m.s * spread * 0.58 + swayX;
      const y = baseY - m.s * spread * 0.82 + swayY;

      // Envelope fades gently near window entrance and far end of shaft
      const edgeFade = Math.sin(m.t * Math.PI);
      const twinkle = 0.65 + 0.35 * Math.sin(t * 1.9 + m.phase * 2.1);
      const a = m.alpha * edgeFade * twinkle;
      if (a <= 0.01) continue;

      const mg = ctx.createRadialGradient(x, y, 0, x, y, m.r * 2.8);
      mg.addColorStop(0, `rgba(255, 248, 212, ${Math.min(1, a * 1.35).toFixed(3)})`);
      mg.addColorStop(0.45, `rgba(255, 224, 142, ${(a * 0.55).toFixed(3)})`);
      mg.addColorStop(1, "rgba(255, 210, 110, 0)");
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(x, y, m.r * 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Subtle warm candle-flicker aura around the painted right-wall oil lamp (845, 265 / wick ~816, 278)
    const flicker = 0.84 + 0.10 * Math.sin(t * 7.4) + 0.06 * Math.sin(t * 13.7 + 1.2);
    const wickX = 816 + Math.sin(t * 9.2) * 0.9;
    const wickY = 278 + Math.cos(t * 11.4) * 0.6;

    // Broad warm ambient wall bounce around hanging oil lamp
    const lampAura = ctx.createRadialGradient(838, 272, 4, 838, 272, 74 * flicker);
    lampAura.addColorStop(0, `rgba(255, 198, 96, ${(0.22 * flicker).toFixed(3)})`);
    lampAura.addColorStop(0.45, `rgba(244, 152, 56, ${(0.10 * flicker).toFixed(3)})`);
    lampAura.addColorStop(1, "rgba(235, 128, 38, 0)");
    ctx.fillStyle = lampAura;
    ctx.beginPath();
    ctx.arc(838, 272, 74 * flicker, 0, Math.PI * 2);
    ctx.fill();

    // Tighter glowing wick flame right above the oil lamp spout
    const flameHalo = ctx.createRadialGradient(wickX, wickY, 1, wickX, wickY, 18 * flicker);
    flameHalo.addColorStop(0, `rgba(255, 250, 214, ${(0.72 * flicker).toFixed(3)})`);
    flameHalo.addColorStop(0.42, `rgba(255, 188, 76, ${(0.34 * flicker).toFixed(3)})`);
    flameHalo.addColorStop(1, "rgba(255, 130, 32, 0)");
    ctx.fillStyle = flameHalo;
    ctx.beginPath();
    ctx.arc(wickX, wickY, 18 * flicker, 0, Math.PI * 2);
    ctx.fill();

    // Delicate teardrop oil flame tongue
    ctx.fillStyle = `rgba(255, 240, 178, ${(0.82 * flicker).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(wickX, wickY - 8.5 * flicker);
    ctx.quadraticCurveTo(wickX + 3.6, wickY - 2, wickX, wickY + 2.5);
    ctx.quadraticCurveTo(wickX - 3.6, wickY - 2, wickX, wickY - 8.5 * flicker);
    ctx.fill();

    // 4. Celebratory golden-emerald shimmer pulse across the zenith jade jewel when solved
    if (solvedNow || solvePulse > 0.01) {
      if (solvePulse > 0 && dtSec > 0) {
        solvePulse = Math.max(0, solvePulse - dtSec * 0.52);
      }

      // Steady warm emerald-gold radiance around the ignited jewel
      const steady = solvedNow ? (0.78 + 0.22 * Math.sin(t * 2.6)) : 0;
      const rad = 46 + steady * 14 + solvePulse * 28;
      const jg = ctx.createRadialGradient(JEWEL_X, JEWEL_Y, 4, JEWEL_X, JEWEL_Y, rad);
      jg.addColorStop(0, `rgba(255, 252, 215, ${(0.55 * steady + 0.45 * solvePulse).toFixed(3)})`);
      jg.addColorStop(0.35, `rgba(116, 242, 186, ${(0.34 * steady + 0.35 * solvePulse).toFixed(3)})`);
      jg.addColorStop(0.72, `rgba(246, 200, 92, ${(0.14 * steady + 0.22 * solvePulse).toFixed(3)})`);
      jg.addColorStop(1, "rgba(246, 200, 92, 0)");
      ctx.fillStyle = jg;
      ctx.beginPath();
      ctx.arc(JEWEL_X, JEWEL_Y, rad, 0, Math.PI * 2);
      ctx.fill();

      // Expanding golden-emerald shockwave ring on solve trigger
      if (solvePulse > 0.02) {
        const ringR = 16 + (1 - solvePulse) * 145;
        ctx.strokeStyle = `rgba(255, 234, 152, ${(solvePulse * 0.72).toFixed(3)})`;
        ctx.lineWidth = 2.6 * solvePulse + 0.8;
        ctx.beginPath();
        ctx.arc(JEWEL_X, JEWEL_Y, ringR, 0, Math.PI * 2);
        ctx.stroke();

        const innerRingR = 12 + (1 - solvePulse) * 98;
        ctx.strokeStyle = `rgba(118, 246, 190, ${(solvePulse * 0.6).toFixed(3)})`;
        ctx.lineWidth = 1.6 * solvePulse + 0.5;
        ctx.beginPath();
        ctx.arc(JEWEL_X, JEWEL_Y, innerRingR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Twinkling celebratory motes bursting from the jewel
      for (let i = sparkParticles.length - 1; i >= 0; i--) {
        const sp = sparkParticles[i];
        if (dtSec > 0) {
          sp.x += sp.vx * (dtSec * 60);
          sp.y += sp.vy * (dtSec * 60);
          sp.vx *= 0.975;
          sp.vy *= 0.975;
          sp.life -= dtSec * 0.62;
        }
        if (sp.life <= 0) {
          sparkParticles.splice(i, 1);
          continue;
        }
        const sg = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, sp.r * 2.5);
        sg.addColorStop(0, `rgba(255, 252, 220, ${sp.life.toFixed(3)})`);
        sg.addColorStop(0.5, `rgba(124, 242, 188, ${(sp.life * 0.65).toFixed(3)})`);
        sg.addColorStop(1, "rgba(246, 200, 92, 0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  /* ==================== ANIMATION LOOP (ACTIVE TAB ONLY) ==================== */
  function tick(ts) {
    if (!tabActive) {
      rafId = 0;
      return;
    }
    const dtMs = lastTs ? Math.min(50, ts - lastTs) : 16.667;
    lastTs = ts;
    const dtSec = dtMs / 1000;
    elapsed += dtSec;

    stepPhysics(dtMs);
    drawAtmosphereFrame(dtSec);

    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (prefersReducedMotion()) {
      applyBeamTransforms();
      drawAtmosphereFrame(0);
      return;
    }
    if (!rafId && tabActive) {
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTs = 0;
  }

  /* ==================== CONTROLS: CLEAR, HINT, RESET ==================== */
  function clearWeightsToAltar() {
    const anyPlaced = placedCount() > 0;
    HOOKS.forEach(h => {
      if (placement[h] != null && !prefersReducedMotion()) {
        hookSwingVel[h] += (h > 0 ? 1.8 : -1.8);
      }
      placement[h] = null;
    });
    selectedWeight = null;
    drag = null;
    if (anyPlaced) foley.stoneThud();
    else foley.ratchetClick();
    renderWeightsAndSlots();
    evaluateBalance();
  }

  function applyConfig(cfg, playSound = false) {
    activeCfg = cfg;
    const gen = generateBalancaConfig(cfg.seed, cfg.nivel);
    HOOKS = gen.hooks;
    WEIGHTS = gen.weights;
    HINTS = gen.hints;
    rebuildScaleMap();

    for (const k of Object.keys(placement)) delete placement[k];
    for (const k of Object.keys(hookSwing)) delete hookSwing[k];
    for (const k of Object.keys(hookSwingVel)) delete hookSwingVel[k];
    for (const k of Object.keys(socketEls)) delete socketEls[k];
    for (const k of Object.keys(hookEls)) delete hookEls[k];
    HOOKS.forEach(h => {
      placement[h] = null;
      hookSwing[h] = 0;
      hookSwingVel[h] = 0;
    });

    selectedWeight = null;
    drag = null;
    solvedNow = false;
    solvePulse = 0;
    sparkParticles = [];
    hintsShown = cfg.dica ? 1 : 0;
    curAngle = 0;
    targetAngle = 0;
    angularVel = 0;

    const vBox = $("bal-victory");
    if (vBox) {
      vBox.hidden = true;
      vBox.replaceChildren();
    }
    buildScene();
    renderHints("bal-hints", "bal-hint", HINTS, hintsShown);
    renderWeightsAndSlots();
    applyBeamTransforms();
    evaluateBalance();
    if (playSound) foley.stoneThud();
  }

  function resetPuzzle() {
    applyConfig(activeCfg, true);
  }

  const btnClear = $("bal-clear");
  if (btnClear) btnClear.addEventListener("click", clearWeightsToAltar);

  const btnHint = $("bal-hint");
  if (btnHint) {
    btnHint.addEventListener("click", () => {
      if (hintsShown < HINTS.length) {
        hintsShown++;
        foley.paperLift();
        renderHints("bal-hints", "bal-hint", HINTS, hintsShown);
      }
    });
  }

  const btnReset = $("bal-reset");
  if (btnReset) btnReset.addEventListener("click", resetPuzzle);

  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__.balanca = (seed, nivel) => {
      const g = generateBalancaConfig(seed, nivel);
      const sols = solveBalanca(g.hooks, g.weights);
      return { ok: sols.length === 1, sig: `${g.hooks.join(",")}|${g.weights.join(",")}` };
    };
  }

  registerConfigHook("balanca", cfg => applyConfig(cfg, false));

  /* ==================== INITIALIZATION ==================== */
  applyConfig(getConfig("balanca"), false);

  registerTabHook("balanca", isActive => {
    tabActive = isActive;
    if (isActive) {
      startLoop();
    } else {
      stopLoop();
    }
  });
})();

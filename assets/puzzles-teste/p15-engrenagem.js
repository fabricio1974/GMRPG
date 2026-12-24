(() => {
  "use strict";
  const core = window.PUZZLE_CORE;
  if (!core) return;
  const { $, sv, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook } = core;

  /* ==================== MATHEMATICAL INVARIANTS (VERIFIED UNIQUE) ==================== */
  // Fixed input Driving Crank: z0 = 12 teeth (+1 full clockwise turn = +360°)
  // Axle 1 (Eixo da Lua): Pino A meshes with Crank (12); Pino B is coaxial with A -> w1 = -12 / A
  // Axle 2 (Eixo da Maré): Pino C meshes with B; Pino D is coaxial with C -> w2 = -w1 * (B / C) = +(12 / A) * (B / C)
  // Output Axle (Eixo do Sol): Fixed Sun Wheel (zOut = 16) meshes with D -> w3 = -w2 * (D / 16)
  // Unique solution among 24 permutations of [8, 12, 18, 24]:
  //   A = 24, B = 12, C = 18, D = 8
  //   w1 = -1/2 (-180°), w2 = +1/3 (+120°), w3 = -1/6 (-60°)
  const Z_CRANK = 12;
  const Z_OUT = 16;
  const GEARS = [8, 12, 18, 24];
  const PIN_IDS = ["A", "B", "C", "D"];

  const TARGETS = {
    lua:  { n: -1, d: 2, deg: -180, label: "LUA",  sub: "Eixo I",  alvoTxt: "−1/2" },
    mare: { n:  1, d: 3, deg:  120, label: "MARÉ", sub: "Eixo II", alvoTxt: "+1/3" },
    sol:  { n: -1, d: 6, deg:  -60, label: "SOL",  sub: "Saída",   alvoTxt: "−1/6" }
  };

  const HINTS = [
    "Cada engrenamento inverte o sentido e multiplica pela razão (dentes da motora ÷ dentes da movida). Para a Lua girar exatamente −1/2 volta a partir da Manivela de 12 dentes, o Pino A precisa ter o dobro de dentes: 24 dentes (−12/24 = −1/2).",
    "No Eixo I, os pinos A e B são coaxiais e giram juntos (−1/2 volta). Para a Maré passar de −1/2 para +1/3, a razão B ÷ C deve ser 2/3 (pois 1/2 × 2/3 = 1/3). Entre 8, 12 e 18, apenas B = 12 e C = 18 têm razão 2/3.",
    "A última engrenagem (8 dentes) encaixa no Pino D. Conferindo a Roda Solar (16 dentes): −(+1/3) × (8/16) = −1/6 volta. Posicione A = 24, B = 12, C = 18 e D = 8 e gire a manivela!"
  ];

  /* ==================== GEOMETRY & VISUAL CONSTANTS (ENLARGED + ZERO COLLISIONS) ==================== */
  const GEAR_SPECS = {
    8:  { rTip: 47, rRoot: 38, rHub: 18, spokes: 4 },
    12: { rTip: 53, rRoot: 44, rHub: 20, spokes: 4 },
    16: { rTip: 59, rRoot: 50, rHub: 22, spokes: 5 },
    18: { rTip: 62, rRoot: 53, rHub: 22, spokes: 5 },
    24: { rTip: 68, rRoot: 59, rHub: 24, spokes: 6 }
  };

  // Symmetrical full-width Instrument Deck: 3 enlarged dials (r = 66) with brass crown headers ABOVE and readout plaques BELOW
  const DIAL_POS = {
    lua:  { cx: 215, cy: 132, r: 64 },
    mare: { cx: 480, cy: 132, r: 64 },
    sol:  { cx: 745, cy: 132, r: 64 }
  };

  const CRANK_POS = { x: 146, y: 318 };
  const SUN_POS   = { x: 806, y: 318 };

  const PIN_POS = {
    A: { x: 274, y: 318, axle: 1, plane: "back",  label: "Pino A", short: "A", badgeDx: 0, badgeDy: 92 },
    B: { x: 408, y: 406, axle: 1, plane: "front", label: "Pino B", short: "B", badgeDx: -84, badgeDy: 0 },
    C: { x: 544, y: 406, axle: 2, plane: "back",  label: "Pino C", short: "C", badgeDx:  84, badgeDy: 0 },
    D: { x: 678, y: 318, axle: 2, plane: "front", label: "Pino D", short: "D", badgeDx: 0, badgeDy: 92 }
  };

  // Evenly spread across full clean wooden tray (zero side text collisions!)
  const TRAY_POS = {
    8:  { x: 204, y: 558 },
    12: { x: 388, y: 558 },
    18: { x: 572, y: 558 },
    24: { x: 756, y: 558 }
  };
  const TRAY_SCALE = 0.84;

  const REDUCED_MOTION = () =>
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ==================== RATIONAL ARITHMETIC ==================== */
  function gcd(a, b) {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) {
      const t = a % b;
      a = b;
      b = t;
    }
    return a || 1;
  }

  function makeFrac(num, den) {
    if (!den) return null;
    if (num === 0) return { n: 0, d: 1 };
    const sign = (num < 0) !== (den < 0) ? -1 : 1;
    const g = gcd(num, den);
    return { n: sign * Math.abs(num) / g, d: Math.abs(den) / g };
  }

  function sameFrac(f, target) {
    return !!f && f.n === target.n && f.d === target.d;
  }

  function fmtFrac(f) {
    if (!f) return "—";
    if (f.n === 0) return "0";
    const sign = f.n < 0 ? "−" : "+";
    const absN = Math.abs(f.n);
    return f.d === 1 ? `${sign}${absN}` : `${sign}${absN}/${f.d}`;
  }

  function fracToDeg(f) {
    return f ? (f.n / f.d) * 360 : 0;
  }

  function computeTrain(pinsState) {
    const { A, B, C, D } = pinsState;
    const w0 = makeFrac(1, 1);
    const w1 = A ? makeFrac(-Z_CRANK, A) : null;
    const w2 = (A && B && C) ? makeFrac(Z_CRANK * B, A * C) : null;
    const w3 = (A && B && C && D) ? makeFrac(-Z_CRANK * B * D, A * C * Z_OUT) : null;
    return {
      crank: w0,
      lua: w1,
      mare: w2,
      sol: w3,
      allPlaced: Boolean(A && B && C && D),
      matches: {
        lua: sameFrac(w1, TARGETS.lua),
        mare: sameFrac(w2, TARGETS.mare),
        sol: sameFrac(w3, TARGETS.sol)
      }
    };
  }

  /* ==================== SVG PATH GENERATORS ==================== */
  function gearOutlinePath(teeth, rRoot, rTip) {
    const step = (Math.PI * 2) / teeth;
    const parts = [];
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step - Math.PI / 2;
      const a1 = a0 + step * 0.13;
      const a2 = a0 + step * 0.27;
      const a3 = a0 + step * 0.55;
      const a4 = a0 + step * 0.69;
      const pts = [
        [Math.cos(a0) * rRoot, Math.sin(a0) * rRoot],
        [Math.cos(a1) * rRoot, Math.sin(a1) * rRoot],
        [Math.cos(a2) * rTip,  Math.sin(a2) * rTip],
        [Math.cos(a3) * rTip,  Math.sin(a3) * rTip],
        [Math.cos(a4) * rRoot, Math.sin(a4) * rRoot]
      ];
      for (let j = 0; j < pts.length; j++) {
        parts.push((i === 0 && j === 0 ? "M " : "L ") + pts[j][0].toFixed(2) + " " + pts[j][1].toFixed(2));
      }
    }
    return parts.join(" ") + " Z";
  }

  function gearWithSpokesPath(teeth, rRoot, rTip, rHub, spokes) {
    let d = gearOutlinePath(teeth, rRoot, rTip);
    const rOut = rRoot - 6.5;
    const rIn = rHub + 3.5;
    if (rOut - rIn < 6) return d;

    const step = (Math.PI * 2) / spokes;
    const gap = Math.min(0.24, Math.max(0.14, 7.5 / rOut));
    for (let i = 0; i < spokes; i++) {
      const aStart = i * step - Math.PI / 2 + gap;
      const aEnd = (i + 1) * step - Math.PI / 2 - gap;
      if (aEnd <= aStart) continue;
      const x1 = Math.cos(aStart) * rOut;
      const y1 = Math.sin(aStart) * rOut;
      const x2 = Math.cos(aEnd) * rOut;
      const y2 = Math.sin(aEnd) * rOut;
      const x3 = Math.cos(aEnd) * rIn;
      const y3 = Math.sin(aEnd) * rIn;
      const x4 = Math.cos(aStart) * rIn;
      const y4 = Math.sin(aStart) * rIn;
      const large = (aEnd - aStart) > Math.PI ? 1 : 0;
      d += ` M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rOut.toFixed(2)} ${rOut.toFixed(2)} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${rIn.toFixed(2)} ${rIn.toFixed(2)} 0 ${large} 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
    }
    return d;
  }

  function dialArcPath(r, sweepDeg) {
    if (Math.abs(sweepDeg) < 0.8) return "";
    const clamped = Math.max(-359.4, Math.min(359.4, sweepDeg));
    const startRad = -Math.PI / 2;
    const endRad = startRad + (clamped * Math.PI) / 180;
    const sx = 0;
    const sy = -r;
    const ex = Math.cos(endRad) * r;
    const ey = Math.sin(endRad) * r;
    const largeArc = Math.abs(clamped) > 180 ? 1 : 0;
    const sweepFlag = clamped >= 0 ? 1 : 0;
    return `M ${sx} ${sy} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${ex.toFixed(2)} ${ey.toFixed(2)}`;
  }

  function polarPt(cx, cy, r, degFromTop) {
    const rad = ((degFromTop - 90) * Math.PI) / 180;
    return [cx + Math.cos(rad) * r, cy + Math.sin(rad) * r];
  }

  /* ==================== STATE ==================== */
  let pins = { A: null, B: null, C: null, D: null };
  let selected = null; // { kind: "tray", teeth } | { kind: "pin", pinId } | null
  let hintCount = 0;
  let solved = false;
  let hasCranked = false;
  let cranking = false;
  let crankCount = 0;
  let rafId = null;
  let tabActive = true;

  // Current rendered rotation angles (degrees)
  let angles = { crank: 0, A: 0, B: 0, C: 0, D: 0, sun: 0, lua: 0, mare: 0, sol: 0 };
  // Dragging state
  let drag = null;

  /* ==================== DOM REFERENCES ==================== */
  const svg = $("eng-svg");
  if (!svg) return;

  const ui = {
    dials: {},
    rods: {},
    shafts: {},
    pins: {},
    cradles: {},
    crankRotor: null,
    crankGroup: null,
    crankHalo: null,
    sunRotor: null,
    gearLayer: null,
    dragLayer: null,
    dirBadges: {},
    meshLinks: {}
  };

  /* ==================== BUILD STATIC MUSEUM MECHANISM SCENE ==================== */
  function buildGearVisual(teeth, opts = {}) {
    const {
      variant = "bronze", // "bronze" | "verdigris" | "crank" | "sun"
      scale = 1,
      showCap = true
    } = opts;
    const spec = GEAR_SPECS[teeth];
    const g = sv("g", { class: "eng-gear-root" });
    if (scale !== 1) g.setAttribute("transform", `scale(${scale})`);

    const rotor = sv("g", { class: "eng-gear-rotor" }, g);

    // Shadow silhouette
    const gearD = gearWithSpokesPath(teeth, spec.rRoot, spec.rTip, spec.rHub, spec.spokes);
    sv("path", {
      d: gearD,
      "fill-rule": "evenodd",
      fill: "rgba(10, 6, 2, 0.55)",
      transform: "translate(2.5, 4.5)"
    }, rotor);

    // Main hammered-bronze toothed body
    const baseFill = variant === "verdigris" ? "url(#pat-verdigris)" : "url(#pat-bronze)";
    sv("path", {
      d: gearD,
      "fill-rule": "evenodd",
      fill: baseFill,
      stroke: variant === "verdigris" ? "#8ccbb8" : "#f0ca7d",
      "stroke-width": "1.35",
      "stroke-linejoin": "round",
      filter: "url(#f-bronze-bevel)"
    }, rotor);

    // Warm metallic sheen overlay
    sv("path", {
      d: gearD,
      "fill-rule": "evenodd",
      fill: variant === "verdigris" ? "url(#eng-verdigris-sheen)" : "url(#eng-bronze-sheen)",
      "fill-opacity": variant === "verdigris" ? "0.52" : "0.42",
      "pointer-events": "none"
    }, rotor);

    // Turned brass rim grooves (machined ring)
    sv("circle", {
      cx: 0, cy: 0, r: spec.rRoot - 3.2,
      fill: "none",
      stroke: variant === "verdigris" ? "#d9b061" : "#fae0a2",
      "stroke-width": "1.4",
      "stroke-opacity": "0.68"
    }, rotor);
    sv("circle", {
      cx: 0, cy: 0, r: spec.rRoot - 6.2,
      fill: "none",
      stroke: "#1d1206",
      "stroke-width": "1.2",
      "stroke-opacity": "0.7"
    }, rotor);

    // Rim indexing pip (gold rivet at 12 o'clock so angular motion is crystal clear)
    sv("circle", {
      cx: 0, cy: -(spec.rRoot - 4.7), r: 3.1,
      fill: "#fff0be",
      stroke: "#422709",
      "stroke-width": "1.1"
    }, rotor);

    // Spoke corner rivets
    for (let i = 0; i < spec.spokes; i++) {
      const ang = (i * 360) / spec.spokes;
      const [rx, ry] = polarPt(0, 0, spec.rRoot - 4.7, ang + 180 / spec.spokes);
      sv("circle", {
        cx: rx.toFixed(1), cy: ry.toFixed(1), r: 1.5,
        fill: "#d9aa57", stroke: "#2d1a07", "stroke-width": "0.7"
      }, rotor);
    }

    // Extra ornamentation for fixed Sun wheel (16 teeth)
    if (variant === "sun") {
      for (let i = 0; i < 8; i++) {
        const ang = i * 45;
        const [x1, y1] = polarPt(0, 0, spec.rHub + 1, ang);
        const [x2, y2] = polarPt(0, 0, spec.rRoot - 7, ang);
        sv("line", {
          x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1),
          stroke: "#f6d182", "stroke-width": "1.2", "stroke-opacity": "0.55"
        }, rotor);
      }
    }

    // Sculpted wooden & brass crank arm attached to the Driving Crank rotor!
    if (variant === "crank") {
      const arm = sv("g", { class: "eng-crank-arm" }, rotor);
      // Curved brass arm pointing toward 9 o'clock (-66px)
      sv("path", {
        d: "M 0 -7 L -58 -5 C -68 -5 -72 5 -58 5 L 0 7 Z",
        fill: "url(#eng-shaft-grad)",
        stroke: "#f0c878",
        "stroke-width": "1.2",
        filter: "url(#f-cast-shadow)"
      }, arm);
      // Rivets on arm
      sv("circle", { cx: -24, cy: 0, r: 2.6, fill: "#f2cd82", stroke: "#3b2308", "stroke-width": "0.9" }, arm);
      // Carved olive-wood knob handle
      sv("circle", {
        cx: -62, cy: 0, r: 13.5,
        fill: "url(#eng-crank-wood)",
        stroke: "#f3cc80",
        "stroke-width": "2",
        filter: "url(#f-cast-shadow)"
      }, arm);
      sv("circle", {
        cx: -62, cy: 0, r: 5.5,
        fill: "#e5b661",
        stroke: "#3c2308",
        "stroke-width": "1.1"
      }, arm);
    }

    // Upright center medallion cap so embossed tooth count stays 100% legible at any angle
    if (showCap) {
      const cap = sv("g", { class: "eng-gear-cap" }, g);
      const capR = Math.max(17, spec.rHub + 1);
      // Outer bronze collar
      sv("circle", {
        cx: 0, cy: 0, r: capR + 2.2,
        fill: "url(#eng-bronze-rim)",
        stroke: variant === "verdigris" ? "#8ad0bc" : "#f6d78e",
        "stroke-width": "1.4"
      }, cap);
      // Recessed oiled-bronze medallion face
      sv("circle", {
        cx: 0, cy: 0, r: capR - 1,
        fill: variant === "verdigris" ? "#132320" : "#1c140b",
        stroke: "#6f4c1c",
        "stroke-width": "1"
      }, cap);
      // Bold tooth count number (enlarged for crisp 375px mobile reading)
      const fontSize = teeth >= 18 ? 22 : 21;
      const num = sv("text", {
        x: 0, y: 7.5,
        "text-anchor": "middle",
        fill: variant === "verdigris" ? "#e4faf2" : "#fff5da",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": String(fontSize),
        "font-weight": "700",
        "pointer-events": "none"
      }, cap);
      num.textContent = String(teeth);
    }

    return { root: g, rotor };
  }

  function buildDial(key) {
    const cfg = DIAL_POS[key];
    const tgt = TARGETS[key];
    const { cx, cy, r } = cfg;

    const g = sv("g", {
      class: "eng-dial",
      transform: `translate(${cx}, ${cy})`
    });

    // Solved emerald-gold outer radiance halo (hidden until matched)
    const halo = sv("circle", {
      cx: 0, cy: 0, r: r + 10,
      fill: "none",
      stroke: "#5ee2a8",
      "stroke-width": "5",
      opacity: "0",
      filter: "url(#f-gold-glow)"
    }, g);

    // Outer hammered-bronze bezel
    sv("circle", {
      cx: 0, cy: 0, r: r + 5,
      fill: "url(#pat-bronze)",
      stroke: "#f0c878",
      "stroke-width": "1.8",
      filter: "url(#f-cast-shadow)"
    }, g);
    sv("circle", {
      cx: 0, cy: 0, r: r + 5,
      fill: "url(#eng-bronze-sheen)",
      "fill-opacity": "0.35"
    }, g);

    // 4 Bezel cardinal brass rivets
    [45, 135, 225, 315].forEach(deg => {
      const [rx, ry] = polarPt(0, 0, r + 1.5, deg);
      sv("circle", {
        cx: rx.toFixed(1), cy: ry.toFixed(1), r: 2.1,
        fill: "#f5d48a", stroke: "#3a2208", "stroke-width": "0.8"
      }, g);
    });

    // Recessed dark oiled-slate dial face
    sv("circle", {
      cx: 0, cy: 0, r: r - 3,
      fill: "url(#eng-dial-face)",
      stroke: "#6a4c21",
      "stroke-width": "1.3"
    }, g);

    // Fine inner astrolabe guide circles
    sv("circle", {
      cx: 0, cy: 0, r: r - 14,
      fill: "none",
      stroke: "rgba(218, 173, 96, 0.22)",
      "stroke-width": "0.9",
      "stroke-dasharray": "2 3"
    }, g);
    sv("circle", {
      cx: 0, cy: 0, r: r - 28,
      fill: "none",
      stroke: "rgba(218, 173, 96, 0.14)",
      "stroke-width": "0.8"
    }, g);

    // 24 perimeter degree/fraction ticks (every 15° = 1/24 turn)
    for (let i = 0; i < 24; i++) {
      const deg = i * 15;
      const major = i % 4 === 0; // 60° (1/6ths)
      const quarter = i % 6 === 0; // 90° (1/4ths)
      const len = quarter ? 9 : major ? 6.5 : 3.8;
      const [x1, y1] = polarPt(0, 0, r - 4, deg);
      const [x2, y2] = polarPt(0, 0, r - 4 - len, deg);
      sv("line", {
        x1: x1.toFixed(1), y1: y1.toFixed(1),
        x2: x2.toFixed(1), y2: y2.toFixed(1),
        stroke: quarter ? "#f1cb7e" : major ? "#c99b4f" : "rgba(205, 168, 102, 0.42)",
        "stroke-width": quarter ? "1.8" : major ? "1.3" : "0.9"
      }, g);
    }

    // Origin "0" mark at 12 o'clock
    const zeroLbl = sv("text", {
      x: 0, y: -(r - 20),
      "text-anchor": "middle",
      fill: "rgba(240, 210, 148, 0.78)",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "11",
      "font-weight": "700"
    }, g);
    zeroLbl.textContent = "0";

    // Faint dashed target-direction guide arc (from 0 to target angle)
    sv("path", {
      d: dialArcPath(r - 20, tgt.deg),
      fill: "none",
      stroke: "rgba(96, 224, 168, 0.36)",
      "stroke-width": "2.2",
      "stroke-dasharray": "4 3",
      "stroke-linecap": "round"
    }, g);

    // Live swept arc trail when crank turns
    const sweepArc = sv("path", {
      d: "",
      fill: "none",
      stroke: "#e8b458",
      "stroke-width": "4.2",
      "stroke-linecap": "round",
      opacity: "0.85"
    }, g);

    // Glowing emerald-gold target chevron at exact target angle
    const chevG = sv("g", { transform: `rotate(${tgt.deg})` }, g);
    sv("polygon", {
      points: `0,${-(r - 12)} -6,${-(r + 1)} 6,${-(r + 1)}`,
      fill: "#5ee2a8",
      stroke: "#0c2b1e",
      "stroke-width": "1.3",
      filter: "url(#f-gold-glow)"
    }, chevG);

    // Engraved Brass Crown Nameplate docked cleanly ABOVE dial (pointer hand NEVER collides with title!)
    const crownG = sv("g", { transform: `translate(0, ${-(r + 17)})` }, g);
    sv("rect", {
      x: -74, y: -12, width: 148, height: 24, rx: 4,
      fill: "#18130c",
      stroke: "#c99646",
      "stroke-width": "1.3"
    }, crownG);
    const titleT = sv("text", {
      x: 0, y: 4.5,
      "text-anchor": "middle",
      fill: "#fae8be",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "14.5",
      "font-weight": "700",
      "letter-spacing": "0.08em"
    }, crownG);
    titleT.textContent = `${tgt.label} · ${tgt.sub}`;

    // Subtle engraved celestial watermark inside dial center (low opacity so brass pointer dominates cleanly)
    const wm = sv("g", { opacity: "0.22", "pointer-events": "none" }, g);
    if (key === "lua") {
      sv("path", { d: "M 5,-14 A 15,15 0 1,0 5,14 A 11,14 0 1,1 5,-14 Z", fill: "#f2d694" }, wm);
    } else if (key === "mare") {
      sv("path", { d: "M -18,-4 Q -9,-12 0,-4 T 18,-4 M -18,6 Q -9,-2 0,6 T 18,6", fill: "none", stroke: "#8de0c8", "stroke-width": "2.4", "stroke-linecap": "round" }, wm);
    } else {
      sv("circle", { cx: 0, cy: 0, r: 9, fill: "#f5cf78" }, wm);
      for (let i = 0; i < 8; i++) {
        const [x1, y1] = polarPt(0, 0, 12, i * 45);
        const [x2, y2] = polarPt(0, 0, 18, i * 45);
        sv("line", { x1, y1, x2, y2, stroke: "#f5cf78", "stroke-width": "2" }, wm);
      }
    }

    // Live sculpted brass pointer hand
    const hand = sv("g", { class: "eng-dial-hand", transform: "rotate(0)" }, g);
    sv("polygon", {
      points: `0,${-(r - 11)} 4,-10 0,14 -4,-10`,
      fill: "#f7d484",
      stroke: "#2d1a06",
      "stroke-width": "1.2"
    }, hand);
    sv("circle", {
      cx: 0, cy: 0, r: 6,
      fill: "url(#eng-bronze-rim)",
      stroke: "#fff0c4",
      "stroke-width": "1.3"
    }, hand);

    // Enlarged engraved bronze readout plaque docked cleanly below the dial
    const plaque = sv("g", { transform: `translate(0, ${r + 22})` }, g);
    const plaqueBg = sv("rect", {
      x: -88, y: -15, width: 176, height: 30, rx: 5,
      fill: "#111718",
      stroke: "#b88740",
      "stroke-width": "1.5"
    }, plaque);

    // Left half: Alvo
    const alvoT = sv("text", {
      x: -76, y: 5.5,
      "text-anchor": "start",
      fill: "#9ae3c4",
      "font-family": "Alegreya Sans, sans-serif",
      "font-size": "15",
      "font-weight": "700"
    }, plaque);
    alvoT.textContent = `Alvo ${tgt.alvoTxt}`;

    // Divider pip
    sv("line", {
      x1: 8, y1: -9, x2: 8, y2: 9,
      stroke: "rgba(218, 172, 98, 0.4)", "stroke-width": "1.1"
    }, plaque);

    // Right half: Live measured fraction
    const valT = sv("text", {
      x: 47, y: 6,
      "text-anchor": "middle",
      fill: "#efe2c8",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "16.5",
      "font-weight": "700"
    }, plaque);
    valT.textContent = "—";

    ui.dials[key] = { g, halo, hand, sweepArc, plaqueBg, valT };
    return g;
  }

  function buildCoaxialBridge(id, p1, p2, labelText) {
    const g = sv("g", { class: "eng-coaxial-bridge" });
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;

    // Angled bronze housing shaft connecting the two coaxial pins
    const barG = sv("g", { transform: `translate(${p1.x}, ${p1.y}) rotate(${angle.toFixed(2)})` }, g);
    // Cast shadow
    sv("rect", {
      x: 0, y: -11, width: len, height: 22, rx: 11,
      fill: "rgba(8, 5, 2, 0.55)",
      transform: "translate(2, 5)"
    }, barG);
    // Machined bronze casing
    sv("rect", {
      x: 0, y: -12, width: len, height: 24, rx: 12,
      fill: "url(#eng-shaft-grad)",
      stroke: "#e8be70",
      "stroke-width": "1.6"
    }, barG);
    // Recessed central axle groove
    const glowBar = sv("line", {
      x1: 18, y1: 0, x2: len - 18, y2: 0,
      stroke: "#2d1d09",
      "stroke-width": "5",
      "stroke-linecap": "round"
    }, barG);
    // Bronze coupling collars
    [len * 0.32, len * 0.68].forEach(cx => {
      sv("rect", {
        x: cx - 5, y: -14, width: 10, height: 28, rx: 2.5,
        fill: "url(#eng-bronze-rim)",
        stroke: "#f4d186",
        "stroke-width": "1.1"
      }, barG);
    });

    // Horizontal upright plaque at shaft midpoint
    const lblG = sv("g", { transform: `translate(${mx.toFixed(1)}, ${my.toFixed(1)})` }, g);
    sv("rect", {
      x: -44, y: -11.5, width: 88, height: 23, rx: 4,
      fill: "#14191a",
      stroke: "#cfa054",
      "stroke-width": "1.2",
      filter: "url(#f-cast-shadow)"
    }, lblG);
    const t = sv("text", {
      x: 0, y: 4.5,
      "text-anchor": "middle",
      fill: "#f3daa3",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "12",
      "font-weight": "700",
      "letter-spacing": "0.05em"
    }, lblG);
    t.textContent = labelText;

    ui.shafts[id] = { g, glowBar };
    return g;
  }

  function buildMeshRail(key, p1, p2) {
    const g = sv("g", { class: "eng-mesh-rail" });
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    const line = sv("line", {
      x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
      stroke: "rgba(218, 169, 86, 0.25)",
      "stroke-width": "6",
      "stroke-dasharray": "4 6",
      "stroke-linecap": "round"
    }, g);
    // Subtle mesh point pip
    const pip = sv("circle", {
      cx: mx, cy: my, r: 4.5,
      fill: "#261d10",
      stroke: "rgba(228, 180, 96, 0.45)",
      "stroke-width": "1.2"
    }, g);
    ui.meshLinks[key] = { line, pip };
    return g;
  }

  function buildScene() {
    svg.replaceChildren();

    /* --- Local SVG Defs (prefixed eng-) --- */
    const defs = sv("defs", {}, svg);

    const bronzeRim = sv("linearGradient", { id: "eng-bronze-rim", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    [
      ["0%", "#f5d48a"], ["38%", "#b97f32"], ["70%", "#704514"], ["100%", "#dca24d"]
    ].forEach(([o, c]) => sv("stop", { offset: o, "stop-color": c }, bronzeRim));

    const bronzeSheen = sv("radialGradient", { id: "eng-bronze-sheen", cx: "32%", cy: "28%", r: "70%" }, defs);
    [
      ["0%", "#fff2c6", "0.75"], ["45%", "#c98b34", "0.2"], ["100%", "#1e1104", "0.65"]
    ].forEach(([o, c, op]) => sv("stop", { offset: o, "stop-color": c, "stop-opacity": op }, bronzeSheen));

    const verdSheen = sv("radialGradient", { id: "eng-verdigris-sheen", cx: "32%", cy: "28%", r: "72%" }, defs);
    [
      ["0%", "#9ee5cf", "0.68"], ["50%", "#448a7a", "0.28"], ["100%", "#0a1c19", "0.65"]
    ].forEach(([o, c, op]) => sv("stop", { offset: o, "stop-color": c, "stop-opacity": op }, verdSheen));

    const dialFace = sv("radialGradient", { id: "eng-dial-face", cx: "38%", cy: "30%", r: "72%" }, defs);
    [
      ["0%", "#1f2a2d"], ["65%", "#11181a"], ["100%", "#080c0d"]
    ].forEach(([o, c]) => sv("stop", { offset: o, "stop-color": c }, dialFace));

    const shaftGrad = sv("linearGradient", { id: "eng-shaft-grad", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    [
      ["0%", "#694216"], ["25%", "#d89e4b"], ["50%", "#f5d790"], ["78%", "#8a571c"], ["100%", "#3d2308"]
    ].forEach(([o, c]) => sv("stop", { offset: o, "stop-color": c }, shaftGrad));

    const woodTray = sv("linearGradient", { id: "eng-wood-tray", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    [
      ["0%", "#3a2817"], ["16%", "#2b1d10"], ["84%", "#1e140a"], ["100%", "#120b05"]
    ].forEach(([o, c]) => sv("stop", { offset: o, "stop-color": c }, woodTray));

    const crankWood = sv("radialGradient", { id: "eng-crank-wood", cx: "35%", cy: "30%", r: "68%" }, defs);
    [
      ["0%", "#b47c44"], ["55%", "#6e431e"], ["100%", "#351d0a"]
    ].forEach(([o, c]) => sv("stop", { offset: o, "stop-color": c }, crankWood));

    const deckPlate = sv("linearGradient", { id: "eng-deck-plate", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    [
      ["0%", "rgba(25, 31, 33, 0.88)"], ["100%", "rgba(13, 18, 19, 0.92)"]
    ].forEach(([o, c]) => sv("stop", { offset: o, "stop-color": c }, deckPlate));

    /* --- 1. Background: Olive-Wood Framed Dark Oiled-Slate Mechanism Case --- */
    sv("image", {
      href: "./assets/puzzles-teste/mesa-disco.jpg",
      x: 0, y: 0, width: 960, height: 660,
      preserveAspectRatio: "none"
    }, svg);

    // Subtle interior vignette over the slate bed to deepen contrast
    sv("rect", {
      x: 52, y: 36, width: 856, height: 588, rx: 4,
      fill: "rgba(7, 11, 12, 0.24)",
      stroke: "rgba(218, 166, 84, 0.32)",
      "stroke-width": "1.5"
    }, svg);

    /* --- 2. Upper Instrument Deck (y = 40..226, clean symmetrical 3-dial span, zero redundant spec box!) --- */
    const deckG = sv("g", { class: "eng-instrument-deck" }, svg);
    sv("rect", {
      x: 68, y: 40, width: 824, height: 186, rx: 6,
      fill: "url(#eng-deck-plate)",
      stroke: "#a6793a",
      "stroke-width": "1.7",
      filter: "url(#f-cast-shadow)"
    }, deckG);
    // Double brass hairline inset frame
    sv("rect", {
      x: 74, y: 46, width: 812, height: 174, rx: 4,
      fill: "none",
      stroke: "rgba(235, 192, 112, 0.24)",
      "stroke-width": "1"
    }, deckG);
    // Corner brass rivets on instrument deck
    [[80, 52], [880, 52], [80, 214], [880, 214]].forEach(([rx, ry]) => {
      sv("circle", { cx: rx, cy: ry, r: 3.4, fill: "url(#eng-bronze-rim)", stroke: "#281706", "stroke-width": "0.9" }, deckG);
    });

    // Transmission Capillary Rods (connecting axles cleanly up into the 3 symmetrical astronomical dials)
    const rodLayer = sv("g", { class: "eng-rods" }, svg);
    const rodPaths = {
      lua:  `M 341 362 L 341 244 L 215 244 L 215 198`,
      mare: `M 611 362 L 611 244 L 480 244 L 480 198`,
      sol:  `M 806 318 L 806 244 L 745 244 L 745 198`
    };
    Object.entries(rodPaths).forEach(([k, d]) => {
      // Dark outer casing
      sv("path", {
        d, fill: "none", stroke: "#18130c", "stroke-width": "7", "stroke-linejoin": "round"
      }, rodLayer);
      // Inner brass capillary rod (glows when driven!)
      const coreRod = sv("path", {
        d, fill: "none", stroke: "#7a5b2c", "stroke-width": "3", "stroke-linejoin": "round"
      }, rodLayer);
      ui.rods[k] = coreRod;
    });

    // Mount the 3 Astronomical Dials on top of the Upper Instrument Deck
    deckG.appendChild(buildDial("lua"));
    deckG.appendChild(buildDial("mare"));
    deckG.appendChild(buildDial("sol"));

    /* --- 3. Middle Mechanism Chamber (y = 224..482) --- */
    const mechBg = sv("g", { class: "eng-mech-chamber" }, svg);

    // Subtle engraved brass alignment baseline tracks inside chamber
    mechBg.appendChild(buildMeshRail("crankA", CRANK_POS, PIN_POS.A));
    mechBg.appendChild(buildMeshRail("BC", PIN_POS.B, PIN_POS.C));
    mechBg.appendChild(buildMeshRail("DSun", PIN_POS.D, SUN_POS));

    // Coaxial Axle Bridges (A=B and C=D)
    mechBg.appendChild(buildCoaxialBridge("axle1", PIN_POS.A, PIN_POS.B, "EIXO I · A = B"));
    mechBg.appendChild(buildCoaxialBridge("axle2", PIN_POS.C, PIN_POS.D, "EIXO II · C = D"));

    // Fixed Driving Crank Gear (12 teeth) at left (148, 310)
    const crankWrap = sv("g", {
      class: "eng-crank-interactive",
      transform: `translate(${CRANK_POS.x}, ${CRANK_POS.y})`,
      cursor: "pointer",
      role: "button",
      tabindex: "0",
      "aria-label": "Manivela motora de 12 dentes — ativar para girar uma volta horária"
    }, mechBg);

    // Ready-to-crank inviting pulse halo
    const crankHalo = sv("circle", {
      cx: 0, cy: 0, r: 58,
      fill: "none",
      stroke: "#f4cd7c",
      "stroke-width": "3",
      "stroke-dasharray": "8 6",
      opacity: "0"
    }, crankWrap);
    ui.crankHalo = crankHalo;

    const crankBuilt = buildGearVisual(Z_CRANK, { variant: "crank" });
    crankWrap.appendChild(crankBuilt.root);
    ui.crankRotor = crankBuilt.rotor;
    ui.crankGroup = crankWrap;

    // Transparent generous click target over crank
    sv("circle", { cx: -16, cy: 0, r: 66, fill: "transparent" }, crankWrap);

    // Fixed Crank Brass Plaque below
    const crankPlaque = sv("g", { transform: `translate(${CRANK_POS.x}, ${CRANK_POS.y + 74})` }, mechBg);
    sv("rect", {
      x: -58, y: -12, width: 116, height: 24, rx: 4,
      fill: "rgba(15, 19, 20, 0.88)", stroke: "#a87a38", "stroke-width": "1.2"
    }, crankPlaque);
    const crankLbl = sv("text", {
      x: 0, y: 4.5, "text-anchor": "middle",
      fill: "#f3d494", "font-family": "Marcellus, Georgia, serif", "font-size": "12.5", "font-weight": "700"
    }, crankPlaque);
    crankLbl.textContent = "MANIVELA · +1↻";

    crankWrap.addEventListener("click", () => triggerCrank());
    crankWrap.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); triggerCrank(); }
    });

    // Fixed Output Sun Wheel (16 teeth) at right (736, 310)
    const sunWrap = sv("g", { transform: `translate(${SUN_POS.x}, ${SUN_POS.y})` }, mechBg);
    const sunBuilt = buildGearVisual(Z_OUT, { variant: "sun" });
    sunWrap.appendChild(sunBuilt.root);
    ui.sunRotor = sunBuilt.rotor;

    // Output Sun Brass Plaque below (clean, no redundant right-edge SAÍDA circle!)
    const sunPlaque = sv("g", { transform: `translate(${SUN_POS.x}, ${SUN_POS.y + 82})` }, mechBg);
    sv("rect", {
      x: -70, y: -13, width: 140, height: 26, rx: 4,
      fill: "rgba(15, 19, 20, 0.9)", stroke: "#b8863e", "stroke-width": "1.3"
    }, sunPlaque);
    const sunLbl = sv("text", {
      x: 0, y: 5, "text-anchor": "middle",
      fill: "#f8dfa6", "font-family": "Marcellus, Georgia, serif", "font-size": "14", "font-weight": "700"
    }, sunPlaque);
    sunLbl.textContent = "SOL · 16 DENTES";

    /* --- 4. Interactive Pin Sockets (A, B, C, D) --- */
    const socketLayer = sv("g", { class: "eng-pin-sockets" }, svg);
    PIN_IDS.forEach(pinId => {
      const p = PIN_POS[pinId];
      const g = sv("g", {
        class: "eng-pin-socket",
        transform: `translate(${p.x}, ${p.y})`,
        cursor: "pointer",
        role: "button",
        tabindex: "0",
        "data-pin": pinId
      }, socketLayer);

      // Selection / Drop target highlight ring
      const highlight = sv("circle", {
        cx: 0, cy: 0, r: 58,
        fill: "rgba(240, 198, 120, 0.08)",
        stroke: "#f5d080",
        "stroke-width": "2.6",
        "stroke-dasharray": "7 5",
        opacity: "0"
      }, g);

      // Recessed socket base plate
      sv("circle", {
        cx: 0, cy: 0, r: 34,
        fill: "rgba(12, 16, 17, 0.85)",
        stroke: p.plane === "front" ? "rgba(116, 186, 168, 0.55)" : "rgba(214, 164, 86, 0.55)",
        "stroke-width": "1.8"
      }, g);
      sv("circle", {
        cx: 0, cy: 0, r: 23,
        fill: "none",
        stroke: "rgba(214, 164, 86, 0.28)",
        "stroke-width": "1",
        "stroke-dasharray": "3 3"
      }, g);

      // Center steel spindle post
      sv("circle", {
        cx: 0, cy: 0, r: 10.5,
        fill: "url(#eng-bronze-rim)",
        stroke: "#261606",
        "stroke-width": "1.5"
      }, g);
      sv("circle", { cx: 0, cy: 0, r: 4, fill: "#1a1108" }, g);

      // Single crisp hammered-bronze Pin Medallion outside rim (ZERO duplicate "PINO A / PINO A" labels!)
      const emptyLbl = sv("g", { opacity: "0" }, g); // kept as no-op placeholder so existing renderAll calls stay clean
      const pillG = sv("g", { transform: `translate(${p.badgeDx}, ${p.badgeDy})` }, g);
      sv("circle", {
        cx: 0, cy: 0, r: 17,
        fill: p.plane === "front" ? "#112824" : "#24190c",
        stroke: p.plane === "front" ? "#7cd2bc" : "#e5b25d",
        "stroke-width": "1.8",
        filter: "url(#f-cast-shadow)"
      }, pillG);
      const pillT = sv("text", {
        x: 0, y: 6,
        "text-anchor": "middle",
        fill: p.plane === "front" ? "#d6faf0" : "#fff0cc",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "17.5",
        "font-weight": "700"
      }, pillG);
      pillT.textContent = p.short;

      // Live rotation direction indicator badge (shown after cranking, cleanly beneath each pin badge)
      const dirT = sv("text", {
        x: p.badgeDx,
        y: p.badgeDy + 32,
        "text-anchor": "middle",
        fill: "#f5d48a",
        "font-family": "Alegreya Sans, sans-serif",
        "font-size": "18",
        "font-weight": "700",
        opacity: "0"
      }, g);
      ui.dirBadges[pinId] = dirT;

      // Seated gear container (populated dynamically)
      const slotGear = sv("g", { class: "eng-slot-gear" }, g);

      // Generous invisible pointer hit target (r = 62 -> >= 44px even at 375px mobile!)
      const hit = sv("circle", { cx: 0, cy: 0, r: 62, fill: "transparent" }, g);

      ui.pins[pinId] = { g, highlight, emptyLbl, slotGear, hit };

      // Pointer & keyboard handlers
      g.addEventListener("pointerdown", e => onPinPointerDown(pinId, e));
      g.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handlePinActivate(pinId);
        } else if (e.key === "Escape") {
          clearSelection();
        }
      });
    });

    /* --- 5. Lower Carved Wooden Storage Ledge (y = 492..624, clean spacious cradles, zero colliding side text!) --- */
    const trayG = sv("g", { class: "eng-storage-tray" }, svg);
    sv("rect", {
      x: 92, y: 492, width: 776, height: 130, rx: 7,
      fill: "url(#eng-wood-tray)",
      stroke: "#a6783a",
      "stroke-width": "1.8",
      filter: "url(#f-cast-shadow)"
    }, trayG);
    sv("rect", {
      x: 98, y: 498, width: 764, height: 118, rx: 5,
      fill: "none",
      stroke: "rgba(235, 188, 108, 0.24)",
      "stroke-width": "1"
    }, trayG);

    // 4 Carved Recessed Circular Cradles (NO ghost duplicate numbers, NO overlapping side labels!)
    GEARS.forEach(teeth => {
      const pos = TRAY_POS[teeth];
      const cg = sv("g", {
        class: "eng-cradle",
        transform: `translate(${pos.x}, ${pos.y})`,
        cursor: "pointer",
        role: "button",
        tabindex: "0",
        "data-teeth": String(teeth)
      }, trayG);

      // Recessed dark felt/slate cradle well (sized for larger TRAY_SCALE = 0.84)
      sv("circle", {
        cx: 0, cy: 0, r: 52,
        fill: "#0d0f10",
        stroke: "rgba(188, 140, 68, 0.42)",
        "stroke-width": "1.6"
      }, cg);
      sv("circle", {
        cx: 0, cy: 0, r: 36,
        fill: "none",
        stroke: "rgba(255, 224, 168, 0.08)",
        "stroke-width": "1"
      }, cg);
      // Small empty center wooden peg (zero duplicate numbers!)
      sv("circle", {
        cx: 0, cy: 0, r: 6.5,
        fill: "#2a1c0f",
        stroke: "rgba(196, 148, 76, 0.4)",
        "stroke-width": "1.1"
      }, cg);

      // Selection highlight halo
      const selRing = sv("circle", {
        cx: 0, cy: 0, r: 50,
        fill: "rgba(246, 206, 122, 0.1)",
        stroke: "#f6d483",
        "stroke-width": "2.6",
        "stroke-dasharray": "6 4",
        opacity: "0"
      }, cg);

      // Seated-in-tray gear container
      const gearHolder = sv("g", { class: "eng-tray-gear-holder" }, cg);
      const built = buildGearVisual(teeth, { variant: "bronze", scale: TRAY_SCALE });
      gearHolder.appendChild(built.root);

      // Generous invisible touch target (r = 58)
      sv("circle", { cx: 0, cy: 0, r: 58, fill: "transparent" }, cg);

      ui.cradles[teeth] = { g: cg, selRing, gearHolder };

      cg.addEventListener("pointerdown", e => onTrayPointerDown(teeth, e));
      cg.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleTrayActivate(teeth);
        } else if (e.key === "Escape") {
          clearSelection();
        }
      });
    });

    /* --- 6. Top Floating Drag Layer --- */
    ui.dragLayer = sv("g", { class: "eng-drag-layer", "pointer-events": "none" }, svg);
  }

  /* ==================== COORDINATE CONVERSION ==================== */
  function clientToSvg(clientX, clientY) {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 480, y: 330 };
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  /* ==================== STATE MUTATION HELPERS ==================== */
  function findPinOfGear(teeth) {
    return PIN_IDS.find(pid => pins[pid] === teeth) || null;
  }

  function isGearInTray(teeth) {
    return !findPinOfGear(teeth);
  }

  function resetMechanicalAngles() {
    cancelAnimation();
    hasCranked = false;
    angles = { crank: 0, A: 0, B: 0, C: 0, D: 0, sun: 0, lua: 0, mare: 0, sol: 0 };
  }

  function clearSelection() {
    if (!selected) return;
    selected = null;
    renderAll();
  }

  function seatGearOnPin(teeth, targetPin) {
    const prevPin = findPinOfGear(teeth);
    const existing = pins[targetPin];

    if (prevPin === targetPin) {
      // Tapping same seated pin returns gear to tray if triggered intentionally
      return;
    }

    resetMechanicalAngles();
    if (prevPin) {
      // Swap between two pins
      pins[targetPin] = teeth;
      pins[prevPin] = existing || null;
    } else {
      // From tray onto pin (existing gear returns to tray)
      pins[targetPin] = teeth;
    }
    selected = null;
    foley.bronzeClink(0.95 + (teeth / 24) * 0.25);
    renderAll();

    const placedCount = PIN_IDS.filter(p => pins[p] !== null).length;
    if (placedCount === 4) {
      setStatus("eng-status", "info", "Todas as 4 engrenagens estão encaixadas! Clique em \"Girar Manivela (+1 Volta)\" ou toque na manivela para testar.");
    } else {
      setStatus("eng-status", "info", `Engrenagem de ${teeth} dentes encaixada no ${PIN_POS[targetPin].label}. Encaixe as demais ou gire a manivela para testar.`);
    }
  }

  function removeGearFromPin(pinId) {
    const teeth = pins[pinId];
    if (!teeth) return;
    resetMechanicalAngles();
    pins[pinId] = null;
    selected = null;
    foley.bronzeClink(0.84);
    renderAll();
    setStatus("eng-status", "info", `Engrenagem de ${teeth} dentes devolvida à bandeja de madeira.`);
  }

  /* ==================== TAP / KEYBOARD INTERACTION ==================== */
  function handleTrayActivate(teeth) {
    if (cranking) return;
    if (!isGearInTray(teeth)) {
      // Clicking an empty cradle while holding a seated gear returns that seated gear to tray!
      if (selected && selected.kind === "pin") {
        removeGearFromPin(selected.pinId);
      }
      return;
    }
    if (selected && selected.kind === "tray" && selected.teeth === teeth) {
      selected = null;
      foley.ratchetClick();
      renderAll();
      return;
    }
    selected = { kind: "tray", teeth };
    foley.bronzeClink(1.12);
    renderAll();
    setStatus("eng-status", "info", `Engrenagem de ${teeth} dentes selecionada. Toque em um pino (A, B, C ou D) para encaixá-la.`);
  }

  function handlePinActivate(pinId) {
    if (cranking) return;
    const seated = pins[pinId];

    if (!selected) {
      if (seated) {
        selected = { kind: "pin", pinId };
        foley.bronzeClink(1.05);
        renderAll();
        setStatus("eng-status", "info", `${PIN_POS[pinId].label} (${seated} dentes) selecionado. Toque em outro pino para trocar, no mesmo pino para retirar, ou na bandeja.`);
      } else {
        foley.ratchetClick();
        setStatus("eng-status", "info", `Selecione primeiro uma engrenagem da bandeja (8, 12, 18 ou 24 dentes) para encaixar no ${PIN_POS[pinId].label}.`);
      }
      return;
    }

    if (selected.kind === "tray") {
      seatGearOnPin(selected.teeth, pinId);
      return;
    }

    if (selected.kind === "pin") {
      if (selected.pinId === pinId) {
        removeGearFromPin(pinId);
      } else {
        const fromTeeth = pins[selected.pinId];
        if (fromTeeth) seatGearOnPin(fromTeeth, pinId);
      }
    }
  }

  /* ==================== POINTER DRAG-AND-DROP ==================== */
  function startDragTracking(source, teeth, e) {
    if (cranking || (e.button !== undefined && e.button !== 0)) return;
    const startSvg = clientToSvg(e.clientX, e.clientY);
    drag = {
      source, // { kind: "tray", teeth } | { kind: "pin", pinId }
      teeth,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      curSvg: startSvg,
      active: false,
      hoverPin: null,
      ghost: null
    };
    try { svg.setPointerCapture(e.pointerId); } catch {}
  }

  function onTrayPointerDown(teeth, e) {
    if (cranking) return;
    if (!isGearInTray(teeth)) {
      if (selected && selected.kind === "pin") {
        e.preventDefault();
        removeGearFromPin(selected.pinId);
      }
      return;
    }
    e.preventDefault();
    startDragTracking({ kind: "tray", teeth }, teeth, e);
  }

  function onPinPointerDown(pinId, e) {
    if (cranking) return;
    const seated = pins[pinId];
    if (!seated) {
      e.preventDefault();
      handlePinActivate(pinId);
      return;
    }
    e.preventDefault();
    startDragTracking({ kind: "pin", pinId }, seated, e);
  }

  function findNearestPin(x, y) {
    let best = null;
    let bestD = 76;
    for (const pid of PIN_IDS) {
      const d = Math.hypot(x - PIN_POS[pid].x, y - PIN_POS[pid].y);
      if (d < bestD) {
        bestD = d;
        best = pid;
      }
    }
    return best;
  }

  function onSvgPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
    const pos = clientToSvg(e.clientX, e.clientY);
    drag.curSvg = pos;

    if (!drag.active && dist >= 7) {
      drag.active = true;
      selected = null;
      // Build floating lifted gear ghost
      ui.dragLayer.replaceChildren();
      const ghostWrap = sv("g", {
        transform: `translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`,
        filter: "url(#f-cast-shadow-deep)",
        opacity: "0.94"
      }, ui.dragLayer);
      const built = buildGearVisual(drag.teeth, { variant: "bronze", scale: 1.04 });
      ghostWrap.appendChild(built.root);
      drag.ghost = ghostWrap;
      foley.paperLift();
      renderAll();
    }

    if (drag.active && drag.ghost) {
      drag.ghost.setAttribute("transform", `translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`);
      const nextHover = findNearestPin(pos.x, pos.y);
      if (nextHover !== drag.hoverPin) {
        drag.hoverPin = nextHover;
        updateHighlightRings();
      }
    }
  }

  function onSvgPointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    ui.dragLayer.replaceChildren();
    try { svg.releasePointerCapture(e.pointerId); } catch {}

    if (!d.active) {
      // Treated as a clean tap/click
      if (d.source.kind === "tray") handleTrayActivate(d.teeth);
      else handlePinActivate(d.source.pinId);
      return;
    }

    const pos = clientToSvg(e.clientX, e.clientY);
    const dropPin = findNearestPin(pos.x, pos.y);
    if (dropPin) {
      if (d.source.kind === "pin" && d.source.pinId === dropPin) {
        renderAll();
      } else {
        seatGearOnPin(d.teeth, dropPin);
      }
      return;
    }

    // Dropped onto lower wooden tray -> return seated gear to tray
    if (d.source.kind === "pin" && pos.y >= 475) {
      removeGearFromPin(d.source.pinId);
      return;
    }

    // Otherwise smoothly snap back
    foley.ratchetClick();
    renderAll();
  }

  svg.addEventListener("pointermove", onSvgPointerMove);
  svg.addEventListener("pointerup", onSvgPointerUp);
  svg.addEventListener("pointercancel", onSvgPointerUp);

  /* ==================== REAL-TIME CRANK ANIMATION (1.4s CUBIC EASE-IN-OUT) ==================== */
  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function cancelAnimation() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    cranking = false;
    const btn = $("eng-crank");
    if (btn) btn.disabled = false;
  }

  function applyLiveRotations(train, u) {
    const crankDeg = 360 * u;
    const w1Deg = fracToDeg(train.lua) * u;
    const w2Deg = fracToDeg(train.mare) * u;
    const w3Deg = fracToDeg(train.sol) * u;

    angles.crank = crankDeg;
    angles.A = pins.A ? w1Deg : 0;
    angles.B = (pins.A && pins.B) ? w1Deg : 0;
    angles.C = (pins.A && pins.B && pins.C) ? w2Deg : 0;
    angles.D = (pins.A && pins.B && pins.C && pins.D) ? w2Deg : 0;
    angles.sun = (pins.A && pins.B && pins.C && pins.D) ? w3Deg : 0;
    angles.lua = train.lua ? w1Deg : 0;
    angles.mare = train.mare ? w2Deg : 0;
    angles.sol = train.sol ? w3Deg : 0;

    // Spin fixed crank and fixed sun wheel
    if (ui.crankRotor) ui.crankRotor.setAttribute("transform", `rotate(${angles.crank.toFixed(2)})`);
    if (ui.sunRotor) ui.sunRotor.setAttribute("transform", `rotate(${angles.sun.toFixed(2)})`);

    // Spin seated gears on pins
    PIN_IDS.forEach(pid => {
      const slot = ui.pins[pid];
      if (slot && slot.rotor) {
        slot.rotor.setAttribute("transform", `rotate(${angles[pid].toFixed(2)})`);
      }
    });

    // Sweep astronomical dial hands & glowing swept arcs
    ["lua", "mare", "sol"].forEach(k => {
      const dial = ui.dials[k];
      if (!dial) return;
      const deg = angles[k];
      dial.hand.setAttribute("transform", `rotate(${deg.toFixed(2)})`);
      dial.sweepArc.setAttribute("d", train[k] ? dialArcPath(DIAL_POS[k].r - 20, deg) : "");
    });
  }

  function triggerCrank() {
    if (cranking) return;
    selected = null;
    const train = computeTrain(pins);

    if (!pins.A) {
      foley.ratchetClick();
      setStatus("eng-status", "warn", "O Pino A está vazio — a manivela gira em falso! Encaixe ao menos uma engrenagem no Pino A para transmitir movimento.");
      // Still animate a brief free-spin of the crank alone so it feels responsive!
    }

    cancelAnimation();
    cranking = true;
    crankCount++;
    const btn = $("eng-crank");
    if (btn) btn.disabled = true;

    renderAll();

    if (REDUCED_MOTION()) {
      applyLiveRotations(train, 1);
      finishCrank(train);
      return;
    }

    const duration = 1400;
    const startTs = performance.now();
    let lastTickIdx = -1;

    function step(now) {
      if (!tabActive) {
        cancelAnimation();
        return;
      }
      const rawT = Math.min(1, (now - startTs) / duration);
      const u = easeInOutCubic(rawT);
      applyLiveRotations(train, u);

      // Rhythmic mechanical brass ratchet clicks synchronized to crank angle (12 teeth!)
      const tickIdx = Math.floor(u * 12);
      if (tickIdx > lastTickIdx && tickIdx < 12) {
        lastTickIdx = tickIdx;
        foley.ratchetClick();
      }

      if (rawT < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        rafId = null;
        finishCrank(train);
      }
    }

    rafId = requestAnimationFrame(step);
  }

  function finishCrank(train) {
    cranking = false;
    hasCranked = true;
    const btn = $("eng-crank");
    if (btn) btn.disabled = false;

    const allMatched = train.allPlaced && train.matches.lua && train.matches.mare && train.matches.sol;

    renderAll();

    if (allMatched) {
      foley.crystalChime();
      setStatus(
        "eng-status",
        "ok",
        "Perfeito! Os três astros alinharam exatamente: Lua = −1/2, Maré = +1/3 e Sol = −1/6 de volta. O Mecanismo de Anticítera destravou!"
      );
      if (!solved) {
        solved = true;
        markSolved("engrenagem");
      }
      renderVictory(
        "eng-victory",
        "engrenagem",
        "Mecanismo de Anticítera Calibrado!",
        "Os quatro trens de bronze travam em harmonia perfeita:\n" +
        "• Eixo I (Lua): Pino A = 24 dentes → −12/24 = −1/2 volta (anti-horária).\n" +
        "• Eixo II (Maré): Pino B = 12 e Pino C = 18 → +(1/2) × (12/18) = +1/3 volta (horária).\n" +
        "• Saída (Sol): Pino D = 8 contra a Roda Solar de 16 → −(1/3) × (8/16) = −1/6 volta (anti-horária).",
        () => resetAll()
      );
      return;
    }

    // Play tactile feedback depending on how many dials matched
    const matchCount = [train.matches.lua, train.matches.mare, train.matches.sol].filter(Boolean).length;
    if (matchCount > 0) foley.bronzeClink(1.22);
    else foley.stoneThud();

    const parts = [
      `Lua: ${fmtFrac(train.lua)}${train.matches.lua ? " ✓" : " (alvo −1/2)"}`,
      `Maré: ${fmtFrac(train.mare)}${train.matches.mare ? " ✓" : " (alvo +1/3)"}`,
      `Sol: ${fmtFrac(train.sol)}${train.matches.sol ? " ✓" : " (alvo −1/6)"}`
    ];
    if (!train.allPlaced) {
      setStatus("eng-status", "warn", `Teste parcial (+1 volta): ${parts.join(" · ")}. Encaixe todas as 4 engrenagens para completar a transmissão.`);
    } else {
      setStatus("eng-status", "warn", `Resultado (+1 volta): ${parts.join(" · ")}. Ajuste as engrenagens e gire novamente.`);
    }
  }

  /* ==================== RENDERING & VISUAL UPDATES ==================== */
  function updateHighlightRings() {
    const hoverPin = drag && drag.active ? drag.hoverPin : null;
    PIN_IDS.forEach(pid => {
      const slot = ui.pins[pid];
      const isSelected = selected && selected.kind === "pin" && selected.pinId === pid;
      const isTargetable = (selected !== null) || (drag && drag.active);
      const isHover = hoverPin === pid;

      if (isHover || isSelected) {
        slot.highlight.setAttribute("opacity", "1");
        slot.highlight.setAttribute("stroke", isHover ? "#63e5ad" : "#ffe090");
        slot.highlight.setAttribute("stroke-width", "3.2");
      } else if (isTargetable) {
        slot.highlight.setAttribute("opacity", "0.52");
        slot.highlight.setAttribute("stroke", "#d8a450");
        slot.highlight.setAttribute("stroke-width", "2");
      } else {
        slot.highlight.setAttribute("opacity", "0");
      }
    });

    GEARS.forEach(teeth => {
      const cr = ui.cradles[teeth];
      const isSel = selected && selected.kind === "tray" && selected.teeth === teeth;
      cr.selRing.setAttribute("opacity", isSel ? "1" : "0");
    });
  }

  function renderAll() {
    const train = computeTrain(pins);
    const placedCount = PIN_IDS.filter(p => pins[p] !== null).length;

    // 1. Update Stat Pill
    const statEl = $("eng-stat");
    if (statEl) {
      if (solved && hasCranked && train.allPlaced && train.matches.lua && train.matches.mare && train.matches.sol) {
        statEl.textContent = "Calibrado · 3/3 astros ✓";
      } else if (hasCranked) {
        const hits = [train.matches.lua, train.matches.mare, train.matches.sol].filter(Boolean).length;
        statEl.textContent = `Engrenagens: ${placedCount}/4 · Alinhados: ${hits}/3`;
      } else {
        statEl.textContent = `Engrenagens: ${placedCount}/4`;
      }
    }

    // 2. Render Tray Cradles (NO ghost duplicate numbers when seated or being dragged!)
    GEARS.forEach(teeth => {
      const cr = ui.cradles[teeth];
      const inTray = isGearInTray(teeth);
      const beingDragged = drag && drag.active && drag.source.kind === "tray" && drag.teeth === teeth;
      cr.gearHolder.setAttribute("visibility", (inTray && !beingDragged) ? "visible" : "hidden");
      cr.g.setAttribute(
        "aria-label",
        inTray
          ? `Engrenagem de ${teeth} dentes na bandeja`
          : `Berço vazio da bandeja${selected && selected.kind === "pin" ? " — ativar para devolver peça" : ""}`
      );
    });

    // 3. Render Pin Sockets & Seated Gears
    PIN_IDS.forEach(pid => {
      const slot = ui.pins[pid];
      const teeth = pins[pid];
      const pInfo = PIN_POS[pid];
      const beingDragged = drag && drag.active && drag.source.kind === "pin" && drag.source.pinId === pid;

      slot.slotGear.replaceChildren();
      slot.rotor = null;

      if (teeth && !beingDragged) {
        slot.emptyLbl.setAttribute("opacity", "0");
        const variant = pInfo.plane === "front" ? "verdigris" : "bronze";
        const built = buildGearVisual(teeth, { variant });
        built.rotor.setAttribute("transform", `rotate(${angles[pid].toFixed(2)})`);
        slot.slotGear.appendChild(built.root);
        slot.rotor = built.rotor;
        slot.g.setAttribute("aria-label", `${pInfo.label} (${pInfo.axle === 1 ? "Eixo da Lua" : "Eixo da Maré"}) — engrenagem de ${teeth} dentes`);
      } else {
        slot.emptyLbl.setAttribute("opacity", "1");
        slot.g.setAttribute("aria-label", `${pInfo.label} (${pInfo.axle === 1 ? "Eixo da Lua" : "Eixo da Maré"}) — vazio`);
      }

      // Direction badge after cranking
      const dirEl = ui.dirBadges[pid];
      if (hasCranked && teeth) {
        const w = pInfo.axle === 1 ? train.lua : train.mare;
        if (w) {
          dirEl.textContent = w.n > 0 ? "↻" : "↺";
          dirEl.setAttribute("fill", w.n > 0 ? "#f6cd7a" : "#7ee0c0");
          dirEl.setAttribute("opacity", "0.95");
        } else {
          dirEl.setAttribute("opacity", "0");
        }
      } else {
        dirEl.setAttribute("opacity", "0");
      }
    });

    // 4. Update Mesh Rails & Coaxial Shaft Glows
    const setMeshActive = (key, active) => {
      const m = ui.meshLinks[key];
      if (!m) return;
      m.line.setAttribute("stroke", active ? "rgba(244, 200, 112, 0.72)" : "rgba(218, 169, 86, 0.22)");
      m.pip.setAttribute("fill", active ? "#f4c974" : "#261d10");
    };
    setMeshActive("crankA", Boolean(pins.A));
    setMeshActive("BC", Boolean(pins.A && pins.B && pins.C));
    setMeshActive("DSun", Boolean(pins.A && pins.B && pins.C && pins.D));

    if (ui.shafts.axle1) {
      ui.shafts.axle1.glowBar.setAttribute("stroke", pins.A ? (hasCranked && train.matches.lua ? "#5ee2a8" : "#d99f46") : "#2d1d09");
    }
    if (ui.shafts.axle2) {
      ui.shafts.axle2.glowBar.setAttribute("stroke", (pins.A && pins.B && pins.C) ? (hasCranked && train.matches.mare ? "#5ee2a8" : "#d99f46") : "#2d1d09");
    }

    // 5. Update Capillary Rods & Astronomical Dials
    ["lua", "mare", "sol"].forEach(k => {
      const dial = ui.dials[k];
      const rod = ui.rods[k];
      const f = train[k];
      const matched = hasCranked && train.matches[k];
      const testedWrong = hasCranked && f && !train.matches[k];

      if (rod) {
        rod.setAttribute("stroke", matched ? "#5ee2a8" : (hasCranked && f) ? "#e8aa4d" : f ? "#9c7840" : "#4b391e");
      }

      if (dial) {
        dial.halo.setAttribute("opacity", matched ? "0.92" : "0");
        dial.plaqueBg.setAttribute("stroke", matched ? "#5ee2a8" : testedWrong ? "#cf6b4a" : "#a5793a");
        dial.plaqueBg.setAttribute("fill", matched ? "#0e261d" : "#111718");

        if (hasCranked) {
          dial.valT.textContent = f ? (matched ? `${fmtFrac(f)} ✓` : fmtFrac(f)) : "—";
          dial.valT.setAttribute("fill", matched ? "#72f0b8" : testedWrong ? "#f4a17e" : "#8b8375");
          dial.sweepArc.setAttribute("stroke", matched ? "#5ee2a8" : "#e8aa4d");
          dial.sweepArc.setAttribute("d", f ? dialArcPath(DIAL_POS[k].r - 20, angles[k]) : "");
          dial.hand.setAttribute("transform", `rotate(${angles[k].toFixed(2)})`);
        } else {
          dial.valT.textContent = f ? "pronto" : "—";
          dial.valT.setAttribute("fill", f ? "#d4ba88" : "#787266");
          dial.sweepArc.setAttribute("d", "");
          dial.hand.setAttribute("transform", "rotate(0)");
        }
      }
    });

    // 6. Fixed Crank & Sun rotors + Ready halo
    if (ui.crankRotor) ui.crankRotor.setAttribute("transform", `rotate(${angles.crank.toFixed(2)})`);
    if (ui.sunRotor) ui.sunRotor.setAttribute("transform", `rotate(${angles.sun.toFixed(2)})`);
    if (ui.crankHalo) {
      ui.crankHalo.setAttribute("opacity", (placedCount === 4 && !hasCranked && !cranking) ? "0.78" : "0");
    }

    updateHighlightRings();
  }

  /* ==================== BUTTON CONTROLS ==================== */
  function clearGears() {
    if (cranking) return;
    resetMechanicalAngles();
    pins = { A: null, B: null, C: null, D: null };
    selected = null;
    foley.bronzeClink(0.78);
    renderAll();
    setStatus("eng-status", "info", "Todas as engrenagens foram recolhidas à bandeja de madeira.");
  }

  function resetAll() {
    cancelAnimation();
    pins = { A: null, B: null, C: null, D: null };
    selected = null;
    hintCount = 0;
    crankCount = 0;
    hasCranked = false;
    angles = { crank: 0, A: 0, B: 0, C: 0, D: 0, sun: 0, lua: 0, mare: 0, sol: 0 };
    const v = $("eng-victory");
    if (v) v.hidden = true;
    renderHints("eng-hints", "eng-hint", HINTS, 0);
    renderAll();
    setStatus("eng-status", "info", "Toque (ou arraste) cada engrenagem da bandeja de madeira para um pino A, B, C ou D e gire a manivela para testar as razões.");
  }

  $("eng-crank").addEventListener("click", triggerCrank);
  $("eng-clear").addEventListener("click", clearGears);
  $("eng-reset").addEventListener("click", () => { foley.stoneThud(); resetAll(); });
  $("eng-hint").addEventListener("click", () => {
    if (hintCount < HINTS.length) {
      hintCount++;
      foley.paperSnap();
      renderHints("eng-hints", "eng-hint", HINTS, hintCount);
    }
  });

  // Global keyboard shortcut while tab is active (Escape clears selection)
  window.addEventListener("keydown", e => {
    if (!tabActive) return;
    if (e.key === "Escape" && selected) {
      clearSelection();
    }
  });

  /* ==================== INIT & TAB LIFECYCLE ==================== */
  buildScene();
  renderHints("eng-hints", "eng-hint", HINTS, 0);
  renderAll();

  registerTabHook("engrenagem", active => {
    tabActive = active;
    if (!active && cranking) {
      cancelAnimation();
      renderAll();
    }
  });
})();

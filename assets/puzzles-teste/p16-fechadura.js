/* Puzzle 16 — A Fechadura (Improviso · Mecanismo de Pinos)
 * Cutaway pin-tumbler lock cross-section with helical springs, varied key/driver
 * pin heights, engraved shear line, tension wrench, and steel lockpick (gazua).
 * Supports 3 themes: ferro (cadeado de cela), bronze (baú antigo), madeira (tranca de casa).
 * Levels: 4 pins; 5 pins; 6 pins with 1 spool/false-set pin that catches before the shear line.
 * 3rd failure bends the lockpick visually and appends "gazua torta" to the copyable result line.
 */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook, registerConfigHook, getConfig, mulberry32, hashSeed } = CORE;

  const svg = $("fec-svg");
  const canvas = $("fec-canvas");
  if (!svg || !canvas) return;
  const ctx = canvas.getContext("2d");

  const reducedMotionMQ = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => Boolean(reducedMotionMQ && reducedMotionMQ.matches);

  const THEMES = {
    ferro: {
      kicker: "Improviso · Cadeado de Cela (Ferro)",
      brief: "Cadeado pesado de cela em corte. Teste cada pino para sentir qual trava e treme sob tensão, então empurre-o até a linha de corte.",
      bgHref: "./assets/puzzles-teste/camara-espelhos.jpg",
      bgTint: "rgba(12,16,20,0.62)",
      bodyTop: "#5a636b", bodyMid: "#383f46", bodyBot: "#1e2226", bodyStroke: "#8a949c",
      plugTop: "#707880", plugBot: "#2a2f34",
      pinKeyTop: "#d6dbe0", pinKeyBot: "#737a82",
      pinDrvTop: "#b89658", pinDrvBot: "#634c23",
      rivet: "#8c969e",
      shearColor: "#f2c672"
    },
    bronze: {
      kicker: "Improviso · Baú Antigo (Bronze)",
      brief: "Fechadura de baú antigo em corte. Sinta qual pino resiste e treme antes de empurrá-lo até a linha de corte na ordem certa.",
      bgHref: "./assets/puzzles-teste/mesa-disco.jpg",
      bgTint: "rgba(24,16,8,0.52)",
      bodyTop: "#c89546", bodyMid: "#825720", bodyBot: "#42290c", bodyStroke: "#f0c878",
      plugTop: "#b5843c", plugBot: "#4d300f",
      pinKeyTop: "#f7de9c", pinKeyBot: "#9e6f28",
      pinDrvTop: "#70a89b", pinDrvBot: "#2b544c",
      rivet: "#f2cc7c",
      shearColor: "#ffe49e"
    },
    madeira: {
      kicker: "Improviso · Tranca de Casa (Madeira)",
      brief: "Tranca reforçada de madeira em corte. Descubra qual pino prende sob tensão e empurre-o até a linha de corte.",
      bgHref: "./assets/puzzles-teste/mapa-mesa-madeira.jpg",
      bgTint: "rgba(26,15,7,0.48)",
      bodyTop: "#9a6334", bodyMid: "#663e1c", bodyBot: "#361e0c", bodyStroke: "#d19b5e",
      plugTop: "#7d4f28", plugBot: "#3b220e",
      pinKeyTop: "#e6c387", pinKeyBot: "#8a6230",
      pinDrvTop: "#9ea4ab", pinDrvBot: "#4d5258",
      rivet: "#9e988e",
      shearColor: "#ffd98c"
    }
  };

  /* ==================== GENERATOR & ORDER SOLVER ==================== */
  function generateFechaduraConfig(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `fechadura:n${nivel}`));
    const count = nivel === 1 ? 4 : nivel === 2 ? 5 : 6;

    // Permutation of 0..count-1 defining binding order
    const order = Array.from({ length: count }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }

    // Distinct key-pin cut depths (in px) so pins look physically realistic & varied
    const cuts = [];
    const cutPool = [58, 72, 86, 64, 78, 92];
    for (let i = 0; i < count; i++) {
      cuts.push(cutPool[(i + Math.floor(rng() * 3)) % cutPool.length]);
    }

    // Level 3: one interior pin in the binding order is a spool (pino falso) that catches BEFORE the shear line
    let spoolPin = -1;
    if (nivel === 3) {
      spoolPin = order[2 + Math.floor(rng() * 2)]; // 3rd or 4th in binding sequence
    }

    // Independent solver simulation verifying that following the binding cue solves cleanly in exact steps
    function verifyOrder() {
      let step = 0;
      let spoolHalf = false;
      const setMask = new Array(count).fill(false);
      let guard = 0;
      while (step < count && guard++ < 20) {
        const bindPin = order[step];
        if (setMask[bindPin]) return false;
        if (bindPin === spoolPin && !spoolHalf) {
          spoolHalf = true; // catches before shear line, requires 2nd push
        } else {
          setMask[bindPin] = true;
          spoolHalf = false;
          step++;
        }
      }
      return setMask.every(Boolean);
    }
    if (!verifyOrder()) return null;

    const hints = [
      "Toque em cada pino para testar com a gazua. Os pinos soltos sobem e descem macios; apenas UM pino de cada vez treme, faísca e trava sob tensão.",
      nivel === 3
        ? "Atenção ao pino falso (com cintura estreita): na primeira empurrada ele prende ANTES da linha de corte — perceba que a divisão dele ainda não alcançou a linha e empurre o mesmo pino mais uma vez!"
        : "Depois de sentir qual pino está travando, toque no botão \"Empurrar pino até a linha\" (ou toque uma segunda vez no mesmo pino) para encaixá-lo.",
      `Comece testando o pino ${order[0] + 1}: ele é o primeiro a prender sob tensão nesta fechadura.`
    ];

    return { count, order, cuts, spoolPin, hints };
  }

  /* ==================== STATE ==================== */
  let activeCfg = { seed: 4821, nivel: 2, dica: 0, tema: "ferro" };
  let puzzle = null;
  let stepIdx = 0;          // how many pins are fully set on the shear line
  let setPins = [];         // boolean[]
  let spoolCaught = false;  // true when Level 3 spool pin is resting in false-set below shear line
  let probedPin = -1;       // currently probed pin column
  let probeTime = 0;        // animation timer since last probe
  let failures = 0;
  let bentPick = false;
  let touches = 0;
  let hintsShown = 0;
  let won = false;
  let plugTurnAngle = 0;    // subtle rotation feel when spool false-sets or lock opens

  let tabActive = false;
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;
  const sparks = [];

  // Geometry constants
  const SHEAR_Y = 304;
  const PLUG_TOP = 304;
  const PLUG_BOT = 442;
  const BIBLE_TOP = 112;
  let pinXs = [];
  let pinRefs = []; // [{ keyPinG, drvPinG, springPath, vibArcs, statusTxt, rootG }]
  let pickG = null;
  let plugG = null;
  let boltRect = null;

  function currentBindingPin() {
    if (!puzzle || stepIdx >= puzzle.count) return -1;
    return puzzle.order[stepIdx];
  }

  function spawnSparks(x, y, count = 10, color = "#ffd97d") {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const sp = 45 + Math.random() * 95;
      sparks.push({
        x, y,
        vx: Math.cos(a) * sp * (Math.random() < 0.5 ? -1 : 1),
        vy: Math.sin(a) * sp - 25,
        life: 0.42 + Math.random() * 0.3,
        age: 0,
        color
      });
    }
  }

  /* ==================== TRUE 3D HELICAL COIL SPRING HELPER ==================== */
  // Draws realistic overlapping 3D helical spring coils (dark recessed back loops + bright metallic front coils!)
  function renderHelicalSpring(parent, cx, topY, botY, coils = 6, halfW = 14) {
    parent.replaceChildren();
    const span = Math.max(22, botY - topY);
    const pitch = span / coils;
    // Back (recessed shadowed) half-turns first
    for (let i = 0; i < coils; i++) {
      const y0 = topY + i * pitch;
      const y1 = y0 + pitch * 0.52;
      sv("path", {
        d: `M ${(cx - halfW).toFixed(1)},${y0.toFixed(1)} C ${(cx - halfW).toFixed(1)},${(y0 + pitch * 0.35).toFixed(1)} ${(cx + halfW).toFixed(1)},${(y1 - pitch * 0.35).toFixed(1)} ${(cx + halfW).toFixed(1)},${y1.toFixed(1)}`,
        fill: "none", stroke: "#48423a", "stroke-width": "4.2", "stroke-linecap": "round"
      }, parent);
    }
    // Front (sunlit metallic steel) half-turns overlapping on top!
    for (let i = 0; i < coils; i++) {
      const y0 = topY + i * pitch + pitch * 0.45;
      const y1 = Math.min(botY, topY + (i + 1) * pitch);
      sv("path", {
        d: `M ${(cx + halfW).toFixed(1)},${y0.toFixed(1)} C ${(cx + halfW).toFixed(1)},${(y0 + pitch * 0.25).toFixed(1)} ${(cx - halfW).toFixed(1)},${(y1 - pitch * 0.25).toFixed(1)} ${(cx - halfW).toFixed(1)},${y1.toFixed(1)}`,
        fill: "none", stroke: "#1c1915", "stroke-width": "5.4", "stroke-linecap": "round"
      }, parent);
      sv("path", {
        d: `M ${(cx + halfW).toFixed(1)},${y0.toFixed(1)} C ${(cx + halfW).toFixed(1)},${(y0 + pitch * 0.25).toFixed(1)} ${(cx - halfW).toFixed(1)},${(y1 - pitch * 0.25).toFixed(1)} ${(cx - halfW).toFixed(1)},${y1.toFixed(1)}`,
        fill: "none", stroke: "#d9d2c4", "stroke-width": "3.0", "stroke-linecap": "round"
      }, parent);
      sv("path", {
        d: `M ${(cx + halfW * 0.55).toFixed(1)},${(y0 + pitch * 0.14).toFixed(1)} L ${(cx - halfW * 0.45).toFixed(1)},${(y1 - pitch * 0.14).toFixed(1)}`,
        fill: "none", stroke: "#ffffff", "stroke-width": "1.1", "stroke-linecap": "round", opacity: "0.7"
      }, parent);
    }
  }

  /* ==================== CUTAWAY LOCK SVG (THE ROOM MATERIALITY) ==================== */
  function buildScene() {
    svg.replaceChildren();
    const theme = THEMES[activeCfg.tema] || THEMES.ferro;
    const isBronze = activeCfg.tema === "bronze";
    const isWood = activeCfg.tema === "madeira";
    const defs = sv("defs", {}, svg);

    // Hammered metal / pitted iron / carved timber procedural texture filter!
    const matGrain = sv("filter", { id: "fec-mat-grain", x: "0%", y: "0%", width: "100%", height: "100%" }, defs);
    sv("feTurbulence", {
      type: "fractalNoise",
      baseFrequency: isWood ? "0.02 0.18" : "0.09",
      numOctaves: "4", seed: isWood ? "11" : "23", result: "n"
    }, matGrain);
    sv("feColorMatrix", {
      type: "matrix",
      values: isWood
        ? "0 0 0 0 0.12  0 0 0 0 0.06  0 0 0 0 0.02  0 0 0 0.36 0"
        : "0 0 0 0 0.10  0 0 0 0 0.09  0 0 0 0 0.08  0 0 0 0.34 0",
      in: "n", result: "c"
    }, matGrain);
    sv("feComposite", { in: "c", in2: "SourceGraphic", operator: "atop", result: "o" }, matGrain);
    const fm = sv("feMerge", {}, matGrain);
    sv("feMergeNode", { in: "SourceGraphic" }, fm);
    sv("feMergeNode", { in: "o" }, fm);

    const bodyG = sv("linearGradient", { id: "fec-body", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": theme.bodyTop }, bodyG);
    sv("stop", { offset: "48%", "stop-color": theme.bodyMid }, bodyG);
    sv("stop", { offset: "100%", "stop-color": theme.bodyBot }, bodyG);

    const plugGrad = sv("linearGradient", { id: "fec-plug", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": theme.plugTop }, plugGrad);
    sv("stop", { offset: "100%", "stop-color": theme.plugBot }, plugGrad);

    const shaftGrad = sv("linearGradient", { id: "fec-shaft", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#060504" }, shaftGrad);
    sv("stop", { offset: "26%", "stop-color": "#1a1714" }, shaftGrad);
    sv("stop", { offset: "52%", "stop-color": "#26221e" }, shaftGrad);
    sv("stop", { offset: "80%", "stop-color": "#12100d" }, shaftGrad);
    sv("stop", { offset: "100%", "stop-color": "#050403" }, shaftGrad);

    const keyPinG = sv("linearGradient", { id: "fec-keypin", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#24190a" }, keyPinG);
    sv("stop", { offset: "22%", "stop-color": theme.pinKeyBot }, keyPinG);
    sv("stop", { offset: "40%", "stop-color": theme.pinKeyTop }, keyPinG);
    sv("stop", { offset: "58%", "stop-color": "#fff4d4" }, keyPinG);
    sv("stop", { offset: "78%", "stop-color": theme.pinKeyBot }, keyPinG);
    sv("stop", { offset: "100%", "stop-color": "#18120c" }, keyPinG);

    const drvPinG = sv("linearGradient", { id: "fec-drvpin", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#161a19" }, drvPinG);
    sv("stop", { offset: "28%", "stop-color": theme.pinDrvBot }, drvPinG);
    sv("stop", { offset: "48%", "stop-color": theme.pinDrvTop }, drvPinG);
    sv("stop", { offset: "76%", "stop-color": theme.pinDrvBot }, drvPinG);
    sv("stop", { offset: "100%", "stop-color": "#101211" }, drvPinG);

    const steelG = sv("linearGradient", { id: "fec-steel", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#6a7178" }, steelG);
    sv("stop", { offset: "24%", "stop-color": "#d6dde4" }, steelG);
    sv("stop", { offset: "52%", "stop-color": "#879099" }, steelG);
    sv("stop", { offset: "84%", "stop-color": "#454c54" }, steelG);
    sv("stop", { offset: "100%", "stop-color": "#22262a" }, steelG);

    // 1. Atmospheric Background matching theme
    sv("image", {
      href: theme.bgHref, x: 0, y: 0, width: 960, height: 600,
      preserveAspectRatio: "xMidYMid slice"
    }, svg);
    sv("rect", { x: 0, y: 0, width: 960, height: 600, fill: theme.bgTint }, svg);

    // 2. Heavy Forged Cutaway Lock Casing (shifted slightly right so left shear plaque NEVER collides with Pino 1!)
    const housingX = 148;
    const housingW = 636;
    // Deep ambient cast shadow
    sv("rect", { x: housingX + 12, y: BIBLE_TOP - 14, width: housingW, height: 374, rx: 14, fill: "#040302", opacity: "0.72" }, svg);

    // Main cutaway lock housing with hammered/weathered texture!
    sv("rect", {
      x: housingX, y: BIBLE_TOP - 22, width: housingW, height: 368, rx: 12,
      fill: isBronze ? "url(#pat-bronze)" : "url(#fec-body)",
      stroke: "#1c150e", "stroke-width": "3",
      filter: isBronze ? "" : "url(#fec-mat-grain)"
    }, svg);
    if (isBronze) {
      sv("rect", { x: housingX, y: BIBLE_TOP - 22, width: housingW, height: 368, rx: 12, fill: "url(#fec-body)", opacity: "0.62", "pointer-events": "none" }, svg);
    }
    // Machined thick beveled brass/iron rim framing casing
    sv("rect", {
      x: housingX + 5, y: BIBLE_TOP - 17, width: housingW - 10, height: 358, rx: 9,
      fill: "none", stroke: theme.bodyStroke, "stroke-width": "1.6", opacity: "0.55"
    }, svg);
    sv("path", {
      d: `M ${housingX + 12},${BIBLE_TOP + 338} L ${housingX + 12},${BIBLE_TOP - 16} L ${housingX + housingW - 12},${BIBLE_TOP - 16}`,
      fill: "none", stroke: "#fff2cf", "stroke-width": "1.6", opacity: "0.35"
    }, svg);

    // Heavy iron corner reinforcement straps for Madeira theme
    if (isWood) {
      [[housingX, BIBLE_TOP - 22], [housingX + housingW - 36, BIBLE_TOP - 22], [housingX, BIBLE_TOP + 310], [housingX + housingW - 36, BIBLE_TOP + 310]].forEach(([sx, sy]) => {
        sv("rect", { x: sx, y: sy, width: 36, height: 36, rx: 4, fill: "#383634", stroke: "#181614", "stroke-width": "1.8" }, svg);
      });
    }

    // Recessed domed bronze/iron hex-bolts at corners with cast shadows
    [[housingX + 20, 108], [housingX + housingW - 20, 108], [housingX + 20, 434], [housingX + housingW - 20, 434]].forEach(([rx, ry]) => {
      sv("circle", { cx: rx + 2, cy: ry + 2.5, r: 9, fill: "#080604", opacity: "0.65" }, svg);
      sv("circle", { cx: rx, cy: ry, r: 8.5, fill: theme.rivet, stroke: "#1a140d", "stroke-width": "1.8" }, svg);
      sv("line", { x1: rx - 5, y1: ry - 2.5, x2: rx + 5, y2: ry + 2.5, stroke: "#1a140d", "stroke-width": "2" }, svg);
      sv("circle", { cx: rx - 2.5, cy: ry - 2.5, r: 2, fill: "#fff4d6", opacity: "0.6" }, svg);
    });

    // Forged heavy steel deadbolt recessed into a dark mortise pocket on the right wall (NO PowerPoint box!)
    sv("rect", { x: housingX + housingW - 4, y: 204, width: 136, height: 98, rx: 6, fill: "#0a0908", stroke: "#28221b", "stroke-width": "2.2" }, svg);
    boltRect = sv("g", { style: "transition: transform 420ms cubic-bezier(.22,1.2,.36,1)" }, svg);
    sv("path", {
      d: `M ${housingX + housingW - 6},216 L ${housingX + housingW + 108},216 L ${housingX + housingW + 120},228 L ${housingX + housingW + 120},278 L ${housingX + housingW + 108},290 L ${housingX + housingW - 6},290 Z`,
      fill: "url(#fec-steel)", stroke: "#181c20", "stroke-width": "2.4", filter: "url(#fec-mat-grain)"
    }, boltRect);
    // Machined locking grooves on forged deadbolt
    sv("line", { x1: housingX + housingW + 10, y1: 232, x2: housingX + housingW + 106, y2: 232, stroke: "#22262a", "stroke-width": "2.2", opacity: "0.7" }, boltRect);
    sv("line", { x1: housingX + housingW + 10, y1: 274, x2: housingX + housingW + 106, y2: 274, stroke: "#22262a", "stroke-width": "2.2", opacity: "0.7" }, boltRect);
    sv("circle", { cx: housingX + housingW + 96, cy: 253, r: 5, fill: "#282e34", stroke: "#e2eaf0", "stroke-width": "1" }, boltRect);

    // Lower Cylinder Plug Chamber with machined horizontal shear recess
    plugG = sv("g", { style: "transition: transform 220ms ease" }, svg);
    sv("rect", {
      x: housingX + 14, y: PLUG_TOP, width: housingW - 28, height: PLUG_BOT - PLUG_TOP, rx: 5,
      fill: "url(#fec-plug)", stroke: "#14100b", "stroke-width": "2.2", filter: "url(#fec-mat-grain)"
    }, plugG);
    sv("line", { x1: housingX + 16, y1: PLUG_TOP + 2, x2: housingX + housingW - 16, y2: PLUG_TOP + 2, stroke: "#fff0c4", "stroke-width": "1.2", opacity: "0.3" }, plugG);
    // Deep recessed dark keyway channel along lower plug
    sv("rect", {
      x: housingX + 14, y: 392, width: housingW - 28, height: 40, rx: 3,
      fill: "#0b0907", stroke: "#282018", "stroke-width": "1.6"
    }, plugG);

    // Sculpted Forged Steel Tension Wrench hooked at far right of keyway (with shadow & knurled handle!)
    const tw = sv("g", { transform: `translate(${housingX + housingW - 14}, 410)`, "pointer-events": "none" }, svg);
    sv("path", {
      d: "M 4,-4 L 68,-4 Q 84,-4 84,14 L 84,122 L 66,122 L 66,14 L 4,14 Z",
      fill: "#050403", opacity: "0.58", transform: "translate(4,5)"
    }, tw);
    sv("path", {
      d: "M 0,-6 L 66,-6 Q 82,-6 82,12 L 82,120 L 64,120 L 64,12 L 0,12 Z",
      fill: "url(#fec-steel)", stroke: "#181c20", "stroke-width": "2"
    }, tw);
    for (let gy = 54; gy <= 108; gy += 9) {
      sv("line", { x1: 67, y1: gy, x2: 79, y2: gy, stroke: "#2a2f34", "stroke-width": "1.4" }, tw);
    }

    // ENGRAVED SHEAR LINE (Linha de Corte) + CLEAN LEFT MARGIN PLAQUE (ZERO collision with Pino 1!)
    sv("line", {
      x1: housingX - 18, y1: SHEAR_Y, x2: housingX + housingW + 10, y2: SHEAR_Y,
      stroke: theme.shearColor, "stroke-width": "2.8", "stroke-dasharray": "10 6", opacity: "0.94"
    }, svg);
    // Clean engraved brass shear-line plaque seated safely in the left margin (x=14..132, NEVER touching Pino 1!)
    sv("rect", { x: 14, y: SHEAR_Y - 26, width: 114, height: 52, rx: 6, fill: "rgba(18,14,10,0.92)", stroke: theme.shearColor, "stroke-width": "1.6" }, svg);
    sv("polygon", { points: `128,${SHEAR_Y - 8} 144,${SHEAR_Y} 128,${SHEAR_Y + 8}`, fill: theme.shearColor }, svg);
    sv("text", {
      x: 71, y: SHEAR_Y - 4, "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif", "font-size": "15", "font-weight": "700", fill: theme.shearColor
    }, svg).textContent = "LINHA DE";
    sv("text", {
      x: 71, y: SHEAR_Y + 15, "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif", "font-size": "15", "font-weight": "700", fill: theme.shearColor
    }, svg).textContent = "CORTE";

    // 3. Pin Chambers (4, 5, or 6 evenly spaced cylindrical shafts with deep AO & 3D helical springs!)
    const spanW = 524;
    const stepX = spanW / puzzle.count;
    const startX = housingX + (housingW - spanW) / 2 + stepX / 2;
    pinXs = Array.from({ length: puzzle.count }, (_, i) => startX + i * stepX);
    pinRefs = [];

    const chambersLayer = sv("g", { id: "fec-chambers" }, svg);
    for (let i = 0; i < puzzle.count; i++) {
      const cx = pinXs[i];
      const isSpool = i === puzzle.spoolPin;
      const cg = sv("g", {
        cursor: "pointer",
        role: "button",
        tabindex: "0",
        "aria-label": `Pino ${i + 1}`
      }, chambersLayer);

      // Generous invisible touch column (well over 44px on 360px portrait!)
      sv("rect", { x: cx - 42, y: 102, width: 84, height: 420, fill: "transparent" }, cg);

      // Cylindrical pin chamber shaft with genuine interior ambient occlusion shading!
      sv("rect", {
        x: cx - 21, y: BIBLE_TOP + 12, width: 42, height: 292, rx: 4,
        fill: "url(#fec-shaft)", stroke: "#282018", "stroke-width": "1.8"
      }, cg);
      // Machined brass/steel spring-cap plug at top of shaft
      sv("rect", {
        x: cx - 23, y: BIBLE_TOP + 4, width: 46, height: 12, rx: 2,
        fill: theme.rivet, stroke: "#18120c", "stroke-width": "1.6"
      }, cg);

      // 3D Helical Coil Spring group (updated dynamically!)
      const springGroup = sv("g", {}, cg);

      // Lathe-turned Driver Pin (upper pin — deeply machined waisted spool on Level 3!)
      const drvG = sv("g", {}, cg);
      if (isSpool) {
        sv("path", {
          d: "M -16,0 L 16,0 L 16,13 L 7,17 L 7,41 L 16,45 L 16,58 L -16,58 L -16,45 L -7,41 L -7,17 L -16,13 Z",
          fill: "url(#fec-drvpin)", stroke: "#14100b", "stroke-width": "1.8"
        }, drvG);
        sv("line", { x1: -14, y1: 13, x2: 14, y2: 13, stroke: "#ffe2a4", "stroke-width": "1", opacity: "0.45" }, drvG);
        sv("line", { x1: -14, y1: 45, x2: 14, y2: 45, stroke: "#ffe2a4", "stroke-width": "1", opacity: "0.45" }, drvG);
      } else {
        sv("rect", {
          x: -16, y: 0, width: 32, height: 58, rx: 2.5,
          fill: "url(#fec-drvpin)", stroke: "#14100b", "stroke-width": "1.8"
        }, drvG);
      }

      // Lathe-turned Key Pin (lower pin — chamfered bullet tip, crisp metallic specular!)
      const cutH = puzzle.cuts[i];
      const keyG = sv("g", {}, cg);
      sv("path", {
        d: `M -16,0 L 16,0 L 16,${cutH - 13} Q 0,${cutH + 5} -16,${cutH - 13} Z`,
        fill: "url(#fec-keypin)", stroke: "#14100b", "stroke-width": "1.8"
      }, keyG);
      sv("line", { x1: -15, y1: 1.5, x2: 15, y2: 1.5, stroke: "#fff4d4", "stroke-width": "1.2", opacity: "0.7" }, keyG);

      // Tactile vibration / binding cue arcs flanking the pin chamber (non-sound indicator!)
      const vibArcs = sv("g", { opacity: "0", "pointer-events": "none" }, cg);
      sv("path", { d: `M ${cx - 28},${SHEAR_Y - 18} Q ${cx - 36},${SHEAR_Y} ${cx - 28},${SHEAR_Y + 18}`, fill: "none", stroke: "#ffcb6b", "stroke-width": "3", "stroke-linecap": "round" }, vibArcs);
      sv("path", { d: `M ${cx + 28},${SHEAR_Y - 18} Q ${cx + 36},${SHEAR_Y} ${cx + 28},${SHEAR_Y + 18}`, fill: "none", stroke: "#ffcb6b", "stroke-width": "3", "stroke-linecap": "round" }, vibArcs);

      // Large, high-contrast hammered-bronze pin medallion below housing (100% legible at 360px portrait!)
      const badgeBg = sv("rect", {
        x: cx - 34, y: 468, width: 68, height: 52, rx: 8,
        fill: "rgba(20,15,11,0.92)", stroke: "#a87938", "stroke-width": "1.8"
      }, cg);
      const numTxt = sv("text", {
        x: cx, y: 492, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif", "font-size": "20", "font-weight": "700", fill: "#ffe6aa"
      }, cg);
      numTxt.textContent = String(i + 1);
      const statusTxt = sv("text", {
        x: cx, y: 511, "text-anchor": "middle",
        "font-family": "Marcellus, Georgia, serif", "font-size": "13.5", "font-weight": "700", fill: "#b8aa92"
      }, cg);
      statusTxt.textContent = "•";

      const activate = () => onPinTap(i);
      cg.addEventListener("click", activate);
      cg.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); activate(); }
      });

      pinRefs.push({ cx, cutH, isSpool, rootG: cg, springGroup, drvG, keyG, vibArcs, badgeBg, statusTxt });
    }

    // 4. Sculpted Tempered-Steel Lockpick (Gazua) sliding inside keyway (bends visually on 3rd error!)
    pickG = sv("g", { "pointer-events": "none" }, svg);
    renderPickArt();
  }

  function renderPickArt() {
    if (!pickG) return;
    pickG.replaceChildren();
    const px = probedPin >= 0 ? pinXs[probedPin] : 205;
    const py = 414;
    const g = sv("g", { transform: `translate(${px.toFixed(1)}, ${py})` }, pickG);
    // Cast shadow inside dark keyway
    const shaftD = bentPick
      ? `M -760,3 L -48,3 L -24,13 L -8,-10 L 6,-22 L 10,-15 L -6,-1 L -22,20 L -48,11 L -760,11 Z`
      : `M -760,3 L -18,3 L -2,-16 L 8,-19 L 11,-12 L -2,-4 L -16,11 L -760,11 Z`;
    sv("path", { d: shaftD, fill: "#040302", opacity: "0.6", transform: "translate(2,4)" }, g);
    sv("path", {
      d: shaftD,
      fill: "url(#fec-steel)", stroke: bentPick ? "#e87856" : "#181c20", "stroke-width": "1.8", "stroke-linejoin": "round"
    }, g);
    // Top specular blade highlight
    sv("line", { x1: -740, y1: 5, x2: -22, y2: 5, stroke: "#ffffff", "stroke-width": "1.1", opacity: "0.55" }, g);
  }

  /* ==================== PIN POSITIONS & TACTILE FEEDBACK ==================== */
  function updatePinVisuals() {
    const bindPin = currentBindingPin();
    for (let i = 0; i < puzzle.count; i++) {
      const ref = pinRefs[i];
      const isSet = setPins[i];
      const isProbed = probedPin === i;
      const isBind = i === bindPin && !won;
      const isFalseCaught = spoolCaught && i === puzzle.spoolPin && !isSet;

      // Compute vertical Y of the seam between driver pin and key pin
      let seamY;
      let shakeX = 0;

      if (isSet) {
        seamY = SHEAR_Y; // Driver sits cleanly ABOVE shear line; key pin sits flush at shear line!
      } else if (isFalseCaught) {
        // Spool pin stuck BEFORE the shear line (visibly 24px below SHEAR_Y!)
        seamY = SHEAR_Y + 24;
        if (isProbed && !prefersReducedMotion()) {
          shakeX = Math.sin(elapsed * 52) * 2.4;
        }
      } else if (isProbed) {
        const age = elapsed - probeTime;
        if (isBind) {
          // Stiff trembling resistance under tension!
          seamY = SHEAR_Y + 32;
          if (!prefersReducedMotion()) {
            shakeX = Math.sin(elapsed * 56) * 2.8;
          }
        } else {
          // Loose smooth bounce up & down!
          const bounce = prefersReducedMotion() ? 14 : Math.sin(Math.min(age * 9, Math.PI * 2)) * 18;
          seamY = SHEAR_Y + 46 - Math.abs(bounce);
        }
      } else {
        // Resting down under spring pressure
        seamY = SHEAR_Y + 48;
      }

      const drvTopY = seamY - 58;
      ref.drvG.setAttribute("transform", `translate(${(ref.cx + shakeX).toFixed(1)}, ${drvTopY.toFixed(1)})`);
      ref.keyG.setAttribute("transform", `translate(${(ref.cx + shakeX * 0.6).toFixed(1)}, ${seamY.toFixed(1)})`);
      renderHelicalSpring(ref.springGroup, ref.cx, BIBLE_TOP + 16, drvTopY);

      // Non-sound visual tremor arcs for binding/false-set pin when probed
      const showVib = (isProbed && isBind && !isSet) || isFalseCaught;
      ref.vibArcs.setAttribute("opacity", showVib ? "0.92" : "0");

      // Status pill text & frame (crisp icons + short words legible at 360px!)
      if (isSet) {
        ref.badgeBg.setAttribute("stroke", "#f2cb7e");
        ref.statusTxt.textContent = "✓";
        ref.statusTxt.setAttribute("fill", "#ffe8a4");
      } else if (isFalseCaught) {
        ref.badgeBg.setAttribute("stroke", "#f29d52");
        ref.statusTxt.textContent = "↓";
        ref.statusTxt.setAttribute("fill", "#ffb870");
      } else if (isProbed) {
        ref.badgeBg.setAttribute("stroke", isBind ? "#ffcb6b" : "#9ba6ad");
        ref.statusTxt.textContent = isBind ? "TRAVA" : "Solto";
        ref.statusTxt.setAttribute("fill", isBind ? "#ffe296" : "#c5cfd6");
      } else {
        ref.badgeBg.setAttribute("stroke", "#8a622a");
        ref.statusTxt.textContent = "•";
        ref.statusTxt.setAttribute("fill", "#9b8d78");
      }
    }

    if (plugG) {
      const shiftX = won ? 18 : (spoolCaught ? 4 : 0);
      plugG.setAttribute("transform", `translate(${shiftX}, 0)`);
    }
    if (boltRect) {
      boltRect.setAttribute("transform", won ? "translate(-86, 0)" : "translate(0, 0)");
    }
    renderPickArt();
  }

  /* ==================== INTERACTION ==================== */
  function onPinTap(idx) {
    if (won) return;
    if (setPins[idx]) {
      foley.ratchetClick();
      setStatus("fec-status", "info", `O pino ${idx + 1} já está alinhado na linha de corte.`);
      return;
    }

    // Second tap on the ALREADY probed pin pushes it! (fast ergonomic touch flow)
    if (probedPin === idx) {
      pushProbedPin();
      return;
    }

    touches++;
    probedPin = idx;
    probeTime = elapsed;
    const isBind = idx === currentBindingPin();

    if (isBind) {
      foley.pinBind();
      spawnSparks(pinXs[idx], SHEAR_Y + 24, 9, "#ffd97d");
      setStatus(
        "fec-status",
        "ok",
        spoolCaught && idx === puzzle.spoolPin
          ? `Pino ${idx + 1} ainda está preso ANTES da linha de corte! Empurre-o mais uma vez para passar a cintura do pino falso.`
          : `Pino ${idx + 1} resiste, range e treme sob tensão! Toque em "Empurrar pino até a linha" (ou toque nele de novo).`
      );
    } else {
      foley.ratchetClick();
      setStatus("fec-status", "info", `Pino ${idx + 1} balança solto e macio. Teste outro pino até achar o que trava.`);
    }

    syncHud();
    updatePinVisuals();
  }

  function pushProbedPin() {
    if (won || probedPin < 0) return;
    const idx = probedPin;
    if (setPins[idx]) return;
    touches++;

    const bindPin = currentBindingPin();
    if (idx === bindPin) {
      // Check Level 3 spool false-set catch!
      if (idx === puzzle.spoolPin && !spoolCaught) {
        spoolCaught = true;
        foley.pinBind();
        spawnSparks(pinXs[idx], SHEAR_Y + 22, 12, "#ffa85c");
        setStatus(
          "fec-status",
          "warn",
          `O pino ${idx + 1} (pino falso) prendeu ANTES da linha de corte! Repare que a junção não chegou na linha tracejada — empurre-o mais uma vez.`
        );
        syncHud();
        updatePinVisuals();
        return;
      }

      // Pin snaps cleanly onto the shear line!
      setPins[idx] = true;
      spoolCaught = false;
      stepIdx++;
      probedPin = -1;
      foley.bronzeClink(1.0 + stepIdx * 0.08);
      spawnSparks(pinXs[idx], SHEAR_Y, 14, "#9ef6ce");

      if (stepIdx >= puzzle.count) {
        won = true;
        markSolved("fechadura");
        const extraTag = bentPick ? "gazua torta" : "";
        CORE.setPuzzleStats("fechadura", { touches, hints: hintsShown, extraTag });
        setStatus("fec-status", "ok", "Clique seco! Todos os pinos alinharam na linha de corte e o ferrolho correu livre.");
        renderVictory(
          "fec-victory",
          "fechadura",
          "Fechadura Aberta!",
          `Em ${touches} ${touches === 1 ? "toque" : "toques"}, você descobriu a ordem de travamento dos ${puzzle.count} pinos${bentPick ? " (mesmo com a gazua torta)" : ""} e girou o cilindro.`,
          resetPuzzle,
          { touches, hints: hintsShown, extraTag }
        );
      } else {
        setStatus("fec-status", "ok", `Pino ${idx + 1} encaixado na linha de corte! (${stepIdx}/${puzzle.count}). Teste os pinos restantes para achar o próximo que trava.`);
      }
    } else {
      // Wrong pin forced -> ALL pins drop back down!
      failures++;
      stepIdx = 0;
      setPins.fill(false);
      spoolCaught = false;
      probedPin = -1;
      foley.stoneThud();
      spawnSparks(pinXs[idx], SHEAR_Y + 40, 14, "#ff7854");

      if (failures >= 3 && !bentPick) {
        bentPick = true;
        CORE.setPuzzleStats("fechadura", { extraTag: "gazua torta" });
        setStatus(
          "fec-status",
          "warn",
          "Todos os pinos caíram — e na 3ª tentativa errada a gazua entortou! Ainda funciona, mas o registro marcará \"gazua torta\"."
        );
      } else {
        setStatus(
          "fec-status",
          "warn",
          `O pino ${idx + 1} estava solto e todos os pinos caíram! (${failures}/3 antes de entortar a gazua). Comece de novo sentindo qual pino treme.`
        );
      }
    }

    syncHud();
    updatePinVisuals();
  }

  function syncHud() {
    const extra = bentPick ? " · Gazua torta" : "";
    $("fec-stat").textContent = `Pinos presos: ${stepIdx}/${puzzle.count}${extra}`;
    CORE.setPuzzleStats("fechadura", { touches, hints: hintsShown, extraTag: bentPick ? "gazua torta" : "" });
    const btnPush = $("fec-push");
    if (btnPush) {
      btnPush.disabled = won || probedPin < 0 || setPins[probedPin];
      btnPush.textContent = probedPin >= 0
        ? `Empurrar pino ${probedPin + 1} até a linha`
        : "Empurrar pino até a linha";
    }
  }

  /* ==================== CANVAS2D SPARKS & ANIMATION LOOP ==================== */
  function drawCanvas(dt) {
    ctx.clearRect(0, 0, 960, 600);
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.age += dt;
      if (s.age >= s.life) { sparks.splice(i, 1); continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 190 * dt;
      const a = 1 - s.age / s.life;
      ctx.fillStyle = s.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.4 * a + 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function tick(ts) {
    if (!tabActive) { rafId = 0; return; }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    elapsed += dt;
    if (probedPin >= 0 || spoolCaught) updatePinVisuals();
    drawCanvas(dt);
    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (prefersReducedMotion()) { updatePinVisuals(); drawCanvas(0); return; }
    if (!rafId && tabActive) { lastTs = 0; rafId = requestAnimationFrame(tick); }
  }
  function stopLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }

  /* ==================== LIFECYCLE & CONTROLS ==================== */
  function applyConfig(cfg, playSound = false) {
    activeCfg = cfg;
    puzzle = generateFechaduraConfig(cfg.seed, cfg.nivel);
    stepIdx = 0;
    setPins = new Array(puzzle.count).fill(false);
    spoolCaught = false;
    probedPin = -1;
    failures = 0;
    bentPick = false;
    touches = 0;
    won = false;
    hintsShown = cfg.dica ? 1 : 0;
    sparks.length = 0;

    const theme = THEMES[cfg.tema] || THEMES.ferro;
    const kEl = $("fec-kicker");
    const bEl = $("fec-brief");
    if (kEl) kEl.textContent = theme.kicker;
    if (bEl) bEl.textContent = theme.brief;

    buildScene();
    updatePinVisuals();
    syncHud();

    const vBox = $("fec-victory");
    if (vBox) { vBox.hidden = true; vBox.replaceChildren(); }
    renderHints("fec-hints", "fec-hint", puzzle.hints, hintsShown);
    setStatus("fec-status", "info", "Toque num pino para testar a folga com a gazua. O pino da vez resiste e treme; os outros balançam soltos.");
    if (playSound) foley.bronzeClink(0.9);
  }

  function resetPuzzle() {
    applyConfig(activeCfg, true);
  }

  const btnPush = $("fec-push");
  if (btnPush) btnPush.addEventListener("click", pushProbedPin);

  const btnHint = $("fec-hint");
  if (btnHint) {
    btnHint.addEventListener("click", () => {
      if (hintsShown >= puzzle.hints.length) return;
      hintsShown++;
      foley.paperLift();
      const liveHints = puzzle.hints.slice();
      if (hintsShown === 3 && !won) {
        const bp = currentBindingPin();
        if (bp >= 0) {
          liveHints[2] = spoolCaught && bp === puzzle.spoolPin
            ? `O pino ${bp + 1} (pino falso) está preso antes da linha: empurre-o novamente para alinhar.`
            : `O próximo pino que prende sob tensão agora é o pino ${bp + 1}.`;
        }
      }
      renderHints("fec-hints", "fec-hint", liveHints, hintsShown);
    });
  }

  const btnReset = $("fec-reset");
  if (btnReset) btnReset.addEventListener("click", resetPuzzle);

  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__.fechadura = (seed, nivel) => {
      const g = generateFechaduraConfig(seed, nivel);
      const wantCount = nivel === 1 ? 4 : nivel === 2 ? 5 : 6;
      const uniqueOrder = g && new Set(g.order).size === wantCount;
      const spoolOk = nivel < 3 ? g.spoolPin === -1 : (g.spoolPin >= 0 && g.spoolPin < wantCount);
      return { ok: Boolean(g && uniqueOrder && spoolOk && g.hints.length === 3), sig: g ? `${g.count}|${g.order.join(",")}|sp${g.spoolPin}` : "fail" };
    };
  }

  registerConfigHook("fechadura", cfg => applyConfig(cfg, false));
  applyConfig(getConfig("fechadura"), false);

  registerTabHook("fechadura", isActive => {
    tabActive = isActive;
    if (isActive) startLoop();
    else stopLoop();
  });
})();

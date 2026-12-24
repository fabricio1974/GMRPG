(() => {
  "use strict";
  const core = window.PUZZLE_CORE;
  if (!core) return;
  const { $, sv, h, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook, registerConfigHook, getConfig, mulberry32, hashSeed } = core;

  /* ==================== SEEDED ASTROLABE GENERATOR & SOLVER ==================== */
  const OUTER = ["A", "C", "E", "I", "L", "M", "N", "O", "R", "S", "T", "V"];
  const MID   = ["Sol", "Lua", "Onda", "Lança", "Coruja", "Âncora", "Monte", "Chama", "Olho", "Espiral", "Folha", "Estrela"];
  const INNER = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

  // Neutral 5-letter Portuguese words composed strictly of OUTER letters (no spoilers, no hardcoded single answer)
  const WORD_POOL = [
    "NORTE", "VENTO", "MARES", "CORAL", "SOLAR", "TORRE", "LESTE", "OESTE",
    "CALOR", "VALOR", "NOITE", "TERRA", "SERRA", "COSTA", "CERTO", "ARCOS",
    "CARTA", "CESTA", "CLARO", "CORTE", "CRISE", "ESTAR", "LENTO", "LETRA",
    "LIVRE", "LIVRO", "LOCAL", "METRO", "NERVO", "NIVEL", "NOTAS", "RESTO",
    "RIVAL", "ROSTO", "ROTAS", "SALTO", "SELVA", "SERVO", "SINAL", "SORTE",
    "TENSO", "TERMO", "TINTA", "TORNA", "TRAMA", "TREVO", "TROCA", "VALES",
    "VASOS", "VELAS", "VENCE", "VERSO", "VESTE", "VOLTA"
  ];

  const mod12 = n => ((n % 12) + 12) % 12;

  function solveAstrolabe(rule1, rule2, seals) {
    // Compute unique rotM from Rule 1
    const sym1Idx = MID.indexOf(rule1.sym);
    const let1Idx = OUTER.indexOf(rule1.letter);
    const targetSector1 = rule1.opposite ? mod12(let1Idx + 6) : let1Idx;
    const rotM = mod12(targetSector1 - sym1Idx);

    // Compute unique rotI from Rule 2
    const sym2Idx = MID.indexOf(rule2.sym);
    const hr2Idx = INNER.indexOf(rule2.hour);
    const sym2Sector = mod12(sym2Idx + rotM);
    const targetSector2 = rule2.opposite ? mod12(sym2Sector + 6) : sym2Sector;
    const rotI = mod12(targetSector2 - hr2Idx);

    // Decode seals at (rotM, rotI)
    const decoded = seals.map(s => {
      const sec = s.kind === "mid" ? mod12(MID.indexOf(s.val) + rotM) : mod12(INNER.indexOf(s.val) + rotI);
      return OUTER[sec];
    }).join("");

    return { rotM, rotI, decoded, targetLetter1: OUTER[targetSector1], anchorLetter2: OUTER[sym2Sector] };
  }

  function generateDiscoConfig(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `disco:n${nivel}`));
    const pick = arr => arr[Math.floor(rng() * arr.length)];

    const targetWord = pick(WORD_POOL);
    const sym1 = pick(MID);
    const letter1 = pick(OUTER);
    const sym2 = pick(MID.filter(m => m !== sym1));
    const hour2 = pick(INNER);

    const rule1 = { sym: sym1, letter: letter1, opposite: nivel >= 2 };
    const rule2 = { sym: sym2, hour: hour2, opposite: nivel === 3 };

    // Compute target rotations from rules
    const pre = solveAstrolabe(rule1, rule2, []);
    const targetRotM = pre.rotM;
    const targetRotI = pre.rotI;

    // Build 5 seals (alternating mid/in) that decode to targetWord
    const seals = [];
    for (let i = 0; i < 5; i++) {
      const ch = targetWord[i];
      const sec = OUTER.indexOf(ch);
      const kind = (i % 2 === 0) ? "mid" : "in";
      if (kind === "mid") {
        seals.push({ kind: "mid", val: MID[mod12(sec - targetRotM)] });
      } else {
        seals.push({ kind: "in", val: INNER[mod12(sec - targetRotI)] });
      }
    }

    // Verify round-trip via solver
    const check = solveAstrolabe(rule1, rule2, seals);
    const initRotM = mod12(targetRotM + 1 + Math.floor(rng() * 10));
    const initRotI = mod12(targetRotI + 1 + Math.floor(rng() * 10));

    const r1Rel = rule1.opposite ? `para o lado oposto à letra ${rule1.letter} (sob ${check.targetLetter1})` : `exatamente sob a letra ${rule1.letter}`;
    const r2Rel = rule2.opposite ? `para o lado oposto a ${rule2.sym}` : `exatamente sob ${rule2.sym}`;

    const hints = [
      `No anel externo fixo, localize a letra ${rule1.letter}. Gire o anel de azinhavre até ${rule1.sym} apontar ${r1Rel}.`,
      `Com ${rule1.sym} calibrado, ache ${rule2.sym} no anel de símbolos (sob ${check.anchorLetter2}) e gire o anel interno até a hora ${rule2.hour} ficar ${r2Rel}.`,
      `Com os dois anéis travados no ponto certo, toque nos 5 lacres em ordem (${seals.map(s => s.val).join(", ")}) — o primeiro lacre (${seals[0].val}) revela a letra ${check.decoded[0]}.`
    ];

    return { rule1, rule2, seals, initRotM, initRotI, hints };
  }

  let activeCfg = { seed: 4821, nivel: 2, dica: 0 };
  let activeRule1 = { sym: "Sol", letter: "M", opposite: true };
  let activeRule2 = { sym: "Âncora", hour: "IX", opposite: false };
  let SEALS = [];
  let INIT_ROT_M = 3;
  let INIT_ROT_I = 1;
  let HINTS = [];

  const CX = 400;
  const CY = 400;
  const DEG_PER_STEP = 30;
  const REDUCED_MOTION = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ==================== STATE ==================== */
  let rotM = INIT_ROT_M;
  let rotI = INIT_ROT_I;
  let visDegM = INIT_ROT_M * DEG_PER_STEP;
  let visDegI = INIT_ROT_I * DEG_PER_STEP;
  let targetDegM = visDegM;
  let targetDegI = visDegI;

  let activeSeal = 0;
  let activeDrum = 0;
  let drumIdx = [0, 0, 0, 0, 0];
  let hintCount = 0;
  let solved = false;
  let calibratedNotified = false;

  let visAlidadeDeg = 0;
  let targetAlidadeDeg = 0;
  let rafId = null;
  let tabActive = true;

  // Dragging state for rings
  let dragState = null;

  /* ==================== HELPERS ==================== */
  function currentSolvedParams() {
    return solveAstrolabe(activeRule1, activeRule2, SEALS);
  }

  function shortestAngleDelta(fromDeg, toDeg) {
    return ((((toDeg - fromDeg) % 360) + 540) % 360) - 180;
  }

  function sealSector(seal, rM = rotM, rI = rotI) {
    if (seal.kind === "mid") return mod12(MID.indexOf(seal.val) + rM);
    return mod12(INNER.indexOf(seal.val) + rI);
  }

  function sealAngle(seal) {
    if (dragState && dragState.ring === seal.kind) {
      if (seal.kind === "mid") return MID.indexOf(seal.val) * DEG_PER_STEP + visDegM;
      return INNER.indexOf(seal.val) * DEG_PER_STEP + visDegI;
    }
    return sealSector(seal) * DEG_PER_STEP;
  }

  function currentAlignedLetter(seal = SEALS[activeSeal]) {
    if (!seal) return OUTER[0];
    return OUTER[sealSector(seal)];
  }

  function symbolUnderRuleHour() {
    const hrSector = mod12(INNER.indexOf(activeRule2.hour) + rotI);
    return MID[mod12(hrSector - rotM)];
  }

  function letterOverRuleSym() {
    return OUTER[mod12(MID.indexOf(activeRule1.sym) + rotM)];
  }

  function isCalibrated() {
    const p = currentSolvedParams();
    return rotM === p.rotM && rotI === p.rotI;
  }

  function polar(r, degFromTop) {
    const rad = (degFromTop - 90) * Math.PI / 180;
    return [CX + r * Math.cos(rad), CY + r * Math.sin(rad)];
  }

  function annulusPath(rOuter, rInner) {
    return [
      `M ${CX} ${CY - rOuter}`,
      `A ${rOuter} ${rOuter} 0 1 1 ${CX} ${CY + rOuter}`,
      `A ${rOuter} ${rOuter} 0 1 1 ${CX} ${CY - rOuter} Z`,
      `M ${CX} ${CY - rInner}`,
      `A ${rInner} ${rInner} 0 1 0 ${CX} ${CY + rInner}`,
      `A ${rInner} ${rInner} 0 1 0 ${CX} ${CY - rInner} Z`
    ].join(" ");
  }

  function gearRimPath(teeth, rRoot, rTip) {
    const pts = [];
    const step = 360 / teeth;
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.16;
      const a2 = a0 + step * 0.34;
      const a3 = a0 + step * 0.66;
      const a4 = a0 + step * 0.84;
      pts.push(polar(rRoot, a0), polar(rRoot, a1), polar(rTip, a2), polar(rTip, a3), polar(rRoot, a4));
    }
    return "M " + pts.map(p => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(" L ") + " Z";
  }

  /* ==================== 12 SCULPTED GREEK COIN-RELIEF GLYPHS ==================== */
  // Builds a rich tapered Minoan spiral ribbon as a solid closed path
  function buildSpiralPath() {
    const outer = [];
    const inner = [];
    const steps = 46;
    const maxTheta = Math.PI * 5.2;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const th = t * maxTheta - Math.PI * 0.45;
      const rMid = 1.4 + t * 14.6;
      const halfW = 0.85 + Math.pow(t, 0.72) * 2.15;
      const ro = rMid + halfW;
      const ri = Math.max(0.2, rMid - halfW);
      outer.push(`${(Math.cos(th) * ro).toFixed(2)},${(Math.sin(th) * ro).toFixed(2)}`);
      inner.unshift(`${(Math.cos(th) * ri).toFixed(2)},${(Math.sin(th) * ri).toFixed(2)}`);
    }
    return `M ${outer[0]} L ${outer.slice(1).join(" L ")} L ${inner.join(" L ")} Z`;
  }
  const SPIRAL_D = buildSpiralPath();

  function buildSunburstPath() {
    // 8 bold classical rays: 4 broad triangular cardinal rays + 4 curved flame tongues on diagonals
    const parts = [];
    for (let i = 0; i < 8; i++) {
      const aMid = (i * 45 - 90) * Math.PI / 180;
      const aL = ((i * 45 - 16) - 90) * Math.PI / 180;
      const aR = ((i * 45 + 16) - 90) * Math.PI / 180;
      const rBase = 8.4;
      const xL = (Math.cos(aL) * rBase).toFixed(2);
      const yL = (Math.sin(aL) * rBase).toFixed(2);
      const xR = (Math.cos(aR) * rBase).toFixed(2);
      const yR = (Math.sin(aR) * rBase).toFixed(2);
      if (i % 2 === 0) {
        // Broad sculptural triangular sun ray
        const rTip = 16.8;
        const xT = (Math.cos(aMid) * rTip).toFixed(2);
        const yT = (Math.sin(aMid) * rTip).toFixed(2);
        parts.push(`M ${xL} ${yL} L ${xT} ${yT} L ${xR} ${yR} Z`);
      } else {
        // Wavy classical flame ray
        const rTip = 15.6;
        const aC1 = ((i * 45 - 14) - 90) * Math.PI / 180;
        const aC2 = ((i * 45 + 10) - 90) * Math.PI / 180;
        const xT = (Math.cos(aMid) * rTip).toFixed(2);
        const yT = (Math.sin(aMid) * rTip).toFixed(2);
        const c1x = (Math.cos(aC1) * 12.6).toFixed(2);
        const c1y = (Math.sin(aC1) * 12.6).toFixed(2);
        const c2x = (Math.cos(aC2) * 12.4).toFixed(2);
        const c2y = (Math.sin(aC2) * 12.4).toFixed(2);
        parts.push(`M ${xL} ${yL} Q ${c1x} ${c1y} ${xT} ${yT} Q ${c2x} ${c2y} ${xR} ${yR} Z`);
      }
    }
    return parts.join(" ");
  }
  const SUN_RAYS_D = buildSunburstPath();

  // Sleek 4-major elongated compass star + 4 tiny crisp diagonal needle points (ZERO round center disc)
  const STAR_MAJOR_D = "M 0 -17.2 L 2.9 -3.5 L 17.2 0 L 2.9 3.5 L 0 17.2 L -2.9 3.5 L -17.2 0 L -2.9 -3.5 Z";
  const STAR_MINOR_D = "M 0 -3.2 L 7.6 -7.6 L 3.2 0 L 7.6 7.6 L 0 3.2 L -7.6 7.6 L -3.2 0 L -7.6 -7.6 Z";

  /**
   * Appends a sculpted ancient Greek coin-relief glyph centered at (0, 0), radius ~18.
   * @param {SVGElement} parent
   * @param {string} name - One of MID
   * @param {{main:string, cut:string, hi:string}} pal - Color palette for raised relief, incised cutout, highlight
   */
  function drawReliefGlyph(parent, name, pal) {
    const g = sv("g", {}, parent);
    const { main, cut, hi } = pal;

    switch (name) {
      case "Sol": {
        // Bold golden solar disc surrounded by 8 alternating broad triangular & wavy flame rays
        sv("path", { d: SUN_RAYS_D, fill: main, stroke: cut, "stroke-width": "0.65", "stroke-linejoin": "round" }, g);
        sv("circle", { cx: 0, cy: 0, r: 7.9, fill: main, stroke: cut, "stroke-width": "0.85" }, g);
        sv("circle", { cx: 0, cy: 0, r: 5.5, fill: "none", stroke: cut, "stroke-width": "1.15" }, g);
        sv("circle", { cx: 0, cy: 0, r: 2.8, fill: hi, stroke: cut, "stroke-width": "0.55" }, g);
        break;
      }
      case "Lua": {
        sv("path", {
          d: "M 6.2 -15.2 A 15.6 15.6 0 1 0 10.6 12.0 A 11.4 11.4 0 1 1 6.2 -15.2 Z",
          fill: main, stroke: cut, "stroke-width": "0.75", "stroke-linejoin": "round"
        }, g);
        sv("path", {
          d: "M 2.8 -11.8 A 12.2 12.2 0 0 0 4.8 10.2",
          fill: "none", stroke: cut, "stroke-width": "1.05", "stroke-linecap": "round", opacity: "0.65"
        }, g);
        // Tiny sculpted 4-point evening star nestled in the cusp
        sv("path", {
          d: "M 8.2 -6.4 L 9.5 -2.8 L 13.0 -1.5 L 9.5 -0.2 L 8.2 3.4 L 6.9 -0.2 L 3.4 -1.5 L 6.9 -2.8 Z",
          fill: hi, stroke: cut, "stroke-width": "0.55"
        }, g);
        break;
      }
      case "Onda": {
        // Greek Vitruvian running-wave crest + solid classical base band
        sv("path", {
          d: "M -16.5 12.2 L -16.5 6.8 C -12.5 5.4 -9.5 -10.8 1.5 -12.8 C 9.8 -14.2 14.2 -7.4 12.2 -1.2 C 10.5 3.8 4.4 5.2 1.8 1.4 C 0.2 -1.0 1.8 -4.4 4.4 -3.8 C 5.8 -3.4 6.2 -1.6 5.0 -0.6 C 7.4 -0.4 8.2 -4.2 5.4 -6.6 C 1.2 -9.6 -5.2 -5.2 -6.0 3.2 C -6.4 6.6 -2.2 7.8 2.6 7.4 C 7.4 7.0 11.6 4.8 16.5 5.4 L 16.5 12.2 Z",
          fill: main, stroke: cut, "stroke-width": "0.75", "stroke-linejoin": "round"
        }, g);
        sv("path", {
          d: "M -14.5 9.6 L 14.5 9.6",
          fill: "none", stroke: cut, "stroke-width": "1.35", "stroke-linecap": "round"
        }, g);
        sv("path", {
          d: "M -11.5 3.6 C -9.2 -3.8 -3.4 -9.4 3.4 -9.8",
          fill: "none", stroke: hi, "stroke-width": "0.9", "stroke-linecap": "round", opacity: "0.7"
        }, g);
        break;
      }
      case "Lança": {
        // Classical Greek hoplite bronze dory spearhead with raised central ridge & basal lugs
        sv("path", {
          d: "M 0 -17.6 C 3.4 -11.8 7.8 -4.8 7.2 1.6 C 6.8 5.2 4.2 7.4 2.7 8.4 L 5.6 9.6 L 5.6 11.4 L 2.8 11.8 L 3.8 16.8 L -3.8 16.8 L -2.8 11.8 L -5.6 11.4 L -5.6 9.6 L -2.7 8.4 C -4.2 7.4 -6.8 5.2 -7.2 1.6 C -7.8 -4.8 -3.4 -11.8 0 -17.6 Z",
          fill: main, stroke: cut, "stroke-width": "0.75", "stroke-linejoin": "round"
        }, g);
        // Sculpted blade facet shadow on right side + central midrib
        sv("path", { d: "M 0 -15.8 L 0 15.8", stroke: cut, "stroke-width": "1.35", "stroke-linecap": "round" }, g);
        sv("path", { d: "M -0.8 -14.2 L -0.8 7.5", stroke: hi, "stroke-width": "0.75", opacity: "0.65" }, g);
        sv("path", { d: "M -3.5 10.6 L 3.5 10.6", stroke: cut, "stroke-width": "1.1" }, g);
        break;
      }
      case "Coruja": {
        // Stoic Athenian tetradrachm heraldic owl in sculpted bronze relief (dignified, ancient, zero cartoon face!)
        // Perch bar
        sv("path", {
          d: "M -12.5 14.2 L 12.5 14.2 L 11.5 16.8 L -11.5 16.8 Z",
          fill: main, stroke: cut, "stroke-width": "0.65"
        }, g);
        // Sculpted perched silhouette: flat-topped feathered ear-tufts, broad armored folded wing, tapered tail
        sv("path", {
          d: "M -6.8 -15.6 L -3.2 -12.6 L 3.2 -12.6 L 6.8 -15.6 L 8.2 -10.8 C 8.8 -7.8 7.6 -5.0 5.6 -3.8 C 9.2 -0.8 10.6 5.2 7.8 11.0 L 5.6 14.2 L 2.2 14.2 L 1.6 12.2 L -2.2 12.2 L -3.0 14.2 L -6.8 14.2 L -10.2 15.2 L -9.6 10.8 C -11.4 5.2 -10.2 -1.2 -5.8 -4.0 C -7.8 -5.4 -8.6 -8.0 -8.2 -10.8 Z",
          fill: main, stroke: cut, "stroke-width": "0.75", "stroke-linejoin": "round"
        }, g);
        // Austere V-shaped Athenian brow crest & hooked beak
        sv("path", {
          d: "M -5.8 -9.8 L 0 -7.2 L 5.8 -9.8",
          fill: "none", stroke: cut, "stroke-width": "1.45", "stroke-linecap": "round", "stroke-linejoin": "round"
        }, g);
        sv("path", {
          d: "M -1.4 -7.0 L 1.4 -7.0 L 0 -3.2 Z",
          fill: cut
        }, g);
        // Narrow carved almond eye slits (coin-die engraving, not cartoon circles)
        sv("path", { d: "M -5.2 -8.1 L -2.2 -7.7", stroke: cut, "stroke-width": "1.15", "stroke-linecap": "round" }, g);
        sv("path", { d: "M 5.2 -8.1 L 2.2 -7.7", stroke: cut, "stroke-width": "1.15", "stroke-linecap": "round" }, g);
        // Folded wing contour & incised primary feather vanes
        sv("path", {
          d: "M -5.4 -2.2 C -8.0 2.0 -7.8 7.8 -4.8 11.8 M -2.4 -1.4 C -4.6 2.8 -4.2 7.6 -1.6 10.8 M 1.4 -0.4 L 6.2 1.6 M 1.4 3.2 L 6.6 5.4 M 1.0 6.8 L 5.4 8.8",
          fill: "none", stroke: cut, "stroke-width": "1.15", "stroke-linecap": "round"
        }, g);
        break;
      }
      case "Âncora": {
        // Heavy classical bronze anchor: crescent arms + barbed flukes, crossbar stock, shackle ring
        sv("path", {
          d: "M -13.4 -1.8 L -7.4 2.4 L -9.6 3.2 C -7.6 6.4 -4.2 8.2 0 8.2 C 4.2 8.2 7.6 6.4 9.6 3.2 L 7.4 2.4 L 13.4 -1.8 L 15.6 5.6 L 12.6 4.2 C 10.4 8.8 5.8 12.2 2.2 12.6 L 0 16.4 L -2.2 12.6 C -5.8 12.2 -10.4 8.8 -12.6 4.2 L -15.6 5.6 Z",
          fill: main, stroke: cut, "stroke-width": "0.75", "stroke-linejoin": "round"
        }, g);
        sv("path", {
          d: "M -2.2 -10.6 L 2.2 -10.6 L 2.2 -9.4 L 10.6 -9.4 L 10.6 -6.2 L 2.2 -6.2 L 2.2 12.0 L 0 15.2 L -2.2 12.0 L -2.2 -6.2 L -10.6 -6.2 L -10.6 -9.4 L -2.2 -9.4 Z",
          fill: main, stroke: cut, "stroke-width": "0.75", "stroke-linejoin": "round"
        }, g);
        sv("circle", { cx: 0, cy: -13.2, r: 3.9, fill: main, stroke: cut, "stroke-width": "0.75" }, g);
        sv("circle", { cx: 0, cy: -13.2, r: 1.8, fill: cut }, g);
        sv("path", { d: "M 0 -5.4 L 0 10.8", stroke: cut, "stroke-width": "1.15", "stroke-linecap": "round" }, g);
        break;
      }
      case "Monte": {
        // Sculpted Mount Olympus triple peak on plinth with chiseled shadow facets
        sv("path", {
          d: "M -16.8 11.4 L -10.4 -3.6 L -5.6 2.2 L 0 -15.4 L 6.2 1.2 L 10.8 -4.4 L 16.8 11.4 L 16.8 14.2 L -16.8 14.2 Z",
          fill: main, stroke: cut, "stroke-width": "0.75", "stroke-linejoin": "round"
        }, g);
        // Incised right-slope chisel shadow facets
        sv("path", {
          d: "M 0 -13.8 L 5.6 10.8 L 0.4 10.8 L -0.4 -5.2 Z",
          fill: cut, opacity: "0.62"
        }, g);
        sv("path", {
          d: "M -10.4 -2.0 L -6.8 10.8 L -9.6 10.8 Z M 10.8 -2.8 L 14.8 10.8 L 11.6 10.8 Z",
          fill: cut, opacity: "0.52"
        }, g);
        sv("path", { d: "M -15.2 11.4 L 15.2 11.4", stroke: cut, "stroke-width": "1.2" }, g);
        break;
      }
      case "Chama": {
        // Sculpted triple-tongue temple fire rising from bronze brazier cup
        sv("path", {
          d: "M 0.8 -17.2 C 3.8 -11.4 7.6 -7.8 6.4 -2.2 C 9.2 -4.8 10.8 -7.4 11.2 -9.4 C 13.8 -3.6 13.0 4.6 8.2 9.6 L -8.2 9.6 C -13.2 4.4 -13.8 -3.4 -10.6 -8.8 C -10.0 -5.6 -8.4 -3.6 -6.2 -1.8 C -7.4 -7.8 -3.6 -12.6 0.8 -17.2 Z",
          fill: main, stroke: cut, "stroke-width": "0.75", "stroke-linejoin": "round"
        }, g);
        // Incised inner flame hollow
        sv("path", {
          d: "M 0.2 -5.2 C 3.6 -0.4 4.2 5.0 0 8.2 C -4.2 5.0 -3.6 -0.4 0.2 -5.2 Z",
          fill: cut
        }, g);
        // Tiny golden ember core inside hollow
        sv("path", {
          d: "M 0 0.8 C 1.8 3.2 1.6 5.6 0 7.0 C -1.6 5.6 -1.8 3.2 0 0.8 Z",
          fill: hi
        }, g);
        // Brazier dish base
        sv("path", {
          d: "M -11.2 10.8 L 11.2 10.8 L 7.6 15.2 L -7.6 15.2 Z",
          fill: main, stroke: cut, "stroke-width": "0.75", "stroke-linejoin": "round"
        }, g);
        break;
      }
      case "Olho": {
        // Ancient Greek apotropaic trireme eye (ophthalmos)
        sv("path", {
          d: "M -16.4 -4.6 Q 0 -17.6 16.4 -4.6 Q 0 -11.8 -16.4 -4.6 Z",
          fill: main, stroke: cut, "stroke-width": "0.7"
        }, g);
        sv("path", {
          d: "M -17.0 3.2 Q 0 -9.6 17.0 3.2 Q 0 15.8 -17.0 3.2 Z",
          fill: main, stroke: cut, "stroke-width": "0.8", "stroke-linejoin": "round"
        }, g);
        // Recessed eye socket cavity
        sv("path", {
          d: "M -12.6 3.2 Q 0 -5.2 12.6 3.2 Q 0 11.4 -12.6 3.2 Z",
          fill: cut
        }, g);
        // Sculpted raised iris & incised pupil
        sv("circle", { cx: 0, cy: 3.2, r: 5.5, fill: main, stroke: cut, "stroke-width": "0.7" }, g);
        sv("circle", { cx: 0, cy: 3.2, r: 2.5, fill: cut }, g);
        sv("circle", { cx: -1.6, cy: 1.7, r: 1.0, fill: hi }, g);
        break;
      }
      case "Espiral": {
        // Tapered Minoan/Mycenaean sculpted spiral shell
        sv("path", {
          d: SPIRAL_D,
          fill: main, stroke: cut, "stroke-width": "0.75", "stroke-linejoin": "round"
        }, g);
        sv("circle", { cx: 0.4, cy: -0.6, r: 2.0, fill: hi, stroke: cut, "stroke-width": "0.6" }, g);
        break;
      }
      case "Folha": {
        // Classical Attic olive/laurel leaf with central spine & veins
        sv("path", {
          d: "M 0 -17.4 C 9.8 -11.4 11.4 3.4 1.6 11.8 L 1.6 16.6 L -1.6 16.6 L -1.6 11.8 C -11.4 3.4 -9.8 -11.4 0 -17.4 Z",
          fill: main, stroke: cut, "stroke-width": "0.75", "stroke-linejoin": "round"
        }, g);
        sv("path", {
          d: "M 0 -14.2 L 0 15.0 M 0 -6.4 L 5.6 -10.0 M 0 -6.4 L -5.6 -10.0 M 0 -0.4 L 6.8 -4.4 M 0 -0.4 L -6.8 -4.4 M 0 5.6 L 5.6 1.8 M 0 5.6 L -5.6 1.8",
          fill: "none", stroke: cut, "stroke-width": "1.2", "stroke-linecap": "round"
        }, g);
        break;
      }
      case "Estrela": {
        // Razor-sharp sleek 4-major + 4-minor Hellenistic compass star (zero central round disc)
        sv("path", {
          d: STAR_MINOR_D,
          fill: main, stroke: cut, "stroke-width": "0.65", "stroke-linejoin": "round"
        }, g);
        sv("path", {
          d: STAR_MAJOR_D,
          fill: main, stroke: cut, "stroke-width": "0.75", "stroke-linejoin": "round"
        }, g);
        // Incised axial facet lines + tiny sharp diamond specular core
        sv("path", {
          d: "M 0 -13.6 L 0 13.6 M -13.6 0 L 13.6 0",
          stroke: cut, "stroke-width": "0.95", "stroke-linecap": "round", opacity: "0.72"
        }, g);
        sv("path", {
          d: "M 0 -4.2 L 1.8 0 L 0 4.2 L -1.8 0 Z",
          fill: hi, stroke: cut, "stroke-width": "0.45"
        }, g);
        break;
      }
    }
    return g;
  }

  /* ==================== BUILD MUSEUM-GRADE ASTROLABE SVG ==================== */
  const svg = $("disc-svg");
  let ringMidG = null;
  let ringInG = null;
  let alidadeG = null;
  let alidadePipMid = null;
  let alidadePipIn = null;
  let lensLetterEl = null;
  let lensGlowRing = null;
  let solvedHaloG = null;
  let outerLetterEls = [];

  function buildAstrolabeSVG() {
    svg.replaceChildren();

    /* --- Local SVG Defs (lighting, metallic gradients, relief filters) --- */
    const defs = sv("defs", {}, svg);

    // Deep warm-umbral cast shadow onto slate desk
    const gDeskSh = sv("radialGradient", { id: "ast-desk-shadow", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "72%", "stop-color": "#090603", "stop-opacity": "0.78" }, gDeskSh);
    sv("stop", { offset: "91%", "stop-color": "#090603", "stop-opacity": "0.42" }, gDeskSh);
    sv("stop", { offset: "100%", "stop-color": "#090603", "stop-opacity": "0" }, gDeskSh);

    // Directional top-left candlelight overlay for bronze rings
    const gBronzeLight = sv("linearGradient", { id: "ast-bronze-light", x1: "14%", y1: "10%", x2: "88%", y2: "90%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0c4", "stop-opacity": "0.34" }, gBronzeLight);
    sv("stop", { offset: "38%", "stop-color": "#d49844", "stop-opacity": "0.06" }, gBronzeLight);
    sv("stop", { offset: "76%", "stop-color": "#261405", "stop-opacity": "0.28" }, gBronzeLight);
    sv("stop", { offset: "100%", "stop-color": "#0f0702", "stop-opacity": "0.52" }, gBronzeLight);

    // Warm burnished inner-ring tint (slightly brighter honey-bronze to contrast verdigris)
    const gInnerTint = sv("radialGradient", { id: "ast-inner-tint", cx: "36%", cy: "32%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffe29e", "stop-opacity": "0.28" }, gInnerTint);
    sv("stop", { offset: "55%", "stop-color": "#b87929", "stop-opacity": "0.10" }, gInnerTint);
    sv("stop", { offset: "100%", "stop-color": "#1a0d03", "stop-opacity": "0.38" }, gInnerTint);

    // Subtle top-left specular sheen over verdigris ring (lightweight so struck-gold inlays stay bright!)
    const gVerdLight = sv("linearGradient", { id: "ast-verd-light", x1: "16%", y1: "12%", x2: "86%", y2: "88%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#d6f2e8", "stop-opacity": "0.14" }, gVerdLight);
    sv("stop", { offset: "48%", "stop-color": "#1b3332", "stop-opacity": "0.0" }, gVerdLight);
    sv("stop", { offset: "100%", "stop-color": "#081213", "stop-opacity": "0.16" }, gVerdLight);

    // High-contrast sunlit antique-gold coin-relief gradient
    const gCoinGold = sv("linearGradient", { id: "ast-coin-gold", x1: "14%", y1: "8%", x2: "88%", y2: "92%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0c2" }, gCoinGold);
    sv("stop", { offset: "34%", "stop-color": "#f3cc78" }, gCoinGold);
    sv("stop", { offset: "68%", "stop-color": "#e4b45c" }, gCoinGold);
    sv("stop", { offset: "100%", "stop-color": "#a67124" }, gCoinGold);

    // Domed brass rivet / thumb-lug gradient
    const gRivet = sv("radialGradient", { id: "ast-rivet", cx: "32%", cy: "28%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0c2" }, gRivet);
    sv("stop", { offset: "38%", "stop-color": "#d49a43" }, gRivet);
    sv("stop", { offset: "78%", "stop-color": "#6e4411" }, gRivet);
    sv("stop", { offset: "100%", "stop-color": "#2b1605" }, gRivet);

    // Machined brass alidade gradient
    const gAlidade = sv("linearGradient", { id: "ast-alidade-brass", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f6d88e" }, gAlidade);
    sv("stop", { offset: "42%", "stop-color": "#c98e3a" }, gAlidade);
    sv("stop", { offset: "78%", "stop-color": "#875518" }, gAlidade);
    sv("stop", { offset: "100%", "stop-color": "#58340b" }, gAlidade);

    // Magnifying crystal glass tint
    const gLens = sv("radialGradient", { id: "ast-lens-glass", cx: "34%", cy: "28%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff8df", "stop-opacity": "0.26" }, gLens);
    sv("stop", { offset: "58%", "stop-color": "#f5dfb0", "stop-opacity": "0.08" }, gLens);
    sv("stop", { offset: "88%", "stop-color": "#b88a3e", "stop-opacity": "0.14" }, gLens);
    sv("stop", { offset: "100%", "stop-color": "#261606", "stop-opacity": "0.28" }, gLens);

    // Central rosette hub obsidian-enamel lens bed
    const gHubBed = sv("radialGradient", { id: "ast-hub-bed", cx: "36%", cy: "32%", r: "72%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#2c241b" }, gHubBed);
    sv("stop", { offset: "62%", "stop-color": "#15110c" }, gHubBed);
    sv("stop", { offset: "100%", "stop-color": "#090705" }, gHubBed);

    // Recessed coin medallion dish on verdigris ring
    const gCoinDish = sv("radialGradient", { id: "ast-coin-dish", cx: "62%", cy: "65%", r: "65%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#274140", "stop-opacity": "0.65" }, gCoinDish);
    sv("stop", { offset: "70%", "stop-color": "#112020", "stop-opacity": "0.78" }, gCoinDish);
    sv("stop", { offset: "100%", "stop-color": "#071010", "stop-opacity": "0.92" }, gCoinDish);

    // Crisp cast shadow for coin-relief medallions
    const fRelief = sv("filter", { id: "ast-relief", x: "-25%", y: "-25%", width: "155%", height: "155%" }, defs);
    sv("feDropShadow", { dx: "1.1", dy: "1.8", stdDeviation: "1.1", "flood-color": "#071010", "flood-opacity": "0.86" }, fRelief);

    // Deep 3D cast drop-shadow beneath the pivoting brass alidade sight-arm
    const fAlidadeSh = sv("filter", { id: "ast-alidade-sh", x: "-38%", y: "-38%", width: "180%", height: "180%" }, defs);
    sv("feDropShadow", { dx: "6", dy: "9", stdDeviation: "6", "flood-color": "#070301", "flood-opacity": "0.68" }, fAlidadeSh);

    /* --- 1. Navigator's Desk Backdrop --- */
    sv("image", {
      href: "./assets/puzzles-teste/mesa-disco.jpg",
      x: 0, y: 0, width: 800, height: 800,
      preserveAspectRatio: "xMidYMid slice"
    }, svg);

    // Subtle chalk/silverpoint compass crosshairs etched onto slate desk around instrument
    const deskMarks = sv("g", { opacity: "0.24", "pointer-events": "none" }, svg);
    sv("circle", { cx: CX, cy: CY, r: 368, fill: "none", stroke: "#d9c296", "stroke-width": "0.9", "stroke-dasharray": "4 8" }, deskMarks);
    for (let deg = 0; deg < 360; deg += 30) {
      const [x1, y1] = polar(357, deg);
      const [x2, y2] = polar(deg % 90 === 0 ? 378 : 368, deg);
      sv("line", { x1, y1, x2, y2, stroke: "#d9c296", "stroke-width": deg % 90 === 0 ? "1.3" : "0.8" }, deskMarks);
    }

    /* --- 2. Deep Physical Cast Shadow Grounding the Heavy Bronze Instrument --- */
    sv("circle", { cx: CX + 13, cy: CY + 17, r: 364, fill: "url(#ast-desk-shadow)", "pointer-events": "none" }, svg);
    sv("circle", { cx: CX + 4, cy: CY + 6, r: 353, fill: "rgba(8,5,2,0.58)", "pointer-events": "none" }, svg);

    /* --- 3. Fixed Outer Machined Gear & Bolted Letter Plate (r = 276..354) --- */
    const outerG = sv("g", { id: "ast-ring-outer" }, svg);

    // 72-tooth machined outer gear silhouette
    const gearD = gearRimPath(72, 345.5, 354.2);
    sv("path", { d: gearD, fill: "url(#pat-bronze)", stroke: "#241305", "stroke-width": "1.2" }, outerG);
    sv("path", { d: gearD, fill: "url(#ast-bronze-light)", "pointer-events": "none" }, outerG);

    // Raised milled outer collar ring (r=338..346)
    sv("circle", { cx: CX, cy: CY, r: 344, fill: "none", stroke: "#4a2c0b", "stroke-width": "6" }, outerG);
    sv("circle", { cx: CX, cy: CY, r: 345.2, fill: "none", stroke: "rgba(255,232,178,0.42)", "stroke-width": "1.2" }, outerG);
    sv("circle", { cx: CX, cy: CY, r: 339.5, fill: "none", stroke: "#1c0e03", "stroke-width": "1.6" }, outerG);

    // Main outer letter plate annulus (r=276..339)
    const outerPlateD = annulusPath(339.5, 276);
    sv("path", { d: outerPlateD, fill: "url(#pat-bronze)", "fill-rule": "evenodd" }, outerG);
    sv("path", { d: outerPlateD, fill: "url(#ast-bronze-light)", "fill-rule": "evenodd", "pointer-events": "none" }, outerG);

    // Subtle concentric lathe-turned guilloché rings
    sv("circle", { cx: CX, cy: CY, r: 334, fill: "none", stroke: "rgba(24,13,3,0.45)", "stroke-width": "1" }, outerG);
    sv("circle", { cx: CX, cy: CY, r: 284.5, fill: "none", stroke: "rgba(24,13,3,0.52)", "stroke-width": "1.1" }, outerG);
    sv("circle", { cx: CX, cy: CY, r: 283.2, fill: "none", stroke: "rgba(255,230,174,0.3)", "stroke-width": "0.8" }, outerG);

    // 72 fine astrolabe degree ticks along inner rim of outer ring (every 5°)
    for (let i = 0; i < 72; i++) {
      const deg = i * 5;
      const major = i % 6 === 0;
      const [x1, y1] = polar(277.2, deg);
      const [x2, y2] = polar(major ? 284.5 : 281.2, deg);
      sv("line", {
        x1, y1, x2, y2,
        stroke: major ? "#201104" : "rgba(32,17,4,0.68)",
        "stroke-width": major ? "1.6" : "0.9"
      }, outerG);
    }

    // 12 Engraved sector divider grooves + 12 domed brass mounting rivets (signaling FIXED outer ring!)
    for (let i = 0; i < 12; i++) {
      const divDeg = i * 30 + 15;
      const [x1, y1] = polar(277, divDeg);
      const [x2, y2] = polar(339, divDeg);
      sv("line", { x1, y1, x2, y2, stroke: "#231305", "stroke-width": "1.5" }, outerG);
      sv("line", { x1: x1 + 0.8, y1: y1 + 0.8, x2: x2 + 0.8, y2: y2 + 0.8, stroke: "rgba(255,234,186,0.34)", "stroke-width": "0.8" }, outerG);

      // Bolted brass mounting rivet seated near outer collar
      const [rx, ry] = polar(335.5, divDeg);
      sv("circle", { cx: rx + 1.1, cy: ry + 1.4, r: 5.1, fill: "rgba(12,6,2,0.65)" }, outerG);
      sv("circle", { cx: rx, cy: ry, r: 4.8, fill: "url(#ast-rivet)", stroke: "#2c1806", "stroke-width": "0.9" }, outerG);
      // Tiny slotted screwhead groove
      const sRad = (divDeg + 25) * Math.PI / 180;
      sv("line", {
        x1: rx - Math.cos(sRad) * 3.1, y1: ry - Math.sin(sRad) * 3.1,
        x2: rx + Math.cos(sRad) * 3.1, y2: ry + Math.sin(sRad) * 3.1,
        stroke: "#2d1705", "stroke-width": "1.05", "stroke-linecap": "round"
      }, outerG);
    }

    // 12 Deeply Engraved Marcellus Letters (A..V) on fixed outer plate
    outerLetterEls = [];
    OUTER.forEach((letter, i) => {
      const deg = i * 30;
      const [lx, ly] = polar(309.5, deg);
      const lg = sv("g", { transform: `translate(${lx.toFixed(2)},${ly.toFixed(2)}) rotate(${deg})` }, outerG);
      // Lower-right warm gold bevel highlight
      sv("text", {
        x: 1.0, y: 1.3,
        "text-anchor": "middle", "dominant-baseline": "central",
        "font-family": "Marcellus, Georgia, serif", "font-size": "32", "font-weight": "700",
        fill: "rgba(255,236,188,0.48)", "pointer-events": "none"
      }, lg).textContent = letter;
      // Deeply incised dark bronze letter
      const txt = sv("text", {
        x: 0, y: 0,
        "text-anchor": "middle", "dominant-baseline": "central",
        "font-family": "Marcellus, Georgia, serif", "font-size": "32", "font-weight": "700",
        fill: "#1a0e03", stroke: "#0c0602", "stroke-width": "0.35", "pointer-events": "none"
      }, lg);
      txt.textContent = letter;
      outerLetterEls.push(txt);
    });

    /* --- 4. Deep Recessed Ambient-Occlusion Track 1 (r = 270..278) --- */
    sv("circle", { cx: CX, cy: CY, r: 274, fill: "none", stroke: "#110903", "stroke-width": "7.5" }, svg);
    sv("circle", { cx: CX, cy: CY, r: 277.6, fill: "none", stroke: "rgba(255,228,172,0.34)", "stroke-width": "1.1" }, svg);
    sv("circle", { cx: CX, cy: CY, r: 270.4, fill: "none", stroke: "#070401", "stroke-width": "1.6" }, svg);

    /* --- 5. Rotatable Middle Verdigris-Bronze Ring (r = 192..271) --- */
    ringMidG = sv("g", {
      id: "ast-ring-mid",
      style: "cursor:grab",
      transform: `rotate(${visDegM} ${CX} ${CY})`
    }, svg);

    const midPlateD = annulusPath(270.5, 192);
    sv("path", { d: midPlateD, fill: "url(#pat-verdigris)", "fill-rule": "evenodd" }, ringMidG);
    sv("path", { d: midPlateD, fill: "rgba(10,22,22,0.34)", "fill-rule": "evenodd", "pointer-events": "none" }, ringMidG);

    // Raised brass retaining rims framing the verdigris band
    sv("circle", { cx: CX, cy: CY, r: 268.8, fill: "none", stroke: "#b98438", "stroke-width": "3.4" }, ringMidG);
    sv("circle", { cx: CX, cy: CY, r: 266.8, fill: "none", stroke: "#142222", "stroke-width": "1.2" }, ringMidG);
    sv("circle", { cx: CX, cy: CY, r: 194.2, fill: "none", stroke: "#b07c33", "stroke-width": "3.2" }, ringMidG);
    sv("circle", { cx: CX, cy: CY, r: 196.2, fill: "none", stroke: "#132020", "stroke-width": "1.2" }, ringMidG);

    // Fine incised inner guide fillets (spaced cleanly outside r=26 medallions)
    sv("circle", { cx: CX, cy: CY, r: 260.2, fill: "none", stroke: "rgba(226,184,106,0.24)", "stroke-width": "0.9", "stroke-dasharray": "3 5" }, ringMidG);
    sv("circle", { cx: CX, cy: CY, r: 200.5, fill: "none", stroke: "rgba(226,184,106,0.22)", "stroke-width": "0.9" }, ringMidG);

    // 12 sector grooves + 12 Sculpted Brass Thumb-Lugs (clearly tactile & rotatable!)
    for (let i = 0; i < 12; i++) {
      const divDeg = i * 30 + 15;
      const [x1, y1] = polar(196, divDeg);
      const [x2, y2] = polar(267, divDeg);
      sv("line", { x1, y1, x2, y2, stroke: "rgba(10,18,18,0.72)", "stroke-width": "1.4" }, ringMidG);
      sv("line", { x1: x1 + 0.7, y1: y1 + 0.7, x2: x2 + 0.7, y2: y2 + 0.7, stroke: "rgba(182,216,204,0.2)", "stroke-width": "0.7" }, ringMidG);

      // Sculpted knurled brass grip lug seated along outer verdigris edge
      const [lx, ly] = polar(262.2, divDeg);
      const lugG = sv("g", { transform: `translate(${lx.toFixed(2)},${ly.toFixed(2)}) rotate(${divDeg})` }, ringMidG);
      sv("ellipse", { cx: 1.0, cy: 1.5, rx: 5.8, ry: 4.5, fill: "rgba(6,12,12,0.72)" }, lugG);
      sv("ellipse", { cx: 0, cy: 0, rx: 5.5, ry: 4.2, fill: "url(#ast-rivet)", stroke: "#2b1906", "stroke-width": "0.85" }, lugG);
      // 3 fine tactile knurl grooves across lug
      sv("line", { x1: -2.6, y1: -2.2, x2: -2.6, y2: 2.2, stroke: "#3b2208", "stroke-width": "0.8" }, lugG);
      sv("line", { x1: 0, y1: -2.6, x2: 0, y2: 2.6, stroke: "#3b2208", "stroke-width": "0.8" }, lugG);
      sv("line", { x1: 2.6, y1: -2.2, x2: 2.6, y2: 2.2, stroke: "#3b2208", "stroke-width": "0.8" }, lugG);
    }

    // 12 Enlarged & Brightened Embossed Classical Greek Coin-Relief Glyphs on the verdigris ring
    const ringReliefPal = { main: "url(#ast-coin-gold)", cut: "#101e1e", hi: "#fff6d8" };
    MID.forEach((name, i) => {
      const deg = i * 30;
      const [gx, gy] = polar(231.5, deg);
      const cell = sv("g", { transform: `translate(${gx.toFixed(2)},${gy.toFixed(2)}) rotate(${deg})` }, ringMidG);
      // Enlarged r=26 recessed coin bed with crisp bright antique-gold rim stroke
      sv("circle", { cx: 0, cy: 0, r: 26, fill: "url(#ast-coin-dish)", stroke: "#d9a854", "stroke-width": "1.25" }, cell);
      sv("circle", { cx: 0, cy: 0, r: 23.6, fill: "none", stroke: "rgba(6,14,14,0.72)", "stroke-width": "0.9" }, cell);
      const reliefG = sv("g", { filter: "url(#ast-relief)", transform: "scale(1.28)" }, cell);
      drawReliefGlyph(reliefG, name, ringReliefPal);
    });

    // Generous transparent hit annulus for effortless ring dragging
    sv("circle", { cx: CX, cy: CY, r: 231.5, fill: "none", stroke: "transparent", "stroke-width": "78" }, ringMidG);

    /* --- 6. Deep Recessed Step Track 2 (r = 186..193) --- */
    sv("circle", { cx: CX, cy: CY, r: 189.5, fill: "none", stroke: "#0e0702", "stroke-width": "7.2" }, svg);
    sv("circle", { cx: CX, cy: CY, r: 192.6, fill: "none", stroke: "rgba(255,226,166,0.32)", "stroke-width": "1" }, svg);
    sv("circle", { cx: CX, cy: CY, r: 186.2, fill: "none", stroke: "#080401", "stroke-width": "1.5" }, svg);

    /* --- 7. Rotatable Inner Burnished-Bronze Hour Ring (r = 104..187) --- */
    ringInG = sv("g", {
      id: "ast-ring-in",
      style: "cursor:grab",
      transform: `rotate(${visDegI} ${CX} ${CY})`
    }, svg);

    const inPlateD = annulusPath(186.5, 104);
    sv("path", { d: inPlateD, fill: "url(#pat-bronze)", "fill-rule": "evenodd" }, ringInG);
    sv("path", { d: inPlateD, fill: "url(#ast-inner-tint)", "fill-rule": "evenodd", "pointer-events": "none" }, ringInG);

    // Concentric burnished guilloché grooves
    sv("circle", { cx: CX, cy: CY, r: 184.5, fill: "none", stroke: "rgba(255,232,180,0.44)", "stroke-width": "1.4" }, ringInG);
    sv("circle", { cx: CX, cy: CY, r: 179.5, fill: "none", stroke: "rgba(32,16,4,0.52)", "stroke-width": "1" }, ringInG);
    sv("circle", { cx: CX, cy: CY, r: 112.5, fill: "none", stroke: "rgba(32,16,4,0.58)", "stroke-width": "1.1" }, ringInG);
    sv("circle", { cx: CX, cy: CY, r: 109.5, fill: "none", stroke: "rgba(255,230,174,0.34)", "stroke-width": "0.9" }, ringInG);

    // 12 radial hour dividers + 12 small brass grip studs
    for (let i = 0; i < 12; i++) {
      const divDeg = i * 30 + 15;
      const [x1, y1] = polar(112, divDeg);
      const [x2, y2] = polar(180, divDeg);
      sv("line", { x1, y1, x2, y2, stroke: "rgba(34,18,5,0.62)", "stroke-width": "1.2" }, ringInG);

      // Petite raised brass grip stud along outer edge of inner ring
      const [sx, sy] = polar(176.5, divDeg);
      sv("circle", { cx: sx + 0.8, cy: sy + 1.1, r: 3.4, fill: "rgba(16,8,2,0.58)" }, ringInG);
      sv("circle", { cx: sx, cy: sy, r: 3.2, fill: "url(#ast-rivet)", stroke: "#2d1705", "stroke-width": "0.7" }, ringInG);
    }

    // 12 Deeply Incised Roman Numerals (I..XII)
    INNER.forEach((numeral, i) => {
      const deg = i * 30;
      const [nx, ny] = polar(146, deg);
      const ng = sv("g", { transform: `translate(${nx.toFixed(2)},${ny.toFixed(2)}) rotate(${deg})` }, ringInG);
      const fSize = numeral.length >= 4 ? "20" : numeral.length === 3 ? "22" : "24";
      sv("text", {
        x: 0.8, y: 1.0,
        "text-anchor": "middle", "dominant-baseline": "central",
        "font-family": "Marcellus, Georgia, serif", "font-size": fSize, "font-weight": "700",
        fill: "rgba(255,238,196,0.48)", "pointer-events": "none"
      }, ng).textContent = numeral;
      sv("text", {
        x: 0, y: 0,
        "text-anchor": "middle", "dominant-baseline": "central",
        "font-family": "Marcellus, Georgia, serif", "font-size": fSize, "font-weight": "700",
        fill: "#1a0d03", stroke: "#0b0501", "stroke-width": "0.3", "pointer-events": "none"
      }, ng).textContent = numeral;
    });

    // Transparent hit annulus for inner ring drag
    sv("circle", { cx: CX, cy: CY, r: 145.5, fill: "none", stroke: "transparent", "stroke-width": "82" }, ringInG);

    /* --- 8. Stationary Top-Left Candlelight & Metallic Sheen Overlay --- */
    const sheenG = sv("g", { "pointer-events": "none" }, svg);
    sv("path", { d: annulusPath(270.5, 192), fill: "url(#ast-verd-light)", "fill-rule": "evenodd" }, sheenG);
    sv("path", { d: annulusPath(186.5, 104), fill: "url(#ast-bronze-light)", "fill-rule": "evenodd", opacity: "0.72" }, sheenG);

    // Subtle celebratory golden halo (hidden until solved)
    solvedHaloG = sv("g", { opacity: "0", "pointer-events": "none", style: "transition:opacity .45s ease" }, svg);
    sv("circle", { cx: CX, cy: CY, r: 274, fill: "none", stroke: "#f8d47e", "stroke-width": "2.6", filter: "url(#f-gold-glow)" }, solvedHaloG);
    sv("circle", { cx: CX, cy: CY, r: 189.5, fill: "none", stroke: "#f8d47e", "stroke-width": "2.2", filter: "url(#f-gold-glow)" }, solvedHaloG);

    /* --- 9. Physical Pivoting Brass Alidade Sight-Arm & Central Ornate Rosette Hub --- */
    // Static recessed seat collar around central pivot (r=96..105)
    sv("circle", { cx: CX, cy: CY, r: 103.5, fill: "#130a03", stroke: "#3a2209", "stroke-width": "1.5", "pointer-events": "none" }, svg);
    sv("circle", { cx: CX, cy: CY, r: 99.5, fill: "url(#pat-bronze)", stroke: "#c99242", "stroke-width": "1.4", "pointer-events": "none" }, svg);
    sv("circle", { cx: CX, cy: CY, r: 99.5, fill: "url(#ast-bronze-light)", "pointer-events": "none" }, svg);

    // Stationary shadow wrapper so the 3D cast drop-shadow (dx=6, dy=9) always falls away from the top-left candle!
    const alidadeWrap = sv("g", {
      id: "ast-alidade-wrap",
      filter: "url(#ast-alidade-sh)",
      "pointer-events": "none"
    }, svg);

    // Rotating Alidade Sight-Arm (pointing UP at 0° before rotation)
    alidadeG = sv("g", {
      id: "ast-alidade",
      "pointer-events": "none",
      transform: `rotate(${visAlidadeDeg} ${CX} ${CY})`
    }, alidadeWrap);

    // Ornate counterweight spear tail pointing opposite (downward, y = CY+66 .. CY+124)
    sv("path", {
      d: `M ${CX - 11} ${CY + 66} L ${CX + 11} ${CY + 66} L ${CX + 6} ${CY + 104} L ${CX} ${CY + 124} L ${CX - 6} ${CY + 104} Z`,
      fill: "url(#ast-alidade-brass)", stroke: "#2b1705", "stroke-width": "1.4", "stroke-linejoin": "round"
    }, alidadeG);
    sv("path", {
      d: `M ${CX} ${CY + 84} L ${CX + 3.2} ${CY + 98} L ${CX} ${CY + 109} L ${CX - 3.2} ${CY + 98} Z`,
      fill: "#1a0e04"
    }, alidadeG);

    // Pierced twin sight-rails running upward from hub (y=CY-68) to magnifying bezel (y=CY-278)
    // Leaves crystal-clear viewing windows directly over the inner hour ring AND enlarged r=26 middle coin medallions!
    sv("path", {
      d: [
        // Outer silhouette of pierced alidade arm
        `M ${CX - 14} ${CY - 68}`,
        `L ${CX - 32} ${CY - 108}`,
        `L ${CX - 33} ${CY - 185}`,
        `L ${CX - 37.5} ${CY - 196}`,
        `L ${CX - 37.5} ${CY - 269}`,
        `L ${CX - 26} ${CY - 286}`,
        `L ${CX + 26} ${CY - 286}`,
        `L ${CX + 37.5} ${CY - 269}`,
        `L ${CX + 37.5} ${CY - 196}`,
        `L ${CX + 33} ${CY - 185}`,
        `L ${CX + 32} ${CY - 108}`,
        `L ${CX + 14} ${CY - 68} Z`,
        // Inner open viewing window over Inner Hour Ring (r=113..178)
        `M ${CX - 25} ${CY - 114}`,
        `L ${CX + 25} ${CY - 114}`,
        `L ${CX + 25.5} ${CY - 178}`,
        `L ${CX - 25.5} ${CY - 178} Z`,
        // Inner open viewing window over Middle Verdigris Ring (r=198..264)
        `M ${CX - 30} ${CY - 199}`,
        `L ${CX + 30} ${CY - 199}`,
        `L ${CX + 30} ${CY - 264}`,
        `L ${CX - 30} ${CY - 264} Z`
      ].join(" "),
      fill: "url(#ast-alidade-brass)",
      "fill-rule": "evenodd",
      stroke: "#291605",
      "stroke-width": "1.45",
      "stroke-linejoin": "round"
    }, alidadeG);

    // Specular edge bevel highlights on the pierced brass rails
    sv("path", {
      d: `M ${CX - 30} ${CY - 110} L ${CX - 31} ${CY - 183} M ${CX - 35.5} ${CY - 198} L ${CX - 35.5} ${CY - 267}`,
      stroke: "rgba(255,240,196,0.52)", "stroke-width": "1.1", "stroke-linecap": "round"
    }, alidadeG);

    // Active-ring brass index pips inside the viewing windows (highlights whether current seal is on MID or IN!)
    alidadePipMid = sv("g", {}, alidadeG);
    sv("path", {
      d: `M ${CX - 30.5} ${CY - 231.5} L ${CX - 25} ${CY - 235.5} L ${CX - 25} ${CY - 227.5} Z M ${CX + 30.5} ${CY - 231.5} L ${CX + 25} ${CY - 235.5} L ${CX + 25} ${CY - 227.5} Z`,
      fill: "#ffdf96", stroke: "#3b2106", "stroke-width": "0.9"
    }, alidadePipMid);

    alidadePipIn = sv("g", {}, alidadeG);
    sv("path", {
      d: `M ${CX - 25.5} ${CY - 146} L ${CX - 19.5} ${CY - 150} L ${CX - 19.5} ${CY - 142} Z M ${CX + 25.5} ${CY - 146} L ${CX + 19.5} ${CY - 150} L ${CX + 19.5} ${CY - 142} Z`,
      fill: "#ffdf96", stroke: "#3b2106", "stroke-width": "0.9"
    }, alidadePipIn);

    // Outer Vernier Pointer Tooth engaging the outer gear rim
    sv("path", {
      d: `M ${CX - 7} ${CY - 338} L ${CX} ${CY - 355} L ${CX + 7} ${CY - 338} Z`,
      fill: "url(#ast-alidade-brass)", stroke: "#281505", "stroke-width": "1.2", "stroke-linejoin": "round"
    }, alidadeG);

    // Beveled Brass Magnifying Crystal Ring at r = 309.5 (frames the aligned outer letter!)
    const lensCY = CY - 309.5;
    // Outer brass bezel collar
    sv("circle", { cx: CX, cy: lensCY, r: 30.5, fill: "none", stroke: "#261404", "stroke-width": "9.5" }, alidadeG);
    sv("circle", { cx: CX, cy: lensCY, r: 30.5, fill: "none", stroke: "url(#ast-alidade-brass)", "stroke-width": "7.0" }, alidadeG);
    lensGlowRing = sv("circle", {
      cx: CX, cy: lensCY, r: 30.5,
      fill: "none", stroke: "#ffe199", "stroke-width": "1.4", opacity: "0.75"
    }, alidadeG);
    // Magnifying crystal glass pane
    sv("circle", { cx: CX, cy: lensCY, r: 26.2, fill: "url(#ast-lens-glass)", stroke: "rgba(255,244,212,0.5)", "stroke-width": "0.9" }, alidadeG);
    // Crisp glass specular crescent glint (top-left)
    sv("path", {
      d: `M ${CX - 18} ${lensCY - 8} A 20 20 0 0 1 ${CX + 7} ${lensCY - 19} A 17 17 0 0 0 ${CX - 14} ${lensCY - 3} Z`,
      fill: "rgba(255,250,235,0.34)"
    }, alidadeG);
    // Tiny hairline fiducial notches at N/S/E/W of magnifying bezel
    sv("path", {
      d: `M ${CX} ${lensCY - 27} L ${CX} ${lensCY - 21} M ${CX} ${lensCY + 27} L ${CX} ${lensCY + 21} M ${CX - 27} ${lensCY} L ${CX - 21} ${lensCY} M ${CX + 27} ${lensCY} L ${CX + 21} ${lensCY}`,
      stroke: "rgba(255,228,162,0.7)", "stroke-width": "1.1"
    }, alidadeG);

    /* --- 10. Sculpted Ornate Central Bronze Rosette Hub (r=92, ZERO smartwatch UI!) --- */
    const hubG = sv("g", { "pointer-events": "none" }, svg);

    // 16-scallop sculpted bronze rosette flange
    const rosetteD = gearRimPath(16, 84, 92);
    sv("path", { d: rosetteD, fill: "url(#pat-bronze)", stroke: "#241305", "stroke-width": "1.6", filter: "url(#f-cast-shadow)" }, hubG);
    sv("path", { d: rosetteD, fill: "url(#ast-bronze-light)" }, hubG);

    // Stepped decorative brass collars
    sv("circle", { cx: CX, cy: CY, r: 78, fill: "none", stroke: "#281505", "stroke-width": "2.4" }, hubG);
    sv("circle", { cx: CX, cy: CY, r: 75.5, fill: "none", stroke: "rgba(255,232,178,0.5)", "stroke-width": "1.2" }, hubG);
    sv("circle", { cx: CX, cy: CY, r: 62, fill: "url(#pat-bronze)", stroke: "#241305", "stroke-width": "2" }, hubG);
    sv("circle", { cx: CX, cy: CY, r: 62, fill: "url(#ast-bronze-light)" }, hubG);

    // 4 tiny cardinal brass rivets on the rosette collar
    for (let deg = 45; deg < 360; deg += 90) {
      const [rx, ry] = polar(70, deg);
      sv("circle", { cx: rx + 0.8, cy: ry + 1.0, r: 3.8, fill: "rgba(10,5,1,0.6)" }, hubG);
      sv("circle", { cx: rx, cy: ry, r: 3.5, fill: "url(#ast-rivet)", stroke: "#291605", "stroke-width": "0.8" }, hubG);
    }

    // Recessed Dark Enamel Optical Hub Bed (r=47)
    sv("circle", { cx: CX, cy: CY, r: 50, fill: "#130b04", stroke: "#d9a24b", "stroke-width": "2.2" }, hubG);
    sv("circle", { cx: CX, cy: CY, r: 46.5, fill: "url(#ast-hub-bed)", stroke: "#090502", "stroke-width": "1.5" }, hubG);

    // Subtle engraved 8-point classical compass-star filigree inside the dark enamel bed
    const compassG = sv("g", { opacity: "0.28" }, hubG);
    sv("circle", { cx: CX, cy: CY, r: 39, fill: "none", stroke: "#d9a44c", "stroke-width": "0.8", "stroke-dasharray": "2 4" }, compassG);
    for (let deg = 0; deg < 360; deg += 45) {
      const [x1, y1] = polar(deg % 90 === 0 ? 22 : 27, deg);
      const [x2, y2] = polar(43, deg);
      sv("line", { x1, y1, x2, y2, stroke: "#d9a44c", "stroke-width": deg % 90 === 0 ? "1.3" : "0.8" }, compassG);
    }

    // Single gold-etched aligned outer letter (purely diegetic mechanical readout — no modern UI label!)
    lensLetterEl = sv("text", {
      x: CX, y: CY + 1,
      "text-anchor": "middle", "dominant-baseline": "central",
      "font-family": "Marcellus, Georgia, serif", "font-size": "40", "font-weight": "700",
      fill: "#f4d185", filter: "url(#f-carved-stone)"
    }, hubG);
    lensLetterEl.textContent = currentAlignedLetter();

    // Subtle curved glass highlight over the recessed enamel lens
    sv("path", {
      d: `M ${CX - 30} ${CY - 16} A 34 34 0 0 1 ${CX + 16} ${CY - 30} A 30 30 0 0 0 ${CX - 25} ${CY - 10} Z`,
      fill: "rgba(255,244,214,0.12)"
    }, hubG);
  }

  /* ==================== ANIMATION LOOP (SMOOTH RING & ALIDADE MOTION) ==================== */
  function startAnim() {
    if (rafId !== null || !tabActive) return;
    rafId = requestAnimationFrame(tickAnim);
  }

  function tickAnim() {
    rafId = null;
    if (!tabActive) return;

    const ease = REDUCED_MOTION() ? 1 : 0.22;
    let moving = false;

    if (!dragState || dragState.ring !== "mid") {
      const dm = targetDegM - visDegM;
      if (Math.abs(dm) > 0.08) {
        visDegM += dm * ease;
        moving = true;
      } else {
        visDegM = targetDegM;
      }
    }

    if (!dragState || dragState.ring !== "in") {
      const di = targetDegI - visDegI;
      if (Math.abs(di) > 0.08) {
        visDegI += di * ease;
        moving = true;
      } else {
        visDegI = targetDegI;
      }
    }

    // Compute live alidade target
    const desiredAlidade = sealAngle(SEALS[activeSeal]);
    if (dragState && dragState.ring === SEALS[activeSeal].kind) {
      // Physically track the active seal while its ring is being dragged
      visAlidadeDeg += shortestAngleDelta(visAlidadeDeg, desiredAlidade) * (REDUCED_MOTION() ? 1 : 0.45);
      targetAlidadeDeg = visAlidadeDeg;
      moving = true;
    } else {
      targetAlidadeDeg = visAlidadeDeg + shortestAngleDelta(visAlidadeDeg, desiredAlidade);
      const da = targetAlidadeDeg - visAlidadeDeg;
      if (Math.abs(da) > 0.08) {
        visAlidadeDeg += da * (REDUCED_MOTION() ? 1 : 0.19);
        moving = true;
      } else {
        visAlidadeDeg = targetAlidadeDeg;
      }
    }

    applySVGTransforms();

    if (moving || dragState) {
      rafId = requestAnimationFrame(tickAnim);
    }
  }

  function applySVGTransforms() {
    if (ringMidG) ringMidG.setAttribute("transform", `rotate(${visDegM.toFixed(3)} ${CX} ${CY})`);
    if (ringInG) ringInG.setAttribute("transform", `rotate(${visDegI.toFixed(3)} ${CX} ${CY})`);
    if (alidadeG) alidadeG.setAttribute("transform", `rotate(${visAlidadeDeg.toFixed(3)} ${CX} ${CY})`);
  }

  /* ==================== POINTER DRAG & MAGNETIC 30° SNAP ==================== */
  function svgPoint(e) {
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const p = pt.matrixTransform(ctm.inverse());
      return { x: p.x, y: p.y };
    }
    const r = svg.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * 800,
      y: ((e.clientY - r.top) / r.height) * 800
    };
  }

  function pointerAngleDeg(pt) {
    return Math.atan2(pt.y - CY, pt.x - CX) * 180 / Math.PI;
  }

  function onSvgPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    const pt = svgPoint(e);
    const dist = Math.hypot(pt.x - CX, pt.y - CY);
    let ring = null;
    if (dist >= 190 && dist <= 276) ring = "mid";
    else if (dist >= 98 && dist < 190) ring = "in";
    if (!ring) return;

    e.preventDefault();
    try { svg.setPointerCapture(e.pointerId); } catch {}

    const startAng = pointerAngleDeg(pt);
    dragState = {
      pointerId: e.pointerId,
      ring,
      lastAng: startAng,
      lastStep: Math.round((ring === "mid" ? visDegM : visDegI) / DEG_PER_STEP),
      velDeg: 0,
      moved: false
    };

    (ring === "mid" ? ringMidG : ringInG).style.cursor = "grabbing";
    startAnim();
  }

  function onSvgPointerMove(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const pt = svgPoint(e);
    const ang = pointerAngleDeg(pt);
    const dAng = shortestAngleDelta(dragState.lastAng, ang);
    dragState.lastAng = ang;
    dragState.velDeg = dragState.velDeg * 0.55 + dAng * 0.45;
    if (Math.abs(dAng) > 0.2) dragState.moved = true;

    if (dragState.ring === "mid") {
      visDegM += dAng;
      const step = Math.round(visDegM / DEG_PER_STEP);
      if (step !== dragState.lastStep) {
        dragState.lastStep = step;
        rotM = mod12(step);
        foley.ratchetClick();
        onRingStepped();
      }
    } else {
      visDegI += dAng;
      const step = Math.round(visDegI / DEG_PER_STEP);
      if (step !== dragState.lastStep) {
        dragState.lastStep = step;
        rotI = mod12(step);
        foley.ratchetClick();
        onRingStepped();
      }
    }
    applySVGTransforms();
  }

  function onSvgPointerUp(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    try { svg.releasePointerCapture(e.pointerId); } catch {}
    const { ring, velDeg } = dragState;
    (ring === "mid" ? ringMidG : ringInG).style.cursor = "grab";

    // Subtle inertial flick clamped to at most ±1 detent step
    const flick = Math.abs(velDeg) > 4.5 ? Math.sign(velDeg) * 14 : 0;

    if (ring === "mid") {
      const snapStep = Math.round((visDegM + flick) / DEG_PER_STEP);
      targetDegM = snapStep * DEG_PER_STEP;
      const newRot = mod12(snapStep);
      if (newRot !== rotM) {
        rotM = newRot;
        foley.ratchetClick();
        onRingStepped();
      }
    } else {
      const snapStep = Math.round((visDegI + flick) / DEG_PER_STEP);
      targetDegI = snapStep * DEG_PER_STEP;
      const newRot = mod12(snapStep);
      if (newRot !== rotI) {
        rotI = newRot;
        foley.ratchetClick();
        onRingStepped();
      }
    }

    dragState = null;
    startAnim();
  }

  function nudgeRing(ring, deltaSteps) {
    if (ring === "mid") {
      const curStep = Math.round(targetDegM / DEG_PER_STEP);
      const nextStep = curStep + deltaSteps;
      targetDegM = nextStep * DEG_PER_STEP;
      rotM = mod12(nextStep);
    } else {
      const curStep = Math.round(targetDegI / DEG_PER_STEP);
      const nextStep = curStep + deltaSteps;
      targetDegI = nextStep * DEG_PER_STEP;
      rotI = mod12(nextStep);
    }
    foley.ratchetClick();
    onRingStepped();
    startAnim();
  }

  function onRingStepped() {
    updateReadoutUI();
    if (isCalibrated() && !calibratedNotified && !solved) {
      calibratedNotified = true;
      foley.bronzeClink(1.18);
      setStatus(
        "disc-status",
        "ok",
        "Os dois anéis encaixaram com um estalo firme! Toque nos 5 lacres de cera e transfira cada letra da lente para os tambores do criptex."
      );
    } else if (!isCalibrated()) {
      calibratedNotified = false;
    }
  }

  /* ==================== WAX SEALS & 5-DRUM CRYPTEX LOCK ==================== */
  function buildWaxSealIconSVG(seal) {
    const mini = sv("svg", { viewBox: "-22 -22 44 44", width: "30", height: "30", "aria-hidden": "true" });
    if (seal.kind === "mid") {
      const pal = { main: "#f4d38c", cut: "#5b140b", hi: "#fff3cf" };
      drawReliefGlyph(mini, seal.val, pal);
    } else {
      const t = sv("text", {
        x: 0, y: 1,
        "text-anchor": "middle", "dominant-baseline": "central",
        "font-family": "Marcellus, Georgia, serif", "font-size": "18", "font-weight": "700",
        fill: "#f8dca0", stroke: "#4a1008", "stroke-width": "0.5"
      }, mini);
      t.textContent = seal.val;
    }
    return mini;
  }

  function renderWaxSeals() {
    const row = $("disc-seals");
    row.replaceChildren();
    SEALS.forEach((seal, idx) => {
      const btn = h("button", {
        type: "button",
        class: "wax-seal-btn" + (idx === activeSeal ? " active" : ""),
        "aria-pressed": String(idx === activeSeal),
        "aria-label": `Lacre ${idx + 1}: ${seal.val} (${seal.kind === "mid" ? "anel de símbolos" : "anel das horas"})`,
        onclick: () => selectSeal(idx, true)
      });
      const disc = h("span", { class: "wax-disc" });
      if (solved) {
        disc.style.borderColor = "#ffe29a";
        disc.style.boxShadow = "0 0 12px rgba(246,204,114,0.65), 0 4px 8px rgba(48,14,6,0.45)";
      }
      disc.appendChild(buildWaxSealIconSVG(seal));
      btn.append(disc, h("span", { class: "wax-lbl" }, seal.val));
      row.appendChild(btn);
    });
  }

  function selectSeal(idx, withSound = false) {
    activeSeal = idx;
    activeDrum = idx;
    if (withSound) foley.waxStamp();
    renderWaxSeals();
    renderDrums(false);
    updateReadoutUI();
    startAnim();
  }

  function stepDrum(idx, delta) {
    drumIdx[idx] = mod12(drumIdx[idx] + delta);
    activeDrum = idx;
    activeSeal = idx;
    foley.ratchetClick();
    renderWaxSeals();
    renderDrums(false);
    updateReadoutUI();
    startAnim();
  }

  function setDrumLetter(idx, letter) {
    const pos = OUTER.indexOf(letter.toUpperCase());
    if (pos === -1) return false;
    drumIdx[idx] = pos;
    foley.ratchetClick();
    const nextIdx = Math.min(SEALS.length - 1, idx + 1);
    activeDrum = nextIdx;
    activeSeal = nextIdx;
    renderWaxSeals();
    renderDrums(true);
    updateReadoutUI();
    startAnim();
    return true;
  }

  function renderDrums(focusActive = false) {
    const box = $("disc-drums");
    const prevFocusIdx = Array.from(box.querySelectorAll(".drum-wheel")).indexOf(document.activeElement);
    box.replaceChildren();

    const wheelEls = [];
    SEALS.forEach((seal, idx) => {
      const col = h("div", { class: "drum-col" });
      const cur = drumIdx[idx];
      const prevL = OUTER[mod12(cur - 1)];
      const curL = OUTER[cur];
      const nextL = OUTER[mod12(cur + 1)];

      const upBtn = h("button", {
        type: "button",
        class: "drum-arrow",
        "aria-label": `Girar tambor ${idx + 1} (${seal.val}) para cima`,
        onclick: () => stepDrum(idx, -1)
      }, "▲");
      upBtn.style.minHeight = "44px";

      const wheel = h("div", {
        class: "drum-wheel" + (idx === activeDrum ? " active-drum" : ""),
        tabindex: "0",
        role: "spinbutton",
        "aria-label": `Tambor ${idx + 1} (${seal.val}): letra ${curL}`,
        "aria-valuemin": "1",
        "aria-valuemax": String(OUTER.length),
        "aria-valuenow": String(cur + 1),
        "aria-valuetext": curL
      });
      wheel.style.touchAction = "none";
      if (solved) {
        wheel.style.borderColor = "#fff0bf";
        wheel.style.boxShadow = "0 0 12px rgba(246,204,114,0.6), inset 0 6px 8px rgba(0,0,0,.42), inset 0 -6px 8px rgba(0,0,0,.48)";
      }

      wheel.append(
        h("span", { class: "d-prev", "aria-hidden": "true" }, prevL),
        h("span", { class: "d-cur" }, curL),
        h("span", { class: "d-next", "aria-hidden": "true" }, nextL)
      );

      // Mouse wheel support
      wheel.addEventListener("wheel", e => {
        e.preventDefault();
        stepDrum(idx, e.deltaY > 0 ? 1 : -1);
      }, { passive: false });

      // Vertical touch/pointer swipe + tap-to-select
      let swipeY = null;
      let swiped = false;
      wheel.addEventListener("pointerdown", e => {
        if (e.button !== undefined && e.button !== 0) return;
        swipeY = e.clientY;
        swiped = false;
        try { wheel.setPointerCapture(e.pointerId); } catch {}
      });
      wheel.addEventListener("pointermove", e => {
        if (swipeY === null) return;
        const dy = e.clientY - swipeY;
        if (Math.abs(dy) >= 22) {
          const steps = Math.trunc(dy / 22);
          swipeY += steps * 22;
          swiped = true;
          // Dragging cylinder down pulls previous letter into view (natural physical drum)
          drumIdx[idx] = mod12(drumIdx[idx] - steps);
          activeDrum = idx;
          activeSeal = idx;
          foley.ratchetClick();
          // Update text & active highlight in-place during swipe so pointer capture stays intact
          const c = drumIdx[idx];
          wheel.querySelector(".d-prev").textContent = OUTER[mod12(c - 1)];
          wheel.querySelector(".d-cur").textContent = OUTER[c];
          wheel.querySelector(".d-next").textContent = OUTER[mod12(c + 1)];
          wheel.setAttribute("aria-valuenow", String(c + 1));
          wheel.setAttribute("aria-valuetext", OUTER[c]);
          wheel.setAttribute("aria-label", `Tambor ${idx + 1} (${seal.val}): letra ${OUTER[c]}`);
          box.querySelectorAll(".drum-wheel").forEach((w, wi) => w.classList.toggle("active-drum", wi === idx));
          renderWaxSeals();
          updateReadoutUI();
          startAnim();
        }
      });
      const finishSwipe = e => {
        if (swipeY === null) return;
        try { wheel.releasePointerCapture(e.pointerId); } catch {}
        swipeY = null;
        if (!swiped) {
          selectSeal(idx, true);
        }
      };
      wheel.addEventListener("pointerup", finishSwipe);
      wheel.addEventListener("pointercancel", finishSwipe);

      // Keyboard navigation & direct letter typing
      wheel.addEventListener("keydown", e => {
        if (e.key === "ArrowUp") {
          e.preventDefault();
          stepDrum(idx, -1);
          box.querySelectorAll(".drum-wheel")[idx]?.focus();
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          stepDrum(idx, 1);
          box.querySelectorAll(".drum-wheel")[idx]?.focus();
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          const prev = Math.max(0, idx - 1);
          selectSeal(prev, false);
          box.querySelectorAll(".drum-wheel")[prev]?.focus();
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          const next = Math.min(SEALS.length - 1, idx + 1);
          selectSeal(next, false);
          box.querySelectorAll(".drum-wheel")[next]?.focus();
        } else if (e.key === "Backspace") {
          e.preventDefault();
          const prev = Math.max(0, idx - 1);
          selectSeal(prev, false);
          box.querySelectorAll(".drum-wheel")[prev]?.focus();
        } else if (e.key === "Enter") {
          e.preventDefault();
          tryUnlock();
        } else if (e.key.length === 1 && /^[a-zA-Z]$/.test(e.key)) {
          if (setDrumLetter(idx, e.key)) {
            e.preventDefault();
          }
        }
      });

      const dnBtn = h("button", {
        type: "button",
        class: "drum-arrow",
        "aria-label": `Girar tambor ${idx + 1} (${seal.val}) para baixo`,
        onclick: () => stepDrum(idx, 1)
      }, "▼");
      dnBtn.style.minHeight = "44px";

      col.append(upBtn, wheel, dnBtn);
      box.appendChild(col);
      wheelEls.push(wheel);
    });

    if (focusActive && wheelEls[activeDrum]) {
      wheelEls[activeDrum].focus();
    } else if (prevFocusIdx >= 0 && wheelEls[prevFocusIdx]) {
      wheelEls[prevFocusIdx].focus();
    }
  }

  /* ==================== UI READOUT & UNLOCK LOGIC ==================== */
  function updateReadoutUI() {
    const symLetter = letterOverRuleSym();
    const hrUnder = symbolUnderRuleHour();
    const cal = isCalibrated();
    $("disc-stat").textContent = `${activeRule1.sym} → ${symLetter} · ${activeRule2.hour} sob ${hrUnder}${cal ? " ✓" : ""}`;

    const seal = SEALS[activeSeal];
    if (!seal) return;
    const aligned = currentAlignedLetter(seal);
    if (lensLetterEl) {
      lensLetterEl.textContent = aligned;
      lensLetterEl.setAttribute("fill", solved ? "#fff3c2" : "#f4d185");
    }

    // Highlight active ring pointer pips on the physical brass alidade
    if (alidadePipMid && alidadePipIn) {
      alidadePipMid.setAttribute("opacity", seal.kind === "mid" ? "1" : "0.24");
      alidadePipIn.setAttribute("opacity", seal.kind === "in" ? "1" : "0.24");
    }

    if (lensGlowRing) {
      lensGlowRing.setAttribute("stroke", solved ? "#fff2be" : "#ffe199");
      lensGlowRing.setAttribute("stroke-width", solved ? "2.4" : "1.4");
      lensGlowRing.setAttribute("filter", solved ? "url(#f-gold-glow)" : "");
    }

    if (solvedHaloG) {
      solvedHaloG.setAttribute("opacity", solved ? "0.9" : "0");
    }

    // Subtle warm gold highlight on the 5 decoded outer letters when solved
    const sp = currentSolvedParams();
    const solvedIndices = solved ? new Set(SEALS.map(s => sealSector(s, sp.rotM, sp.rotI))) : null;
    outerLetterEls.forEach((el, i) => {
      if (solvedIndices && solvedIndices.has(i)) {
        el.setAttribute("fill", "#4a2502");
        el.setAttribute("stroke", "#ffdf8c");
        el.setAttribute("stroke-width", "0.8");
      } else {
        el.setAttribute("fill", "#1a0e03");
        el.setAttribute("stroke", "#0c0602");
        el.setAttribute("stroke-width", "0.35");
      }
    });
  }

  function shakeCryptex() {
    if (REDUCED_MOTION()) return;
    const housing = $("disc-drums")?.closest(".cryptex-housing");
    if (!housing || !housing.animate) return;
    housing.animate([
      { transform: "translateX(0)" },
      { transform: "translateX(-7px)" },
      { transform: "translateX(6px)" },
      { transform: "translateX(-4px)" },
      { transform: "translateX(3px)" },
      { transform: "translateX(0)" }
    ], { duration: 300, easing: "ease-out" });
  }

  function tryUnlock() {
    const word = drumIdx.map(i => OUTER[i]).join("");
    const sp = currentSolvedParams();
    if (word === sp.decoded) {
      solved = true;
      // Snap astrolabe smoothly to exact calibrated state if not already aligned
      if (!isCalibrated()) {
        rotM = sp.rotM;
        rotI = sp.rotI;
        targetDegM = visDegM + shortestAngleDelta(visDegM, sp.rotM * DEG_PER_STEP);
        targetDegI = visDegI + shortestAngleDelta(visDegI, sp.rotI * DEG_PER_STEP);
      }
      markSolved("disco");
      renderWaxSeals();
      renderDrums(false);
      updateReadoutUI();
      startAnim();
      setStatus("disc-status", "ok", `Fecho de bronze destravado! A palavra ${word} liberta o mecanismo do astrolábio.`);
      const sealLine = SEALS.map((s, idx) => `${s.val} (${word[idx]})`).join(" · ");
      renderVictory(
        "disc-victory",
        "disco",
        `Criptex Destravado — ${word}!`,
        `Com os dois anéis calibrados, a alidade de latão revelou nos cinco lacres de cera a palavra-chave: ${sealLine}.\nO tambor de bronze cede com um clique grave.`,
        resetPuzzle
      );
    } else {
      foley.stoneThud();
      shakeCryptex();
      if (!isCalibrated()) {
        setStatus(
          "disc-status",
          "warn",
          `O fecho travou em "${word}". Primeiro calibre os dois anéis do astrolábio seguindo as duas regras do Fólio do Navegador.`
        );
      } else {
        setStatus(
          "disc-status",
          "warn",
          `O fecho resistiu em "${word}". Os anéis do astrolábio já estão calibrados — toque em cada um dos 5 lacres de cera e componha nos tambores a letra vista na lente da alidade.`
        );
      }
    }
  }

  function updateFolioRules() {
    const r1 = $("disc-rule-1");
    const r2 = $("disc-rule-2");
    if (r1) {
      r1.replaceChildren(
        h("strong", {}, "I. Maré dos Símbolos:"),
        document.createTextNode(" Alinhe "),
        h("strong", {}, activeRule1.sym),
        document.createTextNode(activeRule1.opposite ? " (anel de azinhavre) exatamente no lado " : " (anel de azinhavre) exatamente "),
        h("strong", {}, activeRule1.opposite ? "oposto" : "sob"),
        document.createTextNode(activeRule1.opposite ? " à letra " : " a letra "),
        h("strong", {}, activeRule1.letter),
        document.createTextNode(".")
      );
    }
    if (r2) {
      r2.replaceChildren(
        h("strong", {}, "II. Relógio de Bronze:"),
        document.createTextNode(" Com os símbolos firmes, alinhe a hora "),
        h("strong", {}, activeRule2.hour),
        document.createTextNode(activeRule2.opposite ? " (anel interno) no lado " : " (anel interno) exatamente "),
        h("strong", {}, activeRule2.opposite ? "oposto" : "sob"),
        document.createTextNode(activeRule2.opposite ? " a " : " "),
        h("strong", {}, activeRule2.sym),
        document.createTextNode(".")
      );
    }
  }

  function applyConfig(cfg, playSound = false) {
    activeCfg = cfg;
    const gen = generateDiscoConfig(cfg.seed, cfg.nivel);
    activeRule1 = gen.rule1;
    activeRule2 = gen.rule2;
    SEALS = gen.seals;
    INIT_ROT_M = gen.initRotM;
    INIT_ROT_I = gen.initRotI;
    HINTS = gen.hints;

    rotM = INIT_ROT_M;
    rotI = INIT_ROT_I;
    visDegM = INIT_ROT_M * DEG_PER_STEP;
    visDegI = INIT_ROT_I * DEG_PER_STEP;
    targetDegM = visDegM;
    targetDegI = visDegI;
    activeSeal = 0;
    activeDrum = 0;
    drumIdx = [0, 0, 0, 0, 0];
    hintCount = cfg.dica ? 1 : 0;
    solved = false;
    calibratedNotified = false;

    const vBox = $("disc-victory");
    if (vBox) { vBox.hidden = true; vBox.replaceChildren(); }
    updateFolioRules();
    renderHints("disc-hints", "disc-hint", HINTS, hintCount);
    renderWaxSeals();
    renderDrums(false);
    visAlidadeDeg = sealSector(SEALS[activeSeal]) * DEG_PER_STEP;
    targetAlidadeDeg = visAlidadeDeg;
    applySVGTransforms();
    updateReadoutUI();
    setStatus("disc-status", "info", "Calibre o anel de símbolos e o anel das horas. Depois, alinhe os 5 tambores do criptex e puxe o fecho de bronze.");
    if (playSound) foley.bronzeClink(0.88);
    startAnim();
  }

  function resetPuzzle() {
    applyConfig(activeCfg, true);
  }

  /* ==================== WIRE EVENTS & BOOTSTRAP ==================== */
  function init() {
    // Ensure >= 44px touch targets on the 4 compact rim nudge buttons
    ["disc-m-ccw", "disc-m-cw", "disc-i-ccw", "disc-i-cw"].forEach(id => {
      const b = $(id);
      if (b) {
        b.style.minWidth = "44px";
        b.style.minHeight = "44px";
      }
    });

    buildAstrolabeSVG();

    // Pointer drag listeners on astrolabe SVG
    svg.addEventListener("pointerdown", onSvgPointerDown);
    svg.addEventListener("pointermove", onSvgPointerMove);
    svg.addEventListener("pointerup", onSvgPointerUp);
    svg.addEventListener("pointercancel", onSvgPointerUp);

    // Compact rim nudge buttons
    $("disc-m-ccw").addEventListener("click", () => nudgeRing("mid", -1));
    $("disc-m-cw").addEventListener("click", () => nudgeRing("mid", 1));
    $("disc-i-ccw").addEventListener("click", () => nudgeRing("in", -1));
    $("disc-i-cw").addEventListener("click", () => nudgeRing("in", 1));

    // Cryptex unlock button
    $("disc-unlock").addEventListener("click", tryUnlock);

    // Hints & Reset
    $("disc-hint").addEventListener("click", () => {
      if (hintCount < HINTS.length) {
        hintCount++;
        foley.paperLift();
        renderHints("disc-hints", "disc-hint", HINTS, hintCount);
      }
    });
    $("disc-reset").addEventListener("click", resetPuzzle);

    // Initial render via seeded config
    if (window.__PUZZLE_TEST_HARNESS__) {
      window.__PUZZLE_TEST_HARNESS__.disco = (seed, nivel) => {
        const g = generateDiscoConfig(seed, nivel);
        const s = solveAstrolabe(g.rule1, g.rule2, g.seals);
        return { ok: s.decoded.length === 5 && WORD_POOL.includes(s.decoded) && g.hints.length === 3, sig: `${s.rotM}:${s.rotI}:${s.decoded}` };
      };
    }

    registerConfigHook("disco", cfg => applyConfig(cfg, false));
    applyConfig(getConfig("disco"), false);

    registerTabHook("disco", active => {
      tabActive = active;
      if (active) {
        applySVGTransforms();
        startAnim();
      } else if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    });
  }

  init();
})();

/* ============================================================================
   PUZZLE 9: OS SINOS QUE RESPONDEM (sinos · Masmorras) — ASTROLÁBIO MUSEUM EDITION
   Moonlit frozen stone belfry framed in heavy weathered oak & riveted iron
   (pat-oak), cast patinated bronze bells (pat-bronze + pat-verdigris frost),
   genuine broken cracked bronze bell (N3), carved ashlar stone sills
   (pat-stone) topped with concave snow acoustic bowls showing crisp standing
   wave rings (2..7 rings, 100% playable muted), Fólio do Sineiro with embossed
   harmonic wax seals & Mesa de Ressonância wave scope, plus automatic 3-beam
   portrait layout on Android 360x780 (>= 56px bell width!).
   ============================================================================ */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;

  const { $, sv, h, foley, mulberry32, hashSeed } = CORE;
  const KEY = "sinos";

  // 6 distinct frequencies with unmistakably different snow standing-wave ring counts & spacing
  const FREQS = [
    { hz: 246.9, rings: 2, waveSpacing: 22.0, label: "Grave I" },
    { hz: 293.7, rings: 3, waveSpacing: 15.8, label: "Grave II" },
    { hz: 349.2, rings: 4, waveSpacing: 12.2, label: "Média I" },
    { hz: 415.3, rings: 5, waveSpacing: 9.8,  label: "Média II" },
    { hz: 523.3, rings: 6, waveSpacing: 8.2,  label: "Aguda I" },
    { hz: 622.3, rings: 7, waveSpacing: 7.0,  label: "Aguda II" }
  ];

  // Organic sculpted frost/snow drifts atop bell crowns (painterly asymmetric curves)
  const SNOW_CAPS = [
    "M -25 27 C -21 10 -12 2 0 2 C 12 2 21 9 25 26 C 18 20 11 25 4 21 C -3 26 -11 20 -18 24 Z",
    "M -26 28 C -22 9 -11 1 2 2 C 14 3 22 11 24 25 C 17 22 10 19 3 24 C -5 19 -15 26 -21 22 Z",
    "M -24 25 C -20 11 -12 3 -1 2 C 11 1 21 10 26 28 C 19 21 13 24 6 19 C -1 25 -9 19 -17 23 Z",
    "M -25 27 C -21 8 -10 2 1 2 C 12 2 20 9 24 26 C 16 19 8 24 0 20 C -8 24 -16 18 -25 27 Z"
  ];

  function generateSinos(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `sinos:n${nivel}`));
    const pairCount = nivel === 1 ? 4 : (nivel === 2 ? 5 : 6);
    const hasCracked = nivel === 3;
    const total = pairCount * 2 + (hasCracked ? 1 : 0);

    const freqPool = FREQS.slice();
    for (let i = freqPool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [freqPool[i], freqPool[j]] = [freqPool[j], freqPool[i]];
    }
    const chosenFreqs = freqPool.slice(0, pairCount);

    const bells = [];
    for (let p = 0; p < pairCount; p++) {
      const freq = chosenFreqs[p];
      const bigFirst = rng() < 0.5;
      for (let copy = 0; copy < 2; copy++) {
        const isLarge = (copy === 0) ? bigFirst : !bigFirst;
        const scale = isLarge ? (1.02 + rng() * 0.14) : (0.85 + rng() * 0.12);
        const wallRibs = isLarge ? (freq.hz > 400 ? 3 : 2) : (freq.hz < 320 ? 1 : (rng() < 0.5 ? 1 : 2));
        bells.push({
          pairId: p,
          hz: freq.hz,
          rings: freq.rings,
          waveSpacing: freq.waveSpacing,
          label: freq.label,
          scale,
          wallRibs,
          snowVariant: Math.floor(rng() * SNOW_CAPS.length),
          cracked: false
        });
      }
    }
    if (hasCracked) {
      bells.push({
        pairId: -1,
        hz: 0,
        rings: 0,
        waveSpacing: 0,
        label: "Rachado",
        scale: 0.96 + rng() * 0.12,
        wallRibs: 2,
        snowVariant: Math.floor(rng() * SNOW_CAPS.length),
        cracked: true
      });
    }

    for (let i = bells.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [bells[i], bells[j]] = [bells[j], bells[i]];
    }

    const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII"];
    bells.forEach((b, idx) => {
      b.id = idx;
      b.code = roman[idx] || String(idx + 1);
    });

    return { pairCount, hasCracked, bells };
  }

  function solveSinos(data) {
    const byPair = new Map();
    let crackedCount = 0;
    for (const b of data.bells) {
      if (b.cracked) { crackedCount++; continue; }
      if (!byPair.has(b.pairId)) byPair.set(b.pairId, []);
      byPair.get(b.pairId).push(b.id);
    }
    if (byPair.size !== data.pairCount) return null;
    if (data.hasCracked && crackedCount !== 1) return null;
    const pairs = [];
    for (const [, ids] of byPair.entries()) {
      if (ids.length !== 2) return null;
      pairs.push(ids);
    }
    return pairs;
  }

  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__[KEY] = (seed, nivel) => {
      const d = generateSinos(seed, nivel);
      const sol = solveSinos(d);
      return { ok: !!sol, sig: d.bells.map(b => `${b.pairId}:${b.cracked ? "x" : Math.round(b.hz)}:${b.wallRibs}`).join(",") };
    };
  }

  const svg = $("sin9-svg");
  const canvas = $("sin9-canvas");
  if (!svg || !canvas) return;
  const ctx = canvas.getContext("2d");

  let cfg = CORE.getConfig(KEY);
  let data = null;
  let matchedOrder = []; // pairIds in order matched
  let matchedPairs = new Map(); // pairId -> [codeA, codeB]
  let matchedSet = new Set();
  let selectedId = null;
  let lastStruckId = null;
  let hintCount = 0;
  let won = false;
  let touches = 0;

  // Responsive orientation: Desktop 2-beam 900x652 (flush with Fólio!) vs Mobile Portrait 3-beam 540x600
  let portrait = false;
  let W = 900;
  let H = 652;
  let beamYs = [58, 362];
  let sillYs = [268, 574];

  let ringAnim = {};
  let snowFlakes = [];
  let ambientSnow = [];
  let rafId = null;
  let active = false;

  const prefersReduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const computeIsPortrait = () => window.innerWidth <= 540;

  function layoutBells() {
    portrait = computeIsPortrait();
    W = portrait ? 540 : 900;
    H = portrait ? 600 : 652;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;

    if (!data) return;
    const total = data.bells.length;
    const fw = portrait ? 14 : 20;

    let rowCounts;
    if (!portrait) {
      const topCount = Math.ceil(total / 2);
      rowCounts = [topCount, total - topCount];
      beamYs = [58, 362];
      sillYs = [268, 574];
    } else {
      if (total >= 12) rowCounts = [5, 4, total - 9];
      else if (total >= 9) rowCounts = [4, 3, total - 7];
      else rowCounts = [4, total - 4];

      if (rowCounts.length === 3) {
        beamYs = [32, 218, 404];
        sillYs = [166, 352, 538];
      } else {
        beamYs = [72, 336];
        sillYs = [246, 512];
      }
    }

    let cursor = 0;
    rowCounts.forEach((rowLen, rIdx) => {
      const yPivot = beamYs[rIdx] + (portrait ? 22 : 26);
      const snowY = sillYs[rIdx];
      const padX = fw + (portrait ? (rowLen >= 5 ? 54 : 66) : (rowLen >= 7 ? 68 : 88));
      const span = W - padX * 2;
      for (let k = 0; k < rowLen; k++) {
        const b = data.bells[cursor++];
        if (!b) break;
        b.x = rowLen === 1 ? W / 2 : padX + (k * span) / (rowLen - 1);
        b.y = yPivot;
        b.snowY = snowY;
        b.row = rIdx;
      }
    });
  }

  function initAmbientSnow() {
    ambientSnow = [];
    for (let i = 0; i < 42; i++) {
      ambientSnow.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 1.0 + Math.random() * 2.0,
        vy: 0.35 + Math.random() * 0.5,
        vx: -0.22 + Math.random() * 0.44,
        a: 0.22 + Math.random() * 0.44
      });
    }
  }

  function spawnBellSnow(b, count, isGolden) {
    // Delicate translucent frost dust drifting OFF the bell flanks & below the mouth (NEVER covering the Roman numeral!)
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const fromRim = i % 3 === 0;
      const ox = fromRim ? (Math.random() - 0.5) * 62 : side * (28 + Math.random() * 22);
      const oy = fromRim ? (102 + Math.random() * 20) : (18 + Math.random() * 28);
      snowFlakes.push({
        x: b.x + ox,
        y: b.y + oy,
        vx: side * (0.35 + Math.random() * 0.9),
        vy: 0.9 + Math.random() * 1.6,
        r: isGolden ? (1.1 + Math.random() * 1.1) : (1.2 + Math.random() * 1.2),
        maxAlpha: isGolden ? 0.65 : 0.52,
        gold: Boolean(isGolden),
        life: 1.0
      });
    }
  }

  function getHints() {
    const unmatched = data.bells.filter(b => !b.cracked && !matchedSet.has(b.pairId));
    const sampleA = unmatched[0];
    const sampleB = sampleA ? data.bells.find(b => b.pairId === sampleA.pairId && b.id !== sampleA.id) : null;
    const h3 = sampleA && sampleB
      ? `Neste arranjo, o sino ${sampleA.code} e o sino ${sampleB.code} partilham a mesma nota (${sampleA.rings} anéis na neve).`
      : "Todos os pares já foram encontrados.";
    return [
      "O tamanho externo engana: sinos maiores com faixas espessas de bronze podem soar mais agudos. Confie no tremor simpático e nos anéis na neve.",
      "No modo mudo, compare a Mesa de Ressonância e a bacia de neve sob os sinos que vibraram: o par gêmeo desenha exatamente a mesma contagem de anéis.",
      h3
    ];
  }

  /* ==================== HELPER: SLOTTED BRASS SCREW RIVET ==================== */
  function addBrassRivet(parent, cx, cy, r = 3.5, angle = 30) {
    const g = sv("g", { transform: `translate(${cx.toFixed(1)}, ${cy.toFixed(1)})` }, parent);
    sv("circle", { cx: 0.6, cy: 1.0, r: r + 0.5, fill: "rgba(6,10,16,0.68)" }, g);
    sv("circle", { cx: 0, cy: 0, r, fill: "url(#s9-rivet-grad)", stroke: "#281506", "stroke-width": "0.9" }, g);
    const rad = (angle * Math.PI) / 180;
    const dx = Math.cos(rad) * (r * 0.7);
    const dy = Math.sin(rad) * (r * 0.7);
    sv("line", {
      x1: (-dx).toFixed(1), y1: (-dy).toFixed(1),
      x2: dx.toFixed(1), y2: dy.toFixed(1),
      stroke: "#241204", "stroke-width": "1.05", "stroke-linecap": "round"
    }, g);
  }

  /* ==================== TIMBER BEAMS & CARVED STONE SNOW SILLS ==================== */
  function drawTimberBeam(parent, y, fw) {
    const g = sv("g", {}, parent);
    const bw = W - fw * 2;
    const bh = portrait ? 22 : 28;
    // Deep drop shadow onto frozen masonry behind beam
    sv("rect", { x: fw, y: y + 6, width: bw, height: bh + 4, fill: "rgba(4,8,14,0.72)" }, g);
    // Heavy coopered aged oak beam (real pat-oak!)
    sv("rect", { x: fw, y, width: bw, height: bh, fill: "url(#pat-oak)", stroke: "#221409", "stroke-width": "1.6" }, g);
    sv("rect", { x: fw, y, width: bw, height: bh, fill: "url(#s9-beam-glaze)" }, g);
    // Moonlit top frost edge
    sv("line", { x1: fw + 2, y1: y + 1.5, x2: W - fw - 2, y2: y + 1.5, stroke: "rgba(218,238,255,0.45)", "stroke-width": "1.6" }, g);
    // Forged iron structural brackets with brass rivets
    const brackets = portrait ? [fw + 22, W / 2, W - fw - 22] : [fw + 36, W * 0.36, W * 0.64, W - fw - 36];
    brackets.forEach(bx => {
      sv("rect", { x: bx - 9, y: y - 2, width: 18, height: bh + 4, rx: 2, fill: "url(#s9-iron)", stroke: "#7d92a6", "stroke-width": "1" }, g);
      addBrassRivet(g, bx, y + 6, 2.2, 20);
      addBrassRivet(g, bx, y + bh - 6, 2.2, -30);
    });
    // Sculpted frosted snow drift settled atop oak timber
    sv("path", {
      d: `M ${fw} ${y + 2} Q ${W * 0.16} ${y - 8} ${W * 0.32} ${y - 1} Q ${W * 0.50} ${y - 10} ${W * 0.68} ${y - 2} Q ${W * 0.84} ${y - 9} ${W - fw} ${y + 2} L ${W - fw} ${y + 5} Q ${W * 0.65} ${y + 1} ${W * 0.35} ${y + 5} L ${fw} ${y + 5} Z`,
      fill: "url(#s9-snow)", opacity: "0.88"
    }, g);
  }

  function drawSnowSill(parent, yCenter, isBottom, fw) {
    const g = sv("g", {}, parent);
    const bw = W - fw * 2;
    const topY = yCenter - (portrait ? 17 : 21);
    const stoneY = yCenter + (portrait ? 13 : 16);
    const stoneH = isBottom ? (H - fw - stoneY) : (portrait ? 16 : 20);

    // Carved weathered ashlar limestone parapet sill (real pat-stone tinted moonlit slate!)
    sv("rect", { x: fw, y: stoneY, width: bw, height: Math.max(14, stoneH), fill: "url(#pat-stone)", stroke: "#182430", "stroke-width": "1.6" }, g);
    sv("rect", { x: fw, y: stoneY, width: bw, height: Math.max(14, stoneH), fill: "rgba(18,34,52,0.72)" }, g);
    sv("line", { x1: fw + 2, y1: stoneY + 1.5, x2: W - fw - 2, y2: stoneY + 1.5, stroke: "rgba(196,226,248,0.34)", "stroke-width": "1.3" }, g);
    // Stone masonry block joints
    const step = portrait ? 76 : 96;
    for (let x = fw + step; x < W - fw - 20; x += step) {
      sv("line", { x1: x, y1: stoneY, x2: x, y2: stoneY + stoneH, stroke: "rgba(6,12,20,0.68)", "stroke-width": "1.8" }, g);
      sv("line", { x1: x + 1.6, y1: stoneY + 2, x2: x + 1.6, y2: stoneY + stoneH - 2, stroke: "rgba(180,214,240,0.16)", "stroke-width": "1" }, g);
    }

    // Varied organic translucent crystal icicle clusters hanging beneath upper stone sill
    if (!isBottom) {
      sv("rect", { x: fw, y: stoneY + stoneH, width: bw, height: 10, fill: "rgba(4,9,16,0.58)" }, g);
      const icDefs = portrait
        ? [[64, 15], [74, 8], [164, 18], [174, 10], [268, 13], [372, 19], [381, 9], [462, 14]]
        : [[76, 17], [86, 9], [198, 22], [208, 12], [332, 15], [460, 20], [470, 10], [594, 14], [722, 21], [732, 11], [834, 16]];
      icDefs.forEach(([ix, il]) => {
        const hw = Math.max(2.2, il * 0.22);
        sv("polygon", {
          points: `${(ix - hw).toFixed(1)},${stoneY + stoneH} ${(ix + hw).toFixed(1)},${stoneY + stoneH} ${(ix + 0.5).toFixed(1)},${stoneY + stoneH + il}`,
          fill: "url(#s9-icicle)", opacity: "0.82"
        }, g);
        sv("line", {
          x1: (ix - hw * 0.35).toFixed(1), y1: stoneY + stoneH + 1,
          x2: ix.toFixed(1), y2: stoneY + stoneH + il - 2,
          stroke: "rgba(255,255,255,0.68)", "stroke-width": "0.9"
        }, g);
      });
    }

    // Painterly textured winter snow bed resting atop stone sill (real mineral frost grain + organic drifts!)
    const snowPath = `M ${fw} ${topY + 6} Q ${W * 0.14} ${topY - 5} ${W * 0.28} ${topY + 3} Q ${W * 0.44} ${topY - 6} ${W * 0.62} ${topY + 3} Q ${W * 0.78} ${topY - 5} ${W * 0.91} ${topY + 1} L ${W - fw} ${topY + 5} L ${W - fw} ${stoneY + 6} Q ${W * 0.74} ${stoneY + 11} ${W * 0.50} ${stoneY + 4} Q ${W * 0.26} ${stoneY + 11} ${fw} ${stoneY + 6} Z`;
    sv("path", { d: snowPath, fill: "url(#s9-snow-bed)", stroke: "rgba(255,255,255,0.44)", "stroke-width": "1" }, g);
    // Subtle painterly frost grain texture over snow bed (kills smooth vector ribbon feel!)
    sv("path", { d: snowPath, fill: "url(#pat-stone)", opacity: "0.14" }, g);
    // Soft moonlit cool-blue wind-drift contour shadows along snow underside
    sv("path", {
      d: `M ${fw + 8} ${stoneY + 1} Q ${W * 0.24} ${stoneY + 7} ${W * 0.48} ${stoneY + 1} Q ${W * 0.74} ${stoneY + 7} ${W - fw - 8} ${stoneY + 1}`,
      fill: "none", stroke: "rgba(42,74,104,0.38)", "stroke-width": "3.2", "stroke-linecap": "round"
    }, g);
    // Crisp moonlit top snow crest catchlight
    sv("path", {
      d: `M ${fw + 4} ${topY + 5} Q ${W * 0.14} ${topY - 4} ${W * 0.28} ${topY + 3} Q ${W * 0.44} ${topY - 5} ${W * 0.62} ${topY + 3} Q ${W * 0.78} ${topY - 4} ${W - fw - 4} ${topY + 4}`,
      fill: "none", stroke: "rgba(255,255,255,0.84)", "stroke-width": "1.5"
    }, g);
  }

  /* ==================== MESA DE RESSONÂNCIA (ENLARGED WAVE SCOPE + FÓLIO SEALS) ==================== */
  function syncFolioUI() {
    const st = $("sin9-stat");
    if (st) st.textContent = `Pares: ${matchedSet.size}/${data.pairCount}${data.hasCracked ? " · 1 rachado" : ""}`;

    const r2 = $("sin9-rule-2");
    if (r2) {
      r2.innerHTML = data.hasCracked
        ? "<strong>II. 6 Pares &amp; Rachado:</strong> Una os <strong>6 pares</strong> harmônicos; o sino rachado não ressoa com nenhum outro."
        : `<strong>II. ${data.pairCount} Pares Harmônicos:</strong> Una todos os <strong>${data.pairCount} pares</strong> de sinos sem errar — erros cobrem o último par de neve.`;
    }

    // 1. Harmonic 3D Wax Seals (Par 1..pairCount)
    const sealsBox = $("sin9-seals");
    if (sealsBox) {
      sealsBox.replaceChildren();
      sealsBox.style.setProperty("--s9-cols", String(data.pairCount));
      const rom = ["I", "II", "III", "IV", "V", "VI"];
      for (let i = 0; i < data.pairCount; i++) {
        const pid = matchedOrder[i];
        const isMatched = pid !== undefined;
        const pairCodes = isMatched ? matchedPairs.get(pid) : null;
        const item = h("div", { class: `sin9-seal-item${isMatched ? " matched" : ""}` });
        const disc = h("div", { class: "sin9-seal-disc" }, isMatched ? "✓" : rom[i]);
        const lbl = h("span", { class: "sin9-seal-lbl" }, pairCodes ? `${pairCodes[0]}·${pairCodes[1]}` : `Par ${i + 1}`);
        item.append(disc, lbl);
        sealsBox.appendChild(item);
      }
    }

    // 2. Mesa de Ressonância — Enlarged Muted Standing-Wave Scope
    const scopeSvg = $("sin9-scope");
    const scopeTitle = $("sin9-scope-title");
    const scopeSub = $("sin9-scope-sub");
    const btnReplay = $("sin9-replay");
    const btnClear = $("sin9-clear");

    const focusBell = selectedId != null ? data.bells[selectedId] : (lastStruckId != null ? data.bells[lastStruckId] : null);

    if (scopeSvg) {
      scopeSvg.replaceChildren();
      sv("rect", { x: 1, y: 1, width: 108, height: 50, rx: 4, fill: "#0a1622", stroke: "rgba(182,220,248,0.28)", "stroke-width": "1.2" }, scopeSvg);
      if (focusBell && !focusBell.cracked) {
        const isSolved = matchedSet.has(focusBell.pairId);
        const col = isSolved ? "#ffe49c" : "#b8e6ff";
        const nRings = focusBell.rings;
        const maxRx = 46;
        for (let r = 1; r <= nRings; r++) {
          const rx = (r / nRings) * maxRx;
          const ry = Math.max(3.2, rx * 0.42);
          sv("ellipse", {
            cx: 55, cy: 26, rx: rx.toFixed(1), ry: ry.toFixed(1),
            fill: "none", stroke: col, "stroke-width": nRings <= 3 ? "2.4" : "1.8",
            opacity: (0.45 + 0.55 * (1 - r / (nRings + 2))).toFixed(2)
          }, scopeSvg);
        }
        sv("circle", { cx: 55, cy: 26, r: 2.6, fill: col }, scopeSvg);
      } else if (focusBell && focusBell.cracked) {
        sv("path", { d: "M 32 34 L 46 20 L 56 30 L 76 14", fill: "none", stroke: "#e07054", "stroke-width": "2.4", "stroke-linecap": "round" }, scopeSvg);
      } else {
        sv("line", { x1: 14, y1: 26, x2: 96, y2: 26, stroke: "rgba(156,192,220,0.34)", "stroke-width": "1.4" }, scopeSvg);
      }
    }

    if (scopeTitle && scopeSub) {
      if (!focusBell) {
        scopeTitle.textContent = "Nenhum sino ativo";
        scopeSub.textContent = "Toque num sino para ler os anéis";
      } else if (focusBell.cracked) {
        scopeTitle.textContent = `Sino ${focusBell.code} — Rachado`;
        scopeSub.textContent = "Som abafado · 0 anéis (sem par)";
      } else {
        scopeTitle.textContent = `Sino ${focusBell.code} · ${focusBell.rings} anéis na neve`;
        scopeSub.textContent = selectedId != null
          ? `Tom ${focusBell.label} — toque no sino que ecoou!`
          : `Par selado (${focusBell.label})`;
      }
    }

    if (btnReplay) {
      const canReplay = Boolean(selectedId != null && !won);
      btnReplay.disabled = !canReplay;
      btnReplay.classList.toggle("ready", canReplay);
    }
    if (btnClear) {
      btnClear.disabled = selectedId == null || won;
    }
  }

  /* ==================== ASTROLÁBIO-GRADE FROZEN BELFRY SVG ==================== */
  function renderSVG() {
    layoutBells();
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);
    const fw = portrait ? 14 : 20;

    const clip = sv("clipPath", { id: "s9-inner-clip" }, defs);
    sv("rect", { x: fw, y: fw, width: W - fw * 2, height: H - fw * 2, rx: 2 }, clip);

    // Cylindrical moonlit + lanternlit bronze glaze OVER pat-bronze texture (real cast bell metal!)
    const makeBellGlaze = (id, stops) => {
      const lg = sv("linearGradient", { id, x1: "0", y1: "0", x2: "1", y2: "0.18" }, defs);
      stops.forEach(([off, col, op]) => sv("stop", { offset: off, "stop-color": col, "stop-opacity": op }, lg));
    };
    makeBellGlaze("s9-bell-glaze-1", [
      ["0%", "#0c1824", "0.72"], ["18%", "#b8dcfa", "0.28"], ["36%", "#ffefc2", "0.42"], ["58%", "#6e4416", "0.24"], ["86%", "#121a24", "0.68"], ["100%", "#070c14", "0.86"]
    ]);
    makeBellGlaze("s9-bell-glaze-2", [
      ["0%", "#0a1420", "0.76"], ["18%", "#9ec8ee", "0.24"], ["36%", "#f2d692", "0.34"], ["58%", "#54320f", "0.34"], ["86%", "#0f1822", "0.74"], ["100%", "#060a10", "0.88"]
    ]);
    makeBellGlaze("s9-bell-glaze-3", [
      ["0%", "#08121a", "0.82"], ["18%", "#84b0d6", "0.22"], ["36%", "#d6b472", "0.26"], ["58%", "#3c2610", "0.46"], ["86%", "#0b141c", "0.80"], ["100%", "#05090e", "0.92"]
    ]);
    makeBellGlaze("s9-bell-glaze-ok", [
      ["0%", "#2a1604", "0.62"], ["20%", "#ffdf90", "0.36"], ["38%", "#fff7d2", "0.52"], ["60%", "#b87a24", "0.22"], ["88%", "#2e1906", "0.62"], ["100%", "#160b02", "0.78"]
    ]);

    const beamGlaze = sv("linearGradient", { id: "s9-beam-glaze", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#c8e4ff", "stop-opacity": "0.18" }, beamGlaze);
    sv("stop", { offset: "45%", "stop-color": "#1c120a", "stop-opacity": "0.34" }, beamGlaze);
    sv("stop", { offset: "100%", "stop-color": "#05080d", "stop-opacity": "0.76" }, beamGlaze);

    const ironGrad = sv("linearGradient", { id: "s9-iron", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#5d6e7c" }, ironGrad);
    sv("stop", { offset: "50%", "stop-color": "#28323b" }, ironGrad);
    sv("stop", { offset: "100%", "stop-color": "#11161c" }, ironGrad);

    const snowGrad = sv("linearGradient", { id: "s9-snow", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f6fbff" }, snowGrad);
    sv("stop", { offset: "55%", "stop-color": "#cce2f2" }, snowGrad);
    sv("stop", { offset: "100%", "stop-color": "#7b9eb8" }, snowGrad);

    const snowBedGrad = sv("linearGradient", { id: "s9-snow-bed", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#e6f2fc" }, snowBedGrad);
    sv("stop", { offset: "52%", "stop-color": "#b7d3e8" }, snowBedGrad);
    sv("stop", { offset: "100%", "stop-color": "#6c8ea8" }, snowBedGrad);

    const icicleGrad = sv("linearGradient", { id: "s9-icicle", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#e4f4ff", "stop-opacity": "0.92" }, icicleGrad);
    sv("stop", { offset: "100%", "stop-color": "#80b6dc", "stop-opacity": "0.45" }, icicleGrad);

    const rivetGrad = sv("radialGradient", { id: "s9-rivet-grad", cx: "32%", cy: "28%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2be" }, rivetGrad);
    sv("stop", { offset: "48%", "stop-color": "#c98b34" }, rivetGrad);
    sv("stop", { offset: "100%", "stop-color": "#502d08" }, rivetGrad);

    const vigGrad = sv("radialGradient", { id: "s9-vig", cx: "50%", cy: "48%", r: "68%" }, defs);
    sv("stop", { offset: "38%", "stop-color": "rgba(7,14,24,0.04)" }, vigGrad);
    sv("stop", { offset: "100%", "stop-color": "rgba(4,9,16,0.68)" }, vigGrad);

    // 1. PAINTED MOONLIT FROZEN STONE BELFRY BACKDROP (clipped inside shadowbox frame!)
    const sceneG = sv("g", { "clip-path": "url(#s9-inner-clip)" }, svg);
    sv("rect", { x: fw, y: fw, width: W - fw * 2, height: H - fw * 2, fill: "#0c1520" }, sceneG);
    sv("image", {
      href: "./assets/puzzles-teste/bg-sinos-campanario.jpg",
      x: fw - 4, y: fw - 4, width: W - fw * 2 + 8, height: H - fw * 2 + 8,
      preserveAspectRatio: "xMidYMid slice", opacity: "0.94"
    }, sceneG);
    sv("rect", { x: fw, y: fw, width: W - fw * 2, height: H - fw * 2, fill: "rgba(9,18,30,0.28)" }, sceneG);
    sv("rect", { x: fw, y: fw, width: W - fw * 2, height: H - fw * 2, fill: "url(#s9-vig)" }, sceneG);

    // 2. CARVED STONE SNOW SILLS & HEAVY COOPERED OAK BEAMS
    sillYs.forEach((sy, idx) => drawSnowSill(sceneG, sy, idx === sillYs.length - 1, fw));
    beamYs.forEach(by => drawTimberBeam(sceneG, by, fw));

    // 3. CAST PATINATED BRONZE BELLS + CONCAVE ACOUSTIC SNOW WAVE BOWLS
    const baseBellScale = portrait ? (beamYs.length === 3 ? 0.65 : 0.84) : 0.90;

    data.bells.forEach(b => {
      const isSolved = !b.cracked && matchedSet.has(b.pairId);
      const isSel = selectedId === b.id;
      const bowlRx = portrait ? 42 : 52;
      const bowlRy = portrait ? 13 : 15;

      // Sculpted concave snow basin pressed into the snow sill (dark upper crater shadow + bright sunlit lower lip!)
      sv("ellipse", {
        cx: b.x, cy: b.snowY + 1.5, rx: bowlRx + 3, ry: bowlRy + 2,
        fill: "rgba(255,255,255,0.34)"
      }, sceneG);
      sv("ellipse", {
        cx: b.x, cy: b.snowY + 0.5, rx: bowlRx, ry: bowlRy,
        fill: "rgba(32,64,94,0.28)", stroke: "rgba(22,46,72,0.34)", "stroke-width": "1.1"
      }, sceneG);
      sv("path", {
        d: `M ${(b.x - bowlRx + 5).toFixed(1)} ${(b.snowY + 2).toFixed(1)} Q ${b.x.toFixed(1)} ${(b.snowY + bowlRy + 2).toFixed(1)} ${(b.x + bowlRx - 5).toFixed(1)} ${(b.snowY + 2).toFixed(1)}`,
        fill: "none", stroke: "rgba(255,255,255,0.72)", "stroke-width": "1.4", "stroke-linecap": "round"
      }, sceneG);

      // High-contrast concentric standing-wave ripples carved in the snow bowl (100% playable muted!)
      const waveG = sv("g", { id: `s9-wave-${b.id}`, opacity: "0" }, sceneG);
      if (!b.cracked && b.rings > 0) {
        sv("ellipse", {
          cx: b.x, cy: b.snowY, rx: bowlRx + 6, ry: bowlRy + 3,
          fill: isSolved ? "rgba(255,222,138,0.42)" : "rgba(182,226,255,0.48)"
        }, waveG);
        const maxR = bowlRx - 3;
        for (let i = 1; i <= b.rings; i++) {
          const rx = (i / b.rings) * maxR;
          const ry = Math.max(3.0, rx * (bowlRy / bowlRx));
          // Deep indigo-ice shadow trough (high contrast on bright moonlit snow!)
          sv("ellipse", {
            cx: b.x, cy: b.snowY + 1.0, rx: rx.toFixed(1), ry: ry.toFixed(1),
            fill: "none",
            stroke: isSolved ? "#7d4f0e" : "#103252",
            "stroke-width": b.rings <= 3 ? "3.2" : "2.3",
            opacity: String(Math.max(0.48, 1 - i * 0.07))
          }, waveG);
          // Displaced crisp white snow crest
          sv("ellipse", {
            cx: b.x, cy: b.snowY - 0.5, rx: Math.max(1.8, rx - 1.1).toFixed(1), ry: Math.max(1.5, ry - 0.5).toFixed(1),
            fill: "none",
            stroke: isSolved ? "#fff4cc" : "#ffffff",
            "stroke-width": "1.3",
            opacity: "0.92"
          }, waveG);
        }
        sv("ellipse", { cx: b.x, cy: b.snowY, rx: 3.8, ry: 1.6, fill: isSolved ? "#8f5c12" : "#103252" }, waveG);
      }

      // Acoustic vibration shimmer arcs beside bell lip (no ugly dashed ovals!)
      const shimmerG = sv("g", { id: `s9-shim-${b.id}`, opacity: "0", "pointer-events": "none" }, sceneG);
      const sy = b.y + Math.round(74 * baseBellScale);
      const shimOff = portrait ? 40 : 50;
      [-1, 1].forEach(dir => {
        [shimOff, shimOff + 10].forEach((rad, ri) => {
          const sx = b.x + dir * rad;
          sv("path", {
            d: `M ${sx} ${sy - 20 + ri * 5} Q ${sx + dir * 11} ${sy} ${sx} ${sy + 20 - ri * 5}`,
            fill: "none",
            stroke: isSolved ? "#ffe49c" : "#d4f0ff",
            "stroke-width": ri === 0 ? "2.8" : "1.8",
            "stroke-linecap": "round",
            opacity: ri === 0 ? "0.92" : "0.55"
          }, shimmerG);
        });
      });

      // Interactive Bell Pivot Group
      const g = sv("g", {
        id: `s9-bell-${b.id}`,
        "data-bell": String(b.id),
        transform: `translate(${b.x.toFixed(1)}, ${b.y.toFixed(1)})`,
        style: "cursor:pointer",
        role: "button",
        tabindex: "0",
        "aria-label": `Sino ${b.code}${b.cracked ? " (rachado)" : ""}${isSolved ? " (emparelhado)" : ""}`
      }, sceneG);

      // Generous invisible touch hit area covering bell + snow bowl beneath (>= 56px wide on 360px!)
      const hitW = portrait ? 96 : 108;
      const hitH = portrait ? 148 : 184;
      sv("rect", { x: -hitW / 2, y: -14, width: hitW, height: hitH, fill: "transparent" }, g);

      // Heavy forged iron suspension yoke & oak headstock bolted to timber beam
      sv("rect", { x: -22, y: -15, width: 44, height: 15, rx: 3, fill: "url(#pat-oak)", stroke: "#5c4022", "stroke-width": "1.2" }, g);
      sv("rect", { x: -14, y: -13, width: 28, height: 13, rx: 2.5, fill: "url(#s9-iron)", stroke: "#8aa0b4", "stroke-width": "1.1" }, g);
      addBrassRivet(g, -8, -6.5, 2.1, 20);
      addBrassRivet(g, 8, -6.5, 2.1, -25);
      // Small gleaming gold seal medallion on headstock once pair is matched!
      if (isSolved) {
        sv("circle", { cx: 0, cy: -6.5, r: 5.5, fill: "url(#s9-rivet-grad)", stroke: "#281404", "stroke-width": "1.2", filter: "url(#f-gold-glow)" }, g);
      }
      // Crown cannons attaching bell to iron yoke
      sv("path", { d: "M -12 4 Q -11 -5 -4 -2 M 12 4 Q 11 -5 4 -2", fill: "none", stroke: "#c4944a", "stroke-width": "3", "stroke-linecap": "round" }, g);

      const sc = b.scale * baseBellScale;
      const bodyG = sv("g", { transform: `scale(${sc.toFixed(3)})` }, g);

      // Warm organic lantern halo when selected (ZERO CAD dashed ellipses!)
      if (isSel) {
        sv("ellipse", {
          cx: 0, cy: 66, rx: 58, ry: 66,
          fill: "rgba(255,214,116,0.18)",
          stroke: "#ffe69c", "stroke-width": "2.6",
          filter: "url(#f-gold-glow)"
        }, bodyG);
      }

      // Deep dark hollow mouth ellipse + cast bronze clapper
      const lipW = b.wallRibs === 3 ? 58 : (b.wallRibs === 2 ? 55 : 52);
      const lipThick = b.wallRibs === 3 ? 11.5 : (b.wallRibs === 2 ? 8 : 5.5);
      sv("ellipse", { cx: 0, cy: 118, rx: lipW, ry: 12, fill: "#0e0a07", stroke: "#4a3014", "stroke-width": "1.4" }, bodyG);
      sv("line", { x1: 0, y1: 98, x2: 0, y2: 125, stroke: "#5c4328", "stroke-width": "3.5" }, bodyG);
      sv("circle", { cx: 0, cy: 126, r: 8.8, fill: "url(#pat-bronze)", stroke: "#e2ba72", "stroke-width": "1.3" }, bodyG);
      sv("circle", { cx: -2.2, cy: 123.5, r: 2.5, fill: "rgba(255,244,210,0.68)" }, bodyG);

      // Sculpted bell silhouette (real pat-bronze or dead pat-verdigris if cracked!)
      const bellPath = b.wallRibs === 3
        ? "M -17 4 C -26 16 -33 50 -45 88 C -51 103 -56 111 -60 117 Q 0 129 60 117 C 56 111 51 103 45 88 C 33 50 26 16 17 4 Z"
        : "M -15 4 C -24 15 -31 48 -42 87 C -47 102 -51 110 -55 117 Q 0 126 55 117 C 51 110 47 102 42 87 C 31 48 24 15 15 4 Z";

      const bClipId = `s9-bclip-${b.id}`;
      const bClip = sv("clipPath", { id: bClipId }, defs);
      sv("path", { d: bellPath }, bClip);

      // Cast drop shadow + real painted metal texture fill!
      const bellBaseG = sv("g", { filter: "url(#f-cast-shadow)" }, bodyG);
      sv("path", {
        d: bellPath,
        fill: b.cracked ? "url(#pat-verdigris)" : "url(#pat-bronze)",
        stroke: isSel ? "#fff4c6" : (isSolved ? "#ffe49e" : (b.cracked ? "#5a727a" : "#7fa4c0")),
        "stroke-width": isSel ? "2.8" : "1.5"
      }, bellBaseG);

      // Cylindrical moonlight + warm bronze chiaroscuro shading inside bell silhouette
      const innerBellG = sv("g", { "clip-path": `url(#${bClipId})` }, bodyG);
      const glazeId = isSolved ? "s9-bell-glaze-ok" : `s9-bell-glaze-${b.wallRibs}`;
      sv("path", { d: bellPath, fill: `url(#${glazeId})` }, innerBellG);

      // Subtle cool verdigris frost patina near bell shoulder (melts away when matched!)
      if (!isSolved && !b.cracked) {
        sv("path", {
          d: "M -26 24 Q 0 33 26 24 L 30 46 Q 0 54 -30 46 Z",
          fill: "url(#pat-verdigris)", opacity: "0.34"
        }, innerBellG);
      }

      // Crisp moonlit specular rim catchlight on left flank
      sv("path", {
        d: "M -13 10 C -21 36 -29 70 -43 109 L -36 111 C -23 72 -16 38 -8 10 Z",
        fill: "rgba(216,238,255,0.24)"
      }, innerBellG);

      // Unmistakable cast wall-thickness ribs & reinforced soundbow rim
      sv("path", {
        d: `M ${-lipW + 2} 114 Q 0 ${114 + lipThick} ${lipW - 2} 114`,
        fill: "none", stroke: "rgba(255,236,184,0.52)", "stroke-width": String(b.wallRibs === 3 ? 3.8 : (b.wallRibs === 2 ? 2.4 : 1.5))
      }, innerBellG);
      for (let r = 0; r < b.wallRibs; r++) {
        const ry = 104 - r * 9.5;
        const rw = (lipW - 7) - r * 3.8;
        sv("path", {
          d: `M ${-rw} ${ry} Q 0 ${ry + 7} ${rw} ${ry}`,
          fill: "none", stroke: "rgba(18,10,4,0.72)", "stroke-width": b.wallRibs === 3 ? "3.2" : "2.2"
        }, innerBellG);
        sv("path", {
          d: `M ${-rw + 2} ${ry - 2} Q 0 ${ry + 5} ${rw - 2} ${ry - 2}`,
          fill: "none", stroke: "rgba(255,232,174,0.44)", "stroke-width": "1.3"
        }, innerBellG);
      }

      // Genuine jagged split fissure carved into the cracked dead-verdigris bell (N3)!
      if (b.cracked) {
        sv("path", {
          d: "M 22 121 L 14 96 L 24 78 L 13 58 L 21 40 L 17 40 L 8 58 L 19 78 L 9 96 L 16 121 Z",
          fill: "#091018", stroke: "#05080d", "stroke-width": "1.2"
        }, bodyG);
        sv("path", {
          d: "M 22 121 L 14 96 L 24 78 L 13 58 L 21 40",
          fill: "none", stroke: "rgba(196,232,248,0.52)", "stroke-width": "1.3"
        }, bodyG);
      }

      // Delicate painted asymmetric frost/snow cap on bell crown (shakes off when matched!)
      if (!isSolved) {
        const capPath = SNOW_CAPS[b.snowVariant % SNOW_CAPS.length];
        sv("path", { d: capPath, fill: "rgba(38,68,96,0.52)", transform: "translate(0,2.5)" }, bodyG);
        sv("path", { d: capPath, fill: "url(#s9-snow)", stroke: "rgba(255,255,255,0.65)", "stroke-width": "0.7" }, bodyG);
      }

      // ENGRAVED CAST-BRONZE ROMAN NUMERAL MEDALLION ON BELL WAIST (auto-sized for 1..4 char codes — ZERO overflow on VIII/XIII!)
      const numY = Math.round(69 * sc);
      const len = b.code.length;
      const cartRx = len >= 4 ? (portrait ? 22 : 24.5) : (len === 3 ? (portrait ? 20 : 22) : (portrait ? 18 : 20));
      const cartRy = portrait ? 12.5 : 14;
      const fSize = len >= 4 ? (portrait ? 13 : 14.8) : (len === 3 ? (portrait ? 15.2 : 17.2) : (portrait ? 17.5 : 19.5));
      sv("ellipse", {
        cx: 0, cy: numY - 5.2, rx: cartRx, ry: cartRy,
        fill: isSolved ? "rgba(56,32,8,0.74)" : (b.cracked ? "rgba(10,20,24,0.84)" : "rgba(24,14,6,0.76)"),
        stroke: isSolved ? "#ffe49c" : (b.cracked ? "#7fa6ad" : "#d9a858"),
        "stroke-width": "1.3"
      }, g);
      const txt = sv("text", {
        x: 0, y: numY - (len >= 4 ? 0.5 : 0),
        "text-anchor": "middle",
        fill: isSolved ? "#fff6d4" : (b.cracked ? "#b4d2d8" : "#f7e2b4"),
        "font-family": "Marcellus, Georgia, serif",
        "font-size": String(fSize),
        "font-weight": "700",
        "letter-spacing": len >= 4 ? "0" : "0.02em"
      }, g);
      txt.textContent = b.code;

      const onActivate = () => onBellTap(b.id);
      g.addEventListener("click", onActivate);
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onActivate(); } });
    });

    // 4. HEAVY WEATHERED-OAK & RIVETED-IRON MUSEUM SHADOWBOX FRAME (with subtle winter frost glints!)
    const frameG = sv("g", { id: "s9-museum-frame", "pointer-events": "none" }, svg);
    [
      { x: 0, y: 0, w: W, h: fw },
      { x: 0, y: H - fw, w: W, h: fw },
      { x: 0, y: fw, w: fw, h: H - fw * 2 },
      { x: W - fw, y: fw, w: fw, h: H - fw * 2 }
    ].forEach(fr => {
      sv("rect", { x: fr.x, y: fr.y, width: fr.w, height: fr.h, fill: "url(#pat-oak)" }, frameG);
      sv("rect", { x: fr.x, y: fr.y, width: fr.w, height: fr.h, fill: "rgba(18,24,34,0.42)" }, frameG);
    });
    sv("rect", { x: 1, y: 1, width: W - 2, height: H - 2, fill: "none", stroke: "#8a6c44", "stroke-width": "2" }, frameG);
    sv("rect", { x: fw, y: fw, width: W - fw * 2, height: H - fw * 2, fill: "none", stroke: "#080e16", "stroke-width": "3" }, frameG);

    const cLen = portrait ? 44 : 58;
    [
      { x: 0, y: 0, sx: 1, sy: 1 },
      { x: W, y: 0, sx: -1, sy: 1 },
      { x: 0, y: H, sx: 1, sy: -1 },
      { x: W, y: H, sx: -1, sy: -1 }
    ].forEach(c => {
      const cg = sv("g", { transform: `translate(${c.x}, ${c.y}) scale(${c.sx}, ${c.sy})` }, frameG);
      sv("path", {
        d: `M 0,0 L ${cLen},0 L ${cLen},${fw} L ${fw},${fw} L ${fw},${cLen} L 0,${cLen} Z`,
        fill: "#222930", stroke: "#0b1016", "stroke-width": "1.5"
      }, cg);
      sv("path", {
        d: `M 2,2 L ${cLen - 2},2 L ${cLen - 2},${fw - 2} L ${fw - 2},${fw - 2} L ${fw - 2},${cLen - 2} L 2,${cLen - 2} Z`,
        fill: "url(#pat-bronze)", opacity: "0.32"
      }, cg);
      addBrassRivet(cg, fw * 0.5, fw * 0.5, portrait ? 3.0 : 3.6, 35);
      addBrassRivet(cg, cLen - 12, fw * 0.5, portrait ? 2.6 : 3.2, -20);
      addBrassRivet(cg, fw * 0.5, cLen - 12, portrait ? 2.6 : 3.2, 65);
    });

    // Re-apply active waves/shimmer if any bell is currently ringing when SVG re-renders
    for (const idStr of Object.keys(ringAnim)) {
      const wg = $(`s9-wave-${idStr}`);
      const sg = $(`s9-shim-${idStr}`);
      if (wg && ringAnim[idStr].rings > 0) wg.setAttribute("opacity", "1");
      if (sg) sg.setAttribute("opacity", "1");
    }

    syncFolioUI();
  }

  function triggerBellAnim(bellId, isTwin, rings, waveSpacing) {
    ringAnim[bellId] = {
      amp: isTwin ? 5.5 : 12.5,
      phase: 0,
      decay: isTwin ? 0.975 : 0.96,
      isTwin,
      rings,
      waveSpacing,
      started: performance.now()
    };
    const b = data.bells[bellId];
    if (b) {
      const alreadyMatched = !b.cracked && matchedSet.has(b.pairId);
      spawnBellSnow(b, isTwin ? 14 : 9, alreadyMatched);
      const wg = $(`s9-wave-${bellId}`);
      const sg = $(`s9-shim-${bellId}`);
      if (wg && rings > 0) wg.setAttribute("opacity", "1");
      if (sg) sg.setAttribute("opacity", "1");
    }
  }

  function strikeBellWithSympatheticEcho(b) {
    foley.bellTone(b.hz);
    triggerBellAnim(b.id, false, b.rings, b.waveSpacing);
    const twin = data.bells.find(o => o.pairId === b.pairId && o.id !== b.id);
    if (twin && !matchedSet.has(twin.pairId)) {
      // Trigger sympathetic twin resonance promptly (visible both live & in screenshots!)
      triggerBellAnim(twin.id, true, twin.rings, twin.waveSpacing);
    }
  }

  function onBellTap(id) {
    if (won) return;
    const b = data.bells[id];
    if (!b) return;
    lastStruckId = b.id;

    if (!b.cracked && matchedSet.has(b.pairId)) {
      foley.bellTone(b.hz);
      triggerBellAnim(b.id, false, b.rings, b.waveSpacing);
      CORE.setStatus("sin9-status", "info", `O sino ${b.code} já está emparelhado e selado em ouro.`);
      syncFolioUI();
      return;
    }

    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });

    if (b.cracked) {
      foley.stoneThud();
      triggerBellAnim(b.id, false, 0, 0);
      if (selectedId !== null) {
        selectedId = null;
        penalizeSnow();
        CORE.setStatus("sin9-status", "err", `O sino ${b.code} está rachado e não ressoa com nenhum outro! A neve cobriu novamente o último par.`);
      } else {
        CORE.setStatus("sin9-status", "err", `O sino ${b.code} soou abafado — está rachado e não tem par.`);
      }
      renderSVG();
      return;
    }

    strikeBellWithSympatheticEcho(b);

    if (selectedId === null) {
      selectedId = b.id;
      CORE.setStatus("sin9-status", "info", `Sino ${b.code} soou (${b.rings} anéis na neve). Toque no outro sino que tremeu e marcou anéis iguais!`);
      renderSVG();
      return;
    }

    if (selectedId === b.id) {
      CORE.setStatus("sin9-status", "info", `Sino ${b.code} tocou de novo (${b.rings} anéis). Compare o espaçamento na neve do sino que ecoou.`);
      syncFolioUI();
      return;
    }

    const prev = data.bells[selectedId];
    if (prev && prev.pairId === b.pairId) {
      matchedSet.add(b.pairId);
      matchedOrder.push(b.pairId);
      matchedPairs.set(b.pairId, [prev.code, b.code]);
      selectedId = null;
      foley.crystalChime();
      renderSVG();

      if (matchedSet.size === data.pairCount) {
        won = true;
        CORE.markSolved(KEY);
        CORE.setStatus("sin9-status", "ok", "Todos os pares ressoaram em harmonia e a neve se desprendeu do campanário!");
        CORE.renderVictory(
          "sin9-victory", KEY,
          "Campanário em Ressonância!",
          `Todos os ${data.pairCount} pares de sinos foram identificados pela ressonância e pelas ondas na neve, sem se deixar enganar pelo tamanho externo.`,
          () => resetPuzzle(true),
          { touches, hints: hintCount }
        );
      } else {
        CORE.setStatus("sin9-status", "ok", `Par selado (${prev.code} e ${b.code})! Restam ${data.pairCount - matchedSet.size} pares.`);
      }
    } else {
      selectedId = null;
      const recovered = penalizeSnow();
      renderSVG();
      if (recovered) {
        CORE.setStatus("sin9-status", "err", `${prev.code} e ${b.code} têm notas diferentes! Uma rajada de neve voltou a cobrir o último par achado.`);
      } else {
        CORE.setStatus("sin9-status", "err", `${prev.code} e ${b.code} não têm a mesma nota. Observe qual sino treme e marca anéis iguais na neve.`);
      }
    }
  }

  function penalizeSnow() {
    if (matchedOrder.length > 0) {
      const lastPair = matchedOrder.pop();
      matchedSet.delete(lastPair);
      matchedPairs.delete(lastPair);
      return true;
    }
    return false;
  }

  function tick() {
    if (!active) { rafId = null; return; }
    ctx.clearRect(0, 0, W, H);

    const reduced = prefersReduced();
    if (!reduced) {
      ctx.fillStyle = "rgba(232,244,255,0.62)";
      for (const f of ambientSnow) {
        f.y += f.vy; f.x += f.vx;
        if (f.y > H) { f.y = -4; f.x = Math.random() * W; }
        if (f.x < 0) f.x = W;
        if (f.x > W) f.x = 0;
        ctx.globalAlpha = f.a;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    for (let i = snowFlakes.length - 1; i >= 0; i--) {
      const p = snowFlakes[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.014;
      if (p.life <= 0 || p.y > H - 6) { snowFlakes.splice(i, 1); continue; }
      const a = (p.life * (p.maxAlpha || 0.5)).toFixed(2);
      ctx.fillStyle = p.gold ? `rgba(255,226,144,${a})` : `rgba(236,248,255,${a})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }

    const now = performance.now();
    for (const idStr of Object.keys(ringAnim)) {
      const a = ringAnim[idStr];
      const b = data.bells[Number(idStr)];
      const el = $(`s9-bell-${idStr}`);
      const wg = $(`s9-wave-${idStr}`);
      const sg = $(`s9-shim-${idStr}`);
      a.phase += a.isTwin ? 0.52 : 0.23;
      a.amp *= a.decay;
      if (el && b) {
        const ang = reduced ? 0 : Math.sin(a.phase) * a.amp;
        el.setAttribute("transform", `translate(${b.x.toFixed(1)}, ${b.y.toFixed(1)}) rotate(${ang.toFixed(2)})`);
      }
      const elapsed = now - a.started;
      if (wg && a.rings > 0) {
        const op = elapsed < 2600 ? 1 : Math.max(0, 1 - (elapsed - 2600) / 1600);
        wg.setAttribute("opacity", op.toFixed(2));
      }
      if (sg) {
        const pulse = reduced ? 0.85 : (0.55 + 0.45 * Math.abs(Math.sin(a.phase * 0.8)));
        const fade = elapsed < 1800 ? 1 : Math.max(0, 1 - (elapsed - 1800) / 1200);
        sg.setAttribute("opacity", (pulse * fade).toFixed(2));
      }
      if (a.amp < 0.08 && elapsed > 4200) {
        if (el && b) el.setAttribute("transform", `translate(${b.x.toFixed(1)}, ${b.y.toFixed(1)})`);
        if (wg) wg.setAttribute("opacity", "0");
        if (sg) sg.setAttribute("opacity", "0");
        delete ringAnim[idStr];
      }
    }

    rafId = requestAnimationFrame(tick);
  }

  function resetPuzzle(keepSeed = true) {
    cfg = CORE.getConfig(KEY);
    data = generateSinos(cfg.seed, cfg.nivel);
    matchedOrder = [];
    matchedPairs = new Map();
    matchedSet = new Set();
    selectedId = null;
    lastStruckId = null;
    won = false;
    touches = 0;
    ringAnim = {};
    snowFlakes = [];
    hintCount = cfg.dica ? 1 : 0;
    CORE.resetPuzzleStats(KEY);
    CORE.setPuzzleStats(KEY, { touches: 0, hints: hintCount });
    const v = $("sin9-victory");
    if (v) v.hidden = true;
    const brief = $("sin9-brief");
    if (brief) {
      brief.textContent = data.hasCracked
        ? "Toque em um sino coberto de neve e observe qual outro treme e marca anéis iguais na neve. Há 6 pares e 1 sino rachado sem par."
        : `Toque em um sino coberto de neve e observe qual outro treme e marca anéis iguais na neve. Ache todos os ${data.pairCount} pares em sequência.`;
    }
    CORE.renderHints("sin9-hints", "sin9-hint", getHints(), hintCount);
    CORE.setStatus("sin9-status", "info", "Toque em qualquer sino para fazê-lo soar e observe qual outro sino vibra e marca anéis idênticos na neve.");
    renderSVG();
  }

  $("sin9-replay")?.addEventListener("click", () => {
    if (won || selectedId == null) return;
    const b = data.bells[selectedId];
    if (b && !b.cracked) {
      strikeBellWithSympatheticEcho(b);
      CORE.setStatus("sin9-status", "info", `Sino ${b.code} repetiu a nota (${b.rings} anéis). Observe o sino gêmeo vibrando!`);
    }
  });
  $("sin9-clear")?.addEventListener("click", () => {
    if (won || selectedId == null) return;
    selectedId = null;
    foley.ratchetClick();
    renderSVG();
    CORE.setStatus("sin9-status", "info", "Seleção limpa. Toque em qualquer sino para começar outro par.");
  });
  $("sin9-hint")?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.renderHints("sin9-hints", "sin9-hint", list, hintCount);
    }
  });
  $("sin9-reset")?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(true); });

  window.addEventListener("resize", () => {
    if (!data) return;
    if (computeIsPortrait() !== portrait) renderSVG();
  });

  initAmbientSnow();
  resetPuzzle(true);

  CORE.registerConfigHook(KEY, () => resetPuzzle(true));
  CORE.registerTabHook(KEY, isAct => {
    active = isAct;
    if (isAct) {
      if (computeIsPortrait() !== portrait) renderSVG();
      if (!rafId) rafId = requestAnimationFrame(tick);
    }
  });
})();

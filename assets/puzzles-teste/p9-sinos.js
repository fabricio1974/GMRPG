/* ============================================================================
   PUZZLE 9: OS SINOS QUE RESPONDEM (sinos · Masmorras) — RODADA 2 (MUSEU)
   Campanário gelado pintado em pedra e luar, com 8 a 13 sinos de bronze
   patinado pendurados em duas vigas de carvalho com parapeitos de neve
   dedicados logo abaixo de cada fileira.
   - Física de ressonância: espessura da parede visível (faixas de fundição e
     borda inferior espessa) desacopla tamanho externo da frequência.
   - 100% jogável mudo: sulcos/ondas acústicas de alto contraste gravadas na
     neve logo abaixo de cada sino (2 cristas largas nos graves até 6 fechadas
     nos agudos) + arcos de vibração + cascata de flocos de neve.
   ============================================================================ */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;

  const { $, sv, foley, mulberry32, hashSeed } = CORE;
  const KEY = "sinos";
  const W = 960;
  const H = 660;

  // 6 distinct frequencies with unmistakably different snow standing-wave ring counts & spacing
  const FREQS = [
    { hz: 246.9, rings: 2, waveSpacing: 23.0, label: "Grave I" },
    { hz: 293.7, rings: 3, waveSpacing: 16.5, label: "Grave II" },
    { hz: 349.2, rings: 4, waveSpacing: 12.6, label: "Média I" },
    { hz: 415.3, rings: 5, waveSpacing: 10.2, label: "Média II" },
    { hz: 523.3, rings: 6, waveSpacing: 8.5,  label: "Aguda I" },
    { hz: 622.3, rings: 7, waveSpacing: 7.2,  label: "Aguda II" }
  ];

  // 4 sculpted organic snow-cap variants so no two adjacent bells look stamped identically
  const SNOW_CAPS = [
    "M -26 30 C -22 10 -12 1 0 1 C 12 1 22 9 27 29 C 20 22 12 29 5 24 C -2 30 -10 22 -17 27 C -21 25 -24 28 -26 30 Z",
    "M -28 32 C -23 9 -11 0 2 1 C 14 2 23 11 26 28 C 18 25 11 21 3 27 C -5 21 -15 29 -22 25 C -25 27 -27 30 -28 32 Z",
    "M -25 28 C -21 11 -13 2 -1 1 C 11 0 22 10 28 32 C 21 24 14 27 7 22 C -1 28 -9 21 -18 26 Z",
    "M -27 31 C -22 8 -10 1 1 1 C 13 1 21 9 26 30 C 17 21 9 28 0 23 C -8 28 -16 20 -27 31 Z"
  ];

  function generateSinos(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `sinos:n${nivel}`));
    const pairCount = nivel === 1 ? 4 : (nivel === 2 ? 5 : 6);
    const hasCracked = nivel === 3;
    const total = pairCount * 2 + (hasCracked ? 1 : 0);

    // Choose distinct frequencies for pairs
    const freqPool = FREQS.slice();
    for (let i = freqPool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [freqPool[i], freqPool[j]] = [freqPool[j], freqPool[i]];
    }
    const chosenFreqs = freqPool.slice(0, pairCount);

    // Build bells: decouple external diameter from pitch via wall thickness!
    // Physically: f ~ (wall thickness) / (diameter^2), so a larger bell with thick cast walls can sing higher than a small thin bell.
    const bells = [];
    for (let p = 0; p < pairCount; p++) {
      const freq = chosenFreqs[p];
      // Deliberately contrast the two twins in size/wall-thickness so size alone cannot solve the puzzle
      const bigFirst = rng() < 0.5;
      for (let copy = 0; copy < 2; copy++) {
        const isLarge = (copy === 0) ? bigFirst : !bigFirst;
        const scale = isLarge ? (1.02 + rng() * 0.16) : (0.84 + rng() * 0.14);
        // Larger bell of the same pitch MUST have thicker bronze wall (physics honesty!)
        const wallRibs = isLarge ? (freq.hz > 400 ? 3 : 2) : (freq.hz < 320 ? 1 : (rng() < 0.5 ? 1 : 2));
        bells.push({
          pairId: p,
          hz: freq.hz,
          rings: freq.rings,
          waveSpacing: freq.waveSpacing,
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
        scale: 0.96 + rng() * 0.14,
        wallRibs: 2,
        snowVariant: Math.floor(rng() * SNOW_CAPS.length),
        cracked: true
      });
    }

    // Fisher-Yates shuffle bell positions
    for (let i = bells.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [bells[i], bells[j]] = [bells[j], bells[i]];
    }

    // Generous 2-row hanging layout in 960x660 viewBox with dedicated snow-wave sill under EACH row!
    const topCount = Math.ceil(total / 2);
    const botCount = total - topCount;
    const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII"];
    bells.forEach((b, idx) => {
      b.id = idx;
      b.code = roman[idx] || String(idx + 1);
      const isTop = idx < topCount;
      const rowIdx = isTop ? idx : idx - topCount;
      const rowLen = isTop ? topCount : botCount;
      // Tight margins so each bell gets maximum touch width (>= 58px on 360px phone!)
      const margin = rowLen >= 7 ? 74 : (rowLen === 6 ? 84 : (rowLen === 5 ? 98 : 132));
      const span = W - margin * 2;
      b.x = rowLen === 1 ? W / 2 : margin + (rowIdx * span) / (rowLen - 1);
      b.y = isTop ? 74 : 386;           // Yoke pivot Y
      b.snowY = isTop ? 268 : 582;      // Center of snow pillow directly underneath this bell
      b.row = isTop ? 0 : 1;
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
  let matchedOrder = [];
  let matchedSet = new Set();
  let selectedId = null;
  let hintCount = 0;
  let won = false;
  let touches = 0;

  // Live animation state
  let ringAnim = {}; // bellId -> { amp, phase, decay, isTwin, rings, waveSpacing, started }
  let snowFlakes = [];
  let ambientSnow = [];
  let rafId = null;
  let active = false;

  const prefersReduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function initAmbientSnow() {
    ambientSnow = [];
    for (let i = 0; i < 48; i++) {
      ambientSnow.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 1.1 + Math.random() * 2.2,
        vy: 0.35 + Math.random() * 0.55,
        vx: -0.25 + Math.random() * 0.45,
        a: 0.22 + Math.random() * 0.48
      });
    }
  }

  function spawnBellSnow(x, y, count) {
    for (let i = 0; i < count; i++) {
      snowFlakes.push({
        x: x + (Math.random() - 0.5) * 78,
        y: y + 22 + Math.random() * 58,
        vx: (Math.random() - 0.5) * 1.9,
        vy: 1.2 + Math.random() * 2.2,
        r: 2.0 + Math.random() * 3.2,
        life: 1.0
      });
    }
  }

  function getHints() {
    const unmatched = data.bells.filter(b => !b.cracked && !matchedSet.has(b.pairId));
    const sampleA = unmatched[0];
    const sampleB = sampleA ? data.bells.find(b => b.pairId === sampleA.pairId && b.id !== sampleA.id) : null;
    const h3 = sampleA && sampleB
      ? `Neste arranjo, o sino ${sampleA.code} e o sino ${sampleB.code} partilham a mesma nota de ressonância.`
      : "Todos os pares já foram encontrados.";
    return [
      "O tamanho externo engana: sinos maiores com borda dupla e faixas de bronze mais grossas soam mais agudos. Confie no tremor e nas ondas na neve.",
      "Sem som, olhe o parapeito de neve logo abaixo de cada sino que vibrou: conte quantos anéis se formam e note o espaçamento entre as cristas — pares têm o mesmo desenho.",
      h3
    ];
  }

  function drawTimberBeam(parent, y) {
    const g = sv("g", {}, parent);
    // Drop shadow onto masonry behind beam
    sv("rect", { x: 14, y: y + 8, width: 932, height: 32, rx: 5, fill: "rgba(4,8,14,0.68)" }, g);
    // Heavy weathered oak beam
    sv("rect", {
      x: 14, y, width: 932, height: 30, rx: 3,
      fill: "url(#s9-beam)", stroke: "#5c4026", "stroke-width": "1.6"
    }, g);
    // Wood grain seams & cracks
    sv("path", { d: `M 28 ${y + 9} Q 240 ${y + 7} 480 ${y + 10} T 932 ${y + 8}`, fill: "none", stroke: "rgba(18,10,5,0.52)", "stroke-width": "1.3" }, g);
    sv("path", { d: `M 36 ${y + 20} Q 320 ${y + 22} 620 ${y + 18} T 922 ${y + 21}`, fill: "none", stroke: "rgba(255,215,160,0.12)", "stroke-width": "1.1" }, g);
    // Forged iron brackets + rivets
    [54, 336, 624, 906].forEach(bx => {
      sv("rect", { x: bx - 10, y: y - 3, width: 20, height: 36, rx: 2, fill: "url(#s9-iron)", stroke: "#7b8996", "stroke-width": "1.1" }, g);
      sv("circle", { cx: bx, cy: y + 6, r: 2.3, fill: "#b6c5d4" }, g);
      sv("circle", { cx: bx, cy: y + 23, r: 2.3, fill: "#b6c5d4" }, g);
    });
    // Irregular sculpted snow drifts piled on top of timber (with icy blue shadow base)
    sv("path", {
      d: `M 20 ${y + 3} Q 95 ${y - 11} 175 ${y - 3} Q 270 ${y - 14} 380 ${y - 2} Q 505 ${y - 16} 635 ${y - 4} Q 765 ${y - 14} 870 ${y - 3} Q 912 ${y - 7} 940 ${y + 3} L 940 ${y + 7} Q 790 ${y + 2} 630 ${y + 7} Q 450 ${y + 1} 280 ${y + 7} Q 130 ${y + 2} 20 ${y + 7} Z`,
      fill: "url(#s9-snow)", opacity: "0.94"
    }, g);
    // Delicate hanging icicles along timber underside
    [98, 255, 422, 545, 708, 862].forEach((ix, k) => {
      const il = 9 + (k % 3) * 5;
      sv("polygon", {
        points: `${ix - 3},${y + 30} ${ix + 3},${y + 30} ${ix},${y + 30 + il}`,
        fill: "#cbe4f7", opacity: "0.72"
      }, g);
    });
  }

  function drawSnowSill(parent, yCenter, isBottom) {
    const g = sv("g", {}, parent);
    const topY = yCenter - 22;
    const stoneY = yCenter + 16;
    const stoneH = isBottom ? 62 : 24;

    // Carved weathered stone sill fascia underneath the snow bed
    sv("rect", {
      x: 10, y: stoneY, width: 940, height: stoneH, rx: 3,
      fill: "url(#s9-stone-sill)", stroke: "#475969", "stroke-width": "1.4"
    }, g);
    // Stone masonry block joints + weathered bevel highlight
    sv("line", { x1: 12, y1: stoneY + 2, x2: 948, y2: stoneY + 2, stroke: "rgba(180,210,235,0.22)", "stroke-width": "1.2" }, g);
    for (let x = 90; x < 920; x += 110) {
      sv("line", { x1: x, y1: stoneY, x2: x, y2: stoneY + stoneH, stroke: "rgba(10,16,24,0.58)", "stroke-width": "1.8" }, g);
      sv("line", { x1: x + 2, y1: stoneY + 2, x2: x + 2, y2: stoneY + stoneH - 2, stroke: "rgba(165,195,220,0.14)", "stroke-width": "1" }, g);
    }
    // Deep shadow + hanging frost icicles beneath upper stone sill so it blends organically into the belfry masonry
    if (!isBottom) {
      sv("rect", { x: 14, y: stoneY + stoneH, width: 932, height: 14, fill: "rgba(4,9,16,0.62)" }, g);
      [58, 175, 290, 412, 548, 662, 785, 902].forEach((ix, k) => {
        const il = 11 + (k % 3) * 6;
        sv("polygon", {
          points: `${ix - 3.5},${stoneY + stoneH} ${ix + 3.5},${stoneY + stoneH} ${ix},${stoneY + stoneH + il}`,
          fill: "#c8e3f7", opacity: "0.75"
        }, g);
      });
    }

    // Thick, sculpted snow pillow resting atop the stone sill (dedicated acoustic wave bed!)
    sv("path", {
      d: `M 10 ${topY + 8} Q 95 ${topY - 5} 185 ${topY + 4} Q 290 ${topY - 7} 395 ${topY + 3} Q 505 ${topY - 8} 615 ${topY + 4} Q 730 ${topY - 6} 845 ${topY + 3} Q 905 ${topY - 2} 950 ${topY + 7} L 950 ${stoneY + 6} Q 840 ${stoneY + 14} 725 ${stoneY + 4} Q 605 ${stoneY + 15} 480 ${stoneY + 5} Q 345 ${stoneY + 14} 220 ${stoneY + 4} Q 105 ${stoneY + 13} 10 ${stoneY + 6} Z`,
      fill: "url(#s9-snow-bed)", stroke: "rgba(255,255,255,0.58)", "stroke-width": "1"
    }, g);
    // Crisp moonlight rim highlight along top snow crest
    sv("path", {
      d: `M 16 ${topY + 7} Q 95 ${topY - 4} 185 ${topY + 4} Q 290 ${topY - 6} 395 ${topY + 3} Q 505 ${topY - 7} 615 ${topY + 4} Q 730 ${topY - 5} 845 ${topY + 3} Q 905 ${topY - 1} 944 ${topY + 6}`,
      fill: "none", stroke: "rgba(255,255,255,0.88)", "stroke-width": "1.6"
    }, g);
  }

  function renderSVG() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);

    // Rich cylindrical cast-bronze gradients (3 wall-thickness tones + solved golden glow)
    const makeBellGrad = (id, stops) => {
      const lg = sv("linearGradient", { id, x1: "0.06", y1: "0.1", x2: "0.96", y2: "0.85" }, defs);
      stops.forEach(([off, col]) => sv("stop", { offset: off, "stop-color": col }, lg));
    };
    // Thin wall: warm antique brass-bronze
    makeBellGrad("s9-bell-1", [
      ["0%", "#453017"], ["18%", "#b58540"], ["36%", "#f2cf84"], ["50%", "#ba843c"], ["78%", "#6a4318"], ["100%", "#2a1908"]
    ]);
    // Medium wall: classic patinated bell bronze
    makeBellGrad("s9-bell-2", [
      ["0%", "#322211"], ["18%", "#99692d"], ["36%", "#e1b567"], ["52%", "#9d6828"], ["78%", "#563512"], ["100%", "#201307"]
    ]);
    // Thick heavy wall: dense dark cast bronze with verdigris-tinted shadow
    makeBellGrad("s9-bell-3", [
      ["0%", "#22201b"], ["18%", "#7b582c"], ["36%", "#c99b56"], ["52%", "#7d5222"], ["78%", "#422a11"], ["100%", "#181009"]
    ]);
    // Matched/solved: radiant snow-free gilded bronze
    makeBellGrad("s9-bell-ok", [
      ["0%", "#5c3f14"], ["20%", "#d9a44b"], ["38%", "#fff0ba"], ["56%", "#d69d40"], ["82%", "#85581b"], ["100%", "#3b2408"]
    ]);

    const beamGrad = sv("linearGradient", { id: "s9-beam", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#5b412a" }, beamGrad);
    sv("stop", { offset: "38%", "stop-color": "#3c2919" }, beamGrad);
    sv("stop", { offset: "100%", "stop-color": "#1a110a" }, beamGrad);

    const ironGrad = sv("linearGradient", { id: "s9-iron", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#55626d" }, ironGrad);
    sv("stop", { offset: "50%", "stop-color": "#283138" }, ironGrad);
    sv("stop", { offset: "100%", "stop-color": "#13181c" }, ironGrad);

    const snowGrad = sv("linearGradient", { id: "s9-snow", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f8fcff" }, snowGrad);
    sv("stop", { offset: "62%", "stop-color": "#d5e7f5" }, snowGrad);
    sv("stop", { offset: "100%", "stop-color": "#87a9c4" }, snowGrad);

    const snowBedGrad = sv("linearGradient", { id: "s9-snow-bed", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#edf6fc" }, snowBedGrad);
    sv("stop", { offset: "52%", "stop-color": "#c8dfef" }, snowBedGrad);
    sv("stop", { offset: "100%", "stop-color": "#7b9eb8" }, snowBedGrad);

    const sillStone = sv("linearGradient", { id: "s9-stone-sill", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#3d4d5c" }, sillStone);
    sv("stop", { offset: "45%", "stop-color": "#25323d" }, sillStone);
    sv("stop", { offset: "100%", "stop-color": "#131b22" }, sillStone);

    const vigGrad = sv("radialGradient", { id: "s9-vig", cx: "50%", cy: "48%", r: "65%" }, defs);
    sv("stop", { offset: "45%", "stop-color": "rgba(7,14,22,0.06)" }, vigGrad);
    sv("stop", { offset: "100%", "stop-color": "rgba(4,8,14,0.68)" }, vigGrad);

    // 1. Custom painted frozen stone belfry backdrop
    sv("rect", { x: 0, y: 0, width: W, height: H, fill: "#0c1520" }, svg);
    sv("image", {
      href: "./assets/puzzles-teste/bg-sinos-campanario.jpg",
      x: 0, y: 0, width: W, height: H,
      preserveAspectRatio: "xMidYMid slice",
      opacity: "0.95"
    }, svg);
    // Subtle dark twilight glaze so bronze bells & white snow waves pop dramatically
    sv("rect", { x: 0, y: 0, width: W, height: H, fill: "rgba(9,17,26,0.22)" }, svg);
    sv("rect", { x: 0, y: 0, width: W, height: H, fill: "url(#s9-vig)" }, svg);

    // 2. Architectural beams & dedicated snow-wave ledges for BOTH rows
    drawSnowSill(svg, 268, false);
    drawSnowSill(svg, 582, true);
    drawTimberBeam(svg, 44);
    drawTimberBeam(svg, 356);

    // 3. Render each bell & its dedicated snow-wave basin right underneath
    data.bells.forEach(b => {
      const isSolved = !b.cracked && matchedSet.has(b.pairId);
      const isSel = selectedId === b.id;

      // Subtle resting shadow dimple on the snow pillow directly beneath each bell
      sv("ellipse", {
        cx: b.x, cy: b.snowY + 1, rx: 46, ry: 11,
        fill: "rgba(46,79,108,0.20)"
      }, svg);

      // Standing-wave ripples carved into the snow bed (visible on tap/resonance — 100% playable muted!)
      const waveG = sv("g", { id: `s9-wave-${b.id}`, opacity: "0" }, svg);
      if (!b.cracked && b.rings > 0) {
        // Frosted resonance glow patch on snow
        sv("ellipse", {
          cx: b.x, cy: b.snowY, rx: 64, ry: 17,
          fill: isSolved ? "rgba(255,222,138,0.34)" : "rgba(182,226,255,0.42)"
        }, waveG);
        // Concentric carved standing-wave grooves: dark ice-blue trough + bright snow crest!
        for (let i = 1; i <= b.rings; i++) {
          const rx = Math.min(60, i * b.waveSpacing);
          const ry = Math.max(3.6, rx * 0.25);
          // Deep carved ice-blue shadow trough (high contrast on bright snow!)
          sv("ellipse", {
            cx: b.x, cy: b.snowY + 1.2, rx, ry,
            fill: "none",
            stroke: isSolved ? "#8f5f16" : "#153a59",
            "stroke-width": b.rings <= 3 ? "3.2" : "2.3",
            opacity: String(Math.max(0.42, 1 - i * 0.08))
          }, waveG);
          // Displaced bright white snow lip right above trough
          sv("ellipse", {
            cx: b.x, cy: b.snowY - 0.5, rx: Math.max(2, rx - 1.2), ry: Math.max(2, ry - 0.5),
            fill: "none",
            stroke: isSolved ? "#fff3c8" : "#ffffff",
            "stroke-width": "1.4",
            opacity: "0.9"
          }, waveG);
        }
        // Center pulse node
        sv("ellipse", { cx: b.x, cy: b.snowY, rx: 4.5, ry: 1.8, fill: isSolved ? "#a06d1b" : "#153a59" }, waveG);
      }

      // Acoustic vibration shimmer arcs beside the bell lip (shown when ringing or trembling!)
      const shimmerG = sv("g", { id: `s9-shim-${b.id}`, opacity: "0", "pointer-events": "none" }, svg);
      const sy = b.y + 82;
      [-1, 1].forEach(dir => {
        [58, 70].forEach((rad, ri) => {
          const sx = b.x + dir * rad;
          sv("path", {
            d: `M ${sx} ${sy - 26 + ri * 6} Q ${sx + dir * 13} ${sy} ${sx} ${sy + 26 - ri * 6}`,
            fill: "none",
            stroke: isSolved ? "#ffe39a" : "#cceeff",
            "stroke-width": ri === 0 ? "3" : "2",
            "stroke-linecap": "round",
            opacity: ri === 0 ? "0.92" : "0.55"
          }, shimmerG);
        });
      });

      // Bell pivot group (swings around top forged yoke at b.x, b.y)
      const g = sv("g", {
        id: `s9-bell-${b.id}`,
        transform: `translate(${b.x}, ${b.y})`,
        style: "cursor:pointer",
        role: "button",
        tabindex: "0",
        "aria-label": `Sino ${b.code}${b.wallRibs === 3 ? ", parede espessa" : ""}${isSolved ? " (emparelhado)" : ""}`
      }, svg);

      // Generous touch hit-area covering bell + snow sill beneath (>= 58px wide on 360px phone!)
      sv("rect", { x: -58, y: -14, width: 116, height: 186, fill: "transparent" }, g);

      // Heavy forged iron hanger & wooden headstock yoke
      sv("rect", { x: -24, y: -16, width: 48, height: 17, rx: 4, fill: "url(#s9-beam)", stroke: "#7a5b3b", "stroke-width": "1.2" }, g);
      sv("rect", { x: -16, y: -14, width: 32, height: 15, rx: 3, fill: "url(#s9-iron)", stroke: "#8d9aa6", "stroke-width": "1.2" }, g);
      sv("circle", { cx: -9, cy: -6.5, r: 2, fill: "#c6d3de" }, g);
      sv("circle", { cx: 9, cy: -6.5, r: 2, fill: "#c6d3de" }, g);
      // Crown cannons (bronze loops attaching bell to yoke)
      sv("path", { d: "M -13 4 Q -12 -6 -4 -2 M 13 4 Q 12 -6 4 -2", fill: "none", stroke: "#b88a48", "stroke-width": "3.2", "stroke-linecap": "round" }, g);

      const sc = b.scale;
      const bodyG = sv("g", { transform: `scale(${sc.toFixed(3)})` }, g);

      // Warm golden selection halo
      if (isSel) {
        sv("ellipse", {
          cx: 0, cy: 66, rx: 58, ry: 68,
          fill: "rgba(255,214,122,0.16)",
          stroke: "#ffe296", "stroke-width": "2.8", "stroke-dasharray": "7 5"
        }, bodyG);
      }

      // Dark hollow interior mouth ellipse (depth & 3D weight!)
      const lipW = b.wallRibs === 3 ? 58 : (b.wallRibs === 2 ? 55 : 52);
      const lipThick = b.wallRibs === 3 ? 11.5 : (b.wallRibs === 2 ? 8 : 5.5);
      sv("ellipse", { cx: 0, cy: 118, rx: lipW, ry: 12, fill: "#120a04", stroke: "#4a3014", "stroke-width": "1.4" }, bodyG);

      // Heavy bronze clapper hanging inside the mouth
      sv("line", { x1: 0, y1: 98, x2: 0, y2: 125, stroke: "#5c4328", "stroke-width": "3.5" }, bodyG);
      sv("circle", { cx: 0, cy: 126, r: 9.2, fill: "url(#s9-bell-2)", stroke: "#e0b872", "stroke-width": "1.3" }, bodyG);
      sv("circle", { cx: -2.5, cy: 123.5, r: 2.6, fill: "rgba(255,244,210,0.65)" }, bodyG);

      // Sculpted bell body silhouette (thicker soundbow flare for thick-walled bells!)
      const bellPath = b.wallRibs === 3
        ? "M -17 4 C -26 16 -33 50 -45 88 C -51 103 -56 111 -60 117 Q 0 129 60 117 C 56 111 51 103 45 88 C 33 50 26 16 17 4 Z"
        : "M -15 4 C -24 15 -31 48 -42 87 C -47 102 -51 110 -55 117 Q 0 126 55 117 C 51 110 47 102 42 87 C 31 48 24 15 15 4 Z";

      const gradId = isSolved ? "s9-bell-ok" : `s9-bell-${b.wallRibs}`;
      sv("path", {
        d: bellPath,
        fill: `url(#${gradId})`,
        stroke: isSel ? "#fff2c6" : (isSolved ? "#ffe49e" : "#8fb3cc"),
        "stroke-width": isSel ? "2.6" : "1.5",
        filter: "url(#f-cast-shadow)"
      }, bodyG);

      // Cold blue-silver moonlight rim highlight along left edge + warm specular sweep
      sv("path", {
        d: "M -14 10 C -22 36 -30 70 -44 109 L -36 111 C -23 72 -16 38 -9 10 Z",
        fill: "rgba(216,238,255,0.22)"
      }, bodyG);
      sv("path", {
        d: "M -10 14 C -15 42 -21 74 -30 108 L -17 109 C -11 74 -7 42 -3 14 Z",
        fill: "rgba(255,242,202,0.24)"
      }, bodyG);

      // Verdigris frost patina accent near shoulder
      if (!isSolved) {
        sv("path", {
          d: "M -23 30 Q 0 38 23 30 Q 25 39 27 45 Q 0 53 -27 45 Z",
          fill: "rgba(92,152,146,0.22)"
        }, bodyG);
      }

      // UNMISTAKABLE PHYSICAL WALL-THICKNESS CAST RIBS & HEAVY LOWER RIM (Physics honesty!)
      // 1 rib = thin bright brass, 2 ribs = standard bronze, 3 ribs = thick double-cast reinforced rim!
      sv("path", {
        d: `M ${-lipW + 2} 114 Q 0 ${114 + lipThick} ${lipW - 2} 114`,
        fill: "none", stroke: "rgba(255,232,175,0.48)", "stroke-width": String(b.wallRibs === 3 ? 3.8 : (b.wallRibs === 2 ? 2.4 : 1.5))
      }, bodyG);
      for (let r = 0; r < b.wallRibs; r++) {
        const ry = 104 - r * 9.5;
        const rw = (lipW - 7) - r * 3.8;
        sv("path", {
          d: `M ${-rw} ${ry} Q 0 ${ry + 7} ${rw} ${ry}`,
          fill: "none", stroke: "rgba(26,14,4,0.68)", "stroke-width": b.wallRibs === 3 ? "3.2" : "2.2"
        }, bodyG);
        sv("path", {
          d: `M ${-rw + 2} ${ry - 2} Q 0 ${ry + 5} ${rw - 2} ${ry - 2}`,
          fill: "none", stroke: "rgba(255,232,174,0.44)", "stroke-width": "1.4"
        }, bodyG);
      }
      // Subtle cast thickness flange on thick-walled bells (visual proof of extra mass!)
      if (b.wallRibs === 3) {
        sv("path", {
          d: "M -58 113 L -60 118 Q 0 130 60 118 L 58 113 Q 0 124 -58 113 Z",
          fill: "rgba(38,22,8,0.58)"
        }, bodyG);
      }

      // Jagged crack if cracked bell (N3)
      if (b.cracked) {
        sv("path", {
          d: "M 20 117 L 13 96 L 23 79 L 14 59 L 20 44",
          fill: "none", stroke: "#0b0806", "stroke-width": "3.2", "stroke-linecap": "round", "stroke-linejoin": "round"
        }, bodyG);
        sv("path", {
          d: "M 22 117 L 15 96 L 25 79 L 16 59 L 22 44",
          fill: "none", stroke: "rgba(205,234,255,0.62)", "stroke-width": "1.2"
        }, bodyG);
      }

      // Organic asymmetric snow cap on crown (disappears once pair is matched!)
      if (!isSolved) {
        const capPath = SNOW_CAPS[b.snowVariant % SNOW_CAPS.length];
        sv("path", { d: capPath, fill: "rgba(74,106,134,0.48)", transform: "translate(0,3)" }, bodyG);
        sv("path", { d: capPath, fill: "url(#s9-snow)", stroke: "rgba(255,255,255,0.7)", "stroke-width": "0.8" }, bodyG);
      }

      // EMBOSSED IVORY-GOLD ROMAN NUMERAL directly engraved on bronze waist (razor-sharp dark engraved outline, ZERO boxy UI rectangles!)
      const numY = Math.round(72 * sc);
      const txt = sv("text", {
        x: 0, y: numY,
        "text-anchor": "middle",
        fill: isSolved ? "#fff9e0" : "#fff1cc",
        stroke: "#1c1004",
        "stroke-width": "5.2",
        "stroke-linejoin": "round",
        "paint-order": "stroke fill",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "27",
        "font-weight": "700",
        "letter-spacing": "0.02em"
      }, g);
      txt.textContent = b.code;

      const onActivate = () => onBellTap(b.id);
      g.addEventListener("click", onActivate);
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onActivate(); } });
    });

    // Re-apply active waves/shimmer if any bell is currently ringing when SVG re-renders
    for (const idStr of Object.keys(ringAnim)) {
      const wg = $(`s9-wave-${idStr}`);
      const sg = $(`s9-shim-${idStr}`);
      if (wg && ringAnim[idStr].rings > 0) wg.setAttribute("opacity", "1");
      if (sg) sg.setAttribute("opacity", "1");
    }

    updateStatUI();
  }

  function triggerBellAnim(bellId, isTwin, rings, waveSpacing) {
    ringAnim[bellId] = {
      amp: isTwin ? 5.0 : 12.5,
      phase: 0,
      decay: isTwin ? 0.972 : 0.958,
      isTwin,
      rings,
      waveSpacing,
      started: performance.now()
    };
    const b = data.bells[bellId];
    if (b) {
      spawnBellSnow(b.x, b.y, isTwin ? 22 : 12);
      const wg = $(`s9-wave-${bellId}`);
      const sg = $(`s9-shim-${bellId}`);
      if (wg && rings > 0) wg.setAttribute("opacity", "1");
      if (sg) sg.setAttribute("opacity", "1");
    }
  }

  function onBellTap(id) {
    if (won) return;
    const b = data.bells[id];
    if (!b) return;
    if (!b.cracked && matchedSet.has(b.pairId)) {
      foley.bellTone(b.hz);
      triggerBellAnim(b.id, false, b.rings, b.waveSpacing);
      CORE.setStatus("sin9-status", "info", `O sino ${b.code} já está emparelhado e limpo de neve.`);
      return;
    }

    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });

    // Cracked bell case (N3)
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

    // Sound & sympathetic resonance!
    foley.bellTone(b.hz);
    triggerBellAnim(b.id, false, b.rings, b.waveSpacing);
    const twin = data.bells.find(o => o.pairId === b.pairId && o.id !== b.id);
    if (twin && !matchedSet.has(twin.pairId)) {
      setTimeout(() => {
        if (!won) triggerBellAnim(twin.id, true, twin.rings, twin.waveSpacing);
      }, 130);
    }

    if (selectedId === null) {
      selectedId = b.id;
      CORE.setStatus("sin9-status", "info", `Sino ${b.code} soou. Olhe qual outro sino tremeu, soltou neve e marcou ondas iguais — toque nele em seguida.`);
      renderSVG();
      return;
    }

    if (selectedId === b.id) {
      CORE.setStatus("sin9-status", "info", `Sino ${b.code} tocou de novo. Compare o espaçamento das ondas na neve do sino que vibrou.`);
      return;
    }

    const prev = data.bells[selectedId];
    if (prev && prev.pairId === b.pairId) {
      matchedSet.add(b.pairId);
      matchedOrder.push(b.pairId);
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
          `Todos os ${data.pairCount} pares de sinos foram identificados pela frequência de ressonância, sem se deixar enganar pelo tamanho externo.`,
          () => resetPuzzle(true),
          { touches, hints: hintCount }
        );
      } else {
        CORE.setStatus("sin9-status", "ok", `Par encontrado (${prev.code} e ${b.code})! Restam ${data.pairCount - matchedSet.size} pares.`);
      }
    } else {
      selectedId = null;
      const recovered = penalizeSnow();
      renderSVG();
      if (recovered) {
        CORE.setStatus("sin9-status", "err", `${prev.code} e ${b.code} têm notas diferentes! Uma rajada de neve voltou a cobrir o último par achado.`);
      } else {
        CORE.setStatus("sin9-status", "err", `${prev.code} e ${b.code} não têm a mesma nota. Observe qual sino treme e marca ondas na neve quando o primeiro toca.`);
      }
    }
  }

  function penalizeSnow() {
    if (matchedOrder.length > 0) {
      const lastPair = matchedOrder.pop();
      matchedSet.delete(lastPair);
      return true;
    }
    return false;
  }

  function updateStatUI() {
    const st = $("sin9-stat");
    if (st) st.textContent = `Pares: ${matchedSet.size}/${data.pairCount}${data.hasCracked ? " · 1 rachado" : ""}`;
  }

  function tick() {
    if (!active) { rafId = null; return; }
    ctx.clearRect(0, 0, W, H);

    const reduced = prefersReduced();
    if (!reduced) {
      ctx.fillStyle = "rgba(232,244,255,0.68)";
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
      p.life -= 0.012;
      if (p.life <= 0 || p.y > H - 6) { snowFlakes.splice(i, 1); continue; }
      ctx.fillStyle = `rgba(246,252,255,${p.life.toFixed(2)})`;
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
        el.setAttribute("transform", `translate(${b.x}, ${b.y}) rotate(${ang.toFixed(2)})`);
      }
      const elapsed = now - a.started;
      if (wg && a.rings > 0) {
        // Hold waves crisp for 2.2s, then gently drift away over 1.6s
        const op = elapsed < 2200 ? 1 : Math.max(0, 1 - (elapsed - 2200) / 1600);
        wg.setAttribute("opacity", op.toFixed(2));
      }
      if (sg) {
        const pulse = reduced ? 0.85 : (0.55 + 0.45 * Math.abs(Math.sin(a.phase * 0.8)));
        const fade = elapsed < 1400 ? 1 : Math.max(0, 1 - (elapsed - 1400) / 1200);
        sg.setAttribute("opacity", (pulse * fade).toFixed(2));
      }
      if (a.amp < 0.08 && elapsed > 3800) {
        if (el && b) el.setAttribute("transform", `translate(${b.x}, ${b.y})`);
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
    matchedSet = new Set();
    selectedId = null;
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
        ? "Toque em um sino coberto de neve e observe qual outro treme e solta flocos — eles têm a mesma nota. Há 6 pares e 1 sino rachado sem par."
        : `Toque em um sino coberto de neve e observe qual outro treme sozinho e solta flocos — eles partilham a mesma nota. Ache todos os ${data.pairCount} pares em sequência.`;
    }
    CORE.renderHints("sin9-hints", "sin9-hint", getHints(), hintCount);
    CORE.setStatus("sin9-status", "info", "Toque em qualquer sino para fazê-lo soar e observe atentamente qual outro sino vibra na resposta.");
    renderSVG();
  }

  $("sin9-hint")?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.renderHints("sin9-hints", "sin9-hint", list, hintCount);
    }
  });
  $("sin9-reset")?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(true); });

  initAmbientSnow();
  resetPuzzle(true);

  CORE.registerConfigHook(KEY, () => resetPuzzle(true));
  CORE.registerTabHook(KEY, isAct => {
    active = isAct;
    if (isAct && !rafId) rafId = requestAnimationFrame(tick);
  });
})();

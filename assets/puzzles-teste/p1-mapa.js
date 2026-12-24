(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook, registerConfigHook, getConfig, hashSeed } = CORE;

  /* ==================== CONSTANTS & RESPONSIVE DESK LAYOUT ==================== */
  const MAP_SIZE = 900;
  const CELL = 300;
  const DESK_BREAKPOINT = 720;

  // Stage 2 Desktop Landscape constants (1240x680, 100% above the fold on 1280x800+)
  const S2_DESK_W = 1240;
  const S2_DESK_H = 680;
  const S2_MAP_X = 18;
  const S2_MAP_Y = 14;
  const S2_MAP_SIZE = 652;
  const S2_MAP_SCALE = S2_MAP_SIZE / MAP_SIZE;

  function getDeskLayout() {
    const isDesk = window.innerWidth > DESK_BREAKPOINT;
    if (isDesk) {
      // Desktop Landscape Stage 1 (1240x720): brass-framed bed on LEFT, 3x3 parchment tray on RIGHT
      const bedX = 84;
      const bedY = 85;
      const bedSize = 553;
      const bedScale = bedSize / MAP_SIZE;
      return {
        isDesk: true,
        w: 1240,
        h: 720,
        bedX,
        bedY,
        bedSize,
        bedScale,
        trayScale: 0.46,
        dragScale: bedScale * 1.045,
        snapDist: 58,
        isInTray: (x) => x > 706,
        traySlots: [
          { x: 814, y: 134 }, { x: 979, y: 140 }, { x: 1142, y: 132 },
          { x: 818, y: 362 }, { x: 977, y: 356 }, { x: 1140, y: 364 },
          { x: 812, y: 584 }, { x: 981, y: 588 }, { x: 1144, y: 582 }
        ]
      };
    }

    // Mobile Portrait Stage 1 (900x1240): brass-framed bed on TOP, 2 cleanly separated rows on BOTTOM ledge
    const bedX = 112;
    const bedY = 104;
    const bedSize = 676;
    const bedScale = bedSize / MAP_SIZE;
    return {
      isDesk: false,
      w: 900,
      h: 1240,
      bedX,
      bedY,
      bedSize,
      bedScale,
      trayScale: 0.44,
      dragScale: bedScale * 1.038,
      snapDist: 68,
      isInTray: (_x, y) => y > 832,
      // Row 1 at y≈928 (5 pieces), Row 2 at y≈1126 (4 pieces) -> ~66px SVG (~25px mobile) clear wood gap!
      traySlots: [
        { x: 106, y: 926 },
        { x: 278, y: 931 },
        { x: 450, y: 925 },
        { x: 622, y: 931 },
        { x: 794, y: 926 },
        { x: 192, y: 1124 },
        { x: 364, y: 1129 },
        { x: 536, y: 1124 },
        { x: 708, y: 1129 }
      ]
    };
  }

  const COMPASS = { x: 768, y: 134 };

  const BASE_LANDMARKS = [
    { id: "poco",  name: "Poço",  x: 450, y: 245, angle: 270, posDesc: "acima da Torre" },
    { id: "farol", name: "Farol", x: 642, y: 450, angle: 0,   posDesc: "à direita da Torre" },
    { id: "altar", name: "Altar", x: 450, y: 655, angle: 90,  posDesc: "abaixo da Torre" },
    { id: "cais",  name: "Cais",  x: 268, y: 450, angle: 180, posDesc: "à esquerda da Torre" }
  ];

  const ANGLE_NAMES = {
    0: "a direita",
    90: "baixo",
    180: "a esquerda",
    270: "cima"
  };

  const CARDINAL_NAMES = { N: "Norte (N)", L: "Leste (L)", S: "Sul (S)", O: "Oeste (O)" };

  const RIDDLE_TEMPLATES = [
    {
      targetDir: "O",
      line1: "“O sol nasce a Leste na rosa do mapa.”",
      line2: "Da Torre, vire as costas para o nascente e siga até o marco.",
      sheet2a: "Da Torre, vire as costas para o nascente",
      sheet2b: "e siga até o marco.",
      shortRule: "virar as costas para o Leste (L) leva ao Oeste (O)"
    },
    {
      targetDir: "L",
      line1: "“O sol nasce a Leste na rosa do mapa.”",
      line2: "Da Torre, caminhe rumo ao sol nascente até o marco.",
      sheet2a: "Da Torre, caminhe rumo ao sol nascente",
      sheet2b: "até o marco.",
      shortRule: "seguir o sol nascente leva ao Leste (L)"
    },
    {
      targetDir: "S",
      line1: "“A ponta vermelha marca o Norte na rosa.”",
      line2: "Da Torre, siga no rumo oposto ao Norte até o marco.",
      sheet2a: "Da Torre, siga no rumo oposto ao Norte",
      sheet2b: "até o marco.",
      shortRule: "o rumo oposto ao Norte (N) leva ao Sul (S)"
    },
    {
      targetDir: "N",
      line1: "“A ponta vermelha marca o Norte na rosa.”",
      line2: "Da Torre, siga direto para o Norte até o marco.",
      sheet2a: "Da Torre, siga direto para o Norte",
      sheet2b: "até o marco.",
      shortRule: "seguir a ponta vermelha leva ao Norte (N)"
    }
  ];

  let activeCfg = { seed: 4821, nivel: 2, dica: 0 };
  let northAngle = 0; // SVG polar angle for N: 0=right, 90=down, 180=left, 270=up
  let activeRiddle = RIDDLE_TEMPLATES[0];
  let LANDMARKS = [];
  let HINTS = [];

  function generateMapaScenario(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `mapa:sc:n${nivel}`));
    const allowedNorth = nivel === 1 ? [90, 180, 270, 0] : [0, 90, 180];
    const nAng = allowedNorth[Math.floor(rng() * allowedNorth.length)];
    const rIdx = Math.floor(rng() * RIDDLE_TEMPLATES.length);
    const riddle = RIDDLE_TEMPLATES[rIdx];

    const dirAtAngle = {
      [nAng]: "N",
      [(nAng + 90) % 360]: "L",
      [(nAng + 180) % 360]: "S",
      [(nAng + 270) % 360]: "O"
    };
    const angleOfDir = {
      N: nAng,
      L: (nAng + 90) % 360,
      S: (nAng + 180) % 360,
      O: (nAng + 270) % 360
    };

    const lms = BASE_LANDMARKS.map(b => {
      const dir = dirAtAngle[b.angle];
      const isCorrect = dir === riddle.targetDir;
      return {
        ...b,
        dir,
        correct: isCorrect,
        feedback: isCorrect
          ? ""
          : `${b.name} fica ao ${CARDINAL_NAMES[dir]} nesta rosa dos ventos girada — confira a ponta vermelha (N) e siga a pista (${riddle.shortRule}).`
      };
    });

    // Solver check: verify exactly one unique matching landmark
    const winners = lms.filter(l => l.correct);
    if (winners.length !== 1) return null;
    const win = winners[0];

    const hints = [
      `Observe a rosa dos ventos no canto superior direito: a ponta vermelha do Norte (N) aponta para ${ANGLE_NAMES[angleOfDir.N]}.`,
      `Com o Norte (N) para ${ANGLE_NAMES[angleOfDir.N]}, o Leste (L) fica para ${ANGLE_NAMES[angleOfDir.L]}, o Sul (S) para ${ANGLE_NAMES[angleOfDir.S]} e o Oeste (O) para ${ANGLE_NAMES[angleOfDir.O]}.`,
      `Da Torre central, ${riddle.shortRule} — siga para ${ANGLE_NAMES[win.angle]} até ${win.name}.`
    ];

    return { northAngle: nAng, angleOfDir, riddle, landmarks: lms, winner: win, hints };
  }

  function applyScenarioFromConfig(cfg) {
    activeCfg = cfg;
    const sc = generateMapaScenario(cfg.seed, cfg.nivel);
    northAngle = sc.northAngle;
    activeRiddle = sc.riddle;
    LANDMARKS = sc.landmarks;
    HINTS = sc.hints;
  }

  const TORRE = { id: "torre", name: "Torre", x: 450, y: 450 };

  /* ==================== DETERMINISTIC TORN-PAPER GENERATOR ==================== */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeTearEdge(p1, p2, rng, isOuter) {
    const segs = isOuter ? 16 : 22;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const waveFreq = 1 + Math.floor(rng() * 2);
    const waveAmp = isOuter ? 1.2 : (rng() * 7 + 5) * (rng() < 0.5 ? -1 : 1);
    const phase = rng() * Math.PI * 2;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      let x = p1.x + dx * t;
      let y = p1.y + dy * t;
      if (i > 0 && i < segs) {
        const env = Math.sin(t * Math.PI);
        const macro = Math.sin(t * Math.PI * waveFreq + phase) * waveAmp * env;
        const jag = (rng() - 0.5) * (isOuter ? 3.2 : 9.2) * (0.35 + 0.65 * env);
        const off = macro + jag;
        x += nx * off;
        y += ny * off;
        if (isOuter) {
          x = Math.max(3, Math.min(MAP_SIZE - 3, x));
          y = Math.max(3, Math.min(MAP_SIZE - 3, y));
        }
      }
      pts.push({ x: +x.toFixed(1), y: +y.toFixed(1) });
    }
    return pts;
  }

  function buildPieces(seed, lay) {
    const rng = mulberry32(seed);
    const verts = [];
    for (let r = 0; r <= 3; r++) {
      verts[r] = [];
      for (let c = 0; c <= 3; c++) {
        let x = c * CELL;
        let y = r * CELL;
        if (c === 0) x = 4;
        else if (c === 3) x = MAP_SIZE - 4;
        else x += (rng() - 0.5) * 16;

        if (r === 0) y = 4;
        else if (r === 3) y = MAP_SIZE - 4;
        else y += (rng() - 0.5) * 16;

        verts[r][c] = { x: +x.toFixed(1), y: +y.toFixed(1) };
      }
    }

    const hEdges = [];
    for (let r = 0; r <= 3; r++) {
      hEdges[r] = [];
      for (let c = 0; c < 3; c++) {
        hEdges[r][c] = makeTearEdge(verts[r][c], verts[r][c + 1], rng, r === 0 || r === 3);
      }
    }

    const vEdges = [];
    for (let r = 0; r < 3; r++) {
      vEdges[r] = [];
      for (let c = 0; c <= 3; c++) {
        vEdges[r][c] = makeTearEdge(verts[r][c], verts[r + 1][c], rng, c === 0 || c === 3);
      }
    }

    const list = [];
    let id = 0;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const top = hEdges[r][c];
        const right = vEdges[r][c + 1];
        const bottom = hEdges[r + 1][c].slice().reverse();
        const left = vEdges[r][c].slice().reverse();
        const ring = [
          ...top,
          ...right.slice(1),
          ...bottom.slice(1),
          ...left.slice(1, -1)
        ];
        const d = ring.map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x} ${pt.y}`).join(" ") + " Z";
        const mcx = c * CELL + CELL / 2;
        const mcy = r * CELL + CELL / 2;
        list.push({
          id: id++,
          c,
          r,
          d,
          mcx,
          mcy,
          homeX: lay.bedX + mcx * lay.bedScale,
          homeY: lay.bedY + mcy * lay.bedScale,
          slotIdx: 0,
          x: 0,
          y: 0,
          rot: 0,
          rotTarget: 0,
          visAngle: 0,
          visScale: lay.trayScale,
          restTilt: +((rng() - 0.5) * 5.8).toFixed(2),
          snapped: false,
          elWrap: null,
          elXform: null,
          elOuterRim: null,
          elInnerRim: null,
          elRim: null
        });
      }
    }
    return list;
  }

  /* ==================== CARTOGRAPHIC INK MASTER ART (900x900) ==================== */
  const INK = "#362110";
  const INK_DARK = "#241409";
  const INK_SOFT = "#52351c";
  const INK_RED = "#7d2215";

  function buildMasterMap(defs) {
    const master = sv("g", { id: "mapa-master-art", style: "isolation:isolate" }, defs);

    sv("image", {
      href: "./assets/puzzles-teste/mapa-ilha.jpg",
      x: 0,
      y: 0,
      width: MAP_SIZE,
      height: MAP_SIZE,
      preserveAspectRatio: "xMidYMid slice"
    }, master);

    sv("rect", {
      x: 0,
      y: 0,
      width: MAP_SIZE,
      height: MAP_SIZE,
      fill: "url(#mapa-edge-vignette)",
      "pointer-events": "none"
    }, master);

    const ink = sv("g", {
      id: "mapa-ink-layer",
      style: "mix-blend-mode:multiply; opacity:0.9",
      filter: "url(#f-ink-bleed)"
    }, master);

    drawPortolanFrame(ink);
    drawRhumbLines(ink);
    drawSurveyTracks(ink);
    drawPortolanCompassRose(ink, COMPASS.x, COMPASS.y);

    drawTorre(ink, TORRE.x, TORRE.y);
    drawPoco(ink, 450, 245);
    drawFarol(ink, 642, 450);
    drawAltar(ink, 450, 655);
    drawCais(ink, 268, 450);

    drawBaroqueRiddleRibbon(ink, 450, 842);

    return master;
  }

  function drawPortolanFrame(g) {
    const fr = sv("g", { fill: "none", stroke: INK_SOFT, opacity: "0.46" }, g);
    sv("rect", { x: 22, y: 22, width: 856, height: 856, "stroke-width": "1.6" }, fr);
    sv("rect", { x: 28, y: 28, width: 844, height: 844, "stroke-width": "0.85" }, fr);

    const step = 42.2;
    for (let i = 1; i < 20; i++) {
      const p = 28 + i * step;
      sv("line", { x1: p, y1: 22, x2: p, y2: 28, "stroke-width": "0.9" }, fr);
      sv("line", { x1: p, y1: 872, x2: p, y2: 878, "stroke-width": "0.9" }, fr);
      sv("line", { x1: 22, y1: p, x2: 28, y2: p, "stroke-width": "0.9" }, fr);
      sv("line", { x1: 872, y1: p, x2: 878, y2: p, "stroke-width": "0.9" }, fr);
      if (i % 2 === 1) {
        sv("rect", { x: p - step, y: 22, width: step, height: 6, fill: INK_SOFT, "fill-opacity": "0.22", stroke: "none" }, fr);
        sv("rect", { x: p - step, y: 872, width: step, height: 6, fill: INK_SOFT, "fill-opacity": "0.22", stroke: "none" }, fr);
        sv("rect", { x: 22, y: p - step, width: 6, height: step, fill: INK_SOFT, "fill-opacity": "0.22", stroke: "none" }, fr);
        sv("rect", { x: 872, y: p - step, width: 6, height: step, fill: INK_SOFT, "fill-opacity": "0.22", stroke: "none" }, fr);
      }
    }

    [
      [25, 25],
      [875, 25],
      [25, 875],
      [875, 875]
    ].forEach(([cx, cy]) => {
      sv("circle", { cx, cy, r: 4.5, fill: INK_SOFT, "fill-opacity": "0.3", stroke: INK, "stroke-width": "0.9" }, fr);
    });
  }

  function drawRhumbLines(g) {
    const rg = sv("g", {
      "clip-path": "url(#mapa-inner-frame-clip)",
      stroke: INK_SOFT,
      "stroke-width": "0.85",
      opacity: "0.14"
    }, g);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const x1 = COMPASS.x + Math.cos(a) * 62;
      const y1 = COMPASS.y + Math.sin(a) * 62;
      const x2 = COMPASS.x + Math.cos(a) * 1180;
      const y2 = COMPASS.y + Math.sin(a) * 1180;
      sv("line", {
        x1: x1.toFixed(1),
        y1: y1.toFixed(1),
        x2: x2.toFixed(1),
        y2: y2.toFixed(1),
        "stroke-dasharray": i % 4 === 0 ? "none" : "8 5"
      }, rg);
    }
  }

  function drawSurveyTracks(g) {
    const tr = sv("g", {
      fill: "none",
      stroke: INK_SOFT,
      "stroke-width": "1.35",
      "stroke-linecap": "round",
      "stroke-dasharray": "2.2 7.5",
      opacity: "0.34"
    }, g);
    sv("path", { d: "M450 404 Q444 352 450 296" }, tr);
    sv("path", { d: "M450 502 Q456 554 450 612" }, tr);
    sv("path", { d: "M492 450 Q542 444 596 450" }, tr);
    sv("path", { d: "M408 450 Q360 456 312 450" }, tr);
  }

  function drawPortolanCompassRose(g, cx, cy) {
    const rose = sv("g", { transform: `translate(${cx},${cy})` }, g);

    sv("circle", { cx: 0, cy: 0, r: 66, fill: "none", stroke: INK, "stroke-width": "1.35", opacity: "0.72" }, rose);
    sv("circle", { cx: 0, cy: 0, r: 61, fill: "none", stroke: INK_SOFT, "stroke-width": "0.85", opacity: "0.58" }, rose);
    sv("circle", { cx: 0, cy: 0, r: 44, fill: "none", stroke: INK_SOFT, "stroke-width": "0.75", "stroke-dasharray": "2 4", opacity: "0.48" }, rose);

    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16;
      const major = i % 4 === 0;
      const rIn = major ? 58 : 61;
      sv("line", {
        x1: (Math.cos(a) * rIn).toFixed(1),
        y1: (Math.sin(a) * rIn).toFixed(1),
        x2: (Math.cos(a) * 66).toFixed(1),
        y2: (Math.sin(a) * 66).toFixed(1),
        stroke: INK,
        "stroke-width": major ? "1.3" : "0.75",
        opacity: major ? "0.75" : "0.45"
      }, rose);
    }

    const drawPoint = (angleDeg, outerR, baseR, darkFill, lightFill, strokeCol) => {
      const rad = (angleDeg * Math.PI) / 180;
      const tipX = Math.cos(rad) * outerR;
      const tipY = Math.sin(rad) * outerR;
      const pL = { x: Math.cos(rad - Math.PI / 2) * baseR, y: Math.sin(rad - Math.PI / 2) * baseR };
      const pR = { x: Math.cos(rad + Math.PI / 2) * baseR, y: Math.sin(rad + Math.PI / 2) * baseR };
      sv("polygon", {
        points: `0,0 ${tipX.toFixed(1)},${tipY.toFixed(1)} ${pL.x.toFixed(1)},${pL.y.toFixed(1)}`,
        fill: darkFill,
        stroke: strokeCol,
        "stroke-width": "1.05",
        "stroke-linejoin": "round"
      }, rose);
      sv("polygon", {
        points: `0,0 ${tipX.toFixed(1)},${tipY.toFixed(1)} ${pR.x.toFixed(1)},${pR.y.toFixed(1)}`,
        fill: lightFill,
        stroke: strokeCol,
        "stroke-width": "1.05",
        "stroke-linejoin": "round"
      }, rose);
    };

    for (let i = 0; i < 8; i++) {
      drawPoint(22.5 + i * 45, 34, 4.2, "rgba(78,50,26,0.34)", "rgba(235,216,180,0.22)", INK_SOFT);
    }

    [45, 135, 225, 315].forEach(deg => {
      drawPoint(deg, 47, 7.2, "rgba(58,34,16,0.56)", "rgba(238,220,188,0.28)", INK);
    });

    // Rotate cardinal pointers according to seeded northAngle
    const aN = northAngle;
    const aL = (northAngle + 90) % 360;
    const aS = (northAngle + 180) % 360;
    const aO = (northAngle + 270) % 360;
    drawPoint(aL, 58, 9.5, "rgba(54,33,16,0.72)", "rgba(236,216,178,0.26)", INK_DARK);
    drawPoint(aS, 58, 9.5, "rgba(54,33,16,0.72)", "rgba(236,216,178,0.26)", INK_DARK);
    drawPoint(aO, 58, 9.5, "rgba(54,33,16,0.72)", "rgba(236,216,178,0.26)", INK_DARK);
    drawPoint(aN, 60, 10.5, "rgba(138,38,24,0.82)", "rgba(182,78,50,0.38)", INK_RED);

    const fleur = sv("g", { transform: `rotate(${aN}) translate(57,0)`, fill: "rgba(138,38,24,0.68)", stroke: INK_RED, "stroke-width": "1.1" }, rose);
    sv("path", { d: "M0 0 C5 -2 10 -4 14 0 C10 4 5 2 0 0 Z" }, fleur);
    sv("path", { d: "M2 -1 C4 -7 9 -9 10 -6 C8 -4 5 -3 3 -1 Z" }, fleur);
    sv("path", { d: "M2 1 C4 7 9 9 10 6 C8 4 5 3 3 1 Z" }, fleur);
    sv("line", { x1: 2, y1: -5, x2: 2, y2: 5, "stroke-width": "1.3" }, fleur);

    sv("circle", { cx: 0, cy: 0, r: 7.5, fill: "rgba(232,212,175,0.45)", stroke: INK_DARK, "stroke-width": "1.3" }, rose);
    sv("circle", { cx: 0, cy: 0, r: 3, fill: INK_RED, "fill-opacity": "0.8" }, rose);

    const lblAttrs = {
      "font-family": "Marcellus, Georgia, serif",
      "text-anchor": "middle",
      "dominant-baseline": "central"
    };
    const addDir = (txt, angDeg, dist, fill, size) => {
      const r = (angDeg * Math.PI) / 180;
      const t = sv("text", { ...lblAttrs, x: (Math.cos(r) * dist).toFixed(1), y: (Math.sin(r) * dist).toFixed(1), fill, "font-size": size, "font-weight": "700" }, rose);
      t.textContent = txt;
    };
    addDir("N", aN, 84, INK_RED, "24");
    addDir("L", aL, 81, INK_DARK, "22");
    addDir("S", aS, 81, INK_DARK, "22");
    addDir("O", aO, 80, INK_DARK, "22");
  }

  function addLandmarkLabel(g, text, x, y, size = 24) {
    const t = sv("text", {
      x,
      y,
      "text-anchor": "middle",
      "font-family": "'Cormorant Garamond', Georgia, serif",
      "font-style": "italic",
      "font-weight": "600",
      "font-size": String(size),
      "letter-spacing": "0.04em",
      fill: INK_DARK
    }, g);
    t.textContent = text;
    const hw = Math.max(18, text.length * 4.4);
    sv("path", {
      d: `M${x - hw} ${y + 5} Q${x} ${y + 8} ${x + hw} ${y + 5}`,
      fill: "none",
      stroke: INK_SOFT,
      "stroke-width": "0.85",
      opacity: "0.52"
    }, g);
  }

  function drawTorre(g, cx, cy) {
    const tg = sv("g", { transform: `translate(${cx},${cy})`, stroke: INK, "stroke-linecap": "round", "stroke-linejoin": "round" }, g);

    sv("path", { d: "M-36 22 Q-18 13 0 15 Q19 13 37 22", fill: "rgba(132,96,54,0.22)", "stroke-width": "1.2" }, tg);
    sv("path", { d: "M-29 25 Q0 20 30 25", fill: "none", stroke: INK_SOFT, "stroke-width": "0.8", opacity: "0.65" }, tg);
    for (let x = -28; x <= 28; x += 7) {
      sv("line", { x1: x, y1: 19, x2: x + (x < 0 ? -2 : 2), y2: 26, stroke: INK_SOFT, "stroke-width": "0.75", opacity: "0.52" }, tg);
    }

    sv("path", {
      d: "M-16 18 L-13 -24 L13 -24 L16 18 Z",
      fill: "rgba(148,108,62,0.3)",
      "stroke-width": "1.5"
    }, tg);

    const hatch = sv("g", { stroke: INK_SOFT, "stroke-width": "0.7", opacity: "0.58" }, tg);
    for (let y = -20; y <= 14; y += 5) {
      sv("line", { x1: 4, y1: y, x2: 14, y2: y + 1 }, hatch);
    }
    for (let x = 6; x <= 12; x += 3) {
      sv("line", { x1: x, y1: -23, x2: x + 1.5, y2: 17 }, hatch);
    }
    [-14, -4, 6].forEach(y => {
      sv("path", { d: `M${-13 - (y + 24) * 0.06} ${y} Q0 ${y + 2.2} ${13 + (y + 24) * 0.06} ${y}`, fill: "none", stroke: INK_SOFT, "stroke-width": "0.75", opacity: "0.5" }, tg);
    });

    sv("path", {
      d: "M-17 -24 L-17 -34 L-11 -34 L-11 -29 L-5 -29 L-5 -34 L5 -34 L5 -29 L11 -29 L11 -34 L17 -34 L17 -24 Z",
      fill: "rgba(148,86,52,0.34)",
      "stroke-width": "1.45"
    }, tg);
    sv("line", { x1: -15, y1: -24, x2: 15, y2: -24, "stroke-width": "1.2" }, tg);

    sv("path", { d: "M-5 18 V8 A5 5 0 0 1 5 8 V18 Z", fill: "rgba(44,24,10,0.58)", "stroke-width": "1.2" }, tg);
    sv("line", { x1: -4, y1: -14, x2: -4, y2: -7, "stroke-width": "1.7" }, tg);
    sv("line", { x1: 4, y1: -14, x2: 4, y2: -7, "stroke-width": "1.7" }, tg);

    sv("line", { x1: 0, y1: -34, x2: 0, y2: -51, "stroke-width": "1.3" }, tg);
    sv("path", {
      d: "M0 -50 Q8 -53 16 -48 Q9 -44 0 -45 Z",
      fill: "rgba(142,42,28,0.48)",
      stroke: INK_RED,
      "stroke-width": "1.1"
    }, tg);

    addLandmarkLabel(g, "Torre", cx, cy + 48, 25);
  }

  function drawPoco(g, cx, cy) {
    const pg = sv("g", { transform: `translate(${cx},${cy})`, stroke: INK, "stroke-linecap": "round", "stroke-linejoin": "round" }, g);

    sv("path", { d: "M-32 22 Q0 28 33 21", fill: "none", stroke: INK_SOFT, "stroke-width": "0.9", opacity: "0.52" }, pg);
    sv("path", { d: "M-29 20 L-32 14 M-26 21 L-27 15 M27 20 L31 14 M24 21 L26 16", fill: "none", stroke: INK_SOFT, "stroke-width": "0.9", opacity: "0.58" }, pg);

    sv("path", {
      d: "M-21 4 L-21 19 A21 8 0 0 0 21 19 L21 4 Z",
      fill: "rgba(146,118,82,0.32)",
      "stroke-width": "1.45"
    }, pg);
    sv("path", { d: "M-21 12 A21 7 0 0 0 21 12", fill: "none", stroke: INK_SOFT, "stroke-width": "0.85", opacity: "0.62" }, pg);
    [-12, -2, 8, 15].forEach(x => {
      sv("line", { x1: x, y1: 6, x2: x, y2: 19, stroke: INK_SOFT, "stroke-width": "0.75", opacity: "0.55" }, pg);
    });
    for (let y = 7; y <= 20; y += 3.5) {
      sv("line", { x1: 7, y1: y, x2: 19, y2: y - 1, stroke: INK_SOFT, "stroke-width": "0.7", opacity: "0.55" }, pg);
    }

    sv("ellipse", { cx: 0, cy: 4, rx: 21, ry: 7.2, fill: "rgba(222,202,166,0.38)", "stroke-width": "1.4" }, pg);
    sv("ellipse", { cx: 0, cy: 4.3, rx: 15.5, ry: 4.5, fill: "rgba(52,102,92,0.42)", stroke: INK_DARK, "stroke-width": "1.1" }, pg);
    sv("path", { d: "M-8 5 Q0 6.8 8 4.8", fill: "none", stroke: "#efe0c2", "stroke-width": "0.8", opacity: "0.45" }, pg);

    sv("line", { x1: -17, y1: 2, x2: -17, y2: -22, "stroke-width": "2.1" }, pg);
    sv("line", { x1: 17, y1: 2, x2: 17, y2: -22, "stroke-width": "2.1" }, pg);
    sv("line", { x1: -17, y1: -15, x2: -10, y2: -21, "stroke-width": "1.1" }, pg);
    sv("line", { x1: 17, y1: -15, x2: 10, y2: -21, "stroke-width": "1.1" }, pg);
    sv("line", { x1: -19, y1: -10, x2: 22, y2: -10, "stroke-width": "1.5" }, pg);
    sv("path", { d: "M22 -10 L26 -10 L26 -5", fill: "none", "stroke-width": "1.3" }, pg);

    sv("line", { x1: 0, y1: -10, x2: 0, y2: 1.5, stroke: INK_DARK, "stroke-width": "1.05" }, pg);
    sv("path", { d: "M-4.5 -2 L-3.5 4 L3.5 4 L4.5 -2 Z", fill: "rgba(122,74,34,0.46)", "stroke-width": "1.05" }, pg);

    sv("path", {
      d: "M-25 -20 L0 -37 L25 -20 L19 -20 L0 -31 L-19 -20 Z",
      fill: "rgba(156,74,40,0.36)",
      "stroke-width": "1.45"
    }, pg);
    sv("path", { d: "M-23 -20 L0 -36 L23 -20 Z", fill: "rgba(156,74,40,0.28)", "stroke-width": "1.3" }, pg);
    for (let i = 1; i <= 5; i++) {
      sv("line", { x1: 2 + i * 3.5, y1: -33 + i * 2.4, x2: 2 + i * 3.5, y2: -20, stroke: INK_SOFT, "stroke-width": "0.75", opacity: "0.58" }, pg);
    }

    addLandmarkLabel(g, "Poço", cx, cy + 48, 24);
  }

  function drawFarol(g, cx, cy) {
    const fg = sv("g", { transform: `translate(${cx},${cy})`, stroke: INK, "stroke-linecap": "round", "stroke-linejoin": "round" }, g);

    sv("path", { d: "M-32 23 Q-8 15 16 17 Q28 19 35 24", fill: "rgba(138,104,64,0.24)", "stroke-width": "1.2" }, fg);
    for (let x = -24; x <= 26; x += 6) {
      sv("line", { x1: x, y1: 19, x2: x + 2, y2: 26, stroke: INK_SOFT, "stroke-width": "0.75", opacity: "0.52" }, fg);
    }

    sv("path", { d: "M-17 19 L-15 4 L15 4 L17 19 Z", fill: "rgba(148,116,74,0.3)", "stroke-width": "1.45" }, fg);
    sv("path", { d: "M-12 4 L-8.5 -24 L8.5 -24 L12 4 Z", fill: "rgba(164,132,88,0.28)", "stroke-width": "1.45" }, fg);

    const h = sv("g", { stroke: INK_SOFT, "stroke-width": "0.7", opacity: "0.56" }, fg);
    for (let y = -20; y <= 16; y += 4.5) {
      sv("line", { x1: 3, y1: y, x2: y > 4 ? 14 : 9.5, y2: y + 0.8 }, h);
    }
    sv("line", { x1: 6, y1: -23, x2: 8.5, y2: 4 }, h);
    sv("line", { x1: 10, y1: 5, x2: 12, y2: 18 }, h);

    sv("path", { d: "M-3.5 19 V12 A3.5 3.5 0 0 1 3.5 12 V19 Z", fill: "rgba(44,24,10,0.56)", "stroke-width": "1.1" }, fg);
    sv("line", { x1: -2, y1: -14, x2: -2, y2: -9, "stroke-width": "1.6" }, fg);
    sv("line", { x1: -2, y1: -3, x2: -2, y2: 1, "stroke-width": "1.6" }, fg);

    sv("rect", { x: -13, y: -28, width: 26, height: 4, fill: "rgba(132,96,52,0.36)", "stroke-width": "1.25" }, fg);
    for (let x = -10; x <= 10; x += 5) {
      sv("line", { x1: x, y1: -28, x2: x, y2: -24, "stroke-width": "0.9" }, fg);
    }

    sv("rect", { x: -7.5, y: -39, width: 15, height: 11, fill: "rgba(196,120,32,0.42)", "stroke-width": "1.2" }, fg);
    sv("line", { x1: -3, y1: -39, x2: -3, y2: -28, "stroke-width": "0.85" }, fg);
    sv("line", { x1: 3, y1: -39, x2: 3, y2: -28, "stroke-width": "0.85" }, fg);
    sv("path", { d: "M0 -30 C-2.8 -33 -2.2 -36 0 -38 C2.2 -36 2.8 -33 0 -30 Z", fill: "rgba(156,50,24,0.65)", stroke: INK_RED, "stroke-width": "0.8" }, fg);

    sv("path", { d: "M-9.5 -39 Q0 -49 9.5 -39 Z", fill: "rgba(96,68,40,0.44)", "stroke-width": "1.3" }, fg);
    sv("line", { x1: 0, y1: -44, x2: 0, y2: -51, "stroke-width": "1.2" }, fg);

    const rays = sv("g", { stroke: "#8a4a18", "stroke-width": "1.1", opacity: "0.55" }, fg);
    [-170, -145, -120, -60, -35, -10].forEach(deg => {
      const a = (deg * Math.PI) / 180;
      sv("line", {
        x1: (Math.cos(a) * 13).toFixed(1),
        y1: (-33.5 + Math.sin(a) * 13).toFixed(1),
        x2: (Math.cos(a) * 23).toFixed(1),
        y2: (-33.5 + Math.sin(a) * 23).toFixed(1)
      }, rays);
    });

    addLandmarkLabel(g, "Farol", cx, cy + 48, 24);
  }

  function drawAltar(g, cx, cy) {
    const ag = sv("g", { transform: `translate(${cx},${cy})`, stroke: INK, "stroke-linecap": "round", "stroke-linejoin": "round" }, g);

    [-31, 31].forEach(tx => {
      sv("line", { x1: tx, y1: 16, x2: tx, y2: 22, "stroke-width": "1.4" }, ag);
      sv("path", {
        d: `M${tx} -16 C${tx - 6} -4 ${tx - 6.5} 11 ${tx} 17 C${tx + 6.5} 11 ${tx + 6} -4 ${tx} -16 Z`,
        fill: "rgba(92,102,62,0.32)",
        "stroke-width": "1.15"
      }, ag);
      sv("line", { x1: tx + 2, y1: -8, x2: tx + 2.5, y2: 14, stroke: INK_SOFT, "stroke-width": "0.7", opacity: "0.55" }, ag);
    });

    sv("rect", { x: -27, y: 17, width: 54, height: 5, fill: "rgba(154,128,90,0.28)", "stroke-width": "1.25" }, ag);
    sv("rect", { x: -23, y: 12, width: 46, height: 5, fill: "rgba(162,136,98,0.28)", "stroke-width": "1.25" }, ag);
    sv("rect", { x: -19, y: 7, width: 38, height: 5, fill: "rgba(170,144,106,0.28)", "stroke-width": "1.25" }, ag);

    sv("rect", { x: -15, y: -7, width: 30, height: 14, fill: "rgba(164,138,98,0.32)", "stroke-width": "1.4" }, ag);
    [-9, -3, 3, 9].forEach(x => {
      sv("line", { x1: x, y1: -4, x2: x, y2: 5, stroke: INK_SOFT, "stroke-width": "0.85", opacity: "0.58" }, ag);
    });
    for (let y = -5; y <= 5; y += 3.3) {
      sv("line", { x1: 5, y1: y, x2: 14, y2: y + 0.5, stroke: INK_SOFT, "stroke-width": "0.7", opacity: "0.52" }, ag);
    }

    sv("path", {
      d: "M-19 -7 C-21 -12 -16 -14 -13 -10 L13 -10 C16 -14 21 -12 19 -7 Z",
      fill: "rgba(148,116,74,0.36)",
      "stroke-width": "1.35"
    }, ag);

    sv("path", { d: "M-8 -10 Q0 -15 8 -10 L6 -14 L-6 -14 Z", fill: "rgba(152,58,32,0.42)", "stroke-width": "1.1" }, ag);
    const smoke = sv("g", { fill: "none", stroke: INK_SOFT, "stroke-width": "1.05", opacity: "0.52" }, ag);
    sv("path", { d: "M-3 -16 C-6 -22 1 -26 -2 -33" }, smoke);
    sv("path", { d: "M1 -16 C5 -23 -2 -28 3 -36" }, smoke);
    sv("path", { d: "M5 -16 C8 -21 4 -25 7 -30" }, smoke);

    addLandmarkLabel(g, "Altar", cx, cy + 44, 24);
  }

  function drawCais(g, cx, cy) {
    const cg = sv("g", { transform: `translate(${cx},${cy})`, stroke: INK, "stroke-linecap": "round", "stroke-linejoin": "round" }, g);

    sv("ellipse", { cx: -4, cy: 10, rx: 36, ry: 15, fill: "rgba(59,105,94,0.28)", stroke: "none" }, cg);
    const waves = sv("g", { fill: "none", stroke: INK_SOFT, "stroke-width": "0.9", opacity: "0.52" }, cg);
    sv("path", { d: "M-36 16 Q-28 13 -20 16 Q-12 19 -4 16" }, waves);
    sv("path", { d: "M-18 22 Q-8 19 2 22 Q12 25 22 22" }, waves);
    sv("path", { d: "M10 15 Q19 12 28 15" }, waves);

    sv("path", {
      d: "M-33 -7 Q-20 4 -4 -6 L-7 -12 Q-20 -7 -30 -11 Z",
      fill: "rgba(142,92,48,0.34)",
      "stroke-width": "1.35"
    }, cg);
    sv("line", { x1: -18, y1: -9, x2: -18, y2: -32, "stroke-width": "1.3" }, cg);
    sv("path", { d: "M-27 -27 L-7 -17 Q-16 -22 -18 -30 Z", fill: "rgba(232,216,184,0.36)", "stroke-width": "1.1" }, cg);

    [-18, -5, 8, 21].forEach(px => {
      sv("line", { x1: px, y1: 3, x2: px, y2: 17, "stroke-width": "2.3" }, cg);
      sv("path", { d: `M${px - 4} 17 Q${px} 19 ${px + 4} 17`, fill: "none", stroke: INK_SOFT, "stroke-width": "0.8", opacity: "0.55" }, cg);
    });

    sv("path", {
      d: "M-22 3 L26 -3 L29 6 L-19 11 Z",
      fill: "rgba(156,112,64,0.36)",
      "stroke-width": "1.45"
    }, cg);
    for (let x = -15; x <= 22; x += 6) {
      sv("line", { x1: x, y1: 2 - (x + 20) * 0.11, x2: x + 2.5, y2: 10 - (x + 20) * 0.11, stroke: INK_SOFT, "stroke-width": "0.8", opacity: "0.58" }, cg);
    }

    sv("rect", { x: -16, y: -3, width: 4, height: 6, fill: INK_SOFT, "fill-opacity": "0.5", "stroke-width": "1.0" }, cg);
    sv("path", { d: "M-12 0 Q-16 3 -20 -4", fill: "none", stroke: INK_DARK, "stroke-width": "0.95" }, cg);
    [13, 21].forEach((ax, idx) => {
      const ay = idx === 0 ? -4 : -5;
      sv("ellipse", { cx: ax, cy: ay, rx: 3.3, ry: 4.5, fill: "rgba(156,74,40,0.42)", "stroke-width": "1.1" }, cg);
      sv("line", { x1: ax - 2, y1: ay - 5, x2: ax + 2, y2: ay - 5, "stroke-width": "1.1" }, cg);
    });

    addLandmarkLabel(g, "Cais", cx, cy + 44, 24);
  }

  function drawBaroqueRiddleRibbon(g, cx, cy) {
    const rb = sv("g", { transform: `translate(${cx},${cy})` }, g);

    const tails = sv("g", { fill: "rgba(232,212,174,0.26)", stroke: INK, "stroke-width": "1.35", "stroke-linejoin": "round" }, rb);
    sv("path", { d: "M-304 -26 C-338 -28 -358 -12 -376 -16 L-358 4 L-378 24 C-352 24 -334 38 -304 34 Z" }, tails);
    sv("path", { d: "M304 -26 C338 -28 358 -12 376 -16 L358 4 L378 24 C352 24 334 38 304 34 Z" }, tails);

    const folds = sv("g", { fill: "rgba(74,46,20,0.34)", stroke: INK, "stroke-width": "1.1" }, rb);
    sv("polygon", { points: "-304,-26 -318,-18 -318,27 -304,34" }, folds);
    sv("polygon", { points: "304,-26 318,-18 318,27 304,34" }, folds);

    sv("path", {
      d: "M-312 -33 Q-155 -42 0 -38 Q155 -42 312 -33 C319 -12 319 12 312 31 Q155 39 0 35 Q-155 39 -312 31 C-319 12 -319 -12 -312 -33 Z",
      fill: "rgba(244,230,200,0.34)",
      stroke: INK,
      "stroke-width": "1.6",
      "stroke-linejoin": "round"
    }, rb);

    sv("path", {
      d: "M-305 -27 Q-155 -35 0 -31 Q155 -35 305 -27 C311 -10 311 10 305 25 Q155 32 0 28 Q-155 32 -305 25 C-311 10 -311 -10 -305 -27 Z",
      fill: "none",
      stroke: INK_SOFT,
      "stroke-width": "0.85",
      opacity: "0.68"
    }, rb);

    const flor = sv("g", { fill: "none", stroke: INK_SOFT, "stroke-width": "1.15", "stroke-linecap": "round", opacity: "0.72" }, rb);
    sv("path", { d: "M-58 -39 C-38 -48 -18 -40 0 -49 C18 -40 38 -48 58 -39" }, flor);
    sv("circle", { cx: 0, cy: -44, r: 2.6, fill: INK, stroke: "none" }, flor);
    sv("path", { d: "M-84 37 C-50 46 -22 39 0 46 C22 39 50 46 84 37" }, flor);
    sv("path", { d: "M-340 4 C-332 -4 -322 0 -324 8" }, flor);
    sv("path", { d: "M340 4 C332 -4 322 0 324 8" }, flor);

    const line1 = sv("text", {
      x: 0,
      y: -7,
      "text-anchor": "middle",
      "font-family": "'Cormorant Garamond', Georgia, serif",
      "font-style": "italic",
      "font-weight": "600",
      "font-size": "23",
      fill: INK
    }, rb);
    line1.textContent = activeRiddle.line1;

    const line2 = sv("text", {
      x: 0,
      y: 19,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "19",
      fill: INK_DARK
    }, rb);
    line2.textContent = activeRiddle.line2;
  }

  /* ==================== PUZZLE STATE & ELEMENTS ==================== */
  const svg = $("mapa-svg");
  const stageBox = $("mapa-stage-box");
  const statEl = $("mapa-stat");
  const btnFit = $("mapa-fit");
  const btnSkip = $("mapa-skip");
  const btnZoom = $("mapa-zoom");
  const btnHint = $("mapa-hint");
  const btnReset = $("mapa-reset");
  const victoryEl = $("mapa-victory");

  let layout = getDeskLayout();
  let stage = 1; // 1 = desk assembly, 2 = map reading & wax seal
  let stage1Complete = false;
  let solvedNow = false;
  let hintsShown = 0;
  let zoomed = false;
  let pieces = [];
  let wrongMarks = new Set();
  let drag = null;
  let activeAnims = new Map();
  let rafId = null;
  let transitionTimer = null;

  let bedHoverRect = null;
  let snappedLayer = null;
  let looseLayer = null;
  let deskFxLayer = null;

  // Stage 2 dynamic references (synced between map hotspots and desktop surveyor's sheet)
  let s2MarksLayer = null;
  let s2TrailLayer = null;
  let s2CompassHiLayer = null;
  let s2SealLayer = null;
  let s2MapTargets = new Map();
  let s2SheetButtons = new Map();
  let s2SheetEmblem = null;

  /* ==================== SVG DEFS & SCOPED STYLES ==================== */
  function buildCommonDefs(mode) {
    const defs = sv("defs", {}, svg);

    const style = sv("style", {}, defs);
    style.textContent = `
      .mapa-piece { cursor: grab; outline: none; }
      .mapa-piece.dragging { cursor: grabbing; }
      .mapa-piece:focus-visible .piece-focus-ring { opacity: 0.92; }
      .piece-focus-ring { fill: none; stroke: #f2c873; stroke-width: 3.5; stroke-dasharray: 8 5; opacity: 0; transition: opacity 140ms ease; pointer-events: none; }
      .piece-rim-shimmer { fill: none; stroke: #f5d07a; stroke-width: 5; opacity: 0; pointer-events: none; }
      .piece-rim-shimmer.flash { animation: mapaRimFlash 680ms ease-out forwards; }
      @keyframes mapaRimFlash {
        0% { opacity: 0.95; stroke-width: 6.5; }
        55% { opacity: 0.65; stroke-width: 4; }
        100% { opacity: 0; stroke-width: 1.5; }
      }
      .mapa-landmark-btn { cursor: pointer; outline: none; }
      .mapa-landmark-btn .caliper-ring {
        opacity: 0;
        transform: scale(1.16) rotate(-14deg);
        transform-origin: 0 0;
        transition: opacity 180ms ease, transform 240ms cubic-bezier(.22,.82,.25,1);
      }
      .mapa-landmark-btn:hover .caliper-ring,
      .mapa-landmark-btn:focus-visible .caliper-ring,
      .mapa-landmark-btn.linked-hover .caliper-ring {
        opacity: 1;
        transform: scale(1) rotate(0deg);
      }
      .mapa-landmark-btn .survey-cross { transition: opacity 180ms ease; }
      .mapa-landmark-btn:hover .survey-cross,
      .mapa-landmark-btn:focus-visible .survey-cross,
      .mapa-landmark-btn.linked-hover .survey-cross { opacity: 0.85; }
      .wax-plaque-btn { cursor: pointer; outline: none; }
      .wax-plaque-btn .plaque-bg { transition: fill 160ms ease, stroke 160ms ease, filter 160ms ease; }
      .wax-plaque-btn:hover .plaque-bg,
      .wax-plaque-btn:focus-visible .plaque-bg,
      .wax-plaque-btn.linked-hover .plaque-bg {
        fill: rgba(201,141,60,0.28);
        stroke: #9e5f18;
      }
      .wax-plaque-btn.wrong { opacity: 0.64; }
      .wax-plaque-btn.wrong .plaque-bg { fill: rgba(94,54,28,0.12); stroke: rgba(94,54,28,0.45); }
      .wax-plaque-btn.solved .plaque-bg { fill: rgba(212,155,58,0.34); stroke: #8f4d0e; stroke-width: 2.2; }
      .charcoal-x {
        stroke-dasharray: 90;
        stroke-dashoffset: 90;
        animation: mapaDrawX 260ms ease-out forwards;
      }
      .charcoal-x.second { animation-delay: 110ms; }
      @keyframes mapaDrawX { to { stroke-dashoffset: 0; } }
      .wax-seal-group {
        transform-origin: 0 0;
        animation: mapaWaxStamp 340ms cubic-bezier(.2,.95,.35,1.15) forwards;
      }
      @keyframes mapaWaxStamp {
        0% { opacity: 0; transform: scale(1.55) rotate(-10deg); }
        60% { opacity: 1; transform: scale(0.94) rotate(2deg); }
        100% { opacity: 1; transform: scale(1) rotate(0deg); }
      }
      .golden-trail {
        stroke-dasharray: 260;
        stroke-dashoffset: 260;
        animation: mapaTrailDraw 720ms cubic-bezier(.25,.7,.25,1) 140ms forwards;
      }
      @keyframes mapaTrailDraw { to { stroke-dashoffset: 0; } }
      .compass-hi-pulse {
        animation: mapaCompassPulse 1.8s ease-in-out infinite;
      }
      @keyframes mapaCompassPulse {
        0%, 100% { opacity: 0.72; }
        50% { opacity: 1; }
      }
      .bed-complete-glow {
        animation: mapaBedGlow 680ms ease-out forwards;
      }
      @keyframes mapaBedGlow {
        0% { opacity: 0; }
        35% { opacity: 0.85; }
        100% { opacity: 0; }
      }
      @media (prefers-reduced-motion: reduce) {
        .piece-rim-shimmer.flash, .charcoal-x, .wax-seal-group, .golden-trail, .compass-hi-pulse, .bed-complete-glow {
          animation: none !important;
          stroke-dashoffset: 0 !important;
          opacity: 1 !important;
        }
      }
    `;

    // Inner chart clip for rhumb lines
    const innerClip = sv("clipPath", { id: "mapa-inner-frame-clip" }, defs);
    sv("rect", { x: 28, y: 28, width: 844, height: 844 }, innerClip);

    // Stage 1 Desktop Landscape clips & wood join gradients
    if (mode === "s1-desk") {
      const cLeft = sv("clipPath", { id: "mapa-desk-left-clip" }, defs);
      sv("rect", { x: 0, y: 0, width: 720, height: 720 }, cLeft);

      const cR1 = sv("clipPath", { id: "mapa-tray-strip-1" }, defs);
      sv("rect", { x: 718, y: 0, width: 522, height: 244 }, cR1);

      const cR2 = sv("clipPath", { id: "mapa-tray-strip-2" }, defs);
      sv("rect", { x: 718, y: 243, width: 522, height: 241 }, cR2);

      const cR3 = sv("clipPath", { id: "mapa-tray-strip-3" }, defs);
      sv("rect", { x: 718, y: 483, width: 522, height: 237 }, cR3);

      const joinGrad = sv("linearGradient", { id: "mapa-desk-join-shadow", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
      sv("stop", { offset: "0%", "stop-color": "#090502", "stop-opacity": "0.68" }, joinGrad);
      sv("stop", { offset: "38%", "stop-color": "#110a04", "stop-opacity": "0.26" }, joinGrad);
      sv("stop", { offset: "100%", "stop-color": "#110a04", "stop-opacity": "0" }, joinGrad);

      const trayVig = sv("radialGradient", { id: "mapa-tray-vignette", cx: "50%", cy: "50%", r: "70%" }, defs);
      sv("stop", { offset: "56%", "stop-color": "#0d0804", "stop-opacity": "0" }, trayVig);
      sv("stop", { offset: "100%", "stop-color": "#080502", "stop-opacity": "0.42" }, trayVig);
    }

    // Stage 1 Mobile bottom 40px seamless plank extension clip
    if (mode === "s1-mobile") {
      const cExt = sv("clipPath", { id: "mapa-mobile-ext-clip" }, defs);
      sv("rect", { x: 0, y: 1196, width: 900, height: 44 }, cExt);
    }

    // Stage 2 Desktop Landscape wood planks + aged parchment folio gradients
    if (mode === "s2-desk") {
      const c1 = sv("clipPath", { id: "mapa-s2-plank-1" }, defs);
      sv("rect", { x: 0, y: 0, width: S2_DESK_W, height: 230 }, c1);
      const c2 = sv("clipPath", { id: "mapa-s2-plank-2" }, defs);
      sv("rect", { x: 0, y: 229, width: S2_DESK_W, height: 229 }, c2);
      const c3 = sv("clipPath", { id: "mapa-s2-plank-3" }, defs);
      sv("rect", { x: 0, y: 457, width: S2_DESK_W, height: 223 }, c3);

      const s2MapClip = sv("clipPath", { id: "mapa-s2-map-clip" }, defs);
      sv("rect", { x: 0, y: 0, width: MAP_SIZE, height: MAP_SIZE }, s2MapClip);

      const deskVig = sv("radialGradient", { id: "mapa-s2-desk-vig", cx: "50%", cy: "50%", r: "70%" }, defs);
      sv("stop", { offset: "58%", "stop-color": "#0a0602", "stop-opacity": "0" }, deskVig);
      sv("stop", { offset: "100%", "stop-color": "#070401", "stop-opacity": "0.46" }, deskVig);

      const sheetGrad = sv("linearGradient", { id: "mapa-sheet-grad", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
      sv("stop", { offset: "0%", "stop-color": "#f4e7cd" }, sheetGrad);
      sv("stop", { offset: "52%", "stop-color": "#e8d5b1" }, sheetGrad);
      sv("stop", { offset: "100%", "stop-color": "#d7bc90" }, sheetGrad);

      const sheetVig = sv("radialGradient", { id: "mapa-sheet-vig", cx: "45%", cy: "38%", r: "68%" }, defs);
      sv("stop", { offset: "55%", "stop-color": "#6b4316", "stop-opacity": "0" }, sheetVig);
      sv("stop", { offset: "100%", "stop-color": "#58330d", "stop-opacity": "0.24" }, sheetVig);
    }

    // Warm aged parchment vignette
    const vig = sv("radialGradient", { id: "mapa-edge-vignette", cx: "50%", cy: "50%", r: "65%" }, defs);
    sv("stop", { offset: "62%", "stop-color": "#4c2f10", "stop-opacity": "0" }, vig);
    sv("stop", { offset: "100%", "stop-color": "#3a220b", "stop-opacity": "0.22" }, vig);

    // Recessed bed shadow vignette
    const bedVig = sv("radialGradient", { id: "mapa-bed-vignette", cx: "50%", cy: "50%", r: "68%" }, defs);
    sv("stop", { offset: "72%", "stop-color": "#000000", "stop-opacity": "0" }, bedVig);
    sv("stop", { offset: "100%", "stop-color": "#090502", "stop-opacity": "0.5" }, bedVig);

    // 3D Melted Crimson Wax Seal gradients
    const waxBase = sv("radialGradient", { id: "mapa-wax-base", cx: "34%", cy: "28%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#e25c44" }, waxBase);
    sv("stop", { offset: "44%", "stop-color": "#a82417" }, waxBase);
    sv("stop", { offset: "80%", "stop-color": "#73150d" }, waxBase);
    sv("stop", { offset: "100%", "stop-color": "#480b06" }, waxBase);

    const waxInner = sv("radialGradient", { id: "mapa-wax-inner", cx: "64%", cy: "68%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#c73c28" }, waxInner);
    sv("stop", { offset: "62%", "stop-color": "#871a11" }, waxInner);
    sv("stop", { offset: "100%", "stop-color": "#540d07" }, waxInner);

    // Master 900x900 cartographic artwork
    buildMasterMap(defs);

    // ClipPaths for the 9 torn pieces
    pieces.forEach(p => {
      const cp = sv("clipPath", { id: `mapa-clip-${p.id}` }, defs);
      sv("path", { d: p.d }, cp);
    });

    return defs;
  }

  /* ==================== ANIMATION LOOP ==================== */
  function startAnimLoop() {
    if (rafId != null) return;
    const tick = now => {
      let anyRunning = false;
      for (const [id, anim] of activeAnims.entries()) {
        const p = pieces[id];
        if (!p) {
          activeAnims.delete(id);
          continue;
        }
        const t = Math.min(1, (now - anim.start) / anim.dur);
        const e = 1 - Math.pow(1 - t, 3);

        if (anim.x0 !== undefined) p.x = anim.x0 + (anim.x1 - anim.x0) * e;
        if (anim.y0 !== undefined) p.y = anim.y0 + (anim.y1 - anim.y0) * e;
        if (anim.a0 !== undefined) p.visAngle = anim.a0 + (anim.a1 - anim.a0) * e;
        if (anim.s0 !== undefined) p.visScale = anim.s0 + (anim.s1 - anim.s0) * e;
        applyPieceTransform(p);

        if (t >= 1) {
          activeAnims.delete(id);
          if (anim.onDone) anim.onDone(p);
        } else {
          anyRunning = true;
        }
      }
      if (anyRunning || activeAnims.size > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };
    rafId = requestAnimationFrame(tick);
  }

  function animatePiece(p, opts) {
    activeAnims.set(p.id, {
      start: performance.now(),
      dur: opts.dur || 180,
      x0: opts.x !== undefined ? p.x : undefined,
      x1: opts.x,
      y0: opts.y !== undefined ? p.y : undefined,
      y1: opts.y,
      a0: opts.angle !== undefined ? p.visAngle : undefined,
      a1: opts.angle,
      s0: opts.scale !== undefined ? p.visScale : undefined,
      s1: opts.scale,
      onDone: opts.onDone
    });
    startAnimLoop();
  }

  function applyPieceTransform(p) {
    if (!p.elWrap || !p.elXform) return;
    p.elWrap.setAttribute("transform", `translate(${p.x.toFixed(2)},${p.y.toFixed(2)})`);
    p.elXform.setAttribute("transform", `rotate(${p.visAngle.toFixed(2)}) scale(${p.visScale.toFixed(4)})`);
  }

  function svgPoint(clientX, clientY) {
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const res = pt.matrixTransform(ctm.inverse());
      return { x: res.x, y: res.y };
    }
    const r = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    return {
      x: ((clientX - r.left) / (r.width || 1)) * vb.width,
      y: ((clientY - r.top) / (r.height || 1)) * vb.height
    };
  }

  /* ==================== STAGE 1: CARTOGRAPHER'S DESK ASSEMBLY ==================== */
  function renderDeskBackground() {
    if (layout.isDesk) {
      sv("rect", { x: 0, y: 0, width: layout.w, height: layout.h, fill: "#281b10" }, svg);

      const leftBay = sv("g", { "clip-path": "url(#mapa-desk-left-clip)" }, svg);
      sv("image", {
        href: "./assets/puzzles-teste/mapa-mesa-madeira.jpg",
        x: -8,
        y: 0,
        width: 736.36,
        height: 981.82,
        preserveAspectRatio: "none"
      }, leftBay);

      const s1 = sv("g", { "clip-path": "url(#mapa-tray-strip-1)" }, svg);
      sv("image", { href: "./assets/puzzles-teste/mapa-mesa-madeira.jpg", x: 716, y: -768, width: 765, height: 1020 }, s1);

      const s2 = sv("g", { "clip-path": "url(#mapa-tray-strip-2)" }, svg);
      const s2Flip = sv("g", { transform: "translate(1960,0) scale(-1,1)" }, s2);
      sv("image", { href: "./assets/puzzles-teste/mapa-mesa-madeira.jpg", x: 580, y: -525, width: 765, height: 1020 }, s2Flip);

      const s3 = sv("g", { "clip-path": "url(#mapa-tray-strip-3)" }, svg);
      sv("image", { href: "./assets/puzzles-teste/mapa-mesa-madeira.jpg", x: 520, y: -285, width: 765, height: 1020 }, s3);

      sv("line", { x1: 718, y1: 243, x2: 1240, y2: 243, stroke: "rgba(12,7,3,0.58)", "stroke-width": "2" }, svg);
      sv("line", { x1: 718, y1: 245, x2: 1240, y2: 245, stroke: "rgba(182,138,82,0.14)", "stroke-width": "1" }, svg);
      sv("line", { x1: 718, y1: 483, x2: 1240, y2: 483, stroke: "rgba(12,7,3,0.58)", "stroke-width": "2" }, svg);
      sv("line", { x1: 718, y1: 485, x2: 1240, y2: 485, stroke: "rgba(182,138,82,0.14)", "stroke-width": "1" }, svg);

      sv("rect", { x: 718, y: 0, width: 26, height: 720, fill: "url(#mapa-desk-join-shadow)", "pointer-events": "none" }, svg);
      sv("line", { x1: 718, y1: 0, x2: 718, y2: 720, stroke: "#100904", "stroke-width": "2.4" }, svg);

      sv("rect", { x: 718, y: 0, width: 522, height: 720, fill: "url(#mapa-tray-vignette)", "pointer-events": "none" }, svg);
      const trim = sv("g", { fill: "none", stroke: "#c69648", "pointer-events": "none" }, svg);
      sv("rect", { x: 736, y: 24, width: 486, height: 672, "stroke-width": "1.1", opacity: "0.26" }, trim);
      sv("rect", { x: 741, y: 29, width: 476, height: 662, "stroke-width": "0.65", opacity: "0.16" }, trim);
      [
        "M736 52 V24 H764 M742 46 V30 H758",
        "M1222 52 V24 H1194 M1216 46 V30 H1200",
        "M736 668 V696 H764 M742 674 V690 H758",
        "M1222 668 V696 H1194 M1216 674 V690 H1200"
      ].forEach(d => {
        sv("path", { d, stroke: "#d9aa5a", "stroke-width": "1.7", opacity: "0.52" }, trim);
      });
    } else {
      // Mobile portrait: exact unstretched 900x1200 painted desk + seamless 40px olive-wood bottom plank extension
      sv("rect", { x: 0, y: 0, width: 900, height: 1240, fill: "#281b10" }, svg);
      sv("image", {
        href: "./assets/puzzles-teste/mapa-mesa-madeira.jpg",
        x: 0,
        y: 0,
        width: 900,
        height: 1200,
        preserveAspectRatio: "none"
      }, svg);
      const ext = sv("g", { "clip-path": "url(#mapa-mobile-ext-clip)" }, svg);
      const extFlip = sv("g", { transform: "translate(0,2400) scale(1,-1)" }, ext);
      sv("image", {
        href: "./assets/puzzles-teste/mapa-mesa-madeira.jpg",
        x: 0,
        y: 0,
        width: 900,
        height: 1200,
        preserveAspectRatio: "none"
      }, extFlip);
      sv("line", { x1: 0, y1: 1199, x2: 900, y2: 1199, stroke: "rgba(12,7,3,0.45)", "stroke-width": "1.5" }, svg);
    }
  }

  function renderStage1() {
    stage = 1;
    clearTimersAndAnims();
    setZoom(false, true);
    svg.setAttribute("viewBox", `0 0 ${layout.w} ${layout.h}`);
    svg.setAttribute("aria-label", "Mesa de cartografia com 9 fragmentos rasgados do mapa da ilha");
    svg.replaceChildren();

    btnFit.hidden = false;
    btnFit.disabled = false;
    btnSkip.hidden = false;
    btnZoom.hidden = true;
    victoryEl.hidden = true;

    buildCommonDefs(layout.isDesk ? "s1-desk" : "s1-mobile");
    renderDeskBackground();

    const { bedX, bedY, bedSize } = layout;
    const bed = sv("g", { id: "mapa-bed-guides", "pointer-events": "none" }, svg);
    sv("rect", {
      x: bedX,
      y: bedY,
      width: bedSize,
      height: bedSize,
      fill: "url(#mapa-bed-vignette)",
      stroke: "rgba(215,176,108,0.22)",
      "stroke-width": "1.2"
    }, bed);

    const wmScale = bedSize / 676;
    const wm = sv("g", {
      transform: `translate(${bedX + bedSize / 2},${bedY + bedSize / 2}) scale(${wmScale.toFixed(3)})`,
      opacity: "0.13",
      stroke: "#d8b377",
      fill: "none"
    }, bed);
    sv("circle", { cx: 0, cy: 0, r: 126, "stroke-width": "1.4" }, wm);
    sv("circle", { cx: 0, cy: 0, r: 114, "stroke-width": "0.8", "stroke-dasharray": "3 6" }, wm);
    sv("circle", { cx: 0, cy: 0, r: 42, "stroke-width": "1" }, wm);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const len = i % 2 === 0 ? 114 : 78;
      sv("line", { x1: 0, y1: 0, x2: (Math.cos(a) * len).toFixed(1), y2: (Math.sin(a) * len).toFixed(1), "stroke-width": i % 2 === 0 ? "1.3" : "0.8" }, wm);
    }
    sv("polygon", { points: "0,-92 14,-14 92,0 14,14 0,92 -14,14 -92,0 -14,-14", fill: "#d8b377", "fill-opacity": "0.24", "stroke-width": "1.1" }, wm);

    const cellDesk = bedSize / 3;
    for (let i = 1; i <= 2; i++) {
      const gx = bedX + cellDesk * i;
      const gy = bedY + cellDesk * i;
      sv("line", { x1: gx, y1: bedY + 6, x2: gx, y2: bedY + bedSize - 6, stroke: "#d9b67a", "stroke-width": "0.9", "stroke-dasharray": "4 7", opacity: "0.22" }, bed);
      sv("line", { x1: bedX + 6, y1: gy, x2: bedX + bedSize - 6, y2: gy, stroke: "#d9b67a", "stroke-width": "0.9", "stroke-dasharray": "4 7", opacity: "0.22" }, bed);
    }
    for (let r = 1; r <= 2; r++) {
      for (let c = 1; c <= 2; c++) {
        const jx = bedX + cellDesk * c;
        const jy = bedY + cellDesk * r;
        sv("path", { d: `M${jx - 8} ${jy} H${jx + 8} M${jx} ${jy - 8} V${jy + 8}`, stroke: "#e4be7a", "stroke-width": "1.1", opacity: "0.3" }, bed);
      }
    }

    bedHoverRect = sv("rect", {
      x: bedX,
      y: bedY,
      width: cellDesk,
      height: cellDesk,
      fill: "rgba(240,196,112,0.09)",
      stroke: "rgba(240,196,112,0.34)",
      "stroke-width": "1.5",
      opacity: "0",
      "pointer-events": "none"
    }, svg);

    snappedLayer = sv("g", { id: "mapa-snapped-layer" }, svg);
    looseLayer = sv("g", { id: "mapa-loose-layer" }, svg);
    deskFxLayer = sv("g", { id: "mapa-desk-fx", "pointer-events": "none" }, svg);

    pieces.forEach(p => {
      createPieceElement(p);
    });

    updateStage1Stat();
  }

  function createPieceElement(p) {
    const wrap = sv("g", {
      class: "mapa-piece",
      filter: p.snapped ? "none" : "url(#f-cast-shadow)",
      tabindex: p.snapped ? "-1" : "0",
      role: "button",
      "aria-label": `Fragmento ${p.id + 1} de 9 — arraste para encaixar ou toque para girar 90 graus`
    }, p.snapped ? snappedLayer : looseLayer);

    if (p.snapped) {
      wrap.style.cursor = "default";
      wrap.style.pointerEvents = "none";
    }

    const xform = sv("g", {}, wrap);
    const local = sv("g", { transform: `translate(${-p.mcx},${-p.mcy})` }, xform);

    const outerRim = sv("path", {
      d: p.d,
      fill: "#eadbc0",
      stroke: "#eadbc0",
      "stroke-width": p.snapped ? "0.6" : "5.6",
      "stroke-linejoin": "round",
      opacity: p.snapped ? "0.4" : "0.94"
    }, local);

    const clipped = sv("g", {
      "clip-path": `url(#mapa-clip-${p.id})`,
      style: "isolation:isolate"
    }, local);
    sv("use", { href: "#mapa-master-art" }, clipped);

    const innerRim = sv("path", {
      d: p.d,
      fill: "none",
      stroke: "#4a3118",
      "stroke-width": p.snapped ? "0.9" : "1.55",
      "stroke-linejoin": "round",
      opacity: p.snapped ? "0.26" : "0.66",
      "pointer-events": "none"
    }, local);

    sv("path", { d: p.d, class: "piece-focus-ring" }, local);

    const rim = sv("path", { d: p.d, class: "piece-rim-shimmer" }, local);

    p.elWrap = wrap;
    p.elXform = xform;
    p.elOuterRim = outerRim;
    p.elInnerRim = innerRim;
    p.elRim = rim;
    applyPieceTransform(p);

    if (!p.snapped) {
      bindPieceEvents(p);
    }
  }

  function bindPieceEvents(p) {
    const wrap = p.elWrap;
    wrap.addEventListener("pointerdown", ev => {
      if (stage !== 1 || p.snapped) return;
      if (ev.button !== 0 && ev.pointerType === "mouse") return;
      ev.preventDefault();
      activeAnims.delete(p.id);

      const pt = svgPoint(ev.clientX, ev.clientY);
      drag = {
        piece: p,
        pointerId: ev.pointerId,
        startClientX: ev.clientX,
        startClientY: ev.clientY,
        startTime: performance.now(),
        offsetX: p.x - pt.x,
        offsetY: p.y - pt.y,
        lastX: p.x,
        moved: false
      };
      try { wrap.setPointerCapture(ev.pointerId); } catch {}
    });

    wrap.addEventListener("pointermove", ev => {
      if (!drag || drag.piece !== p || drag.pointerId !== ev.pointerId) return;
      const distScreen = Math.hypot(ev.clientX - drag.startClientX, ev.clientY - drag.startClientY);
      if (!drag.moved && distScreen >= 9) {
        drag.moved = true;
        looseLayer.appendChild(wrap);
        wrap.classList.add("dragging");
        wrap.setAttribute("filter", "url(#f-cast-shadow-deep)");
        foley.paperLift();
        animatePiece(p, {
          scale: layout.dragScale,
          angle: p.rotTarget,
          dur: 120
        });
      }
      if (!drag.moved) return;

      const pt = svgPoint(ev.clientX, ev.clientY);
      const nx = Math.max(52, Math.min(layout.w - 52, pt.x + drag.offsetX));
      const ny = Math.max(52, Math.min(layout.h - 52, pt.y + drag.offsetY));
      const vx = nx - drag.lastX;
      drag.lastX = nx;

      const curAnim = activeAnims.get(p.id);
      if (curAnim) {
        curAnim.x0 = undefined;
        curAnim.y0 = undefined;
        curAnim.a0 = undefined;
      }
      p.x = nx;
      p.y = ny;
      const tilt = Math.max(-4, Math.min(4, vx * 0.28));
      p.visAngle = p.rotTarget + tilt;
      applyPieceTransform(p);
      updateBedHover(nx, ny);
    });

    const finishPointer = (ev, cancelled) => {
      if (!drag || drag.piece !== p || drag.pointerId !== ev.pointerId) return;
      try { wrap.releasePointerCapture(ev.pointerId); } catch {}
      const wasMoved = drag.moved;
      const dt = performance.now() - drag.startTime;
      drag = null;
      wrap.classList.remove("dragging");
      hideBedHover();

      if (cancelled) {
        wrap.setAttribute("filter", "url(#f-cast-shadow)");
        const inTray = layout.isInTray(p.x, p.y);
        animatePiece(p, {
          scale: inTray ? layout.trayScale : layout.bedScale,
          angle: p.rotTarget + (inTray ? p.restTilt : 0),
          dur: 150
        });
        return;
      }

      if (!wasMoved && dt < 420) {
        rotatePiece90(p);
        return;
      }

      wrap.setAttribute("filter", "url(#f-cast-shadow)");
      settleDroppedPiece(p);
    };

    wrap.addEventListener("pointerup", ev => finishPointer(ev, false));
    wrap.addEventListener("pointercancel", ev => finishPointer(ev, true));

    wrap.addEventListener("keydown", ev => {
      if (stage !== 1 || p.snapped) return;
      const step = ev.shiftKey ? 18 : 42;
      if (ev.key === "Enter" || ev.key === " " || ev.key === "r" || ev.key === "R") {
        ev.preventDefault();
        rotatePiece90(p);
        return;
      }
      let dx = 0;
      let dy = 0;
      if (ev.key === "ArrowLeft") dx = -step;
      else if (ev.key === "ArrowRight") dx = step;
      else if (ev.key === "ArrowUp") dy = -step;
      else if (ev.key === "ArrowDown") dy = step;
      else return;

      ev.preventDefault();
      looseLayer.appendChild(wrap);
      p.x = Math.max(55, Math.min(layout.w - 55, p.x + dx));
      p.y = Math.max(55, Math.min(layout.h - 55, p.y + dy));
      const inTray = layout.isInTray(p.x, p.y);
      p.visScale = inTray ? layout.trayScale : layout.bedScale;
      p.visAngle = p.rotTarget + (inTray ? p.restTilt : 0);
      applyPieceTransform(p);
      settleDroppedPiece(p);
    });
  }

  function updateBedHover(x, y) {
    if (!bedHoverRect) return;
    const { bedX, bedY, bedSize } = layout;
    if (x >= bedX && x <= bedX + bedSize && y >= bedY && y <= bedY + bedSize) {
      const cellDesk = bedSize / 3;
      const c = Math.min(2, Math.max(0, Math.floor((x - bedX) / cellDesk)));
      const r = Math.min(2, Math.max(0, Math.floor((y - bedY) / cellDesk)));
      bedHoverRect.setAttribute("x", (bedX + c * cellDesk).toFixed(2));
      bedHoverRect.setAttribute("y", (bedY + r * cellDesk).toFixed(2));
      bedHoverRect.setAttribute("opacity", "1");
    } else {
      bedHoverRect.setAttribute("opacity", "0");
    }
  }

  function hideBedHover() {
    if (bedHoverRect) bedHoverRect.setAttribute("opacity", "0");
  }

  function rotatePiece90(p) {
    if (p.snapped) return;
    looseLayer.appendChild(p.elWrap);
    p.rotTarget += 90;
    p.rot = ((p.rotTarget % 360) + 360) % 360;
    const inTray = layout.isInTray(p.x, p.y);
    const destAngle = p.rotTarget + (inTray ? p.restTilt : 0);
    foley.ratchetClick();
    animatePiece(p, {
      angle: destAngle,
      dur: 175,
      onDone: piece => {
        piece.rotTarget = piece.rot;
        piece.visAngle = piece.rot + (layout.isInTray(piece.x, piece.y) ? piece.restTilt : 0);
        applyPieceTransform(piece);
        const dHome = Math.hypot(piece.x - piece.homeX, piece.y - piece.homeY);
        if (piece.rot === 0 && dHome <= layout.snapDist) {
          snapPieceHome(piece);
        }
      }
    });
  }

  function settleDroppedPiece(p) {
    const dHome = Math.hypot(p.x - p.homeX, p.y - p.homeY);
    if (dHome <= layout.snapDist) {
      if (p.rot === 0) {
        snapPieceHome(p);
        return;
      }
      animatePiece(p, {
        scale: layout.bedScale,
        angle: p.rotTarget,
        dur: 140
      });
      setStatus("mapa-status", "info", "Boa posição! Este fragmento está girado — dê um toque rápido nele para girar 90° até encaixar.");
      return;
    }

    const inTray = layout.isInTray(p.x, p.y);
    animatePiece(p, {
      scale: inTray ? layout.trayScale : layout.bedScale,
      angle: p.rotTarget + (inTray ? p.restTilt : 0),
      dur: 150
    });
  }

  function snapPieceHome(p) {
    if (p.snapped) return;
    p.snapped = true;
    p.rot = 0;

    const targetAng = Math.round(p.visAngle / 360) * 360;
    if (pieces.every(item => item.snapped)) {
      btnFit.disabled = true;
    }

    animatePiece(p, {
      x: p.homeX,
      y: p.homeY,
      scale: layout.bedScale,
      angle: targetAng,
      dur: 155,
      onDone: piece => {
        piece.rotTarget = 0;
        piece.visAngle = 0;
        piece.visScale = layout.bedScale;
        piece.x = piece.homeX;
        piece.y = piece.homeY;
        applyPieceTransform(piece);

        piece.elWrap.setAttribute("filter", "none");
        piece.elWrap.setAttribute("tabindex", "-1");
        piece.elWrap.style.cursor = "default";
        piece.elWrap.style.pointerEvents = "none";

        if (piece.elOuterRim) {
          piece.elOuterRim.setAttribute("stroke-width", "0.6");
          piece.elOuterRim.setAttribute("opacity", "0.42");
        }
        if (piece.elInnerRim) {
          piece.elInnerRim.setAttribute("stroke-width", "0.9");
          piece.elInnerRim.setAttribute("opacity", "0.24");
        }

        snappedLayer.appendChild(piece.elWrap);
        foley.paperSnap();

        if (piece.elRim) {
          piece.elRim.classList.remove("flash");
          void piece.elRim.getBoundingClientRect();
          piece.elRim.classList.add("flash");
        }

        const count = updateStage1Stat();
        if (count === pieces.length) {
          onAllPiecesSnapped();
        } else {
          setStatus("mapa-status", "ok", `Fragmento encaixado (${count}/9). Continue montando os demais sobre o leito do mapa.`);
        }
      }
    });
  }

  function updateStage1Stat() {
    const count = pieces.filter(p => p.snapped).length;
    statEl.textContent = `Etapa 1/2 · ${count}/9 peças`;
    btnFit.disabled = count >= pieces.length;
    return count;
  }

  function onAllPiecesSnapped() {
    if (stage1Complete) return;
    stage1Complete = true;
    btnFit.disabled = true;
    foley.crystalChime();
    setStatus("mapa-status", "ok", "Mapa completo! Preparando a carta sobre a mesa para a leitura e o selo de cera...");

    if (deskFxLayer) {
      sv("rect", {
        x: layout.bedX,
        y: layout.bedY,
        width: layout.bedSize,
        height: layout.bedSize,
        fill: "none",
        stroke: "#f5d07a",
        "stroke-width": "7",
        filter: "url(#f-gold-glow)",
        class: "bed-complete-glow"
      }, deskFxLayer);
    }

    transitionTimer = setTimeout(() => {
      transitionTimer = null;
      renderStage2();
    }, 760);
  }

  /* ==================== STAGE 2: MAP READING & WAX SEAL ==================== */
  function renderStage2DesktopBackdrop() {
    sv("rect", { x: 0, y: 0, width: S2_DESK_W, height: S2_DESK_H, fill: "#281b10" }, svg);

    // 3 horizontal olive-wood plank strips spanning full 1240x680 (join at x=758 tucked behind parchment sheet)
    const addPlankRow = (clipId, yOffLeft, yOffRight) => {
      const row = sv("g", { "clip-path": `url(#${clipId})` }, svg);
      sv("image", { href: "./assets/puzzles-teste/mapa-mesa-madeira.jpg", x: 0, y: yOffLeft, width: 765, height: 1020 }, row);
      const flip = sv("g", { transform: "translate(1520,0) scale(-1,1)" }, row);
      sv("image", { href: "./assets/puzzles-teste/mapa-mesa-madeira.jpg", x: 0, y: yOffRight, width: 765, height: 1020 }, flip);
    };
    addPlankRow("mapa-s2-plank-1", -768, -772);
    addPlankRow("mapa-s2-plank-2", -540, -536);
    addPlankRow("mapa-s2-plank-3", -312, -316);

    sv("line", { x1: 0, y1: 229, x2: S2_DESK_W, y2: 229, stroke: "rgba(12,7,3,0.58)", "stroke-width": "2" }, svg);
    sv("line", { x1: 0, y1: 231, x2: S2_DESK_W, y2: 231, stroke: "rgba(182,138,82,0.14)", "stroke-width": "1" }, svg);
    sv("line", { x1: 0, y1: 457, x2: S2_DESK_W, y2: 457, stroke: "rgba(12,7,3,0.58)", "stroke-width": "2" }, svg);
    sv("line", { x1: 0, y1: 459, x2: S2_DESK_W, y2: 459, stroke: "rgba(182,138,82,0.14)", "stroke-width": "1" }, svg);

    sv("rect", { x: 0, y: 0, width: S2_DESK_W, height: S2_DESK_H, fill: "url(#mapa-s2-desk-vig)", "pointer-events": "none" }, svg);

    // Delicate bevelled antique bronze frame cradling the 652x652 assembled map on the LEFT
    const frame = sv("g", { filter: "url(#f-cast-shadow)" }, svg);
    sv("rect", {
      x: S2_MAP_X - 6,
      y: S2_MAP_Y - 6,
      width: S2_MAP_SIZE + 12,
      height: S2_MAP_SIZE + 12,
      rx: 2,
      fill: "#26180b",
      stroke: "#c49042",
      "stroke-width": "2.4"
    }, frame);
    sv("rect", {
      x: S2_MAP_X - 2,
      y: S2_MAP_Y - 2,
      width: S2_MAP_SIZE + 4,
      height: S2_MAP_SIZE + 4,
      fill: "none",
      stroke: "#e8be72",
      "stroke-width": "0.9",
      opacity: "0.7"
    }, frame);
    // Corner inlaid bronze brackets
    const fx0 = S2_MAP_X - 6;
    const fy0 = S2_MAP_Y - 6;
    const fx1 = S2_MAP_X + S2_MAP_SIZE + 6;
    const fy1 = S2_MAP_Y + S2_MAP_SIZE + 6;
    [
      `M${fx0} ${fy0 + 24} V${fy0} H${fx0 + 24}`,
      `M${fx1} ${fy0 + 24} V${fy0} H${fx1 - 24}`,
      `M${fx0} ${fy1 - 24} V${fy1} H${fx0 + 24}`,
      `M${fx1} ${fy1 - 24} V${fy1} H${fx1 - 24}`
    ].forEach(d => {
      sv("path", { d, fill: "none", stroke: "#f0c97e", "stroke-width": "2.4" }, frame);
    });
  }

  function renderStage2SurveyorSheet() {
    s2SheetButtons.clear();
    const sheetRoot = sv("g", { id: "mapa-s2-surveyor-sheet" }, svg);

    // Hand-torn deckle-edged aged parchment sheet resting on right wooden desk (x=698..1222, y=14..666)
    const decklePath = [
      "M702 18 L774 15 L856 19 L948 15 L1046 18 L1138 15 L1218 19",
      "L1221 112 L1217 224 L1221 344 L1218 468 L1221 584 L1218 662",
      "L1136 665 L1042 661 L952 665 L854 662 L772 665 L700 661",
      "L703 566 L699 452 L703 336 L699 218 L703 108 Z"
    ].join(" ");

    const sheetShadow = sv("g", { filter: "url(#f-cast-shadow)" }, sheetRoot);
    sv("path", {
      d: decklePath,
      fill: "url(#mapa-sheet-grad)",
      stroke: "#8f6939",
      "stroke-width": "1.3"
    }, sheetShadow);
    sv("path", { d: decklePath, fill: "url(#mapa-sheet-vig)", "pointer-events": "none" }, sheetShadow);

    // Two small antique brass surveyor's pins anchoring top corners
    [
      [724, 38],
      [1196, 38]
    ].forEach(([px, py]) => {
      sv("circle", { cx: px + 1.5, cy: py + 2.5, r: 7, fill: "rgba(18,10,4,0.38)" }, sheetRoot);
      sv("circle", { cx: px, cy: py, r: 6.5, fill: "#c99242", stroke: "#5c390e", "stroke-width": "1.3" }, sheetRoot);
      sv("circle", { cx: px - 2, cy: py - 2, r: 2, fill: "#fae0a8", opacity: "0.8" }, sheetRoot);
    });

    // Hand-inked sepia typography & borders soaked into parchment fiber
    const ink = sv("g", { style: "mix-blend-mode:multiply; opacity:0.92" }, sheetRoot);
    sv("rect", { x: 716, y: 30, width: 488, height: 620, fill: "none", stroke: INK_SOFT, "stroke-width": "1.35", opacity: "0.52" }, ink);
    sv("rect", { x: 722, y: 36, width: 476, height: 608, fill: "none", stroke: INK_SOFT, "stroke-width": "0.75", opacity: "0.38" }, ink);

    // Top engraved cartographic flourish & title
    const topFl = sv("g", { fill: "none", stroke: INK_SOFT, "stroke-width": "1.1", opacity: "0.65" }, ink);
    sv("path", { d: "M876 64 C908 55 934 62 960 52 C986 62 1012 55 1044 64" }, topFl);
    sv("circle", { cx: 960, cy: 58, r: 2.5, fill: INK, stroke: "none" }, topFl);

    const title = sv("text", {
      x: 960,
      y: 102,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "31",
      "letter-spacing": "0.04em",
      fill: INK_DARK
    }, ink);
    title.textContent = "Leitura do Mapa";

    sv("path", {
      d: "M780 118 Q960 124 1140 118",
      fill: "none",
      stroke: INK_SOFT,
      "stroke-width": "1.1",
      opacity: "0.55"
    }, ink);

    // Subtle recessed sepia parchment cartouche echoing the two-line riddle cleanly
    sv("path", {
      d: "M746 138 Q960 132 1174 138 L1174 252 Q960 258 746 252 Z",
      fill: "rgba(148,104,48,0.12)",
      stroke: INK_SOFT,
      "stroke-width": "0.95",
      opacity: "0.85"
    }, ink);

    const r1 = sv("text", {
      x: 960,
      y: 173,
      "text-anchor": "middle",
      "font-family": "'Cormorant Garamond', Georgia, serif",
      "font-style": "italic",
      "font-weight": "600",
      "font-size": "21",
      fill: INK_DARK
    }, ink);
    r1.textContent = activeRiddle.line1;

    const r2a = sv("text", {
      x: 960,
      y: 207,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "17.5",
      fill: INK
    }, ink);
    r2a.textContent = activeRiddle.sheet2a;

    const r2b = sv("text", {
      x: 960,
      y: 232,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "17.5",
      fill: INK
    }, ink);
    r2b.textContent = activeRiddle.sheet2b;

    // Flanking bronze-ink scroll wings beside the central 3D wax-seal kit emblem
    const wings = sv("g", { fill: "none", stroke: INK_SOFT, "stroke-width": "1.15", opacity: "0.55" }, ink);
    sv("path", { d: "M752 308 H896 M776 302 Q832 296 890 302 M776 314 Q832 320 890 314" }, wings);
    sv("path", { d: "M1024 308 H1168 M1030 302 Q1088 296 1144 302 M1030 314 Q1088 320 1144 314" }, wings);

    // Sculpted 3D Crimson Melted Wax-Seal Stamp Kit Emblem (rendered above ink layer for glossy 3D depth)
    s2SheetEmblem = sv("g", { transform: "translate(960,308)", filter: "url(#f-cast-shadow)" }, sheetRoot);
    renderSheetWaxEmblem();

    // Clear diegetic instruction above the 4 wax-target plaques
    const inst1 = sv("text", {
      x: 960,
      y: 374,
      "text-anchor": "middle",
      "font-family": "'Cormorant Garamond', Georgia, serif",
      "font-style": "italic",
      "font-weight": "600",
      "font-size": "18",
      fill: INK_SOFT
    }, ink);
    inst1.textContent = "Toque num marco do mapa ou escolha";

    const inst2 = sv("text", {
      x: 960,
      y: 397,
      "text-anchor": "middle",
      "font-family": "'Cormorant Garamond', Georgia, serif",
      "font-style": "italic",
      "font-weight": "600",
      "font-size": "18",
      fill: INK_SOFT
    }, ink);
    inst2.textContent = "abaixo para cravar o selo de cera:";

    // 4 Diegetic Wax-Target Buttons (Poço, Farol, Altar, Cais) synced 1-to-1 with map landmarks
    const positions = [
      { id: "poco", x: 738, y: 424 },
      { id: "farol", x: 970, y: 424 },
      { id: "altar", x: 738, y: 526 },
      { id: "cais", x: 970, y: 526 }
    ];
    const bw = 212;
    const bh = 84;

    positions.forEach(pos => {
      const lm = LANDMARKS.find(item => item.id === pos.id);
      if (!lm) return;

      const btn = sv("g", {
        class: "wax-plaque-btn",
        transform: `translate(${pos.x},${pos.y})`,
        tabindex: "0",
        role: "button",
        "aria-label": `Selecionar marco ${lm.name} para cravar o selo de cera`
      }, sheetRoot);

      sv("rect", {
        class: "plaque-bg",
        x: 0,
        y: 0,
        width: bw,
        height: bh,
        rx: 4,
        fill: "rgba(156,112,56,0.14)",
        stroke: "#855b2c",
        "stroke-width": "1.6"
      }, btn);
      sv("rect", {
        x: 5,
        y: 5,
        width: bw - 10,
        height: bh - 10,
        rx: 2,
        fill: "none",
        stroke: "rgba(133,91,44,0.45)",
        "stroke-width": "0.85",
        "pointer-events": "none"
      }, btn);

      // Left miniature sculpted crimson wax-seal pip
      const pip = sv("g", { transform: "translate(40,42)", "pointer-events": "none" }, btn);
      sv("path", {
        d: "M-16 -4 C-18 -11 -11 -17 -4 -16 C0 -19 7 -18 11 -14 C16 -12 19 -5 16 1 C19 6 14 14 8 15 C4 19 -4 19 -9 15 C-15 14 -19 8 -16 2 Z",
        fill: "url(#mapa-wax-base)",
        stroke: "#4c0c06",
        "stroke-width": "0.9"
      }, pip);
      sv("circle", { cx: 0, cy: 0, r: 10.5, fill: "url(#mapa-wax-inner)", stroke: "#d96448", "stroke-width": "0.8" }, pip);

      const pipGlyph = sv("g", { class: "pip-glyph" }, pip);

      // Landmark name in crisp Marcellus sepia ink
      const lbl = sv("text", {
        x: 74,
        y: 44,
        "dominant-baseline": "central",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "24",
        fill: INK_DARK,
        "pointer-events": "none"
      }, btn);
      lbl.textContent = lm.name;

      // Linked hover highlights the matching landmark caliper ring on the map!
      const setLinkedHover = on => {
        const target = s2MapTargets.get(lm.id);
        if (target) target.classList.toggle("linked-hover", on);
      };
      btn.addEventListener("pointerenter", () => setLinkedHover(true));
      btn.addEventListener("pointerleave", () => setLinkedHover(false));
      btn.addEventListener("focus", () => setLinkedHover(true));
      btn.addEventListener("blur", () => setLinkedHover(false));

      const activate = () => triggerLandmarkChoice(lm, false);
      btn.addEventListener("click", activate);
      btn.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          activate();
        }
      });

      s2SheetButtons.set(lm.id, { el: btn, pipGlyph });
      syncSheetButtonVisual(lm.id);
    });
  }

  function renderSheetWaxEmblem() {
    if (!s2SheetEmblem) return;
    s2SheetEmblem.replaceChildren();

    // Brass signet collar halo behind wax
    sv("circle", { cx: 0, cy: 0, r: 38, fill: "none", stroke: "#b88238", "stroke-width": "1.6", opacity: "0.6" }, s2SheetEmblem);
    sv("circle", { cx: 0, cy: 0, r: 34, fill: "none", stroke: "#7a4e1c", "stroke-width": "0.9", "stroke-dasharray": "3 4", opacity: "0.55" }, s2SheetEmblem);

    // Organic melted crimson wax puddle
    sv("path", {
      d: "M-29 -7 C-32 -18 -21 -29 -8 -28 C-1 -33 11 -32 19 -25 C29 -22 33 -10 29 1 C33 11 26 24 15 26 C7 33 -7 33 -16 26 C-27 25 -33 14 -29 4 Z",
      fill: "url(#mapa-wax-base)",
      stroke: "#480b06",
      "stroke-width": "1.1"
    }, s2SheetEmblem);
    sv("path", {
      d: "M-24 -9 C-22 -20 -11 -25 2 -24",
      fill: "none",
      stroke: "rgba(255,216,192,0.45)",
      "stroke-width": "2.1",
      "stroke-linecap": "round"
    }, s2SheetEmblem);
    sv("circle", { cx: 0, cy: 0, r: 19.5, fill: "url(#mapa-wax-inner)", stroke: "#d95f44", "stroke-width": "1.1" }, s2SheetEmblem);

    if (solvedNow) {
      sv("path", {
        d: "M-8 1 L-2 7 L10 -6",
        fill: "none",
        stroke: "#fae0b2",
        "stroke-width": "3.2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      }, s2SheetEmblem);
    } else {
      // Embossed 4-point cartographer's compass star inside wax
      sv("polygon", {
        points: "0,-12 3,-3 12,0 3,3 0,12 -3,3 -12,0 -3,-3",
        fill: "rgba(250,210,182,0.82)",
        stroke: "#5a0e08",
        "stroke-width": "0.7"
      }, s2SheetEmblem);
      sv("circle", { cx: 0, cy: 0, r: 2.3, fill: "#75150d" }, s2SheetEmblem);
    }
  }

  function syncSheetButtonVisual(id) {
    const entry = s2SheetButtons.get(id);
    if (!entry) return;
    const { el, pipGlyph } = entry;
    pipGlyph.replaceChildren();
    el.classList.remove("wrong", "solved");

    const winLm = LANDMARKS.find(l => l.correct);
    if (solvedNow && winLm && id === winLm.id) {
      el.classList.add("solved");
      sv("path", {
        d: "M-5 0.5 L-1.5 4.5 L6 -4",
        fill: "none",
        stroke: "#fce4bd",
        "stroke-width": "2.4",
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      }, pipGlyph);
    } else if (wrongMarks.has(id)) {
      el.classList.add("wrong");
      sv("path", {
        d: "M-5 -5 L5 5 M5 -5 L-5 5",
        fill: "none",
        stroke: "#f4cbb8",
        "stroke-width": "2.1",
        "stroke-linecap": "round"
      }, pipGlyph);
    } else {
      sv("circle", { cx: 0, cy: 0, r: 3.4, fill: "rgba(252,216,192,0.65)" }, pipGlyph);
    }
  }

  function renderStage2() {
    stage = 2;
    clearTimersAndAnims();
    drag = null;
    s2MapTargets.clear();
    s2SheetButtons.clear();
    s2SheetEmblem = null;

    const useDesktopDesk = window.innerWidth > DESK_BREAKPOINT && !zoomed;
    if (useDesktopDesk) {
      svg.setAttribute("viewBox", `0 0 ${S2_DESK_W} ${S2_DESK_H}`);
    } else {
      svg.setAttribute("viewBox", `0 0 ${MAP_SIZE} ${MAP_SIZE}`);
    }
    svg.setAttribute("aria-label", "Mapa completo da ilha — escolha o marco correto para cravar o selo de cera");
    svg.replaceChildren();

    btnFit.hidden = true;
    btnSkip.hidden = true;
    btnZoom.hidden = false;

    buildCommonDefs(useDesktopDesk ? "s2-desk" : "s2-solo");

    let mapContainer = svg;
    if (useDesktopDesk) {
      renderStage2DesktopBackdrop();
      const mapOuter = sv("g", {
        transform: `translate(${S2_MAP_X},${S2_MAP_Y}) scale(${S2_MAP_SCALE.toFixed(6)})`
      }, svg);
      mapContainer = sv("g", { "clip-path": "url(#mapa-s2-map-clip)" }, mapOuter);
    }

    // 1. Full assembled 900x900 cartographic map
    sv("use", { href: "#mapa-master-art" }, mapContainer);

    // Subtle reassembled torn-paper seam creases
    const seams = sv("g", {
      fill: "none",
      stroke: "#4a3118",
      "stroke-width": "0.95",
      opacity: "0.14",
      "pointer-events": "none"
    }, mapContainer);
    pieces.forEach(p => sv("path", { d: p.d }, seams));

    // 2. Interactive & celebration layers inside map coordinate space
    s2CompassHiLayer = sv("g", { id: "mapa-s2-compass-hi", "pointer-events": "none" }, mapContainer);
    s2TrailLayer = sv("g", { id: "mapa-s2-trail", "pointer-events": "none" }, mapContainer);
    s2MarksLayer = sv("g", { id: "mapa-s2-marks", "pointer-events": "none" }, mapContainer);
    const hotspotsLayer = sv("g", { id: "mapa-s2-hotspots" }, mapContainer);
    s2SealLayer = sv("g", { id: "mapa-s2-seal", "pointer-events": "none" }, mapContainer);

    buildLandmarkTarget(hotspotsLayer, TORRE, true);

    LANDMARKS.forEach(lm => {
      buildLandmarkTarget(hotspotsLayer, lm, false);
      if (wrongMarks.has(lm.id)) {
        drawCharcoalX(lm.x, lm.y, false);
      }
    });

    // 3. Desktop right-side hand-inked parchment surveyor's sheet + bronze wax-seal kit
    if (useDesktopDesk) {
      renderStage2SurveyorSheet();
    }

    if (solvedNow) {
      const winLm = LANDMARKS.find(l => l.correct);
      statEl.textContent = `Resolvido · ${winLm ? winLm.name : ""}`;
      renderSolvedDecorations();
    } else {
      statEl.textContent = "Etapa 2/2 · Leia o mapa";
      setStatus("mapa-status", "info", "Leia a rosa dos ventos e o verso no pergaminho. Toque no marco correto para cravar o selo de cera.");
    }
  }

  function triggerLandmarkChoice(lm, isOrigin) {
    if (solvedNow) return;
    if (isOrigin) {
      foley.ratchetClick();
      setStatus("mapa-status", "info", `A Torre é o ponto de partida! A partir dela, siga a pista da rosa dos ventos (${activeRiddle.shortRule}).`);
      return;
    }
    if (lm.correct) {
      solvePuzzle();
    } else {
      foley.stoneThud();
      if (!wrongMarks.has(lm.id)) {
        wrongMarks.add(lm.id);
        drawCharcoalX(lm.x, lm.y, true);
      }
      syncSheetButtonVisual(lm.id);
      setStatus("mapa-status", "warn", lm.feedback);
    }
  }

  function buildLandmarkTarget(parent, lm, isOrigin) {
    const g = sv("g", {
      class: "mapa-landmark-btn",
      transform: `translate(${lm.x},${lm.y})`,
      tabindex: "0",
      role: "button",
      "aria-label": isOrigin
        ? "Torre — ponto de partida central do mapa"
        : `Marco ${lm.name} — cravar selo de cera aqui`
    }, parent);

    sv("circle", { cx: 0, cy: 0, r: 58, fill: "transparent" }, g);

    if (!isOrigin) {
      s2MapTargets.set(lm.id, g);
      const sc = sv("g", {
        class: "survey-cross",
        stroke: INK,
        "stroke-width": "1.1",
        opacity: "0.42",
        style: "mix-blend-mode:multiply",
        "pointer-events": "none"
      }, g);
      sv("line", { x1: -36, y1: 0, x2: -27, y2: 0 }, sc);
      sv("line", { x1: 27, y1: 0, x2: 36, y2: 0 }, sc);
      sv("line", { x1: 0, y1: -36, x2: 0, y2: -27 }, sc);
      sv("line", { x1: 0, y1: 27, x2: 0, y2: 36 }, sc);
      sv("circle", { cx: 0, cy: 0, r: 29, fill: "none", "stroke-width": "0.75", "stroke-dasharray": "1.5 6.5", opacity: "0.6" }, sc);
    }

    const cal = sv("g", { class: "caliper-ring", "pointer-events": "none" }, g);
    sv("circle", { cx: 0, cy: 0, r: 47, fill: "rgba(218,165,78,0.08)", stroke: "#c98d3c", "stroke-width": "1.8" }, cal);
    sv("circle", { cx: 0, cy: 0, r: 42, fill: "none", stroke: "#f0c678", "stroke-width": "0.95", "stroke-dasharray": "6 6", opacity: "0.85" }, cal);
    [0, 90, 180, 270].forEach(deg => {
      const a = (deg * Math.PI) / 180;
      sv("line", {
        x1: (Math.cos(a) * 52).toFixed(1),
        y1: (Math.sin(a) * 52).toFixed(1),
        x2: (Math.cos(a) * 39).toFixed(1),
        y2: (Math.sin(a) * 39).toFixed(1),
        stroke: "#b57424",
        "stroke-width": "2.2",
        "stroke-linecap": "round"
      }, cal);
      sv("circle", {
        cx: (Math.cos(a) * 52).toFixed(1),
        cy: (Math.sin(a) * 52).toFixed(1),
        r: 2.3,
        fill: "#f0c678",
        stroke: "#6b4111",
        "stroke-width": "0.8"
      }, cal);
    });

    if (!isOrigin) {
      const setSheetHover = on => {
        const entry = s2SheetButtons.get(lm.id);
        if (entry) entry.el.classList.toggle("linked-hover", on);
      };
      g.addEventListener("pointerenter", () => setSheetHover(true));
      g.addEventListener("pointerleave", () => setSheetHover(false));
      g.addEventListener("focus", () => setSheetHover(true));
      g.addEventListener("blur", () => setSheetHover(false));
    }

    const activate = () => triggerLandmarkChoice(lm, isOrigin);
    g.addEventListener("click", activate);
    g.addEventListener("keydown", ev => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        activate();
      }
    });
  }

  function drawCharcoalX(cx, cy, animate) {
    if (!s2MarksLayer) return;
    const xg = sv("g", {
      transform: `translate(${cx},${cy})`,
      style: "mix-blend-mode:multiply; opacity:0.82",
      filter: "url(#f-ink-bleed)",
      fill: "none",
      stroke: "#4c2214",
      "stroke-width": "3.4",
      "stroke-linecap": "round"
    }, s2MarksLayer);

    sv("path", {
      d: "M-23 -20 Q-2 -1 22 21",
      class: animate ? "charcoal-x" : ""
    }, xg);
    sv("path", {
      d: "M21 -22 Q1 -2 -22 20",
      class: animate ? "charcoal-x second" : ""
    }, xg);
  }

  function renderSolvedDecorations() {
    if (!s2TrailLayer || !s2CompassHiLayer || !s2SealLayer) return;
    s2TrailLayer.replaceChildren();
    s2CompassHiLayer.replaceChildren();
    s2SealLayer.replaceChildren();

    const winLm = LANDMARKS.find(l => l.correct) || LANDMARKS[0];
    const targetRad = (winLm.angle * Math.PI) / 180;
    const hi = sv("g", {
      transform: `translate(${COMPASS.x},${COMPASS.y}) rotate(${winLm.angle + 90})`,
      filter: "url(#f-gold-glow)",
      class: "compass-hi-pulse"
    }, s2CompassHiLayer);

    sv("polygon", { points: "0,0 -8,-8 0,-58 8,-8", fill: "rgba(244,200,104,0.52)", stroke: "#f7d484", "stroke-width": "2.2" }, hi);
    sv("circle", { cx: 0, cy: -80, r: 16, fill: "rgba(244,200,104,0.22)", stroke: "#f7d484", "stroke-width": "2.2" }, hi);

    const sx = TORRE.x + Math.cos(targetRad) * 28;
    const sy = TORRE.y + Math.sin(targetRad) * 28;
    const ex = winLm.x - Math.cos(targetRad) * 34;
    const ey = winLm.y - Math.sin(targetRad) * 34;
    const trailD = `M${sx.toFixed(1)} ${sy.toFixed(1)} L${ex.toFixed(1)} ${ey.toFixed(1)}`;

    sv("path", {
      d: trailD,
      fill: "none",
      stroke: "#d89c36",
      "stroke-width": "5.5",
      "stroke-linecap": "round",
      opacity: "0.35",
      filter: "url(#f-gold-glow)",
      class: "golden-trail"
    }, s2TrailLayer);
    sv("path", {
      d: trailD,
      fill: "none",
      stroke: "#8f5414",
      "stroke-width": "2.6",
      "stroke-linecap": "round",
      "stroke-dasharray": "4 8",
      class: "golden-trail"
    }, s2TrailLayer);
    sv("circle", { cx: sx.toFixed(1), cy: sy.toFixed(1), r: 5, fill: "#e6b24c", stroke: "#5c3309", "stroke-width": "1.5" }, s2TrailLayer);

    const seal = sv("g", {
      transform: `translate(${winLm.x},${winLm.y})`,
      filter: "url(#f-cast-shadow)"
    }, s2SealLayer);
    const animWrap = sv("g", { class: "wax-seal-group" }, seal);

    sv("path", {
      d: "M-31 -8 C-34 -20 -22 -32 -9 -31 C-1 -36 12 -35 20 -27 C31 -24 36 -11 32 1 C36 12 28 26 17 29 C8 36 -7 36 -17 29 C-29 27 -36 15 -32 4 C-35 -1 -33 -5 -31 -8 Z",
      fill: "url(#mapa-wax-base)",
      stroke: "#480b06",
      "stroke-width": "1.2"
    }, animWrap);

    sv("path", {
      d: "M-26 -10 C-24 -22 -12 -28 2 -27",
      fill: "none",
      stroke: "rgba(255,214,190,0.44)",
      "stroke-width": "2.4",
      "stroke-linecap": "round"
    }, animWrap);

    sv("circle", { cx: 0, cy: 0, r: 23, fill: "none", stroke: "#5a0e08", "stroke-width": "3.2", opacity: "0.75" }, animWrap);
    sv("circle", { cx: 0, cy: 0, r: 21.5, fill: "url(#mapa-wax-inner)", stroke: "#d95f44", "stroke-width": "1.2", opacity: "0.95" }, animWrap);
    sv("circle", { cx: 0, cy: 0, r: 17.5, fill: "none", stroke: "rgba(255,216,184,0.34)", "stroke-width": "0.9", "stroke-dasharray": "2.5 3.5" }, animWrap);

    sv("path", {
      d: "M-9 1 L-2 8 L11 -7",
      fill: "none",
      stroke: "#460a05",
      "stroke-width": "4.2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      transform: "translate(0.8,1.2)",
      opacity: "0.65"
    }, animWrap);
    sv("path", {
      d: "M-9 1 L-2 8 L11 -7",
      fill: "none",
      stroke: "#f6c9a8",
      "stroke-width": "3.2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      opacity: "0.9"
    }, animWrap);

    if (s2SheetEmblem) renderSheetWaxEmblem();
    LANDMARKS.forEach(lm => syncSheetButtonVisual(lm.id));
  }

  function solvePuzzle() {
    const winLm = LANDMARKS.find(l => l.correct) || LANDMARKS[0];
    solvedNow = true;
    foley.waxStamp();
    renderSolvedDecorations();
    statEl.textContent = `Resolvido · ${winLm.name}`;
    setStatus("mapa-status", "ok", `Selo de cera cravado em ${winLm.name}! Seguindo a rosa dos ventos girada, o rumo certo a partir da Torre leva direto até ${winLm.name}.`);
    markSolved("mapa");
    renderVictory(
      "mapa-victory",
      "mapa",
      `Selo Cravado em ${winLm.name}`,
      `Você leu corretamente a rosa dos ventos girada: nesta carta, o Norte (N) aponta para ${ANGLE_NAMES[northAngle]}.\nDa Torre central, ${activeRiddle.shortRule} — exatamente até ${winLm.name}.`,
      resetAll
    );
  }

  /* ==================== CONTROLS, RESIZE & LIFECYCLE ==================== */
  function setZoom(on, silent = false) {
    const prev = zoomed;
    zoomed = Boolean(on);
    stageBox.classList.toggle("zoomed", zoomed);
    btnZoom.textContent = zoomed ? "Reduzir lupa" : "Lupa (1,75×)";
    btnZoom.setAttribute("aria-pressed", String(zoomed));
    // On desktop Stage 2, switching Lupa toggles cleanly between solo zoomed 900x900 map & 1240x680 tabletop view
    if (!silent && stage === 2 && prev !== zoomed && window.innerWidth > DESK_BREAKPOINT) {
      renderStage2();
      if (zoomed) {
        stageBox.scrollTop = 0;
        stageBox.scrollLeft = 0;
      }
    }
  }

  function clearTimersAndAnims() {
    if (rafId != null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    activeAnims.clear();
    if (transitionTimer) {
      clearTimeout(transitionTimer);
      transitionTimer = null;
    }
  }

  function scramblePieces() {
    layout = getDeskLayout();
    const tearSeed = hashSeed(activeCfg.seed, `mapa-tear:n${activeCfg.nivel}`);
    const rng = mulberry32(hashSeed(activeCfg.seed, `mapa-scr:n${activeCfg.nivel}`));
    pieces = buildPieces(tearSeed, layout);

    const order = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }

    const rots = activeCfg.nivel === 1
      ? [0, 0, 0, 90, 270, 180, 90, 0, 0]
      : activeCfg.nivel === 2
        ? [90, 180, 270, 90, 270, 180, 90, 270, 0]
        : [90, 180, 270, 90, 270, 180, 90, 270, 180];
    for (let i = rots.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [rots[i], rots[j]] = [rots[j], rots[i]];
    }

    const preSnappedCount = activeCfg.nivel === 1 ? 2 : 0;
    const preSnapIds = new Set(order.slice(0, preSnappedCount));

    pieces.forEach((p, idx) => {
      const slotIdx = order[idx];
      const slot = layout.traySlots[slotIdx];
      p.slotIdx = slotIdx;
      if (preSnapIds.has(p.id)) {
        p.x = p.homeX;
        p.y = p.homeY;
        p.rot = 0;
        p.rotTarget = 0;
        p.visAngle = 0;
        p.visScale = layout.bedScale;
        p.snapped = true;
      } else {
        p.x = slot.x;
        p.y = slot.y;
        p.rot = rots[idx];
        p.rotTarget = rots[idx];
        p.visAngle = p.rot + p.restTilt;
        p.visScale = layout.trayScale;
        p.snapped = false;
      }
    });
  }

  function relayoutForBreakpoint() {
    const prev = layout;
    const next = getDeskLayout();
    if (next.isDesk === prev.isDesk) return;
    layout = next;
    drag = null;

    pieces.forEach(p => {
      p.homeX = layout.bedX + p.mcx * layout.bedScale;
      p.homeY = layout.bedY + p.mcy * layout.bedScale;
      if (p.snapped) {
        p.x = p.homeX;
        p.y = p.homeY;
        p.visScale = layout.bedScale;
        p.visAngle = 0;
        p.rot = 0;
        p.rotTarget = 0;
      } else if (!prev.isInTray(p.x, p.y)) {
        const rx = (p.x - prev.bedX) / prev.bedSize;
        const ry = (p.y - prev.bedY) / prev.bedSize;
        p.x = Math.max(55, Math.min(layout.w - 55, layout.bedX + rx * layout.bedSize));
        p.y = Math.max(55, Math.min(layout.h - 55, layout.bedY + ry * layout.bedSize));
        p.visScale = layout.bedScale;
        p.visAngle = p.rot;
        p.rotTarget = p.rot;
      } else {
        const slot = layout.traySlots[p.slotIdx] || layout.traySlots[p.id];
        p.x = slot.x;
        p.y = slot.y;
        p.visScale = layout.trayScale;
        p.visAngle = p.rot + p.restTilt;
        p.rotTarget = p.rot;
      }
    });

    if (stage === 1) {
      renderStage1();
    } else if (stage === 2) {
      renderStage2();
    }
  }

  function resetAll() {
    clearTimersAndAnims();
    drag = null;
    stage1Complete = false;
    solvedNow = false;
    hintsShown = activeCfg.dica ? 1 : 0;
    wrongMarks.clear();
    const vBox = $("mapa-victory");
    if (vBox) { vBox.hidden = true; vBox.replaceChildren(); }
    scramblePieces();
    renderHints("mapa-hints", "mapa-hint", HINTS, hintsShown);
    renderStage1();
    setStatus("mapa-status", "info", "Arraste um fragmento da bandeja de madeira para o leito do mapa. Um toque rápido gira em 90°.");
  }

  btnFit.addEventListener("click", () => {
    if (stage !== 1) return;
    const loose = pieces.filter(p => !p.snapped);
    if (!loose.length) return;
    const pick = loose[0];
    looseLayer.appendChild(pick.elWrap);
    snapPieceHome(pick);
  });

  btnSkip.addEventListener("click", () => {
    if (stage !== 1) return;
    foley.paperSnap();
    pieces.forEach(p => {
      p.snapped = true;
      p.rot = 0;
      p.rotTarget = 0;
      p.visAngle = 0;
      p.visScale = layout.bedScale;
      p.x = p.homeX;
      p.y = p.homeY;
    });
    renderStage2();
  });

  btnZoom.addEventListener("click", () => {
    if (stage !== 2) return;
    foley.ratchetClick();
    setZoom(!zoomed);
  });

  btnHint.addEventListener("click", () => {
    if (hintsShown < HINTS.length) {
      hintsShown++;
      foley.paperLift();
      renderHints("mapa-hints", "mapa-hint", HINTS, hintsShown);
    }
  });

  btnReset.addEventListener("click", () => {
    foley.paperLift();
    resetAll();
  });

  window.addEventListener("resize", () => {
    const nowDesk = window.innerWidth > DESK_BREAKPOINT;
    if (nowDesk !== layout.isDesk) {
      relayoutForBreakpoint();
    }
  });

  registerTabHook("mapa", isActive => {
    if (!isActive && drag) {
      const p = drag.piece;
      drag = null;
      if (p && p.elWrap) {
        p.elWrap.classList.remove("dragging");
        p.elWrap.setAttribute("filter", "url(#f-cast-shadow)");
      }
      hideBedHover();
    }
  });

  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__.mapa = (seed, nivel) => {
      const sc = generateMapaScenario(seed, nivel);
      return { ok: Boolean(sc && sc.winner && sc.hints.length === 3), sig: sc ? `${sc.northAngle}:${sc.riddle.targetDir}:${sc.winner.id}` : "fail" };
    };
  }

  registerConfigHook("mapa", cfg => {
    applyScenarioFromConfig(cfg);
    resetAll();
  });

  // Boot Puzzle I (with optional ?stage=2 preview flag for QA inspection)
  applyScenarioFromConfig(getConfig("mapa"));
  const previewStage2 = new URLSearchParams(location.search).get("stage") === "2";
  if (previewStage2) {
    hintsShown = activeCfg.dica ? 1 : 0;
    scramblePieces();
    pieces.forEach(p => {
      p.snapped = true;
      p.rot = 0;
      p.rotTarget = 0;
      p.visAngle = 0;
      p.visScale = layout.bedScale;
      p.x = p.homeX;
      p.y = p.homeY;
    });
    renderHints("mapa-hints", "mapa-hint", HINTS, hintsShown);
    renderStage2();
  } else {
    resetAll();
  }
})();

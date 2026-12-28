/* ============================================================================
   PUZZLE 14: AS TAÇAS AFINADAS (tacas · Masmorras)
   Padrão Museológico Astrolábio — Salão de Banquete Gótico Emoldurado (`bg-tacas-banquete.jpg`)
   - 100% livre do antigo osciloscópio preto sobre os arcos: moldura pesada em carvalho
     (`#pat-oak`) + cantoneiras de ferro rebitadas revelando velas, cortinas e mesa de nogueira.
   - 7 taças de cristal soprado com reflexos de vela, menisco brilhante, sombra de contato
     real e cristal espesso de parede dupla no N3 (zero verde-menta neon!), diapasões de bronze
     montados em cavalete de carvalho e ânfora de bronze martelado (`#pat-bronze`).
   - Fólio do Maestro com 7 lacres musicais clicáveis em cera 3D + visor acústico artesanal
     (`100%` jogável no mudo!) + 3 botões táteis de bronze em faixa única.
   - Verificado deterministicamente em 1.500 seeds (500 × 3 níveis).
   ============================================================================ */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, mulberry32, hashSeed, foley } = CORE;
  const KEY = "tacas";

  const NOTES_5 = [
    { name: "Dó",  hz: 523.25 },
    { name: "Ré",  hz: 587.33 },
    { name: "Mi",  hz: 659.25 },
    { name: "Sol", hz: 783.99 },
    { name: "Lá",  hz: 880.00 }
  ];
  const NOTES_6 = [
    { name: "Dó",  hz: 523.25 },
    { name: "Ré",  hz: 587.33 },
    { name: "Mi",  hz: 659.25 },
    { name: "Fá",  hz: 698.46 },
    { name: "Sol", hz: 783.99 },
    { name: "Lá",  hz: 880.00 }
  ];
  const NOTES_7 = [
    { name: "Dó",  hz: 523.25 },
    { name: "Ré",  hz: 587.33 },
    { name: "Mi",  hz: 659.25 },
    { name: "Fá",  hz: 698.46 },
    { name: "Sol", hz: 783.99 },
    { name: "Lá",  hz: 880.00 },
    { name: "Si",  hz: 987.77 }
  ];

  const MAX_LVL = 10;

  function gobletFreq(g, lvl) {
    const u = Math.max(0, Math.min(MAX_LVL, lvl)) / MAX_LVL;
    return g.fEmpty / Math.sqrt(1 + g.beta * Math.pow(u, 1.85));
  }

  function generateTacas(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, "tacas-v1-" + nivel));
    const baseNotes = nivel === 1 ? NOTES_5 : (nivel === 2 ? NOTES_6 : NOTES_7);
    const n = baseNotes.length;

    const phrase = baseNotes.slice();
    for (let i = phrase.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [phrase[i], phrase[j]] = [phrase[j], phrase[i]];
    }

    const thickIdx = nivel === 3 ? Math.floor(rng() * n) : -1;
    const minHz = 523.25, maxHz = 987.77;

    const goblets = phrase.map((note, idx) => {
      const isThick = idx === thickIdx;
      const beta = isThick ? 0.48 : 0.72;
      const pNorm = (note.hz - minHz) / (maxHz - minHz);
      let targetLvl = Math.round(8.2 - pNorm * 6.4) + (isThick ? 2 : 0);
      targetLvl = Math.max(1, Math.min(MAX_LVL - 1, targetLvl));

      const uT = targetLvl / MAX_LVL;
      const fEmpty = note.hz * Math.sqrt(1 + beta * Math.pow(uT, 1.85));

      const cands = [];
      for (let l = 0; l <= MAX_LVL; l++) {
        if (Math.abs(l - targetLvl) >= 2 && Math.abs(l - targetLvl) <= 6) cands.push(l);
      }
      const startLvl = cands[Math.floor(rng() * cands.length)];

      return {
        idx,
        noteName: note.name,
        targetHz: note.hz,
        targetLvl,
        startLvl,
        fEmpty,
        beta,
        isThick
      };
    });

    return { nivel, n, thickIdx, goblets };
  }

  // Register headless seed test harness BEFORE DOM checks!
  window.__PUZZLE_TEST_HARNESS__ = window.__PUZZLE_TEST_HARNESS__ || {};
  window.__PUZZLE_TEST_HARNESS__[KEY] = (seed, nivel) => {
    const p = generateTacas(seed, nivel);
    let ok = true;
    for (const g of p.goblets) {
      for (let l = 0; l < MAX_LVL; l++) {
        if (!(gobletFreq(g, l) > gobletFreq(g, l + 1))) ok = false;
      }
      if (Math.abs(gobletFreq(g, g.targetLvl) - g.targetHz) > 0.05) ok = false;
      for (let l = 0; l <= MAX_LVL; l++) {
        if (l !== g.targetLvl && Math.abs(gobletFreq(g, l) - g.targetHz) < 2.0) ok = false;
      }
      if (g.startLvl === g.targetLvl) ok = false;
    }
    if (nivel === 3 && (p.thickIdx < 0 || p.thickIdx >= p.n)) ok = false;
    const sig = p.goblets.map(g => `${g.noteName}:${g.targetLvl}/${g.startLvl}${g.isThick ? "T" : ""}`).join(",");
    return { ok, sig };
  };

  // ==================== REAL ACOUSTIC BEAT SYNTHESIS ====================
  let beatCtx = null;
  function isSoundOn() {
    const b = $("btn-sound") || $("btn-sound-solo");
    return !b || b.getAttribute("aria-pressed") !== "false";
  }
  function getBeatCtx() {
    try {
      if (!beatCtx) beatCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (beatCtx.state === "suspended") beatCtx.resume();
      return beatCtx;
    } catch { return null; }
  }

  function playBeatPair(fGlass, fFork, dur = 0.72) {
    if (!isSoundOn()) return;
    const ctx = getBeatCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.11, now + 0.03);
    master.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    master.connect(ctx.destination);

    [fGlass, fFork].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(i === 0 ? 0.55 : 0.45, now);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    });
  }

  function playGlassTone(freq, dur = 0.42, bad = false) {
    if (!isSoundOn()) return;
    const ctx = getBeatCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = bad ? "triangle" : "sine";
    osc.frequency.setValueAtTime(freq, now);
    if (bad) osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(bad ? 0.09 : 0.12, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  // ==================== INTERACTIVE RUNTIME ====================
  const svg = $("tac-svg");
  const scopeSvg = $("tac-scope-svg");
  const sealsEl = $("tac-seals");
  const statEl = $("tac-stat");
  const briefEl = $("tac-brief");
  const lessBtn = $("tac-less");
  const moreBtn = $("tac-more");
  const ringBtn = $("tac-ring");
  const sweepBtn = $("tac-sweep");
  const hintBtn = $("tac-hint");
  const resetBtn = $("tac-reset");
  const vicEl = $("tac-victory");

  if (!svg) return;

  let cfg = CORE.getConfig(KEY);
  let P = null;
  let levels = [];
  let selected = 0;
  let won = false;
  let sweeping = false;
  let sweepIdx = -1;
  let failIdx = -1;
  let touches = 0;
  let hintCount = 0;
  let sweepTimers = [];
  let dragState = null;

  function clearSweepTimers() {
    sweepTimers.forEach(id => clearTimeout(id));
    sweepTimers = [];
    sweeping = false;
  }

  function isGobletTuned(idx) {
    return levels[idx] === P.goblets[idx].targetLvl;
  }
  function countTuned() {
    let c = 0;
    for (let i = 0; i < P.n; i++) if (isGobletTuned(i)) c++;
    return c;
  }

  function getHints() {
    const msgs = [
      "Pôr água aumenta a massa da taça e ABAIXA a nota; tirar água SOBE a nota. No visor do Fólio, compare a onda da taça (azul-azinhavre) com a do diapasão (dourada): quando sobrepõem perfeitamente e o batimento zera, a taça está afinada."
    ];
    if (P.thickIdx >= 0) {
      msgs.push(`A taça #${P.thickIdx + 1} tem cristal mais grosso (parede dupla): ela soa mais aguda naturalmente e precisa de mais água do que as vizinhas para alcançar a nota do diapasão.`);
    } else {
      msgs.push("Dica visual sem som: se a onda azul tiver MAIS cristas (mais apertada) que a dourada, a taça está aguda demais — ponha água. Se tiver MENOS cristas (mais larga), tire água.");
    }
    let targetIdx = selected;
    if (isGobletTuned(targetIdx)) {
      const nextBad = P.goblets.findIndex((_, i) => !isGobletTuned(i));
      if (nextBad >= 0) targetIdx = nextBad;
    }
    const tg = P.goblets[targetIdx];
    const diff = tg.targetLvl - levels[targetIdx];
    if (diff === 0) {
      msgs.push("Todas as taças já estão afinadas! Toque em Correr o Dedo para tocar a frase.");
    } else {
      const act = diff > 0 ? `ponha +${diff} nível(is) de água` : `retire ${Math.abs(diff)} nível(is) de água`;
      msgs.push(`Passo certo agora: selecione a taça #${targetIdx + 1} (${tg.noteName}) e ${act} (nível ideal: ${tg.targetLvl}/10).`);
    }
    return msgs;
  }

  // Heavy Weathered-Oak & Riveted-Iron Museum Shadowbox Frame (matching Astrolábio / #6–#13)
  function drawMuseumFrame(parent, W, H, FR) {
    const fg = sv("g", {}, parent);
    const rails = [
      `M 0 0 L ${W} 0 L ${W - FR} ${FR} L ${FR} ${FR} Z`,
      `M 0 ${H} L ${W} ${H} L ${W - FR} ${H - FR} L ${FR} ${H - FR} Z`,
      `M 0 0 L ${FR} ${FR} L ${FR} ${H - FR} L 0 ${H} Z`,
      `M ${W} 0 L ${W - FR} ${FR} L ${W - FR} ${H - FR} L ${W} ${H} Z`
    ];
    rails.forEach((d, idx) => {
      sv("path", { d, fill: "url(#pat-oak)", stroke: "#180f07", "stroke-width": "1.6" }, fg);
      sv("path", { d, fill: idx === 0 ? "rgba(255,214,148,0.14)" : idx === 1 ? "rgba(8,4,2,0.46)" : idx === 2 ? "rgba(255,210,145,0.08)" : "rgba(8,4,2,0.34)" }, fg);
    });
    sv("rect", { x: 1, y: 1, width: W - 2, height: H - 2, fill: "none", stroke: "#5c3d1e", "stroke-width": "2" }, fg);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2, fill: "none", stroke: "#0c0704", "stroke-width": "3.2" }, fg);
    sv("rect", { x: FR - 2.5, y: FR - 2.5, width: W - FR * 2 + 5, height: H - FR * 2 + 5, fill: "none", stroke: "rgba(218,174,104,0.36)", "stroke-width": "1.2" }, fg);

    const corners = [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]];
    corners.forEach(([cx, cy, sx, sy]) => {
      const cg = sv("g", { transform: `translate(${cx},${cy}) scale(${sx},${sy})` }, fg);
      sv("path", {
        d: "M 0 0 L 54 0 L 54 22 L 22 22 L 22 54 L 0 54 Z",
        fill: "url(#tc-iron)", stroke: "#14100c", "stroke-width": "1.5"
      }, cg);
      sv("path", {
        d: "M 2 2 L 52 2 L 52 20 L 20 20 L 20 52 L 2 52 Z",
        fill: "none", stroke: "rgba(216,184,132,0.28)", "stroke-width": "1.1"
      }, cg);
      [[11, 11], [41, 11], [11, 41]].forEach(([rx, ry]) => {
        sv("circle", { cx: rx + 1, cy: ry + 1.2, r: 3.9, fill: "rgba(0,0,0,0.65)" }, cg);
        sv("circle", { cx: rx, cy: ry, r: 3.6, fill: "url(#tc-gold)", stroke: "#281909", "stroke-width": "1.1" }, cg);
        sv("circle", { cx: rx - 1, cy: ry - 1, r: 1.1, fill: "#fff2c6", opacity: "0.75" }, cg);
      });
    });
  }

  function renderSVG() {
    svg.replaceChildren();
    const isMob = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(max-width: 540px)").matches;
    const W = 860;
    const H = isMob ? 430 : 630;
    const FR = isMob ? 18 : 24;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const defs = sv("defs", {}, svg);
    const cp = sv("clipPath", { id: "tc-inner-clip" }, defs);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2 }, cp);

    const gGold = sv("linearGradient", { id: "tc-gold", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0b5" }, gGold);
    sv("stop", { offset: "48%", "stop-color": "#d6a042" }, gGold);
    sv("stop", { offset: "100%", "stop-color": "#744c12" }, gGold);

    const gIron = sv("linearGradient", { id: "tc-iron", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#6c6359" }, gIron);
    sv("stop", { offset: "50%", "stop-color": "#3a342d" }, gIron);
    sv("stop", { offset: "100%", "stop-color": "#181512" }, gIron);

    // Smoked antique Venetian blown-crystal glass shading with warm candlelight edge reflection
    const gGlass = sv("linearGradient", { id: "tc-glass", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(255,232,190,0.34)" }, gGlass);
    sv("stop", { offset: "18%", "stop-color": "rgba(255,246,228,0.16)" }, gGlass);
    sv("stop", { offset: "52%", "stop-color": "rgba(180,210,224,0.06)" }, gGlass);
    sv("stop", { offset: "85%", "stop-color": "rgba(210,236,248,0.18)" }, gGlass);
    sv("stop", { offset: "100%", "stop-color": "rgba(246,232,198,0.34)" }, gGlass);

    // Antique heavy olive-emerald thick hand-blown crystal (ZERO neon mint!)
    const gThick = sv("linearGradient", { id: "tc-thick", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(164,208,184,0.44)" }, gThick);
    sv("stop", { offset: "24%", "stop-color": "rgba(204,232,216,0.18)" }, gThick);
    sv("stop", { offset: "52%", "stop-color": "rgba(116,158,136,0.10)" }, gThick);
    sv("stop", { offset: "82%", "stop-color": "rgba(168,214,192,0.22)" }, gThick);
    sv("stop", { offset: "100%", "stop-color": "rgba(154,202,178,0.44)" }, gThick);

    // Candlelit translucent sapphire-verdigris water inside crystal
    const gWater = sv("linearGradient", { id: "tc-water", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(96,178,194,0.74)" }, gWater);
    sv("stop", { offset: "55%", "stop-color": "rgba(42,108,130,0.82)" }, gWater);
    sv("stop", { offset: "100%", "stop-color": "rgba(18,58,76,0.90)" }, gWater);

    // Luminous harmonic emerald-gold verdigris water when tuned!
    const gWaterOk = sv("linearGradient", { id: "tc-water-ok", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(138,224,188,0.80)" }, gWaterOk);
    sv("stop", { offset: "55%", "stop-color": "rgba(56,144,114,0.84)" }, gWaterOk);
    sv("stop", { offset: "100%", "stop-color": "rgba(24,80,64,0.92)" }, gWaterOk);

    const gGlow = sv("radialGradient", { id: "tc-glow", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(255,216,130,0.34)" }, gGlow);
    sv("stop", { offset: "100%", "stop-color": "rgba(255,200,96,0)" }, gGlow);

    const gVig = sv("radialGradient", { id: "tc-vig", cx: "50%", cy: "50%", r: "68%" }, defs);
    sv("stop", { offset: "54%", "stop-color": "rgba(8,6,4,0)" }, gVig);
    sv("stop", { offset: "100%", "stop-color": "rgba(6,4,3,0.48)" }, gVig);

    // 1. 100% LIBERATED Painted Candlelit Gothic Banquet Hall (`bg-tacas-banquete.jpg`)!
    const scene = sv("g", { "clip-path": "url(#tc-inner-clip)" }, svg);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2, fill: "#100c08" }, scene);
    sv("image", {
      href: "./assets/puzzles-teste/bg-tacas-banquete.jpg",
      x: FR, y: isMob ? FR - 66 : FR,
      width: W - FR * 2, height: isMob ? H + 84 : H - FR * 2,
      preserveAspectRatio: "xMidYMid slice", opacity: "0.96"
    }, scene);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2, fill: "url(#tc-vig)" }, scene);

    // Responsive vertical landmarks
    const rackY = isMob ? 74 : 158;
    const bowlTop = isMob ? 132 : 244;
    const bowlH = isMob ? 136 : 162;
    const bowlBot = bowlTop + bowlH;
    const tableY = isMob ? 344 : 504;

    const pitcherSpace = 86;
    const leftPad = FR + 24;
    const rightPad = FR + 22 + pitcherSpace;
    const usableW = W - leftPad - rightPad;
    const colW = usableW / P.n;
    const startX = leftPad + colW / 2;

    // 2. CARVED OAK & BRASS TUNING FORK RACK mounted cleanly across the back wainscoting (ZERO floating forks!)
    const railX1 = leftPad - 10;
    const railX2 = leftPad + usableW + 10;
    const railG = sv("g", { filter: "url(#f-cast-shadow)" }, scene);
    sv("rect", { x: railX1, y: rackY, width: railX2 - railX1, height: 22, rx: 3, fill: "url(#pat-oak)", stroke: "#281708", "stroke-width": "1.6" }, railG);
    sv("line", { x1: railX1 + 4, y1: rackY + 3, x2: railX2 - 4, y2: rackY + 3, stroke: "rgba(255,222,162,0.28)", "stroke-width": "1.2" }, railG);
    // Forged bronze end finials on rack
    [railX1 + 6, railX2 - 6].forEach(fx => {
      sv("circle", { cx: fx, cy: rackY + 11, r: 7, fill: "url(#pat-bronze)", stroke: "#281708", "stroke-width": "1.4" }, railG);
      sv("circle", { cx: fx, cy: rackY + 11, r: 2.5, fill: "#ffeeb8" }, railG);
    });

    // 3. HAMMERED-BRONZE ANTIQUE WATER EWER ("Jarra") resting gracefully on the right end of the walnut table!
    const jx = W - FR - 48, jy = tableY + 2;
    const jarG = sv("g", { filter: "url(#f-cast-shadow)" }, scene);
    sv("ellipse", { cx: jx + 3, cy: jy + 5, rx: 32, ry: 8.5, fill: "rgba(0,0,0,0.62)" }, jarG);
    // Graceful hammered-bronze scroll handle
    sv("path", {
      d: `M${jx + 16},${jy - 82} C${jx + 42},${jy - 78} ${jx + 38},${jy - 34} ${jx + 20},${jy - 24}`,
      fill: "none", stroke: "#4a2e0e", "stroke-width": "7", "stroke-linecap": "round"
    }, jarG);
    sv("path", {
      d: `M${jx + 16},${jy - 82} C${jx + 42},${jy - 78} ${jx + 38},${jy - 34} ${jx + 20},${jy - 24}`,
      fill: "none", stroke: "url(#tc-gold)", "stroke-width": "4.2", "stroke-linecap": "round"
    }, jarG);
    // Ewer amphora body textured with real `#pat-bronze`!
    const ewerPath = `M${jx - 14},${jy - 102} L${jx - 28},${jy - 94} L${jx - 13},${jy - 78} C${jx - 32},${jy - 56} ${jx - 32},${jy - 16} ${jx - 18},${jy} L${jx + 18},${jy} C${jx + 32},${jy - 16} ${jx + 32},${jy - 56} ${jx + 13},${jy - 78} L${jx + 16},${jy - 98} Z`;
    sv("path", { d: ewerPath, fill: "url(#pat-bronze)", stroke: "#281706", "stroke-width": "1.8" }, jarG);
    sv("path", { d: `M${jx - 14},${jy - 62} C${jx - 22},${jy - 42} ${jx - 20},${jy - 20} ${jx - 12},${jy - 8}`, fill: "none", stroke: "rgba(255,240,192,0.44)", "stroke-width": "3.2", "stroke-linecap": "round" }, jarG);
    // Decorative belly band & shimmering water surface inside mouth
    sv("path", { d: `M${jx - 25},${jy - 42} Q${jx},${jy - 36} ${jx + 25},${jy - 42}`, fill: "none", stroke: "#f0cb7a", "stroke-width": "2.2", opacity: "0.7" }, jarG);
    sv("ellipse", { cx: jx + 1, cy: jy - 100, rx: 14, ry: 4, fill: "#388496", stroke: "#5c3b12", "stroke-width": "1.3" }, jarG);

    // 4. 7 BLOWN VENETIAN CRYSTAL GOBLETS + MOUNTED BRONZE TUNING FORKS + RIVETED BRASS PLAQUES
    P.goblets.forEach((g, idx) => {
      const cx = startX + idx * colW;
      const lvl = levels[idx];
      const ok = isGobletTuned(idx);
      const isSel = idx === selected;
      const isSweep = idx === sweepIdx;
      const isFail = idx === failIdx;

      const gg = sv("g", {
        id: `tac-glass-${idx}`,
        "data-glass": String(idx),
        style: "cursor:ns-resize;touch-action:none",
        role: "slider",
        tabindex: "0",
        "aria-label": `Taça ${idx + 1} (${g.noteName}${g.isThick ? ", cristal grosso" : ""}), água ${lvl} de 10`,
        "aria-valuemin": "0",
        "aria-valuemax": String(MAX_LVL),
        "aria-valuenow": String(lvl)
      }, scene);

      // Subtle warm golden candlelight halo behind selected / sweeping goblet
      if (isSel || isSweep || isFail) {
        sv("ellipse", {
          cx, cy: (bowlTop + tableY) * 0.5, rx: Math.min(50, colW * 0.48), ry: (tableY - bowlTop) * 0.58,
          fill: isFail ? "rgba(214,68,52,0.22)" : (isSweep ? "rgba(128,236,196,0.24)" : "url(#tc-glow)")
        }, gg);
      }

      // A. Mounted Hammered-Bronze Tuning Fork seated in a brass collar on the oak rail!
      const forkStemBot = rackY + 4;
      const forkU = rackY - 12;
      const forkTop = rackY - (isMob ? 36 : 48);
      const forkColor = isFail ? "#ff8876" : (ok ? "#a2ecd4" : (isSel ? "#ffe8a0" : "#cf9e4c"));

      // Brass socket collar on oak rail
      sv("rect", { x: cx - 7, y: rackY - 3, width: 14, height: 8, rx: 2, fill: "url(#pat-bronze)", stroke: "#281708", "stroke-width": "1.1" }, gg);
      // Tuning fork tines & stem
      sv("path", {
        d: `M${cx - 9},${forkTop} L${cx - 9},${forkU - 8} Q${cx - 9},${forkU} ${cx},${forkU} Q${cx + 9},${forkU} ${cx + 9},${forkU - 8} L${cx + 9},${forkTop}`,
        fill: "none", stroke: "#241406", "stroke-width": "5.4", "stroke-linecap": "round"
      }, gg);
      sv("path", {
        d: `M${cx - 9},${forkTop} L${cx - 9},${forkU - 8} Q${cx - 9},${forkU} ${cx},${forkU} Q${cx + 9},${forkU} ${cx + 9},${forkU - 8} L${cx + 9},${forkTop}`,
        fill: "none", stroke: forkColor, "stroke-width": "3.2", "stroke-linecap": "round"
      }, gg);
      sv("line", { x1: cx, y1: forkU, x2: cx, y2: forkStemBot, stroke: forkColor, "stroke-width": "3.4", "stroke-linecap": "round" }, gg);

      // Subtle harmonic vibration arcs around fork tines when active or tuned!
      if (isSel || isSweep || ok) {
        const arcCol = ok ? "#9ae6cc" : "#f5cf7c";
        const arcOp = isSel || isSweep ? "0.75" : "0.34";
        sv("path", { d: `M${cx - 15},${forkTop + 6} Q${cx - 21},${forkTop + 16} ${cx - 15},${forkTop + 26}`, fill: "none", stroke: arcCol, "stroke-width": "1.5", opacity: arcOp, "stroke-linecap": "round" }, gg);
        sv("path", { d: `M${cx + 15},${forkTop + 6} Q${cx + 21},${forkTop + 16} ${cx + 15},${forkTop + 26}`, fill: "none", stroke: arcCol, "stroke-width": "1.5", opacity: arcOp, "stroke-linecap": "round" }, gg);
      }

      // Engraved brass/verdigris Note Medallion embedded cleanly on the oak rail!
      sv("rect", {
        x: cx - 23, y: rackY + 1, width: 46, height: 20, rx: 4,
        fill: ok ? "url(#pat-verdigris)" : "url(#pat-bronze)",
        stroke: "#241406", "stroke-width": "1.3"
      }, gg);
      sv("rect", {
        x: cx - 21, y: rackY + 3, width: 42, height: 16, rx: 2.5,
        fill: ok ? "rgba(14,42,34,0.88)" : (isSel ? "rgba(104,64,16,0.9)" : "rgba(20,14,8,0.88)"),
        stroke: isSel ? "#fff0b6" : (ok ? "#a2ecd4" : "#d9a954"), "stroke-width": "1"
      }, gg);
      sv("text", {
        x: cx, y: rackY + 15, "text-anchor": "middle",
        fill: ok ? "#d8fff2" : "#fff1cc",
        "font-family": "Marcellus,Georgia,serif", "font-size": "12", "font-weight": "700"
      }, gg).textContent = g.noteName;

      // B. Blown Venetian Crystal Goblet Silhouette (graceful flared tulip bowl + baluster knop + crystal foot!)
      const bowlW = Math.min(72, colW * 0.72);
      const halfW = bowlW / 2;
      const clipId = `tc-bowl-clip-${idx}`;
      const cpB = sv("clipPath", { id: clipId }, defs);
      const bowlPath = `M${cx - halfW * 0.94},${bowlTop} L${cx + halfW * 0.94},${bowlTop} C${cx + halfW * 1.06},${bowlTop + bowlH * 0.56} ${cx + halfW * 0.72},${bowlBot - 8} ${cx},${bowlBot} C${cx - halfW * 0.72},${bowlBot - 8} ${cx - halfW * 1.06},${bowlTop + bowlH * 0.56} ${cx - halfW * 0.94},${bowlTop} Z`;
      sv("path", { d: bowlPath }, cpB);

      // Grounded dark contact shadow + warm caustic gleam on polished walnut tabletop
      sv("ellipse", { cx: cx + 3, cy: tableY + 6, rx: halfW * 0.88, ry: 8, fill: "rgba(0,0,0,0.66)" }, gg);
      if (lvl > 0) {
        sv("ellipse", { cx: cx - 2, cy: tableY + 4, rx: halfW * 0.52, ry: 4, fill: ok ? "rgba(128,236,196,0.22)" : "rgba(120,206,224,0.16)" }, gg);
      }

      // Sculpted crystal stem with central baluster knop & wide crystal base foot
      const stemW = g.isThick ? 10 : 6.2;
      const stemMidY = bowlBot + (tableY - bowlBot) * 0.42;
      sv("rect", {
        x: cx - stemW / 2, y: bowlBot - 2, width: stemW, height: tableY - bowlBot + 2,
        fill: g.isThick ? "rgba(170,208,186,0.46)" : "rgba(226,238,244,0.34)",
        stroke: g.isThick ? "#b6dcc6" : "rgba(236,244,248,0.68)", "stroke-width": "1.1"
      }, gg);
      // Baluster knop bead on stem
      sv("ellipse", {
        cx, cy: stemMidY, rx: stemW * 0.95, ry: 5.5,
        fill: g.isThick ? "rgba(178,216,194,0.52)" : "rgba(234,242,248,0.42)",
        stroke: g.isThick ? "#c8ead6" : "#eef6fa", "stroke-width": "1.1"
      }, gg);
      // Wide bevel-edged crystal foot resting on table
      sv("ellipse", {
        cx, cy: tableY, rx: halfW * 0.78, ry: 7.5,
        fill: g.isThick ? "rgba(154,198,174,0.46)" : "rgba(224,236,244,0.28)",
        stroke: isSel ? "#ffe8a4" : (g.isThick ? "#bde2cc" : "rgba(236,244,248,0.74)"),
        "stroke-width": g.isThick ? "2" : "1.4"
      }, gg);
      sv("ellipse", { cx, cy: tableY - 1, rx: halfW * 0.46, ry: 3.5, fill: "rgba(255,244,220,0.2)" }, gg);

      // Liquid water column smoothly clipped inside crystal tulip bowl!
      if (lvl > 0) {
        const fillFrac = 0.10 + (lvl / MAX_LVL) * 0.80;
        const wY = bowlBot - bowlH * fillFrac;
        sv("rect", {
          x: cx - halfW * 1.15, y: wY, width: bowlW * 1.15 * 2, height: bowlBot - wY + 6,
          fill: ok ? "url(#tc-water-ok)" : "url(#tc-water)",
          "clip-path": `url(#${clipId})`
        }, gg);
        // Shimmering curved water meniscus catching candlelight
        const menHalf = halfW * (0.74 + 0.24 * Math.sin(fillFrac * Math.PI * 0.72));
        sv("ellipse", {
          cx, cy: wY, rx: menHalf, ry: 5.2,
          fill: ok ? "rgba(196,252,226,0.58)" : "rgba(172,232,242,0.52)",
          stroke: "#eefcff", "stroke-width": "1.1",
          "clip-path": `url(#${clipId})`
        }, gg);
      }

      // Blown crystal outer wall + authentic thick double-wall refraction for Level 3 thick goblet!
      sv("path", {
        d: bowlPath,
        fill: g.isThick ? "url(#tc-thick)" : "url(#tc-glass)",
        stroke: isFail ? "#ff8876" : (isSel ? "#ffe89e" : (g.isThick ? "#b6dfc8" : "rgba(236,244,248,0.74)")),
        "stroke-width": g.isThick ? "3.2" : (isSel ? "2.3" : "1.5")
      }, gg);
      if (g.isThick) {
        // Thick antique hand-blown double wall inner line + weighted crystal base!
        sv("path", {
          d: `M${cx - halfW * 0.80},${bowlTop + 4} C${cx - halfW * 0.88},${bowlTop + bowlH * 0.56} ${cx - halfW * 0.56},${bowlBot - 14} ${cx},${bowlBot - 9} C${cx + halfW * 0.56},${bowlBot - 14} ${cx + halfW * 0.88},${bowlTop + bowlH * 0.56} ${cx + halfW * 0.80},${bowlTop + 4}`,
          fill: "none", stroke: "rgba(202,238,218,0.68)", "stroke-width": "1.6"
        }, gg);
        sv("path", {
          d: `M${cx - halfW * 0.44},${bowlBot - 10} Q${cx},${bowlBot + 1} ${cx + halfW * 0.44},${bowlBot - 10}`,
          fill: "none", stroke: "rgba(192,232,210,0.55)", "stroke-width": "4.5", "stroke-linecap": "round"
        }, gg);
      }

      // Warm vertical candlelight specular reflection along left bowl curve
      sv("path", {
        d: `M${cx - halfW * 0.72},${bowlTop + 14} C${cx - halfW * 0.78},${bowlTop + bowlH * 0.48} ${cx - halfW * 0.62},${bowlBot - 24} ${cx - halfW * 0.36},${bowlBot - 14}`,
        fill: "none", stroke: "rgba(255,242,214,0.54)", "stroke-width": "2.8", "stroke-linecap": "round"
      }, gg);
      // Secondary crisp white specular highlight on right rim
      sv("path", {
        d: `M${cx + halfW * 0.68},${bowlTop + 18} Q${cx + halfW * 0.74},${bowlTop + bowlH * 0.36} ${cx + halfW * 0.62},${bowlTop + bowlH * 0.54}`,
        fill: "none", stroke: "rgba(255,255,255,0.28)", "stroke-width": "1.5", "stroke-linecap": "round"
      }, gg);

      // Blown crystal top lip rim ellipse
      sv("ellipse", {
        cx, cy: bowlTop, rx: halfW * 0.94, ry: 5.5,
        fill: "rgba(255,250,238,0.08)",
        stroke: isSel ? "#fff2c2" : (g.isThick ? "#caeeda" : "#f2f8fc"),
        "stroke-width": g.isThick ? "2.2" : "1.4"
      }, gg);

      // Subtle etched graduation ticks along right flank of crystal
      for (let t = 2; t <= 8; t += 2) {
        const ty = bowlBot - bowlH * (0.10 + (t / MAX_LVL) * 0.80);
        sv("line", { x1: cx + halfW * 0.62, y1: ty, x2: cx + halfW * 0.82, y2: ty, stroke: "rgba(255,244,218,0.36)", "stroke-width": "1.1" }, gg);
      }

      // C. Riveted Antique Brass / Verdigris Level Plaque mounted cleanly along front table apron!
      const by = tableY + 18;
      const pw = 62, ph = 26;
      sv("rect", {
        x: cx - pw / 2, y: by, width: pw, height: ph, rx: 4,
        fill: ok ? "url(#pat-verdigris)" : "url(#pat-bronze)",
        stroke: "#1c1106", "stroke-width": "1.6",
        filter: "url(#f-cast-shadow)"
      }, gg);
      sv("rect", {
        x: cx - pw / 2 + 3, y: by + 3, width: pw - 6, height: ph - 6, rx: 2.5,
        fill: ok ? "rgba(14,42,34,0.88)" : (isSel ? "rgba(104,64,16,0.92)" : "rgba(18,12,7,0.88)"),
        stroke: isSel ? "#fff0b6" : (ok ? "#a2ecd4" : "#d9a954"), "stroke-width": "1"
      }, gg);
      sv("text", {
        x: cx, y: by + 17, "text-anchor": "middle",
        fill: ok ? "#d8fff2" : "#fff2ce",
        "font-family": "Marcellus,Georgia,serif", "font-size": "12.5", "font-weight": "700"
      }, gg).textContent = `${lvl}/10` + (ok ? " ✓" : "");

      // Compact riveted brass `GROSSO` plate directly below the thick crystal goblet!
      if (g.isThick) {
        sv("rect", {
          x: cx - 30, y: by + 30, width: 60, height: 17, rx: 3,
          fill: "url(#pat-verdigris)", stroke: "#181008", "stroke-width": "1.1"
        }, gg);
        sv("rect", { x: cx - 28.5, y: by + 31.5, width: 57, height: 14, rx: 2, fill: "rgba(14,36,30,0.86)" }, gg);
        sv("text", {
          x: cx, y: by + 42, "text-anchor": "middle",
          fill: "#c8f2e2", "font-family": "Marcellus,Georgia,serif", "font-size": "9.8", "font-weight": "700", "letter-spacing": "0.6"
        }, gg).textContent = "GROSSO";
      }

      // Interactive vertical pointer drag + tap to select & ring!
      gg.addEventListener("pointerdown", e => {
        if (won || sweeping) return;
        e.preventDefault();
        selected = idx;
        failIdx = -1;
        const rect = svg.getBoundingClientRect();
        dragState = {
          idx, startY: e.clientY, startLvl: levels[idx], moved: false,
          pxPerStep: Math.max(9, (bowlH / MAX_LVL) * (rect.height / H))
        };
        try { gg.setPointerCapture(e.pointerId); } catch {}
        renderAll();
      });
      gg.addEventListener("pointermove", e => {
        if (!dragState || dragState.idx !== idx) return;
        const dy = dragState.startY - e.clientY;
        const delta = Math.round(dy / dragState.pxPerStep);
        const nextLvl = Math.max(0, Math.min(MAX_LVL, dragState.startLvl + delta));
        if (nextLvl !== levels[idx]) {
          dragState.moved = true;
          setWaterLevel(idx, nextLvl, false);
        }
      });
      const endDrag = () => {
        if (!dragState || dragState.idx !== idx) return;
        const didMove = dragState.moved;
        dragState = null;
        ringSelected(didMove);
      };
      gg.addEventListener("pointerup", endDrag);
      gg.addEventListener("pointercancel", endDrag);
      // Fallback click for keyboard / synthetic clicks
      gg.addEventListener("click", () => {
        if (won || sweeping) return;
        selected = idx;
        failIdx = -1;
        ringSelected(false);
      });
      gg.addEventListener("keydown", e => {
        if (e.key === "ArrowUp") { e.preventDefault(); selected = idx; setWaterLevel(idx, levels[idx] + 1, true); }
        else if (e.key === "ArrowDown") { e.preventDefault(); selected = idx; setWaterLevel(idx, levels[idx] - 1, true); }
        else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selected = idx; ringSelected(false); renderAll(); }
      });
    });

    // 5. Outer Heavy Weathered-Oak & Riveted-Iron Shadowbox Frame
    drawMuseumFrame(svg, W, H, FR);
  }

  // Artisanal Engraved Brass/Slate Acoustic Beat Scope inside the Parchment Fólio (`100% playable muted!`)
  function renderScope() {
    if (!scopeSvg) return;
    scopeSvg.replaceChildren();
    const SW = 340, SH = 112;
    const gSel = P.goblets[selected];
    const lvlSel = levels[selected];
    const fGlass = gobletFreq(gSel, lvlSel);
    const fFork = gSel.targetHz;
    const df = fGlass - fFork;
    const beatHz = Math.abs(df);
    const tuned = lvlSel === gSel.targetLvl;

    // Dark slate background with subtle engraved acoustic reticle
    sv("rect", { x: 0, y: 0, width: SW, height: SH, fill: "#111619" }, scopeSvg);
    sv("rect", { x: 0, y: 0, width: SW, height: SH, fill: "url(#pat-verdigris)", opacity: tuned ? "0.24" : "0.10" }, scopeSvg);

    // Top status strip inside recessed bezel
    sv("text", {
      x: 10, y: 17, fill: "#f2d694",
      "font-family": "Marcellus,Georgia,serif", "font-size": "11.5", "font-weight": "700"
    }, scopeSvg).textContent = `Taça #${selected + 1} (${gSel.noteName}${gSel.isThick ? " · Grosso" : ""}) · ${lvlSel}/10`;

    const badgeTxt = tuned ? "✓ UNÍSSONO · 0 Hz" : (beatHz < 22 ? `PULSO LENTO · ${beatHz.toFixed(1)} Hz` : `BATIMENTO · ${beatHz.toFixed(0)} Hz`);
    sv("rect", {
      x: SW - 128, y: 5, width: 120, height: 17, rx: 3,
      fill: tuned ? "rgba(24,84,64,0.92)" : (beatHz < 22 ? "rgba(104,68,20,0.92)" : "rgba(92,32,24,0.92)"),
      stroke: tuned ? "#98ebd0" : (beatHz < 22 ? "#f0c670" : "#e88472"), "stroke-width": "1"
    }, scopeSvg);
    sv("text", {
      x: SW - 68, y: 16.8, "text-anchor": "middle",
      fill: tuned ? "#dcfff2" : "#ffecd0",
      "font-family": "Marcellus,Georgia,serif", "font-size": "9.5", "font-weight": "700"
    }, scopeSvg).textContent = badgeTxt;

    // Subtle brass grid lines inside scope
    const px0 = 10, pw = SW - 20, pyMid = 59, amp = 24;
    sv("line", { x1: px0, y1: pyMid, x2: px0 + pw, y2: pyMid, stroke: "rgba(218,184,116,0.22)", "stroke-width": "1" }, scopeSvg);
    for (let gx = 1; gx < 6; gx++) {
      const xx = px0 + (pw * gx) / 6;
      sv("line", { x1: xx, y1: 28, x2: xx, y2: 88, stroke: "rgba(218,184,116,0.10)", "stroke-width": "1" }, scopeSvg);
    }

    // Real physical acoustic beat waves (Gold tuning fork vs. Crystal-verdigris goblet!)
    const forkCycles = 11;
    const glassCycles = forkCycles * (fGlass / fFork);
    const SAMPLES = 130;
    let dFork = "", dGlass = "", dEnvTop = "", dEnvBot = "";

    for (let i = 0; i <= SAMPLES; i++) {
      const t = i / SAMPLES;
      const x = px0 + t * pw;
      const yF = Math.sin(2 * Math.PI * forkCycles * t);
      const yG = Math.sin(2 * Math.PI * glassCycles * t);
      const env = Math.abs(Math.cos(Math.PI * (glassCycles - forkCycles) * t));
      const cmd = i === 0 ? "M" : "L";
      dFork += `${cmd}${x.toFixed(1)},${(pyMid - yF * amp * 0.78).toFixed(1)} `;
      dGlass += `${cmd}${x.toFixed(1)},${(pyMid - yG * amp * 0.78).toFixed(1)} `;
      dEnvTop += `${cmd}${x.toFixed(1)},${(pyMid - env * amp).toFixed(1)} `;
      dEnvBot += `${cmd}${x.toFixed(1)},${(pyMid + env * amp).toFixed(1)} `;
    }

    sv("path", { d: dEnvTop, fill: "none", stroke: tuned ? "#96f0d0" : "rgba(248,196,104,0.58)", "stroke-width": "1.2", "stroke-dasharray": "3 3" }, scopeSvg);
    sv("path", { d: dEnvBot, fill: "none", stroke: tuned ? "#96f0d0" : "rgba(248,196,104,0.58)", "stroke-width": "1.2", "stroke-dasharray": "3 3" }, scopeSvg);
    sv("path", { d: dFork, fill: "none", stroke: "#f6ce74", "stroke-width": "2.1", opacity: "0.92" }, scopeSvg);
    sv("path", { d: dGlass, fill: "none", stroke: tuned ? "#98f4d4" : "#78d8e6", "stroke-width": "2.1", opacity: "0.94" }, scopeSvg);

    // Bottom muted-friendly diagnostic line
    sv("line", { x1: 10, y1: 100, x2: 22, y2: 100, stroke: "#f6ce74", "stroke-width": "2.2" }, scopeSvg);
    sv("text", { x: 26, y: 103.5, fill: "#dfd0ad", "font-family": "Alegreya Sans,sans-serif", "font-size": "10.8" }, scopeSvg).textContent = "Diapasão";
    sv("line", { x1: 76, y1: 100, x2: 88, y2: 100, stroke: tuned ? "#98f4d4" : "#78d8e6", "stroke-width": "2.2" }, scopeSvg);
    sv("text", { x: 92, y: 103.5, fill: "#c8eef2", "font-family": "Alegreya Sans,sans-serif", "font-size": "10.8" }, scopeSvg).textContent = "Taça";

    const pitchHint = tuned
      ? "✓ Ondas alinhadas!"
      : (df > 0 ? "Aguda demais → ponha água" : "Grave demais → tire água");
    sv("text", {
      x: SW - 10, y: 103.5, "text-anchor": "end",
      fill: tuned ? "#a8f7da" : "#f6d28e",
      "font-family": "Alegreya Sans,sans-serif", "font-size": "11.5", "font-weight": "700"
    }, scopeSvg).textContent = pitchHint;
  }

  function renderSeals() {
    if (!sealsEl) return;
    sealsEl.style.setProperty("--tac-cols", String(P.n));
    sealsEl.replaceChildren();
    P.goblets.forEach((g, idx) => {
      const ok = isGobletTuned(idx);
      const isSel = idx === selected;
      const b = document.createElement("button");
      b.type = "button";
      b.id = `tac-seal-${idx}`;
      b.dataset.goblet = String(idx);
      b.className = "tac-seal-btn" + (isSel ? " sel" : "") + (ok ? " ok" : "") + (g.isThick ? " thick" : "");
      b.setAttribute("aria-pressed", String(isSel));
      b.title = `Taça #${idx + 1} (${g.noteName}${g.isThick ? " · vidro grosso" : ""}) — água ${levels[idx]}/10`;
      const s1 = document.createElement("strong");
      s1.textContent = g.noteName;
      const s2 = document.createElement("small");
      s2.textContent = ok ? "✓" : `#${idx + 1}`;
      b.append(s1, s2);
      b.addEventListener("click", () => {
        if (won || sweeping) return;
        selected = idx;
        failIdx = -1;
        ringSelected(false);
      });
      sealsEl.appendChild(b);
    });
  }

  function setWaterLevel(idx, nextLvl, ringNow = true) {
    if (won || sweeping) return;
    const clamped = Math.max(0, Math.min(MAX_LVL, nextLvl));
    if (clamped === levels[idx]) return;
    levels[idx] = clamped;
    failIdx = -1;
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });
    foley.waterSplash();
    if (ringNow) ringSelected(true);
    else renderAll();
  }

  function ringSelected(fromAdjust) {
    const g = P.goblets[selected];
    const fG = gobletFreq(g, levels[selected]);
    const beat = Math.abs(fG - g.targetHz);
    playBeatPair(fG, g.targetHz, 0.72);
    if (isGobletTuned(selected)) {
      CORE.setStatus("tac-status", "ok", `Taça #${selected + 1} (${g.noteName}) entrou em uníssono perfeito! Batimento zerado.`);
    } else if (fromAdjust) {
      CORE.setStatus("tac-status", "info", `Taça #${selected + 1} (${g.noteName}): água em ${levels[selected]}/10 (batimento de ${beat.toFixed(1)} Hz).`);
    } else {
      CORE.setStatus("tac-status", "info", `Taça #${selected + 1} (${g.noteName}${g.isThick ? " · vidro grosso" : ""}) selecionada. Ajuste a água até alinhar as ondas.`);
    }
    renderAll();
  }

  function sweepPhrase() {
    if (won || sweeping) return;
    clearSweepTimers();
    sweeping = true;
    failIdx = -1;
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });
    CORE.setStatus("tac-status", "info", "Correndo o dedo pelas taças em ordem...");
    renderAll();

    const stepMs = 310;
    for (let i = 0; i < P.n; i++) {
      const tid = setTimeout(() => {
        sweepIdx = i;
        selected = i;
        const g = P.goblets[i];
        const fG = gobletFreq(g, levels[i]);
        const ok = isGobletTuned(i);

        if (!ok) {
          clearSweepTimers();
          sweepIdx = -1;
          failIdx = i;
          playGlassTone(fG, 0.5, true);
          foley.stoneThud();
          CORE.setStatus("tac-status", "bad", `A frase parou na taça #${i + 1} (${g.noteName}) — desafinada! Ajuste a água até zerar o batimento.`);
          renderAll();
          return;
        }

        playGlassTone(g.targetHz, 0.45, false);
        renderAll();

        if (i === P.n - 1) {
          const endId = setTimeout(() => {
            clearSweepTimers();
            sweepIdx = -1;
            won = true;
            foley.crystalChime();
            CORE.setStatus("tac-status", "ok", "A frase musical soou inteira em cristal puro! Todas as taças afinadas.");
            CORE.markSolved(KEY);
            CORE.renderVictory(
              "tac-victory",
              KEY,
              "As Taças Afinadas ressoam em uníssono!",
              `Todas as ${P.n} taças atingiram a nota exata dos diapasões em ${touches} ajustes.`,
              () => resetPuzzle(),
              { touches, hints: hintCount }
            );
            renderAll();
          }, 340);
          sweepTimers.push(endId);
        }
      }, i * stepMs);
      sweepTimers.push(tid);
    }
  }

  function renderAll() {
    const tunedCount = countTuned();
    if (statEl) statEl.textContent = `Afinadas: ${tunedCount}/${P.n}` + (P.thickIdx >= 0 ? ` · Grosso: #${P.thickIdx + 1}` : "");
    if (lessBtn) lessBtn.disabled = won || sweeping || levels[selected] <= 0;
    if (moreBtn) moreBtn.disabled = won || sweeping || levels[selected] >= MAX_LVL;
    if (ringBtn) ringBtn.disabled = won || sweeping;
    if (sweepBtn) sweepBtn.disabled = won || sweeping;
    renderSVG();
    renderSeals();
    renderScope();
    CORE.renderHints("tac-hints", "tac-hint", getHints(), hintCount);
  }

  function resetPuzzle() {
    clearSweepTimers();
    cfg = CORE.getConfig(KEY);
    P = generateTacas(cfg.seed, cfg.nivel);
    levels = P.goblets.map(g => g.startLvl);
    selected = 0;
    won = false;
    sweepIdx = -1;
    failIdx = -1;
    touches = 0;
    hintCount = cfg.dica ? 1 : 0;
    CORE.resetPuzzleStats(KEY);
    CORE.setPuzzleStats(KEY, { touches: 0, hints: hintCount });
    if (vicEl) vicEl.hidden = true;

    if (briefEl) {
      briefEl.textContent = P.thickIdx >= 0
        ? "Afine cada taça na nota do seu diapasão (pôr água abaixa a nota, tirar sobe). Atenção: uma taça tem cristal mais grosso e precisa de mais água! Ao final, corra o dedo em todas."
        : "Afine cada taça na nota do seu diapasão: pôr água abaixa a nota e tirar sobe. Alinhe as ondas no visor até zerar o batimento e passe o dedo em todas em ordem.";
    }
    const r2 = $("tac-rule-2");
    if (r2) {
      r2.replaceChildren();
      const s2 = document.createElement("strong");
      s2.textContent = P.thickIdx >= 0 ? "II. Vidro Grosso: " : "II. Frase Musical: ";
      r2.append(s2);
      r2.append(P.thickIdx >= 0
        ? `A taça #${P.thickIdx + 1} tem cristal espesso e pede mais água. Afinadas todas, corra o dedo!`
        : "Toque nos lacres ou nas taças para ajustar todas até o uníssono e depois corra o dedo!");
    }
    CORE.setStatus("tac-status", "info", "Arraste qualquer taça para cima/baixo ou use os botões de água para zerar o batimento.");
    renderAll();
  }

  lessBtn?.addEventListener("click", () => setWaterLevel(selected, levels[selected] - 1, true));
  moreBtn?.addEventListener("click", () => setWaterLevel(selected, levels[selected] + 1, true));
  ringBtn?.addEventListener("click", () => ringSelected(false));
  sweepBtn?.addEventListener("click", () => sweepPhrase());
  hintBtn?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.setPuzzleStats(KEY, { touches, hints: hintCount });
      CORE.renderHints("tac-hints", "tac-hint", list, hintCount);
    }
  });
  resetBtn?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(); });

  if (typeof window !== "undefined" && window.matchMedia) {
    const mq = window.matchMedia("(max-width: 540px)");
    if (mq.addEventListener) mq.addEventListener("change", () => { if (P) renderSVG(); });
  }

  resetPuzzle();
  CORE.registerConfigHook(KEY, () => resetPuzzle());
})();

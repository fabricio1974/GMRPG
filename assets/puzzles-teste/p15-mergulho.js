/* ============================================================================
   PUZZLE 15: O SINO DE MERGULHO (mergulho · Masmorras)
   Padrão Museológico Astrolábio — Cisterna Inundada Emoldurada (`bg-mergulho-poco.jpg`)
   - 100% livre dos antigos painéis HUD pretos à direita: moldura pesada em carvalho
     (`#pat-oak`) + cantoneiras de ferro batido revelando toda a cisterna aquarelada.
   - Sino de mergulho em bronze patinado (`#pat-bronze`) suspenso por corrente real
     de ferro forjado, bolso de ar iluminado a lanterna âmbar, água subindo pela Lei de
     Boyle exata, escotilha monumental de bronze/azinhavre e veios translúcidos de corrente.
   - Fólio do Escafandrista com manômetro gravado em bronze (zero colisão de ponteiro!),
     3 lacres de missão em cera 3D e console tátil `GUINCHO & BARRIS DE AR` (zero duplicação!).
   - Verificado por resolvedor exato Boyle-Mariotte em 1.500 seeds (500 × 3 níveis).
   ============================================================================ */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, h, mulberry32, hashSeed, foley } = CORE;
  const KEY = "mergulho";

  function pressureAt(depthM) {
    return 1 + depthM / 10;
  }

  function maxVolFracAt(P, depthM) {
    if (P.currentDepth > 0 && depthM === P.currentDepth) return 0.74;
    return 1.0;
  }

  function maxAirAt(P, depthM) {
    return Math.round(pressureAt(depthM) * maxVolFracAt(P, depthM) * 100);
  }

  function volFrac(airInt, depthM) {
    return Math.min(1, Math.max(0, (airInt / 100) / pressureAt(depthM)));
  }

  function stepAction(P, st, action) {
    const stepM = 5;
    const curDepth = st.dIdx * stepM;

    if (action.type === "down") {
      if (curDepth >= P.maxDepth) return { ok: false, noop: true };
      const ndIdx = st.dIdx + 1;
      const nd = ndIdx * stepM;
      const rawAir = st.air - P.breathStep;
      if (rawAir <= 0) return { ok: false, failReason: "O ar acabou na descida!" };
      const cap = maxAirAt(P, nd);
      const spilled = Math.max(0, rawAir - cap);
      const air = Math.min(rawAir, cap);
      const vf = volFrac(air, nd);
      if (vf < P.chinFrac - 1e-6) {
        return { ok: false, failReason: `A ${nd} m (${pressureAt(nd).toFixed(1)} atm), o ar encolheu para ${Math.round(vf * 100)}% e a água chegou ao queixo!` };
      }
      return { ok: true, spilled, state: { dIdx: ndIdx, door: st.door, mask: st.mask, air } };
    }

    if (action.type === "up") {
      if (curDepth <= 0) return { ok: false, noop: true };
      const ndIdx = st.dIdx - 1;
      const nd = ndIdx * stepM;
      const rawAir = st.air - P.breathStep;
      if (rawAir <= 0) return { ok: false, failReason: "O ar acabou na subida!" };
      const cap = maxAirAt(P, nd);
      const spilled = Math.max(0, rawAir - cap);
      const air = Math.min(rawAir, cap);
      const vf = volFrac(air, nd);
      if (vf < P.chinFrac - 1e-6) {
        return { ok: false, failReason: `A ${nd} m, o ar caiu para ${Math.round(vf * 100)}% e a água chegou ao queixo!` };
      }
      return { ok: true, spilled, state: { dIdx: ndIdx, door: st.door, mask: st.mask, air } };
    }

    if (action.type === "door") {
      if (curDepth !== P.maxDepth || st.door) return { ok: false, noop: true };
      const rawAir = st.air - P.doorCost;
      if (rawAir <= 0) return { ok: false, failReason: "Faltou ar para forçar a escotilha do fundo!" };
      const vf = volFrac(rawAir, curDepth);
      if (vf < P.chinFrac - 1e-6) {
        return { ok: false, failReason: `Ao abrir a escotilha a ${curDepth} m, o ar caiu para ${Math.round(vf * 100)}% e a água chegou ao queixo!` };
      }
      return { ok: true, spilled: 0, state: { dIdx: st.dIdx, door: 1, mask: st.mask, air: rawAir } };
    }

    if (action.type === "barrel") {
      const k = action.idx;
      if ((st.mask >> k) & 1) return { ok: false, noop: true };
      const bAir = P.barrels[k];
      const cap = maxAirAt(P, curDepth);
      const rawAir = st.air + bAir;
      const spilled = Math.max(0, rawAir - cap);
      const air = Math.min(rawAir, cap);
      return { ok: true, spilled, state: { dIdx: st.dIdx, door: st.door, mask: st.mask | (1 << k), air } };
    }

    return { ok: false, noop: true };
  }

  function solveMergulho(P, startState = null) {
    const s0 = startState || { dIdx: 0, door: 0, mask: 0, air: 100 };
    const nDepths = P.maxDepth / 5 + 1;
    const nMasks = 1 << P.barrels.length;

    const keyOf = st => ((st.dIdx * 2 + st.door) * nMasks + st.mask);
    const bestAir = new Int16Array(nDepths * 2 * nMasks).fill(-1);
    const parent = new Map();

    const k0 = keyOf(s0);
    bestAir[k0] = s0.air;
    const queue = [{ st: s0, steps: 0 }];
    let head = 0;

    while (head < queue.length) {
      const { st, steps } = queue[head++];
      const ck = keyOf(st);
      if (st.air < bestAir[ck]) continue;

      if (st.dIdx === 0 && st.door === 1 && st.air > 0) {
        const acts = [];
        let k = ck;
        while (parent.has(k)) {
          const p = parent.get(k);
          acts.push(p.act);
          k = p.pk;
        }
        acts.reverse();
        return { ok: true, actions: acts, endAir: st.air };
      }

      if (steps >= 22) continue;

      const actions = [];
      if (st.dIdx * 5 === P.maxDepth && !st.door) actions.push({ type: "door" });
      if (!st.door && st.dIdx * 5 < P.maxDepth) actions.push({ type: "down" });
      if (st.door && st.dIdx > 0) actions.push({ type: "up" });
      for (let b = 0; b < P.barrels.length; b++) {
        if (!((st.mask >> b) & 1)) actions.push({ type: "barrel", idx: b });
      }
      if (st.door && st.dIdx * 5 < P.maxDepth) actions.push({ type: "down" });
      if (!st.door && st.dIdx > 0) actions.push({ type: "up" });

      for (const act of actions) {
        const res = stepAction(P, st, act);
        if (!res.ok) continue;
        const nk = keyOf(res.state);
        if (res.state.air > bestAir[nk]) {
          bestAir[nk] = res.state.air;
          parent.set(nk, { pk: ck, act });
          queue.push({ st: res.state, steps: steps + 1 });
        }
      }
    }
    return { ok: false, actions: null, endAir: 0 };
  }

  function generateMergulho(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, "mergulho-v1-" + nivel));
    const maxDepth = nivel === 1 ? 10 : (nivel === 2 ? 20 : 30);
    const numBarrels = nivel === 1 ? 2 : 3;
    const chinFrac = 0.36;

    for (let attempt = 0; attempt < 240; attempt++) {
      const breathStep = nivel === 1
        ? 14 + Math.floor(rng() * 7)
        : (nivel === 2 ? 12 + Math.floor(rng() * 6) : 11 + Math.floor(rng() * 6));

      const doorCost = nivel === 1
        ? 30 + Math.floor(rng() * 18)
        : (nivel === 2 ? 42 + Math.floor(rng() * 24) : 55 + Math.floor(rng() * 30));

      const barrels = [];
      for (let i = 0; i < numBarrels; i++) {
        const base = nivel === 1 ? 55 : (nivel === 2 ? 75 : 105);
        const span = nivel === 1 ? 45 : (nivel === 2 ? 60 : 85);
        const val = Math.round((base + rng() * span) / 5) * 5;
        barrels.push(val);
      }

      const currentDepth = nivel === 3 ? [10, 15, 20, 25][Math.floor(rng() * 4)] : 0;
      const currentDir = rng() < 0.5 ? 1 : -1;

      const cand = { nivel, maxDepth, chinFrac, breathStep, doorCost, barrels, currentDepth, currentDir };

      const noBarrels = solveMergulho({ ...cand, barrels: [] });
      if (noBarrels.ok) continue;

      const sol = solveMergulho(cand);
      if (!sol.ok) continue;

      cand.solution = sol.actions;
      return cand;
    }

    const fallback = {
      nivel,
      maxDepth,
      chinFrac,
      breathStep: nivel === 1 ? 15 : 12,
      doorCost: nivel === 1 ? 35 : (nivel === 2 ? 50 : 65),
      barrels: nivel === 1 ? [80, 90] : (nivel === 2 ? [100, 110, 120] : [140, 150, 160]),
      currentDepth: nivel === 3 ? 20 : 0,
      currentDir: 1
    };
    fallback.solution = solveMergulho(fallback).actions || [];
    return fallback;
  }

  // Register headless seed test harness BEFORE DOM checks!
  window.__PUZZLE_TEST_HARNESS__ = window.__PUZZLE_TEST_HARNESS__ || {};
  window.__PUZZLE_TEST_HARNESS__[KEY] = (seed, nivel) => {
    const p = generateMergulho(seed, nivel);
    const sol = solveMergulho(p);
    const boyleOk =
      Math.abs(volFrac(100, 10) - 0.5) < 1e-6 &&
      Math.abs(volFrac(100, 20) - 1 / 3) < 1e-6 &&
      Math.abs(volFrac(100, 30) - 0.25) < 1e-6;
    const sig = `D${p.maxDepth}|B${p.barrels.join(".")}|r${p.breathStep}|d${p.doorCost}|c${p.currentDepth}`;
    return { ok: sol.ok && boyleOk, sig };
  };

  // ==================== INTERACTIVE RUNTIME ====================
  const svg = $("mer-svg");
  const dialSvg = $("mer-dial-svg");
  const sealsEl = $("mer-seals");
  const statEl = $("mer-stat");
  const briefEl = $("mer-brief");
  const hudBarEl = $("mer-hud-bar");
  const downBtn = $("mer-down");
  const upBtn = $("mer-up");
  const doorBtn = $("mer-door");
  const barrelBar = $("mer-barrels");
  const hintBtn = $("mer-hint");
  const resetBtn = $("mer-reset");
  const vicEl = $("mer-victory");

  if (!svg) return;

  let cfg = CORE.getConfig(KEY);
  let P = null;
  let st = null;
  let won = false;
  let touches = 0;
  let hauls = 0;
  let hintCount = 0;
  let bubbleFlash = false;
  let flashTimer = null;
  let dragChain = null;

  function fmtNum(hundredths) {
    return (hundredths / 100).toFixed(2).replace(".", ",");
  }

  function getHints() {
    const curD = st.dIdx * 5;
    const pAtm = pressureAt(curD);
    const msgs = [
      `Lei de Boyle: cada 10 m de água soma +1 atm (a 10 m o ar encolhe para 1/2; a 20 m para 1/3; a 30 m para 1/4). Soltar barril na superfície (0 m) desperdiça o ar pelas bordas abertas — espere o ar comprimir!`
    ];
    if (P.currentDepth > 0) {
      msgs.push(`A corrente lateral em ${P.currentDepth} m inclina o sino e limita o bolso de ar a 74% (o excesso escapa em bolhas). Considere soltar barris depois ou com margem para a inclinação.`);
    } else {
      msgs.push(`Abaixo de ${Math.round(P.chinFrac * 100)}% do sino a água chega ao queixo. Abrir a escotilha do fundo consome ${fmtNum(P.doorCost)} de ar; cada 5 m consome ${fmtNum(P.breathStep)}.`);
    }

    const live = solveMergulho(P, st);
    if (live.ok && live.actions && live.actions.length > 0) {
      const a = live.actions[0];
      if (a.type === "down") msgs.push(`Passo certo agora: desça 5 m para ${curD + 5} m (${pressureAt(curD + 5).toFixed(1).replace(".", ",")} atm).`);
      else if (a.type === "up") msgs.push(`Passo certo agora: suba 5 m para ${curD - 5} m rumo à superfície.`);
      else if (a.type === "door") msgs.push(`Passo certo agora: acione Escotilha no fundo (${P.maxDepth} m)!`);
      else if (a.type === "barrel") msgs.push(`Passo certo agora: solte o Barril #${a.idx + 1} (+${fmtNum(P.barrels[a.idx])}) agora a ${curD} m (${pAtm.toFixed(1).replace(".", ",")} atm)!`);
    } else {
      msgs.push("Sem ar suficiente daqui para concluir — reinicie para redistribuir os barris em maior profundidade.");
    }
    return msgs;
  }

  // Heavy Weathered-Oak & Riveted-Iron Museum Shadowbox Frame (matching Astrolábio / #6–#14)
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
        fill: "url(#mg-iron)", stroke: "#14100c", "stroke-width": "1.5"
      }, cg);
      sv("path", {
        d: "M 2 2 L 52 2 L 52 20 L 20 20 L 20 52 L 2 52 Z",
        fill: "none", stroke: "rgba(216,184,132,0.28)", "stroke-width": "1.1"
      }, cg);
      [[11, 11], [41, 11], [11, 41]].forEach(([rx, ry]) => {
        sv("circle", { cx: rx + 1, cy: ry + 1.2, r: 3.9, fill: "rgba(0,0,0,0.65)" }, cg);
        sv("circle", { cx: rx, cy: ry, r: 3.6, fill: "url(#mg-gold)", stroke: "#281909", "stroke-width": "1.1" }, cg);
        sv("circle", { cx: rx - 1, cy: ry - 1, r: 1.1, fill: "#fff2c6", opacity: "0.75" }, cg);
      });
    });
  }

  function renderSVG() {
    svg.replaceChildren();
    const W = 860, H = 640, FR = 24;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const defs = sv("defs", {}, svg);
    const cp = sv("clipPath", { id: "mg-inner-clip" }, defs);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2 }, cp);

    const fSoft = sv("filter", { id: "mg-soft", x: "-20%", y: "-20%", width: "140%", height: "140%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "4" }, fSoft);

    const gGold = sv("linearGradient", { id: "mg-gold", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0b5" }, gGold);
    sv("stop", { offset: "52%", "stop-color": "#d69e42" }, gGold);
    sv("stop", { offset: "100%", "stop-color": "#744c12" }, gGold);

    const gIron = sv("linearGradient", { id: "mg-iron", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#6c6359" }, gIron);
    sv("stop", { offset: "50%", "stop-color": "#3a342d" }, gIron);
    sv("stop", { offset: "100%", "stop-color": "#181512" }, gIron);

    const gAir = sv("radialGradient", { id: "mg-air", cx: "45%", cy: "30%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff6da", "stop-opacity": "0.96" }, gAir);
    sv("stop", { offset: "65%", "stop-color": "#e9d4a4", "stop-opacity": "0.88" }, gAir);
    sv("stop", { offset: "100%", "stop-color": "#b89c68", "stop-opacity": "0.82" }, gAir);

    const gWaterIn = sv("linearGradient", { id: "mg-waterin", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#3694aa", "stop-opacity": "0.86" }, gWaterIn);
    sv("stop", { offset: "100%", "stop-color": "#0e3b50", "stop-opacity": "0.95" }, gWaterIn);

    const gHatchGlow = sv("radialGradient", { id: "mg-hatch-glow", cx: "50%", cy: "100%", r: "65%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(255,222,126,0.72)" }, gHatchGlow);
    sv("stop", { offset: "60%", "stop-color": "rgba(130,236,196,0.28)" }, gHatchGlow);
    sv("stop", { offset: "100%", "stop-color": "rgba(130,236,196,0)" }, gHatchGlow);

    const gVig = sv("radialGradient", { id: "mg-vig", cx: "50%", cy: "48%", r: "68%" }, defs);
    sv("stop", { offset: "54%", "stop-color": "rgba(6,12,18,0)" }, gVig);
    sv("stop", { offset: "100%", "stop-color": "rgba(4,8,12,0.44)" }, gVig);

    // 1. 100% LIBERATED Painted Sunlit Flooded Stone Cistern (`bg-mergulho-poco.jpg`) — ZERO black HUD boxes!
    const scene = sv("g", { "clip-path": "url(#mg-inner-clip)" }, svg);
    sv("image", {
      href: "./assets/puzzles-teste/bg-mergulho-poco.jpg",
      x: FR, y: FR, width: W - FR * 2, height: H - FR * 2,
      preserveAspectRatio: "xMidYMid slice"
    }, scene);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2, fill: "url(#mg-vig)" }, scene);

    // Vertical shaft geometry centered cleanly inside the full stone cistern!
    const beamY = 104;
    const waterTopY = 152;
    const floorY = 554;
    const shaftX = 430;
    const nSteps = P.maxDepth / 5;
    const yForDepth = d => waterTopY + 34 + (d / P.maxDepth) * (floorY - waterTopY - 122);

    const curD = st.dIdx * 5;
    const vf = volFrac(st.air, curD);
    const inCurrent = P.currentDepth > 0 && curD === P.currentDepth;

    // 2. Riveted Antique Brass Depth Ruler mounted directly onto the left stone masonry wall!
    const rodX = 160;
    sv("line", { x1: rodX, y1: waterTopY, x2: rodX, y2: floorY - 16, stroke: "#d9a954", "stroke-width": "2.4", opacity: "0.72" }, scene);
    for (let i = 0; i <= nSteps; i++) {
      const d = i * 5;
      const y = yForDepth(d);
      const active = d === curD;
      const fracTxt = d === 0 ? "1/1" : (d === 10 ? "1/2" : (d === 20 ? "1/3" : (d === 30 ? "1/4" : `${pressureAt(d).toFixed(1).replace(".", ",")}a`)));

      // Delicate depth sightline across water shaft
      sv("line", {
        x1: rodX + 4, y1: y, x2: 698, y2: y,
        stroke: active ? "rgba(255,228,148,0.68)" : "rgba(164,224,240,0.18)",
        "stroke-width": active ? "1.8" : "1",
        "stroke-dasharray": active ? "6 4" : "3 7"
      }, scene);

      // Engraved brass/verdigris elevation marker bolted to left stonework
      sv("line", { x1: rodX - 6, y1: y, x2: rodX + 5, y2: y, stroke: active ? "#ffe8a0" : "#cfa252", "stroke-width": active ? "2.6" : "1.6" }, scene);
      sv("rect", {
        x: 34, y: y - 14, width: 118, height: 28, rx: 4,
        fill: active ? "url(#pat-bronze)" : "rgba(16,20,24,0.84)",
        stroke: active ? "#ffe8a4" : "rgba(208,166,86,0.48)",
        "stroke-width": active ? "1.8" : "1.1"
      }, scene);
      if (active) {
        sv("rect", { x: 37, y: y - 11, width: 112, height: 22, rx: 2.5, fill: "rgba(96,58,14,0.88)" }, scene);
      }
      sv("text", {
        x: 44, y: y + 4.8,
        fill: active ? "#fff8dc" : "#efe0be",
        "font-family": "Marcellus,Georgia,serif", "font-size": "13.5", "font-weight": "700"
      }, scene).textContent = `${d} m`;
      sv("text", {
        x: 142, y: y + 4.8, "text-anchor": "end",
        fill: active ? "#c8ffeb" : "#9ad8e8",
        "font-family": "Marcellus,Georgia,serif", "font-size": "13", "font-weight": "700"
      }, scene).textContent = fracTxt;
    }

    // 3. Organic Feathered Underwater Current Stream (Level 3 — ZERO hard cyan rectangle!)
    if (P.currentDepth > 0) {
      const cy = yForDepth(P.currentDepth);
      const dir = P.currentDir;
      // Soft translucent drifting current veil
      sv("rect", {
        x: 168, y: cy - 30, width: 526, height: 60, rx: 28,
        fill: "rgba(96,214,228,0.16)", filter: "url(#mg-soft)"
      }, scene);
      // Flowing sinuous current ribbons + silver bubbles across the shaft
      for (const [dy, xStart] of [[-16, 200], [0, 224], [16, 196]]) {
        const x1 = dir > 0 ? xStart : 668 - (xStart - 196);
        const x2 = dir > 0 ? xStart + 140 : x1 - 140;
        sv("path", {
          d: `M${x1},${cy + dy} Q${(x1 + x2) / 2},${cy + dy - 6} ${x2},${cy + dy}`,
          fill: "none", stroke: "rgba(166,242,250,0.62)", "stroke-width": "2.2", "stroke-linecap": "round"
        }, scene);
        sv("polygon", {
          points: dir > 0
            ? `${x2 + 8},${cy + dy} ${x2 - 2},${cy + dy - 4.5} ${x2 - 2},${cy + dy + 4.5}`
            : `${x2 - 8},${cy + dy} ${x2 + 2},${cy + dy - 4.5} ${x2 + 2},${cy + dy + 4.5}`,
          fill: "rgba(176,246,252,0.78)"
        }, scene);
      }
      // Subtle floating bubbles carried by current
      for (const [bx, by, br] of [[248, cy - 8, 3.2], [312, cy + 12, 2.5], [542, cy - 10, 3.6], [614, cy + 8, 2.8]]) {
        sv("circle", { cx: bx, cy: by, r: br, fill: "rgba(218,252,255,0.45)", stroke: "rgba(255,255,255,0.55)", "stroke-width": "0.8" }, scene);
      }
      // Riveted verdigris/bronze warning plaque anchored neatly on the RIGHT stone wall (100% clear of bell!)
      const px = 706, py = cy - 24;
      const cg = sv("g", { transform: `translate(${px},${py})`, filter: "url(#f-cast-shadow)" }, scene);
      sv("rect", { x: 0, y: 0, width: 118, height: 48, rx: 4, fill: "url(#pat-verdigris)", stroke: "#181008", "stroke-width": "1.6" }, cg);
      sv("rect", { x: 3.5, y: 3.5, width: 111, height: 41, rx: 2.5, fill: "rgba(12,38,44,0.88)", stroke: "#98e2d6", "stroke-width": "1" }, cg);
      sv("text", { x: 59, y: 20, "text-anchor": "middle", fill: "#d4fcff", "font-family": "Marcellus,Georgia,serif", "font-size": "11.5", "font-weight": "700" }, cg).textContent = `CORRENTE ${P.currentDepth}m`;
      sv("text", { x: 59, y: 36, "text-anchor": "middle", fill: "#9cecd8", "font-family": "Marcellus,Georgia,serif", "font-size": "11", "font-weight": "700" }, cg).textContent = "MÁX 74% AR";
    }

    // 4. MONUMENTAL SUBMERGED BRONZE & VERDIGRIS VAULT HATCH embedded in the mossy cistern floor!
    const doorY = floorY + 2;
    const doorG = sv("g", {
      id: "mer-svg-door",
      style: curD === P.maxDepth && !st.door && !won ? "cursor:pointer" : "default",
      filter: "url(#f-cast-shadow)"
    }, scene);
    if (st.door) {
      // Warm golden sanctuary glow rising from the opened hatch!
      sv("ellipse", { cx: shaftX, cy: doorY - 12, rx: 146, ry: 56, fill: "url(#mg-hatch-glow)" }, doorG);
    }
    sv("path", {
      d: `M${shaftX - 134},${doorY + 34} L${shaftX - 128},${doorY - 12} Q${shaftX},${doorY - 46} ${shaftX + 128},${doorY - 12} L${shaftX + 134},${doorY + 34} Z`,
      fill: st.door ? "url(#pat-verdigris)" : "url(#pat-bronze)", stroke: "#1c1208", "stroke-width": "2.4"
    }, doorG);
    sv("path", {
      d: `M${shaftX - 116},${doorY + 28} L${shaftX - 112},${doorY - 6} Q${shaftX},${doorY - 34} ${shaftX + 112},${doorY - 6} L${shaftX + 116},${doorY + 28} Z`,
      fill: st.door ? "rgba(18,56,44,0.9)" : "rgba(26,18,12,0.88)", stroke: st.door ? "#a2f0d8" : "#f0ca7a", "stroke-width": "1.6"
    }, doorG);
    for (const rxOff of [-102, -56, 0, 56, 102]) {
      sv("circle", { cx: shaftX + rxOff, cy: doorY - 16 + Math.abs(rxOff) * 0.1, r: 2.8, fill: "#f6d88e", stroke: "#281708", "stroke-width": "0.8" }, doorG);
    }
    // 6-spoked antique bronze submarine hatch handwheel
    const wx = shaftX - 72, wy = doorY + 8;
    sv("circle", { cx: wx, cy: wy, r: 15, fill: "#1e1610", stroke: st.door ? "#a4f0d8" : "#f2ca74", "stroke-width": "3.2" }, doorG);
    for (let s = 0; s < 6; s++) {
      const a = (s * Math.PI) / 3;
      sv("line", { x1: wx, y1: wy, x2: wx + Math.cos(a) * 13, y2: wy + Math.sin(a) * 13, stroke: st.door ? "#a4f0d8" : "#e2b25c", "stroke-width": "2" }, doorG);
    }
    sv("circle", { cx: wx, cy: wy, r: 4.2, fill: st.door ? "#d6fff2" : "#fff0be", stroke: "#281708", "stroke-width": "1" }, doorG);
    sv("text", {
      x: shaftX + 22, y: doorY + 13, "text-anchor": "middle",
      fill: st.door ? "#dcfff4" : "#fff1cc",
      "font-family": "Marcellus,Georgia,serif", "font-size": "15", "font-weight": "700", "letter-spacing": "1"
    }, doorG).textContent = st.door ? "ESCOTILHA ABERTA ✓" : "ESCOTILHA";
    if (curD === P.maxDepth && !st.door && !won) {
      doorG.addEventListener("click", () => doAction({ type: "door" }));
    }

    // 5. Overhead Forged-Iron Winch Pulley mounted to the painted timber beam & Hanging Chain!
    const bellY = yForDepth(curD);
    const bellX = shaftX + (inCurrent ? P.currentDir * 22 : 0);
    const tiltDeg = inCurrent ? P.currentDir * 12 : 0;

    // Bolted iron winch pulley housing on the painted wooden crossbeam
    sv("rect", { x: shaftX - 36, y: beamY - 22, width: 72, height: 24, rx: 3, fill: "url(#mg-iron)", stroke: "#c4a472", "stroke-width": "1.5" }, scene);
    sv("circle", { cx: shaftX - 26, cy: beamY - 10, r: 2.6, fill: "#f2d492" }, scene);
    sv("circle", { cx: shaftX + 26, cy: beamY - 10, r: 2.6, fill: "#f2d492" }, scene);
    sv("circle", { cx: shaftX, cy: beamY + 4, r: 14, fill: "url(#pat-bronze)", stroke: "#281708", "stroke-width": "1.8" }, scene);
    sv("circle", { cx: shaftX, cy: beamY + 4, r: 5, fill: "#281d14", stroke: "#f0cc7e", "stroke-width": "1.3" }, scene);

    // Draggable interlocking forged-iron chain links
    const chainG = sv("g", { id: "mer-chain-drag", style: "cursor:ns-resize;touch-action:none" }, scene);
    sv("rect", { x: shaftX - 28, y: beamY + 8, width: 56, height: Math.max(24, bellY - beamY - 62), fill: "transparent" }, chainG);
    const chainStart = beamY + 14;
    const chainEnd = bellY - 62;
    for (let ly = chainStart, idxL = 0; ly < chainEnd; ly += 13, idxL++) {
      const fracL = (ly - chainStart) / Math.max(1, chainEnd - chainStart);
      const lx = shaftX + fracL * (bellX - shaftX);
      if (idxL % 2 === 0) {
        sv("ellipse", { cx: lx, cy: ly + 6, rx: 5, ry: 8, fill: "none", stroke: "#181410", "stroke-width": "4.6" }, chainG);
        sv("ellipse", { cx: lx, cy: ly + 6, rx: 5, ry: 8, fill: "none", stroke: "#b8a890", "stroke-width": "2.4" }, chainG);
      } else {
        sv("line", { x1: lx, y1: ly, x2: lx, y2: ly + 12, stroke: "#181410", "stroke-width": "5.2", "stroke-linecap": "round" }, chainG);
        sv("line", { x1: lx, y1: ly, x2: lx, y2: ly + 12, stroke: "#cfc0a8", "stroke-width": "2.6", "stroke-linecap": "round" }, chainG);
      }
    }

    // 6. RIVETED CUTAWAY BRONZE DIVING BELL (`#pat-bronze`, exact Boyle-Mariotte water level & diver!)
    const bellG = sv("g", {
      id: "mer-bell-drag",
      transform: `translate(${bellX},${bellY}) rotate(${tiltDeg})`,
      style: "cursor:ns-resize;touch-action:none",
      filter: "url(#f-cast-shadow-deep)"
    }, scene);

    const bellClip = "mg-bell-clip";
    const cpB = sv("clipPath", { id: bellClip }, defs);
    const chamberPath = "M-52,52 L-52,-16 C-52,-42 -30,-52 0,-52 C30,-52 52,-42 52,-16 L52,52 Z";
    sv("path", { d: chamberPath }, cpB);

    // Top forged bronze lifting ring
    sv("circle", { cx: 0, cy: -63, r: 9, fill: "none", stroke: "#281708", "stroke-width": "6" }, bellG);
    sv("circle", { cx: 0, cy: -63, r: 9, fill: "none", stroke: "url(#mg-gold)", "stroke-width": "3.6" }, bellG);

    // Heavy cast-bronze diving bell hull (`#pat-bronze`) with ballast skirt flange
    sv("path", {
      d: "M-68,56 L-62,-16 C-62,-50 -36,-62 0,-62 C36,-62 62,-50 62,-16 L68,56 L52,56 L52,-16 C52,-42 30,-52 0,-52 C-30,-52 -52,-42 -52,-16 L-52,56 Z",
      fill: "url(#pat-bronze)", stroke: "#241406", "stroke-width": "2.2"
    }, bellG);
    sv("path", {
      d: "M-60,48 L-56,-15 C-56,-45 -32,-56 0,-56 C32,-56 56,-45 56,-15 L60,48",
      fill: "none", stroke: "rgba(255,236,184,0.42)", "stroke-width": "1.6"
    }, bellG);
    // Forged bronze rivets around dome & flange
    for (const [rxp, ryp] of [[-58, 44], [-56, 16], [-54, -15], [-40, -42], [0, -56], [40, -42], [54, -15], [56, 16], [58, 44]]) {
      sv("circle", { cx: rxp, cy: ryp, r: 2.7, fill: "#fae09c", stroke: "#3a2208", "stroke-width": "0.8" }, bellG);
    }

    // Cutaway Chamber Interior: Warm amber lantern-lit air pocket + physically rising emerald seawater!
    const chamberH = 104;
    const airH = vf * chamberH;
    const waterLineY = -52 + airH;
    sv("rect", { x: -54, y: -54, width: 108, height: Math.max(0, waterLineY + 54), fill: "url(#mg-air)", "clip-path": `url(#${bellClip})` }, bellG);
    sv("rect", { x: -54, y: waterLineY, width: 108, height: Math.max(0, 56 - waterLineY), fill: "url(#mg-waterin)", "clip-path": `url(#${bellClip})` }, bellG);
    // Shimmering wavy water meniscus inside the open bell!
    sv("path", {
      d: `M-52,${waterLineY} Q-26,${waterLineY - 3.5} 0,${waterLineY} T52,${waterLineY}`,
      fill: "none", stroke: "#dcfcff", "stroke-width": "2.6", "clip-path": `url(#${bellClip})`
    }, bellG);

    // Warm hanging brass ceiling lantern inside diving bell
    sv("line", { x1: -28, y1: -50, x2: -28, y2: -42, stroke: "#6c4a1c", "stroke-width": "1.8" }, bellG);
    sv("rect", { x: -32, y: -42, width: 8, height: 11, rx: 1.5, fill: "url(#pat-bronze)", stroke: "#3b2308", "stroke-width": "1" }, bellG);
    sv("circle", { cx: -28, cy: -36.5, r: 2.6, fill: "#fff9d4" }, bellG);

    // Detailed Diver standing on riveted interior oak/iron foot-bar (chin aligned precisely at chinFrac = 36%)
    const chinY = -52 + P.chinFrac * chamberH;
    sv("rect", { x: -50, y: 36, width: 100, height: 6, rx: 1.5, fill: "url(#pat-oak)", stroke: "#281708", "stroke-width": "1.1" }, bellG);
    sv("path", { d: "M-18,36 L-15,-2 C-15,-8 -7,-11 0,-11 C7,-11 15,-8 15,-2 L18,36 Z", fill: "#3c2e20", stroke: "#181008", "stroke-width": "1.5" }, bellG);
    sv("path", { d: "M-10,-9 L0,-3 L10,-9", fill: "none", stroke: "#cfa052", "stroke-width": "2.2" }, bellG);
    sv("line", { x1: -15, y1: 14, x2: 15, y2: 14, stroke: "#7a5324", "stroke-width": "3.4" }, bellG);
    sv("rect", { x: -3.5, y: 11.5, width: 7, height: 5, rx: 1, fill: "#f2cc7e", stroke: "#3b2308", "stroke-width": "0.8" }, bellG);
    // Diver head & maritime wool cap
    sv("circle", { cx: 0, cy: chinY - 10.5, r: 10.8, fill: "#e6c190", stroke: "#2b1908", "stroke-width": "1.4" }, bellG);
    sv("circle", { cx: -3.5, cy: chinY - 11.5, r: 1.2, fill: "#2b1908" }, bellG);
    sv("circle", { cx: 3.5, cy: chinY - 11.5, r: 1.2, fill: "#2b1908" }, bellG);
    sv("path", { d: `M-11,${chinY - 13.5} Q0,${chinY - 27} 11,${chinY - 13.5} Z`, fill: "#7a4220", stroke: "#2b1708", "stroke-width": "1.2" }, bellG);

    // Crimson-gold Chin Safety Line (`36%`) etched across chamber glass
    sv("line", {
      x1: -50, y1: chinY, x2: 50, y2: chinY,
      stroke: vf < P.chinFrac + 0.1 ? "#ff6e5a" : "rgba(210,66,46,0.78)",
      "stroke-width": "1.8", "stroke-dasharray": "5 3"
    }, bellG);

    // Curved specular crystal window highlight
    sv("path", { d: "M-42,-24 C-42,-38 -24,-46 -6,-47", fill: "none", stroke: "rgba(255,255,255,0.44)", "stroke-width": "2.6", "stroke-linecap": "round" }, bellG);

    // Rising silver air bubbles when releasing a barrel or tilted in underwater current!
    if (bubbleFlash || inCurrent || st.mask > 0) {
      const bubbles = bubbleFlash || inCurrent
        ? [[-64, 30, 5], [-72, 4, 3.8], [66, 22, 5.2], [74, -8, 3.5], [-58, -26, 3.2], [60, -34, 4]]
        : [[-60, 26, 3.2], [62, 12, 3.6], [56, -20, 2.5]];
      for (const [bx, by, br] of bubbles) {
        sv("circle", { cx: bx, cy: by, r: br, fill: "rgba(218,252,255,0.72)", stroke: "#ffffff", "stroke-width": "0.9" }, bellG);
      }
    }

    // Riveted Antique Bronze Air % Plaque neatly beneath open bell rim!
    const lowAir = vf < P.chinFrac + 0.1;
    sv("rect", {
      x: -46, y: 62, width: 92, height: 26, rx: 4,
      fill: lowAir ? "#8c2b1e" : "url(#pat-bronze)", stroke: "#1c1208", "stroke-width": "1.6"
    }, bellG);
    sv("rect", {
      x: -43, y: 65, width: 86, height: 20, rx: 2.5,
      fill: lowAir ? "rgba(74,18,14,0.9)" : "rgba(14,24,28,0.88)",
      stroke: lowAir ? "#ffa28e" : "#9cecd8", "stroke-width": "1.1"
    }, bellG);
    sv("text", {
      x: 0, y: 79, "text-anchor": "middle",
      fill: lowAir ? "#ffd8ce" : "#d8fff2",
      "font-family": "Marcellus,Georgia,serif", "font-size": "13.5", "font-weight": "700"
    }, bellG).textContent = `AR ${Math.round(vf * 100)}%`;

    const attachDrag = el => {
      el.addEventListener("pointerdown", e => {
        if (won) return;
        e.preventDefault();
        dragChain = { startY: e.clientY, startIdx: st.dIdx };
        try { el.setPointerCapture(e.pointerId); } catch {}
      });
      el.addEventListener("pointermove", e => {
        if (!dragChain) return;
        const dy = e.clientY - dragChain.startY;
        const stepPx = Math.max(26, ((floorY - waterTopY - 122) / nSteps) * (svg.getBoundingClientRect().height / H));
        if (dy > stepPx * 0.72) {
          dragChain.startY = e.clientY;
          doAction({ type: "down" });
        } else if (dy < -stepPx * 0.72) {
          dragChain.startY = e.clientY;
          doAction({ type: "up" });
        }
      });
      const endD = () => { dragChain = null; };
      el.addEventListener("pointerup", endD);
      el.addEventListener("pointercancel", endD);
    };
    attachDrag(bellG);
    attachDrag(chainG);

    // 7. Outer Heavy Weathered-Oak & Riveted-Iron Shadowbox Frame
    drawMuseumFrame(svg, W, H, FR);
  }

  // Engraved Brass Pressure Manometer inside Parchment Fólio (ZERO needle/text collision!)
  function renderDial() {
    if (!dialSvg) return;
    dialSvg.replaceChildren();
    const curD = st.dIdx * 5;
    const pAtm = pressureAt(curD);
    const cx = 48, cy = 44, r = 34;

    // Outer cast-bronze bezel + recessed dark dial face
    sv("circle", { cx, cy, r: r + 3, fill: "url(#pat-bronze)", stroke: "#281708", "stroke-width": "1.6" }, dialSvg);
    sv("circle", { cx, cy, r, fill: "#131c22", stroke: "#e2b86a", "stroke-width": "1.3" }, dialSvg);

    // Upper semi-circular pressure scale ticks (1a .. 4a -> -110 deg .. +110 deg, 100% ABOVE the bottom readout!)
    for (let k = 0; k <= 6; k++) {
      const ang = (-110 + (k / 6) * 220) * (Math.PI / 180);
      const r1 = k % 2 === 0 ? r - 8 : r - 5;
      const r2 = r - 2;
      sv("line", {
        x1: (cx + Math.sin(ang) * r1).toFixed(1),
        y1: (cy - Math.cos(ang) * r1).toFixed(1),
        x2: (cx + Math.sin(ang) * r2).toFixed(1),
        y2: (cy - Math.cos(ang) * r2).toFixed(1),
        stroke: k >= 5 ? "#f08a6c" : "#e8ca86",
        "stroke-width": k % 2 === 0 ? "1.8" : "1.1"
      }, dialSvg);
    }

    // Needle pointing strictly into upper pressure arc (-110 deg at 1 atm to +110 deg at 4 atm)
    const nAng = (-110 + ((pAtm - 1) / 3) * 220) * (Math.PI / 180);
    sv("line", {
      x1: cx, y1: cy,
      x2: (cx + Math.sin(nAng) * 23).toFixed(1),
      y2: (cy - Math.cos(nAng) * 23).toFixed(1),
      stroke: "#ffd97d", "stroke-width": "2.4", "stroke-linecap": "round"
    }, dialSvg);
    sv("circle", { cx, cy, r: 4, fill: "#fff2c2", stroke: "#3b2308", "stroke-width": "1" }, dialSvg);

    // Clean engraved brass cartouche BELOW the dial pivot (NEVER touched by needle!)
    sv("rect", { x: 14, y: 58, width: 68, height: 19, rx: 3, fill: "#1b140d", stroke: "#d9a954", "stroke-width": "1.2" }, dialSvg);
    sv("text", {
      x: cx, y: 71, "text-anchor": "middle",
      fill: "#a4f0f8", "font-family": "Marcellus,Georgia,serif", "font-size": "11.5", "font-weight": "700"
    }, dialSvg).textContent = `${pAtm.toFixed(1).replace(".", ",")} atm`;
  }

  function renderFolioPanels() {
    const curD = st.dIdx * 5;
    const vf = Math.round(volFrac(st.air, curD) * 100);

    // 1. 3 Mission Wax Seals (`I. 30m`, `II. Escotilha`, `III. 0m`)
    if (sealsEl) {
      sealsEl.replaceChildren();
      const s1Done = curD === P.maxDepth || !!st.door;
      const s2Done = !!st.door;
      const s3Done = won;
      [
        { lbl: `I. ${P.maxDepth}m`, ok: s1Done },
        { lbl: "II. Porta", ok: s2Done },
        { lbl: "III. 0m", ok: s3Done }
      ].forEach(it => {
        sealsEl.appendChild(h("span", { class: "mer-seal" + (it.ok ? " ok" : "") }, it.lbl + (it.ok ? " ✓" : "")));
      });
    }

    if (hudBarEl) {
      hudBarEl.textContent = `Bolso ${vf}% (mín ${Math.round(P.chinFrac * 100)}%) · Ar ${fmtNum(st.air)}/${fmtNum(maxAirAt(P, curD))}`;
    }

    // 2. Winch Buttons & Door Cost Subtitle
    if (downBtn) downBtn.disabled = won || curD >= P.maxDepth;
    if (upBtn) upBtn.disabled = won || curD <= 0;
    if (doorBtn) {
      const canDoor = !won && curD === P.maxDepth && !st.door;
      doorBtn.disabled = !canDoor;
      doorBtn.className = "mer-btn" + (st.door ? " done" : (canDoor ? " ready" : ""));
      doorBtn.replaceChildren();
      const t1 = document.createElement("strong");
      t1.textContent = st.door ? "Porta ✓" : "Abrir Porta";
      const t2 = document.createElement("small");
      t2.textContent = st.door ? "Aberta" : `−${fmtNum(P.doorCost)} ar`;
      doorBtn.append(t1, t2);
    }

    // 3. Single Source of Truth: Tactile Oak-Stave Air Barrel Buttons (ZERO duplication in SVG!)
    if (barrelBar) {
      barrelBar.style.setProperty("--mer-bcols", String(P.barrels.length));
      barrelBar.replaceChildren();
      P.barrels.forEach((bVal, idx) => {
        const used = !!((st.mask >> idx) & 1);
        const b = document.createElement("button");
        b.type = "button";
        b.id = `mer-b-${idx}`;
        b.dataset.barrel = String(idx);
        b.className = "mer-btn" + (used ? " done" : "");
        b.disabled = used || won;
        const t1 = document.createElement("strong");
        t1.textContent = `Barril #${idx + 1}`;
        const t2 = document.createElement("small");
        t2.textContent = used ? "Solto ✓" : `+${fmtNum(bVal)} ar`;
        b.append(t1, t2);
        b.addEventListener("click", () => doAction({ type: "barrel", idx }));
        barrelBar.appendChild(b);
      });
    }
  }

  function renderAll() {
    const curD = st.dIdx * 5;
    const vf = Math.round(volFrac(st.air, curD) * 100);
    if (statEl) {
      statEl.textContent = `${curD} m (${pressureAt(curD).toFixed(1).replace(".", ",")} atm) · Ar: ${vf}%` + (st.door ? " · Porta ✓" : "");
    }
    renderSVG();
    renderDial();
    renderFolioPanels();
    CORE.renderHints("mer-hints", "mer-hint", getHints(), hintCount);
  }

  function doAction(act) {
    if (won) return;
    const res = stepAction(P, st, act);
    if (res.noop) return;
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });

    if (!res.ok) {
      hauls++;
      foley.waterSplash();
      setTimeout(() => foley.stoneThud(), 80);
      st = { dIdx: 0, door: 0, mask: 0, air: 100 };
      CORE.setStatus("mer-status", "bad", `${res.failReason} A equipe puxou o sino de volta à superfície.`);
      renderAll();
      return;
    }

    st = res.state;
    const curD = st.dIdx * 5;

    if (res.spilled > 0) {
      bubbleFlash = true;
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(() => { bubbleFlash = false; renderSVG(); }, 460);
    }

    if (st.dIdx === 0 && st.door === 1 && st.air > 0) {
      won = true;
      foley.crystalChime();
      CORE.setStatus("mer-status", "ok", `Sino de volta à superfície com a escotilha aberta e ${Math.round(volFrac(st.air, 0) * 100)}% de ar sobrando!`);
      CORE.markSolved(KEY);
      CORE.renderVictory(
        "mer-victory",
        KEY,
        "O Sino de Mergulho venceu o poço!",
        `Escotilha aberta a ${P.maxDepth} m (${pressureAt(P.maxDepth).toFixed(1).replace(".", ",")} atm) e retorno seguro com ${Math.round(volFrac(st.air, 0) * 100)}% de ar sobrando.`,
        () => resetPuzzle(),
        { touches, hints: hintCount, extraTag: `resgates=${hauls}` }
      );
      renderAll();
      return;
    }

    if (act.type === "barrel") {
      foley.waterSplash();
      if (res.spilled > 0) {
        CORE.setStatus("mer-status", "warn", `Barril #${act.idx + 1} solto a ${curD} m — parte do ar (${fmtNum(res.spilled)}) escapou em bolhas pela boca aberta!`);
      } else {
        CORE.setStatus("mer-status", "ok", `Barril #${act.idx + 1} aproveitado 100% a ${curD} m (${pressureAt(curD).toFixed(1).replace(".", ",")} atm)! Ar no sino: ${Math.round(volFrac(st.air, curD) * 100)}%.`);
      }
    } else if (act.type === "door") {
      foley.bronzeClink();
      CORE.setStatus("mer-status", "ok", `Escotilha do fundo destravada a ${curD} m! Agora suba o sino de volta à superfície.`);
    } else {
      foley.ratchetClick();
      const note = res.spilled > 0
        ? (P.currentDepth === curD ? ` A corrente lateral inclinou o sino e derramou bolhas!` : ` O ar expandiu na subida e soltou bolhas pela borda.`)
        : "";
      CORE.setStatus("mer-status", res.spilled > 0 && P.currentDepth === curD ? "warn" : "info",
        `Sino em ${curD} m (${pressureAt(curD).toFixed(1).replace(".", ",")} atm) · Ar no sino: ${Math.round(volFrac(st.air, curD) * 100)}%.${note}`);
    }
    renderAll();
  }

  function resetPuzzle() {
    cfg = CORE.getConfig(KEY);
    P = generateMergulho(cfg.seed, cfg.nivel);
    st = { dIdx: 0, door: 0, mask: 0, air: 100 };
    won = false;
    touches = 0;
    hauls = 0;
    hintCount = cfg.dica ? 1 : 0;
    bubbleFlash = false;
    if (flashTimer) { clearTimeout(flashTimer); flashTimer = null; }
    CORE.resetPuzzleStats(KEY);
    CORE.setPuzzleStats(KEY, { touches: 0, hints: hintCount });
    if (vicEl) vicEl.hidden = true;

    if (briefEl) {
      briefEl.textContent = P.currentDepth > 0
        ? `Desça até a escotilha a ${P.maxDepth} m, abra-a e volte à superfície com ar sobrando. Cada 10 m soma +1 atm e encolhe o ar — cuidado com a corrente a ${P.currentDepth} m!`
        : `Desça até a escotilha a ${P.maxDepth} m, abra-a e volte à superfície com ar sobrando. Cada 10 m soma +1 atm (a 10 m o ar ocupa metade; a 20 m, um terço).`;
    }
    const r2 = $("mer-rule-2");
    if (r2) {
      r2.replaceChildren();
      const s2 = document.createElement("strong");
      s2.textContent = P.currentDepth > 0 ? "II. Corrente & Escotilha: " : "II. Escotilha & Retorno: ";
      r2.append(s2);
      r2.append(P.currentDepth > 0
        ? `A corrente a ${P.currentDepth} m limita o ar a 74%. Abra a escotilha a ${P.maxDepth} m e volte a 0 m!`
        : `Solte barris quando o ar já estiver comprimido, abra a escotilha a ${P.maxDepth} m e volte a 0 m!`);
    }
    CORE.setStatus("mer-status", "info", "Arraste a corrente (ou use Descer/Subir) e solte os barris na profundidade certa para não desperdiçar ar.");
    renderAll();
  }

  downBtn?.addEventListener("click", () => doAction({ type: "down" }));
  upBtn?.addEventListener("click", () => doAction({ type: "up" }));
  doorBtn?.addEventListener("click", () => doAction({ type: "door" }));
  hintBtn?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.setPuzzleStats(KEY, { touches, hints: hintCount });
      CORE.renderHints("mer-hints", "mer-hint", list, hintCount);
    }
  });
  resetBtn?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(); });

  resetPuzzle();
  CORE.registerConfigHook(KEY, () => resetPuzzle());
})();

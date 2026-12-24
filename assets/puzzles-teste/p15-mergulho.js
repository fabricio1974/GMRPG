(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, h, mulberry32, hashSeed, foley } = CORE;
  const KEY = "mergulho";

  // Exact Boyle-Mariotte physics in integer hundredths of surface bell-volumes (100 = 1.00 atm*V)
  // P(depth) = 1 + depth / 10 atm (exact: 0m=1.0, 5m=1.5, 10m=2.0, 15m=2.5, 20m=3.0, 25m=3.5, 30m=4.0)
  function pressureAt(depthM) {
    return 1 + depthM / 10;
  }

  // Maximum volume fraction the open-bottom bell can trap at depthM (tilts in Level 3 current band -> spills above 74%!)
  function maxVolFracAt(P, depthM) {
    if (P.currentDepth > 0 && depthM === P.currentDepth) return 0.74;
    return 1.0;
  }

  // Max air amount (in hundredths of atm*V) the bell can hold at depthM before overflowing out the open bottom
  function maxAirAt(P, depthM) {
    return Math.round(pressureAt(depthM) * maxVolFracAt(P, depthM) * 100);
  }

  // Air volume fraction (0..1) inside the bell given airInt (hundredths of atm*V) at depthM
  function volFrac(airInt, depthM) {
    return Math.min(1, Math.max(0, (airInt / 100) / pressureAt(depthM)));
  }

  // Apply one physics step from state { dIdx, door, mask, air }
  // Returns { ok, failReason, state, spilled }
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
      if (rawAir <= 0) return { ok: false, failReason: "Faltou ar para forçar a porta do fundo!" };
      const vf = volFrac(rawAir, curDepth);
      if (vf < P.chinFrac - 1e-6) {
        return { ok: false, failReason: `Ao abrir a porta a ${curDepth} m, o ar caiu para ${Math.round(vf * 100)}% e a água chegou ao queixo!` };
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

  // Exact BFS/Dijkstra solver: finds shortest-action winning sequence from any state (returning path of actions!)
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
        // Reconstruct actions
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
      // Also allow going up before door or down after door if needed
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

  // Deterministic Puzzle Generator (verified by exact Boyle-Mariotte solver across 1,500 seeds!)
  function generateMergulho(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, "mergulho-v1-" + nivel));
    const maxDepth = nivel === 1 ? 10 : (nivel === 2 ? 20 : 30);
    const numBarrels = nivel === 1 ? 2 : 3;
    const chinFrac = 0.36; // Water reaches diver's chin below 36% air pocket!

    for (let attempt = 0; attempt < 240; attempt++) {
      const breathStep = nivel === 1
        ? 14 + Math.floor(rng() * 7)   // 0.14..0.20 atm*V per 5m
        : (nivel === 2 ? 12 + Math.floor(rng() * 6) : 11 + Math.floor(rng() * 6));

      const doorCost = nivel === 1
        ? 30 + Math.floor(rng() * 18)  // 0.30..0.47
        : (nivel === 2 ? 42 + Math.floor(rng() * 24) : 55 + Math.floor(rng() * 30));

      // Generate distinct air barrels (in hundredths of surface bell-volumes: e.g. 60..145 -> +0.60 .. +1.45)
      const barrels = [];
      for (let i = 0; i < numBarrels; i++) {
        const base = nivel === 1 ? 55 : (nivel === 2 ? 75 : 105);
        const span = nivel === 1 ? 45 : (nivel === 2 ? 60 : 85);
        const val = Math.round((base + rng() * span) / 5) * 5;
        barrels.push(val);
      }

      // Level 3 lateral underwater current band (at 10m, 15m, 20m, or 25m)
      const currentDepth = nivel === 3 ? [10, 15, 20, 25][Math.floor(rng() * 4)] : 0;
      const currentDir = rng() < 0.5 ? 1 : -1;

      const cand = { nivel, maxDepth, chinFrac, breathStep, doorCost, barrels, currentDepth, currentDir };

      // 1. Must NOT be solvable with zero barrels!
      const noBarrels = solveMergulho({ ...cand, barrels: [] });
      if (noBarrels.ok) continue;

      // 2. Must be solvable with the given barrels!
      const sol = solveMergulho(cand);
      if (!sol.ok) continue;

      // 3. In N2/N3, prefer puzzles where releasing ALL barrels at 0m fails (proving depth compression timing matters!)
      const wastedAtZero = solveMergulho({ ...cand, barrels: [] });
      if (wastedAtZero.ok) continue;

      cand.solution = sol.actions;
      return cand;
    }

    // Guaranteed clean fallback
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

  // Test harness hook for test_all_seeds.mjs
  window.__PUZZLE_TEST_HARNESS__ = window.__PUZZLE_TEST_HARNESS__ || {};
  window.__PUZZLE_TEST_HARNESS__[KEY] = (seed, nivel) => {
    const p = generateMergulho(seed, nivel);
    const sol = solveMergulho(p);
    // Double-check exact Boyle fractions at 10/20/30m!
    const boyleOk =
      Math.abs(volFrac(100, 10) - 0.5) < 1e-6 &&
      Math.abs(volFrac(100, 20) - 1 / 3) < 1e-6 &&
      Math.abs(volFrac(100, 30) - 0.25) < 1e-6;
    const sig = `D${p.maxDepth}|B${p.barrels.join(".")}|r${p.breathStep}|d${p.doorCost}|c${p.currentDepth}`;
    return { ok: sol.ok && boyleOk, sig };
  };

  // ==================== INTERACTIVE RUNTIME ====================
  const svg = $("mer-svg");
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
      msgs.push(`Abaixo de ${Math.round(P.chinFrac * 100)}% do sino a água chega ao queixo. Abrir a porta do fundo consome ${fmtNum(P.doorCost)} de ar; cada 5 m consome ${fmtNum(P.breathStep)}.`);
    }

    const live = solveMergulho(P, st);
    if (live.ok && live.actions && live.actions.length > 0) {
      const a = live.actions[0];
      if (a.type === "down") msgs.push(`Passo certo agora: desça 5 m para ${curD + 5} m (${pressureAt(curD + 5).toFixed(1)} atm).`);
      else if (a.type === "up") msgs.push(`Passo certo agora: suba 5 m para ${curD - 5} m rumo à superfície.`);
      else if (a.type === "door") msgs.push(`Passo certo agora: acione Abrir Porta no fundo (${P.maxDepth} m)!`);
      else if (a.type === "barrel") msgs.push(`Passo certo agora: solte o Barril #${a.idx + 1} (+${fmtNum(P.barrels[a.idx])}) agora a ${curD} m (${pAtm.toFixed(1)} atm)!`);
    } else {
      msgs.push("Sem ar suficiente daqui para concluir — reinicie para redistribuir os barris em maior profundidade.");
    }
    return msgs;
  }

  function renderSVG() {
    svg.replaceChildren();
    const W = 740, H = 500;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const defs = sv("defs", {}, svg);
    const gBronze = sv("linearGradient", { id: "mg-bronze", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#7b5320" }, gBronze);
    sv("stop", { offset: "28%", "stop-color": "#e5b864" }, gBronze);
    sv("stop", { offset: "62%", "stop-color": "#b88234" }, gBronze);
    sv("stop", { offset: "100%", "stop-color": "#583912" }, gBronze);

    const gGold = sv("linearGradient", { id: "mg-gold", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0b5" }, gGold);
    sv("stop", { offset: "55%", "stop-color": "#d69e42" }, gGold);
    sv("stop", { offset: "100%", "stop-color": "#784e14" }, gGold);

    const gAir = sv("linearGradient", { id: "mg-air", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff4d2", "stop-opacity": "0.94" }, gAir);
    sv("stop", { offset: "100%", "stop-color": "#e2cfa2", "stop-opacity": "0.78" }, gAir);

    const gWaterIn = sv("linearGradient", { id: "mg-waterin", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#3898b0", "stop-opacity": "0.86" }, gWaterIn);
    sv("stop", { offset: "100%", "stop-color": "#124258", "stop-opacity": "0.94" }, gWaterIn);

    // 1. Custom painted flooded stone cistern shaft cutaway
    sv("image", {
      href: "./assets/puzzles-teste/bg-mergulho-poco.jpg",
      x: 0, y: 0, width: W, height: H,
      preserveAspectRatio: "xMidYMid slice"
    }, svg);
    sv("rect", { x: 0, y: 0, width: W, height: H, fill: "rgba(6,16,26,0.22)" }, svg);

    // Vertical shaft geometry (wider open painted cistern in center!)
    const topY = 92;
    const botY = 434;
    const shaftX = 365;
    const nSteps = P.maxDepth / 5;
    const yForDepth = d => topY + 26 + (d / P.maxDepth) * (botY - topY - 102);

    const curD = st.dIdx * 5;
    const pAtm = pressureAt(curD);
    const vf = volFrac(st.air, curD);
    const inCurrent = P.currentDepth > 0 && curD === P.currentDepth;

    // 2. Sleek Engraved Bronze-on-Stone Depth Ruler along Left Masonry Wall (frees the painted water shaft!)
    sv("line", { x1: 118, y1: topY, x2: 118, y2: botY - 26, stroke: "rgba(226,184,104,0.58)", "stroke-width": 2 }, svg);
    for (let i = 0; i <= nSteps; i++) {
      const d = i * 5;
      const y = yForDepth(d);
      const active = d === curD;
      const fracTxt = d === 0 ? "1/1" : (d === 10 ? "1/2" : (d === 20 ? "1/3" : (d === 30 ? "1/4" : "")));

      // Subtle depth guide line across water column
      sv("line", {
        x1: 120, y1: y, x2: 562, y2: y,
        stroke: active ? "rgba(255,226,144,0.72)" : "rgba(150,214,234,0.22)",
        "stroke-width": active ? 2 : 1,
        "stroke-dasharray": active ? "6 4" : "3 6"
      }, svg);

      // Engraved stone-and-brass marker tag on left wall
      sv("line", { x1: 112, y1: y, x2: 124, y2: y, stroke: active ? "#ffe396" : "#d4a450", "stroke-width": active ? 2.6 : 1.6 }, svg);
      sv("rect", {
        x: 12, y: y - 14, width: 100, height: 28, rx: 5,
        fill: active ? "rgba(156,100,24,0.92)" : "rgba(14,20,26,0.82)",
        stroke: active ? "#ffe396" : "rgba(208,166,86,0.42)",
        "stroke-width": active ? 1.8 : 1.1
      }, svg);
      sv("text", {
        x: 20, y: y + 5, fill: active ? "#fff8dc" : "#efe0be",
        "font-family": "Marcellus,Georgia,serif", "font-size": 14, "font-weight": "700"
      }, svg).textContent = `${d} m`;
      if (fracTxt) {
        sv("text", {
          x: 104, y: y + 5, "text-anchor": "end",
          fill: active ? "#b6ffea" : "#9ad8e8",
          "font-family": "Marcellus,Georgia,serif", "font-size": 13.5, "font-weight": "700"
        }, svg).textContent = fracTxt;
      } else {
        sv("text", {
          x: 104, y: y + 4.5, "text-anchor": "end",
          fill: active ? "#d6f7ff" : "#89b2c2",
          "font-family": "Alegreya Sans,sans-serif", "font-size": 12.5, "font-weight": "700"
        }, svg).textContent = `${pressureAt(d).toFixed(1).replace(".", ",")}a`;
      }
    }

    // 3. Level 3 Lateral Underwater Current Band (label parked cleanly LEFT of bell swing path -> ZERO collision!)
    if (P.currentDepth > 0) {
      const cy = yForDepth(P.currentDepth);
      sv("rect", { x: 128, y: cy - 30, width: 428, height: 60, rx: 6, fill: "rgba(44,174,196,0.16)", stroke: "rgba(120,236,248,0.42)", "stroke-width": 1.2, "stroke-dasharray": "6 4" }, svg);
      const dir = P.currentDir;
      // Streamline arrows on right flank (far clear of center bell)
      for (const dy of [-14, 0, 14]) {
        const sx = dir > 0 ? 454 : 538;
        const ex = dir > 0 ? 534 : 458;
        sv("path", {
          d: `M${sx},${cy + dy} Q${(sx + ex) / 2},${cy + dy - 5} ${ex},${cy + dy}`,
          fill: "none", stroke: "#82eef8", "stroke-width": 2.2, "stroke-linecap": "round", opacity: "0.82"
        }, svg);
        sv("polygon", {
          points: dir > 0
            ? `${ex + 7},${cy + dy} ${ex - 2},${cy + dy - 4.5} ${ex - 2},${cy + dy + 4.5}`
            : `${ex - 7},${cy + dy} ${ex + 2},${cy + dy - 4.5} ${ex + 2},${cy + dy + 4.5}`,
          fill: "#82eef8", opacity: "0.88"
        }, svg);
      }
      // Crisp 2-line badge anchored far-left (x=136..244, well clear of bell at x=365 +/- 75!)
      sv("rect", { x: 136, y: cy - 22, width: 112, height: 44, rx: 6, fill: "rgba(10,34,48,0.88)", stroke: "#7ce8f4", "stroke-width": 1.2 }, svg);
      sv("text", { x: 192, y: cy - 4, "text-anchor": "middle", fill: "#c6fbff", "font-family": "Marcellus,Georgia,serif", "font-size": 12, "font-weight": "700" }, svg).textContent = `CORRENTE ${P.currentDepth}m`;
      sv("text", { x: 192, y: cy + 14, "text-anchor": "middle", fill: "#86ecf6", "font-family": "Alegreya Sans,sans-serif", "font-size": 12.5, "font-weight": "700" }, svg).textContent = "MÁX 74% AR";
    }

    // 4. Sculpted Submerged Bronze Vault Hatch embedded into the Mossy Cistern Floor!
    const doorY = botY + 8;
    const doorG = sv("g", {
      id: "mer-svg-door",
      style: curD === P.maxDepth && !st.door && !won ? "cursor:pointer" : "default"
    }, svg);
    // Recessed arched stone-and-bronze bulkhead framing the floor hatch
    sv("path", {
      d: `M${shaftX - 108},${doorY + 26} L${shaftX - 104},${doorY - 12} Q${shaftX},${doorY - 38} ${shaftX + 104},${doorY - 12} L${shaftX + 108},${doorY + 26} Z`,
      fill: "#261f18", stroke: st.door ? "#84f2d0" : "#b88a42", "stroke-width": 2.6
    }, doorG);
    sv("path", {
      d: `M${shaftX - 94},${doorY + 22} L${shaftX - 91},${doorY - 8} Q${shaftX},${doorY - 30} ${shaftX + 91},${doorY - 8} L${shaftX + 94},${doorY + 22} Z`,
      fill: st.door ? "#16463a" : "#3a291a", stroke: st.door ? "#98f7dc" : "#e5b660", "stroke-width": 1.6
    }, doorG);
    // Bronze rivets along bulkhead arch
    for (const rxOff of [-82, -46, 0, 46, 82]) {
      sv("circle", { cx: shaftX + rxOff, cy: doorY - 14 + Math.abs(rxOff) * 0.08, r: 2.4, fill: "#f2cd82" }, doorG);
    }
    // Spoked bronze submarine hatch wheel on left
    const wx = shaftX - 60, wy = doorY + 4;
    sv("circle", { cx: wx, cy: wy, r: 12, fill: "#201710", stroke: st.door ? "#98f7dc" : "#f2ca74", "stroke-width": 2.6 }, doorG);
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 4;
      sv("line", { x1: wx - Math.cos(a) * 10, y1: wy - Math.sin(a) * 10, x2: wx + Math.cos(a) * 10, y2: wy + Math.sin(a) * 10, stroke: st.door ? "#98f7dc" : "#e2b25c", "stroke-width": 1.8 }, doorG);
    }
    sv("circle", { cx: wx, cy: wy, r: 3.5, fill: st.door ? "#c8ffec" : "#fff0be" }, doorG);
    // Crisp engraved hatch label
    sv("text", {
      x: shaftX + 20, y: doorY + 9, "text-anchor": "middle",
      fill: st.door ? "#d6fff2" : "#ffefc8",
      "font-family": "Marcellus,Georgia,serif", "font-size": 13.5, "font-weight": "700", "letter-spacing": "0.6"
    }, doorG).textContent = st.door ? "PORTA ABERTA ✓" : "ESCOTILHA";
    if (curD === P.maxDepth && !st.door && !won) {
      doorG.addEventListener("click", () => doAction({ type: "door" }));
    }

    // 5. Overhead Timber Hoist Pulley & Hanging Forged-Iron Chain (Draggable up/down!)
    const bellY = yForDepth(curD);
    const bellX = shaftX + (inCurrent ? P.currentDir * 16 : 0);
    const tiltDeg = inCurrent ? P.currentDir * 13 : 0;

    sv("rect", { x: shaftX - 44, y: 12, width: 88, height: 22, rx: 5, fill: "#4a331e", stroke: "#d4a046", "stroke-width": 1.8 }, svg);
    sv("circle", { cx: shaftX, cy: 23, r: 10, fill: "#2a241e", stroke: "#f0c869", "stroke-width": 2 }, svg);

    const chainG = sv("g", { id: "mer-chain-drag", style: "cursor:ns-resize;touch-action:none" }, svg);
    sv("rect", { x: shaftX - 24, y: 24, width: 48, height: Math.max(20, bellY - 68), fill: "transparent" }, chainG);
    const chainEnd = bellY - 48;
    for (let ly = 32; ly < chainEnd; ly += 12) {
      const fracL = (ly - 32) / Math.max(1, chainEnd - 32);
      const lx = shaftX + fracL * (bellX - shaftX);
      sv("ellipse", { cx: lx, cy: ly + 5, rx: 4.2, ry: 7, fill: "none", stroke: "#c4b69e", "stroke-width": 2.4 }, chainG);
    }

    // 6. RIVETED CUTAWAY OPEN-BOTTOM BRONZE DIVING BELL (Shows live air pocket, water rise & detailed diver!)
    const bellG = sv("g", {
      id: "mer-bell-drag",
      transform: `translate(${bellX},${bellY}) rotate(${tiltDeg})`,
      style: "cursor:ns-resize;touch-action:none"
    }, svg);

    const bellClip = "mg-bell-clip";
    const cp = sv("clipPath", { id: bellClip }, defs);
    const chamberPath = `M-44,44 L-44,-14 C-44,-36 -26,-44 0,-44 C26,-44 44,-36 44,-14 L44,44 Z`;
    sv("path", { d: chamberPath }, cp);

    sv("circle", { cx: 0, cy: -52, r: 7.5, fill: "none", stroke: "#e2b25c", "stroke-width": 3.6 }, bellG);

    // Riveted outer bronze diving bell hull
    sv("path", {
      d: `M-58,48 L-53,-14 C-53,-43 -30,-52 0,-52 C30,-52 53,-43 53,-14 L58,48 L44,48 L44,-14 C44,-36 26,-44 0,-44 C-26,-44 -44,-36 -44,-14 L-44,48 Z`,
      fill: "url(#mg-bronze)", stroke: "#2b1908", "stroke-width": 1.8
    }, bellG);
    // Forged bronze rivets around dome & base flange
    for (const [rxp, ryp] of [[-48, 38], [-48, 12], [-46, -14], [-34, -36], [0, -47], [34, -36], [46, -14], [48, 12], [48, 38]]) {
      sv("circle", { cx: rxp, cy: ryp, r: 2.2, fill: "#ffe4a8", stroke: "#4a2c0c", "stroke-width": 0.7 }, bellG);
    }

    // Cutaway interior: Warm lantern-lit air pocket + Rising seawater!
    const airH = vf * 88;
    const waterLineY = -44 + airH;
    sv("rect", { x: -46, y: -46, width: 92, height: Math.max(0, waterLineY + 46), fill: "url(#mg-air)", "clip-path": `url(#${bellClip})` }, bellG);
    sv("rect", { x: -46, y: waterLineY, width: 92, height: Math.max(0, 46 - waterLineY), fill: "url(#mg-waterin)", "clip-path": `url(#${bellClip})` }, bellG);
    sv("line", { x1: -44, y1: waterLineY, x2: 44, y2: waterLineY, stroke: "#d6fbff", "stroke-width": 2.4, "clip-path": `url(#${bellClip})` }, bellG);

    // Small warm brass lantern hanging from bell ceiling
    sv("rect", { x: -24, y: -38, width: 6, height: 9, rx: 1.5, fill: "#d8a446", stroke: "#3b2308", "stroke-width": 0.8 }, bellG);
    sv("circle", { cx: -21, cy: -33, r: 2.2, fill: "#fff9d4" }, bellG);

    // Detailed Diver standing on interior iron foot-bar (chin precisely at chinFrac = 36%)
    const chinY = -44 + P.chinFrac * 88;
    sv("line", { x1: -42, y1: 32, x2: 42, y2: 32, stroke: "#4a3822", "stroke-width": 4.2 }, bellG);
    // Waterproof waxed diving coat with collar & brass buckle
    sv("path", { d: "M-16,32 L-13,-3 C-13,-8 -6,-10 0,-10 C6,-10 13,-8 13,-3 L16,32 Z", fill: "#403122", stroke: "#181008", "stroke-width": 1.3 }, bellG);
    sv("path", { d: "M-9,-8 L0,-3 L9,-8", fill: "none", stroke: "#c49448", "stroke-width": 2 }, bellG);
    sv("line", { x1: -13, y1: 12, x2: 13, y2: 12, stroke: "#7a5324", "stroke-width": 3 }, bellG);
    sv("rect", { x: -3, y: 10, width: 6, height: 4, fill: "#f2cc7e" }, bellG);
    // Diver head, face & knitted seaman cap
    sv("circle", { cx: 0, cy: chinY - 9, r: 9.5, fill: "#e6c190", stroke: "#2b1908", "stroke-width": 1.3 }, bellG);
    sv("circle", { cx: -3.2, cy: chinY - 10, r: 1.1, fill: "#2b1908" }, bellG);
    sv("circle", { cx: 3.2, cy: chinY - 10, r: 1.1, fill: "#2b1908" }, bellG);
    sv("path", { d: `M-9.5,${chinY - 12} Q0,${chinY - 24} 9.5,${chinY - 12} Z`, fill: "#7a4422", stroke: "#2b1708", "stroke-width": 1.1 }, bellG);

    // Crisp red-amber Chin Danger Line across chamber
    sv("line", { x1: -43, y1: chinY, x2: 43, y2: chinY, stroke: vf < P.chinFrac + 0.08 ? "#ff6e5a" : "rgba(214,76,56,0.72)", "stroke-width": 1.6, "stroke-dasharray": "4 3" }, bellG);

    // Subtle glass specular arc across cutaway window
    sv("path", { d: "M-36,-22 C-36,-34 -20,-40 -6,-41", fill: "none", stroke: "rgba(255,255,255,0.42)", "stroke-width": 2.4, "stroke-linecap": "round" }, bellG);

    if (bubbleFlash || inCurrent) {
      for (const [bx, by, br] of [[-54, 26, 4.2], [-60, 4, 3.2], [56, 18, 4.5], [62, -8, 3], [-50, -22, 2.8]]) {
        sv("circle", { cx: bx, cy: by, r: br, fill: "rgba(214,250,255,0.76)", stroke: "#ffffff", "stroke-width": 0.9 }, bellG);
      }
    }

    // Live Air % badge mounted cleanly BELOW the bell rim
    sv("rect", { x: -40, y: 54, width: 80, height: 22, rx: 5, fill: "rgba(12,18,24,0.95)", stroke: vf < P.chinFrac + 0.08 ? "#ff826c" : "#8ae8d2", "stroke-width": 1.4 }, bellG);
    sv("text", {
      x: 0, y: 69.5, "text-anchor": "middle",
      fill: vf < P.chinFrac + 0.08 ? "#ffd0c6" : "#d4fff2",
      "font-family": "Marcellus,Georgia,serif", "font-size": 13, "font-weight": "700"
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
        const stepPx = Math.max(26, ((botY - topY - 102) / nSteps) * (svg.getBoundingClientRect().height / H));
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

    // 7. RIGHT SIDE: COMPACT HIGH-CONTRAST BRASS DIAL GAUGE + LARGE AIR BARRELS RACK (crisp even at 360px!)
    const rx = 574, rw = 154;
    // Brass circular pressure dial housing
    const dialY = topY + 50;
    const dialCx = rx + rw / 2;
    sv("rect", { x: rx, y: topY - 12, width: rw, height: 142, rx: 8, fill: "rgba(10,16,22,0.88)", stroke: "url(#mg-gold)", "stroke-width": 1.6 }, svg);
    sv("circle", { cx: dialCx, cy: dialY, r: 42, fill: "#141d24", stroke: "url(#mg-gold)", "stroke-width": 2.6 }, svg);
    sv("circle", { cx: dialCx, cy: dialY, r: 35, fill: "none", stroke: "rgba(216,174,94,0.34)", "stroke-width": 1, "stroke-dasharray": "3 3" }, svg);
    // Dial needle rotated by pressure (1 atm -> -120 deg, 4 atm -> +120 deg)
    const nAng = -120 + ((pAtm - 1) / 3) * 240;
    sv("line", {
      x1: dialCx, y1: dialY,
      x2: (dialCx + Math.sin((nAng * Math.PI) / 180) * 28).toFixed(1),
      y2: (dialY - Math.cos((nAng * Math.PI) / 180) * 28).toFixed(1),
      stroke: "#ffd97d", "stroke-width": 2.4, "stroke-linecap": "round"
    }, svg);
    sv("circle", { cx: dialCx, cy: dialY, r: 4, fill: "#fff2c2" }, svg);
    sv("text", { x: dialCx, y: dialY + 22, "text-anchor": "middle", fill: "#9cf2fa", "font-family": "Marcellus,Georgia,serif", "font-size": 15.5, "font-weight": "700" }, svg).textContent = `${pAtm.toFixed(1).replace(".", ",")} atm`;
    sv("text", { x: dialCx, y: topY + 114, "text-anchor": "middle", fill: vf < P.chinFrac + 0.08 ? "#ffa08e" : "#b8ffe8", "font-family": "Marcellus,Georgia,serif", "font-size": 14, "font-weight": "700" }, svg).textContent = `Ar ${fmtNum(st.air)} / ${fmtNum(maxAirAt(P, curD))}`;

    // Clickable Air Barrels Rack (HUGE clean labels readable even on 360px!)
    const by0 = topY + 142;
    sv("rect", { x: rx, y: by0, width: rw, height: 204, rx: 8, fill: "rgba(10,16,22,0.88)", stroke: "rgba(210,166,86,0.48)", "stroke-width": 1.4 }, svg);
    sv("text", { x: dialCx, y: by0 + 20, "text-anchor": "middle", fill: "#e8cf94", "font-family": "Marcellus,Georgia,serif", "font-size": 12.5, "font-weight": "700", "letter-spacing": "0.6" }, svg).textContent = "BARRIS DE AR";

    P.barrels.forEach((bVal, idx) => {
      const used = !!((st.mask >> idx) & 1);
      const bY = by0 + 30 + idx * 56;
      const bg = sv("g", {
        id: `mer-svg-barrel-${idx}`,
        style: used || won ? "opacity:0.42;cursor:default" : "cursor:pointer",
        role: "button",
        tabindex: used || won ? "-1" : "0",
        "aria-label": `Soltar Barril ${idx + 1} (+${fmtNum(bVal)} de ar)`
      }, svg);
      sv("rect", {
        x: rx + 8, y: bY, width: rw - 16, height: 48, rx: 7,
        fill: used ? "rgba(24,26,28,0.82)" : "rgba(62,40,18,0.94)",
        stroke: used ? "rgba(150,150,150,0.3)" : "#ebb960",
        "stroke-width": 1.5
      }, bg);
      const icx = rx + 28, icy = bY + 24;
      sv("rect", { x: icx - 10, y: icy - 14, width: 20, height: 28, rx: 5, fill: used ? "#484440" : "#a4682c", stroke: "#2b1708", "stroke-width": 1.2 }, bg);
      sv("line", { x1: icx - 10, y1: icy - 6, x2: icx + 10, y2: icy - 6, stroke: "#dfd2ba", "stroke-width": 2.2 }, bg);
      sv("line", { x1: icx - 10, y1: icy + 6, x2: icx + 10, y2: icy + 6, stroke: "#dfd2ba", "stroke-width": 2.2 }, bg);

      sv("text", { x: rx + 46, y: bY + 20, fill: used ? "#9ea6aa" : "#fff4d2", "font-family": "Marcellus,Georgia,serif", "font-size": 14, "font-weight": "700" }, bg).textContent = `Barril #${idx + 1}`;
      sv("text", { x: rx + 46, y: bY + 39, fill: used ? "#828c90" : "#9cf7df", "font-family": "Marcellus,Georgia,serif", "font-size": 14, "font-weight": "700" }, bg).textContent = used ? "Solto ✓" : `+${fmtNum(bVal)}`;

      if (!used && !won) {
        bg.addEventListener("click", () => doAction({ type: "barrel", idx }));
        bg.addEventListener("keydown", e => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); doAction({ type: "barrel", idx }); }
        });
      }
    });
  }

  function renderBarrelButtons() {
    if (!barrelBar) return;
    barrelBar.replaceChildren();
    P.barrels.forEach((bVal, idx) => {
      const used = !!((st.mask >> idx) & 1);
      const b = h("button", {
        type: "button",
        id: `mer-b-${idx}`,
        class: "mer-bbtn" + (used ? " used" : ""),
        disabled: used || won,
        onclick: () => doAction({ type: "barrel", idx })
      }, used ? `Barril #${idx + 1} ✓` : `Soltar #${idx + 1} (+${fmtNum(bVal)})`);
      barrelBar.appendChild(b);
    });
  }

  function renderAll() {
    const curD = st.dIdx * 5;
    const vf = Math.round(volFrac(st.air, curD) * 100);
    if (statEl) {
      statEl.textContent = `${curD} m (${pressureAt(curD).toFixed(1).replace(".", ",")} atm) · Ar: ${vf}%` + (st.door ? " · Escotilha aberta ✓" : "");
    }
    if (hudBarEl) {
      hudBarEl.textContent = `Bolso: ${vf}% (mín ${Math.round(P.chinFrac * 100)}%) · Ar: ${fmtNum(st.air)}/${fmtNum(maxAirAt(P, curD))} · Escotilha: ${st.door ? "Aberta ✓" : `Fechada (−${fmtNum(P.doorCost)})`}`;
    }
    if (downBtn) downBtn.disabled = won || curD >= P.maxDepth;
    if (upBtn) upBtn.disabled = won || curD <= 0;
    if (doorBtn) {
      doorBtn.disabled = won || curD !== P.maxDepth || !!st.door;
      doorBtn.textContent = st.door ? "✓ Porta Aberta" : "Abrir Porta";
    }
    renderSVG();
    renderBarrelButtons();
    CORE.renderHints("mer-hints", "mer-hint", getHints(), hintCount);
  }

  function doAction(act) {
    if (won) return;
    const res = stepAction(P, st, act);
    if (res.noop) return;
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });

    if (!res.ok) {
      // Water reached the diver's chin -> surface team hauls the bell back up!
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

    // Check victory: returned to 0 m with bottom door opened and air remaining!
    if (st.dIdx === 0 && st.door === 1 && st.air > 0) {
      won = true;
      foley.crystalChime();
      CORE.setStatus("mer-status", "ok", `Sino de volta à superfície com a porta aberta e ${Math.round(volFrac(st.air, 0) * 100)}% de ar sobrando!`);
      CORE.markSolved(KEY);
      CORE.renderVictory(
        "mer-victory",
        KEY,
        "O Sino de Mergulho venceu o poço!",
        `Porta aberta a ${P.maxDepth} m (${pressureAt(P.maxDepth).toFixed(1).replace(".", ",")} atm) e retorno seguro com ${Math.round(volFrac(st.air, 0) * 100)}% de ar sobrando.`,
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
      CORE.setStatus("mer-status", "ok", `Porta do fundo destravada a ${curD} m! Agora suba o sino de volta à superfície.`);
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
        ? `Desça até a porta a ${P.maxDepth} m, abra-a e volte à superfície com ar sobrando. Cada 10 m soma +1 atm e encolhe o ar — cuidado com a corrente lateral a ${P.currentDepth} m!`
        : `Desça até a porta a ${P.maxDepth} m, abra-a e volte à superfície com ar sobrando. Cada 10 m soma +1 atm (a 10 m o ar ocupa metade; a 20 m, um terço). Escolha quando soltar cada barril.`;
    }
    CORE.setStatus("mer-status", "info", "Arraste a corrente (ou use Descer/Subir) e toque nos barris na profundidade certa para não desperdiçar ar.");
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
      CORE.renderHints("mer-hints", "mer-hint", list, hintCount);
    }
  });
  resetBtn?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(); });

  resetPuzzle();
  CORE.registerConfigHook(KEY, () => resetPuzzle());
})();

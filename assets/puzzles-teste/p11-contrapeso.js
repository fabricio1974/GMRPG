/* ============================================================================
   PUZZLE 11: O CONTRAPESO (contrapeso · Masmorras)
   Padrão Museológico Astrolábio — Poço de Elevador Emoldurado (`bg-contrapeso-poco.jpg`)
   - Moldura pesada em carvalho envelhecido (`#pat-oak`) com cantoneiras de ferro rebitadas.
   - Física exata de talha composta com roldanas móveis em bronze (`#pat-bronze`):
     * N1: 1 roldana móvel (2 ramos sustentando a cabine -> MA = 2 -> contrapeso = Peso / 2)
     * N2: 2 roldanas móveis em série (talha composta -> MA = 4 -> contrapeso = Peso / 4)
     * N3: 2 roldanas móveis (MA = 4) + viajante com lanterna entra na cabine no meio da
       troca de corda e aumenta o peso, exigindo recalcular o contrapeso!
   - A cada passo, algo precisa segurar a cabine: a trava da cabine, a corda
     velha, OU a corda nova com contrapeso solto e exatamente equilibrado.
   - Verificado por resolvedor BFS de espaço de estados (500 seeds × 3 níveis).
   ============================================================================ */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;

  const { $, sv, foley, mulberry32, hashSeed } = CORE;
  const KEY = "contrapeso";
  const W = 900;
  const H = 660;
  const FR = 24; // Outer weathered-oak & riveted-iron museum frame thickness

  // Aligned directly onto the painted timber shaft bays of bg-contrapeso-poco.jpg inside FR..W-FR
  const CAB_X = 332;
  const PILLAR_X = 522;
  const CW_X = 636;
  const BEAM_Y = 78;

  function weightSum(pool, mask) {
    let s = 0;
    for (let i = 0; i < pool.length; i++) if (mask & (1 << i)) s += pool[i];
    return s;
  }

  function isCabinSupported(st, data) {
    if (st.cabLock) return true;
    const curW = data.cabinWeight + (st.passIn ? data.passengerWeight : 0);
    const reqCW = curW / data.ma;
    const cw = weightSum(data.weights, st.cwMask);
    if (st.oldRope && !st.passIn) return true;
    // Cesto travado = ponta da corda presa: a corda nova segura a cabine sozinha
    if (st.newRope && st.cwLock) return true;
    if (st.newRope && !st.cwLock && cw === reqCW) return true;
    return false;
  }

  function isWinState(st, data) {
    const curW = data.cabinWeight + (st.passIn ? data.passengerWeight : 0);
    const reqCW = curW / data.ma;
    const cw = weightSum(data.weights, st.cwMask);
    if (data.hasPassenger && !st.passIn) return false;
    return st.newRope && !st.oldRope && !st.cabLock && !st.cwLock && cw === reqCW;
  }

  // Exact BFS Solver over safe zero-slip state transitions (also drives dynamic Hint 3!)
  function solveContrapeso(data, startState = null) {
    const init = startState || {
      cabLock: false,
      cwLock: true,
      oldRope: true,
      newRope: false,
      passIn: false,
      cwMask: data.startCwMask
    };

    const keyOf = s => `${+s.cabLock}${+s.cwLock}${+s.oldRope}${+s.newRope}${+s.passIn}:${s.cwMask}`;
    const q = [init];
    const parent = new Map([[keyOf(init), null]]);
    const actionOf = new Map();

    const tryNext = (cur, nxt, label) => {
      const s2 = { ...nxt };
      if (data.hasPassenger && !s2.passIn && s2.newRope && !s2.oldRope) {
        s2.passIn = true;
      }
      if (!isCabinSupported(s2, data)) return;
      const k = keyOf(s2);
      if (parent.has(k)) return;
      parent.set(k, keyOf(cur));
      actionOf.set(k, label);
      q.push(s2);
    };

    while (q.length) {
      const cur = q.shift();
      if (isWinState(cur, data)) {
        const path = [];
        let k = keyOf(cur);
        while (actionOf.has(k)) {
          path.push(actionOf.get(k));
          k = parent.get(k);
        }
        return path.reverse();
      }
      tryNext(cur, { ...cur, cabLock: !cur.cabLock }, cur.cabLock ? "Solte a Trava da Cabine" : "Trave a Cabine");
      tryNext(cur, { ...cur, cwLock: !cur.cwLock }, cur.cwLock ? "Solte a Trava do Cesto" : "Trave o Cesto");
      if (!cur.newRope) {
        tryNext(cur, { ...cur, newRope: true }, "Passe e amarre a Corda Nova nas roldanas");
      }
      if (cur.oldRope) {
        tryNext(cur, { ...cur, oldRope: false }, "Solte a Corda Velha");
      }
      if (cur.cwLock || !cur.newRope || cur.cabLock) {
        for (let i = 0; i < data.weights.length; i++) {
          const adding = !(cur.cwMask & (1 << i));
          tryNext(
            cur,
            { ...cur, cwMask: cur.cwMask ^ (1 << i) },
            `${adding ? "Coloque" : "Retire"} o peso de ${data.weights[i]} kg no cesto`
          );
        }
      }
    }
    return null;
  }

  function generateContrapeso(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `contrapeso:n${nivel}`));
    const pulleys = nivel === 1 ? 1 : 2;
    const ma = pulleys === 1 ? 2 : 4;
    const hasPassenger = nivel === 3;

    let cabinWeight, passengerWeight = 0;
    if (nivel === 1) {
      const opts = [60, 80, 90, 100, 110, 120, 130, 140];
      cabinWeight = opts[Math.floor(rng() * opts.length)];
    } else if (nivel === 2) {
      const opts = [80, 100, 120, 140, 160, 180, 200, 220];
      cabinWeight = opts[Math.floor(rng() * opts.length)];
    } else {
      const cabOpts = [80, 100, 120, 140, 160];
      const passOpts = [40, 60, 80, 100];
      cabinWeight = cabOpts[Math.floor(rng() * cabOpts.length)];
      passengerWeight = passOpts[Math.floor(rng() * passOpts.length)];
    }

    const reqInit = cabinWeight / ma;
    const reqFinal = (cabinWeight + passengerWeight) / ma;

    const weights = [];
    const maxSingle = Math.max(5, Math.floor((reqFinal - 5) / 5) * 5);
    const greedy = [35, 30, 25, 20, 15, 10, 5].filter(v => v <= maxSingle);
    let rem = reqFinal;
    for (const g of greedy) {
      if (rem >= g) {
        weights.push(g);
        rem -= g;
      }
    }
    while (rem >= 5) { weights.push(5); rem -= 5; }

    const distractors = [5, 10, 15, 20, 25, 30, 35].filter(v => v !== reqFinal);
    for (let i = distractors.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [distractors[i], distractors[j]] = [distractors[j], distractors[i]];
    }
    for (const b of distractors) {
      if (weights.length >= 6) break;
      if (!weights.includes(b)) weights.push(b);
    }
    while (weights.length < 5) weights.push(5);
    weights.sort((a, b) => a - b);

    return {
      nivel,
      pulleys,
      ma,
      hasPassenger,
      cabinWeight,
      passengerWeight,
      reqInit,
      reqFinal,
      weights,
      startCwMask: 0
    };
  }

  // Register headless seed test harness BEFORE DOM checks
  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__[KEY] = (seed, nivel) => {
      const d = generateContrapeso(seed, nivel);
      const sol = solveContrapeso(d);
      return {
        ok: !!sol && sol.length >= 4,
        sig: `${d.cabinWeight}+${d.passengerWeight}/${d.ma}|${d.weights.join(",")}|m${d.startCwMask}`
      };
    };
  }

  const svg = $("ctp-svg");
  const actionsEl = $("ctp-actions");
  const weightsEl = $("ctp-weights");
  const sealsEl = $("ctp-seals");
  if (!svg) return;

  let cfg = CORE.getConfig(KEY);
  let data = null;
  let state = null;
  let slips = 0;
  let hintCount = 0;
  let won = false;
  let touches = 0;

  function currentCabinW() {
    return data.cabinWeight + (state.passIn ? data.passengerWeight : 0);
  }
  function currentBasketW() {
    return weightSum(data.weights, state.cwMask);
  }

  function getHints() {
    const sol = solveContrapeso(data, state);
    const nextStep = sol && sol.length ? sol[0] : "Confira o equilíbrio e solte todas as travas.";
    return [
      data.pulleys === 1
        ? "Uma roldana móvel divide a força da cabine por 2. Trave a cabine antes de soltar a corda velha."
        : "Duas roldanas móveis em série dividem a força por 2 e depois por 2 de novo (÷ 4). Trave a cabine antes de mexer nas cordas.",
      `O cesto do contrapeso precisa somar exatamente o peso da cabine dividido por ${data.ma}, e ambas as travas devem ficar soltas no final.`,
      `Próximo passo seguro neste momento: ${nextStep}.`
    ];
  }

  function triggerSlip(reason) {
    slips++;
    foley.stoneCrack();
    state.cabLock = true;
    if (slips >= 3) {
      CORE.setStatus("ctp-status", "err", `${reason} Terceiro deslize — o elevador desceu ao fundo e o trabalho recomeçou!`);
      setTimeout(() => resetPuzzle(true), 650);
    } else {
      CORE.setStatus("ctp-status", "err", `${reason} A cabine desceu um palmo e a trava de segurança agarrou! (${slips}/3 deslizes)`);
    }
  }

  function applyAction(mutator, okMsg) {
    if (won) return;
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });

    const next = mutator({ ...state });
    if (!next) return;

    let passengerJustEntered = false;
    if (data.hasPassenger && !next.passIn && next.newRope && !next.oldRope) {
      next.passIn = true;
      passengerJustEntered = true;
    }

    state = next;

    if (!isCabinSupported(state, data)) {
      const reason = passengerJustEntered
        ? `Um viajante entrou na cabine (+${data.passengerWeight} kg) com ela destravada!`
        : "A cabine ficou sem sustentação equilibrada!";
      triggerSlip(reason);
      renderAll();
      return;
    }

    if (isWinState(state, data)) {
      won = true;
      foley.crystalChime();
      CORE.markSolved(KEY);
      CORE.setStatus("ctp-status", "ok", `Cabine equilibrada na corda nova (${currentCabinW()} kg ÷ ${data.ma} = ${currentBasketW()} kg) com todas as travas soltas!`);
      CORE.renderVictory(
        "ctp-victory", KEY,
        "Corda Trocada com Segurança!",
        `A cabine de ${currentCabinW()} kg ficou suspensa na corda nova com contrapeso exato de ${currentBasketW()} kg (vantagem mecânica ${data.ma}:1) e ${slips} deslizes.`,
        () => resetPuzzle(false),
        { touches, hints: hintCount }
      );
      renderAll();
      return;
    }

    if (passengerJustEntered) {
      foley.stoneThud();
      CORE.setStatus("ctp-status", "info", `Atenção! Um viajante entrou na cabine (+${data.passengerWeight} kg → total ${currentCabinW()} kg). Recalcule o contrapeso antes de destravar!`);
    } else {
      CORE.setStatus("ctp-status", "info", okMsg);
    }
    renderAll();
  }

  function onToggleCabLock() {
    foley.ratchetClick();
    applyAction(
      s => ({ ...s, cabLock: !s.cabLock }),
      !state.cabLock ? "Trava da cabine engatada — a cabine está firme nos trilhos." : "Trava da cabine solta!"
    );
  }
  function onToggleCwLock() {
    foley.ratchetClick();
    applyAction(
      s => ({ ...s, cwLock: !s.cwLock }),
      !state.cwLock ? "Trava do cesto engatada — ajuste os pesos sem puxar a corda." : "Trava do cesto solta — o contrapeso agora tensiona a talha."
    );
  }
  function onToggleOldRope() {
    if (!state.oldRope) return;
    foley.paperLift();
    applyAction(
      s => ({ ...s, oldRope: false }),
      "Corda velha desamarrada e recolhida."
    );
  }
  function onToggleNewRope() {
    if (state.newRope) return;
    foley.stoneGrind();
    applyAction(
      s => ({ ...s, newRope: true }),
      `Corda nova passada ${data.pulleys === 1 ? "pela roldana móvel (÷2)" : "pelas duas roldanas móveis em série (÷4)"} e amarrada ao cesto.`
    );
  }
  function onToggleWeight(idx) {
    if (won) return;
    const adding = !(state.cwMask & (1 << idx));
    foley.bronzeClink(adding ? 0.95 : 1.15);
    applyAction(
      s => ({ ...s, cwMask: s.cwMask ^ (1 << idx) }),
      `${adding ? "Lingote de " + data.weights[idx] + " kg colocado no cesto" : "Lingote de " + data.weights[idx] + " kg retirado do cesto"} (cesto: ${weightSum(data.weights, state.cwMask ^ (1 << idx))} kg).`
    );
  }

  // Sculpted Museum Shadowbox Frame (matching Astrolábio / Pipas / Tampa / Sinos / Escoras)
  function drawMuseumFrame(parent) {
    const fg = sv("g", {}, parent);
    // Mitered weathered oak outer frame rails using real #pat-oak texture
    const rails = [
      `M 0 0 L ${W} 0 L ${W - FR} ${FR} L ${FR} ${FR} Z`,
      `M 0 ${H} L ${W} ${H} L ${W - FR} ${H - FR} L ${FR} ${H - FR} Z`,
      `M 0 0 L ${FR} ${FR} L ${FR} ${H - FR} L 0 ${H} Z`,
      `M ${W} 0 L ${W - FR} ${FR} L ${W - FR} ${H - FR} L ${W} ${H} Z`
    ];
    rails.forEach((d, idx) => {
      sv("path", { d, fill: "url(#pat-oak)", stroke: "#180f07", "stroke-width": "1.6" }, fg);
      sv("path", { d, fill: idx === 0 ? "rgba(255,214,148,0.14)" : idx === 1 ? "rgba(8,4,2,0.44)" : idx === 2 ? "rgba(255,210,145,0.08)" : "rgba(8,4,2,0.32)" }, fg);
    });
    // Outer dark iron bevel & inner recessed shadowbox molding
    sv("rect", { x: 1, y: 1, width: W - 2, height: H - 2, fill: "none", stroke: "#5c3d1e", "stroke-width": "2" }, fg);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2, fill: "none", stroke: "#0d0804", "stroke-width": "3.2" }, fg);
    sv("rect", { x: FR - 2.5, y: FR - 2.5, width: W - FR * 2 + 5, height: H - FR * 2 + 5, fill: "none", stroke: "rgba(218,174,104,0.34)", "stroke-width": "1.2" }, fg);

    // Heavy forged-iron corner brackets with sculpted 3D rivets
    const corners = [
      [0, 0, 1, 1],
      [W, 0, -1, 1],
      [0, H, 1, -1],
      [W, H, -1, -1]
    ];
    corners.forEach(([cx, cy, sx, sy]) => {
      const cg = sv("g", { transform: `translate(${cx},${cy}) scale(${sx},${sy})` }, fg);
      sv("path", {
        d: "M 0 0 L 58 0 L 58 24 L 24 24 L 24 58 L 0 58 Z",
        fill: "url(#ctp-iron)", stroke: "#14100c", "stroke-width": "1.5"
      }, cg);
      sv("path", {
        d: "M 2 2 L 56 2 L 56 22 L 22 22 L 22 56 L 2 56 Z",
        fill: "none", stroke: "rgba(216,184,132,0.28)", "stroke-width": "1.1"
      }, cg);
      [[12, 12], [44, 12], [12, 44]].forEach(([rx, ry]) => {
        sv("circle", { cx: rx + 1, cy: ry + 1.2, r: 4.1, fill: "rgba(0,0,0,0.65)" }, cg);
        sv("circle", { cx: rx, cy: ry, r: 3.8, fill: "url(#ctp-bronze-sheen)", stroke: "#281909", "stroke-width": "1.1" }, cg);
        sv("circle", { cx: rx - 1.1, cy: ry - 1.1, r: 1.2, fill: "#fff2c6", opacity: "0.75" }, cg);
      });
    });

    // Mid-rail hammered iron rivets
    [[W / 2, 12], [W / 2, H - 12], [12, H / 2], [W - 12, H / 2]].forEach(([rx, ry]) => {
      sv("circle", { cx: rx + 0.8, cy: ry + 1, r: 3.6, fill: "rgba(0,0,0,0.6)" }, fg);
      sv("circle", { cx: rx, cy: ry, r: 3.2, fill: "url(#ctp-iron)", stroke: "#8f7d64", "stroke-width": "1" }, fg);
    });
  }

  // Sculpted Painted Bronze Pulley Sheave with Bolted Iron Clevis Yoke
  function drawPulleyWheel(parent, x, y, r, opts = {}) {
    const { badge = "", badgePos = "bottom", hangerTop = null, hookBottom = false } = opts;
    const g = sv("g", { transform: `translate(${x}, ${y})`, filter: "url(#f-cast-shadow)" }, parent);

    // Optional bolted vertical iron bracket up to timber beam
    if (hangerTop !== null) {
      const dh = y - hangerTop;
      sv("rect", { x: -13, y: -dh - 10, width: 26, height: 15, rx: 2, fill: "url(#ctp-iron)", stroke: "#9c8868", "stroke-width": "1.2" }, g);
      sv("circle", { cx: -7, cy: -dh - 2.5, r: 2.2, fill: "#e6cfa4" }, g);
      sv("circle", { cx: 7, cy: -dh - 2.5, r: 2.2, fill: "#e6cfa4" }, g);
      sv("rect", { x: -6, y: -dh + 3, width: 12, height: dh + 2, rx: 2, fill: "url(#ctp-iron)", stroke: "#786d60", "stroke-width": "1.1" }, g);
    }

    // Cast shadow & outer grooved bronze rim
    sv("circle", { cx: 1.5, cy: 3, r: r + 2, fill: "rgba(0,0,0,0.58)" }, g);
    sv("circle", { cx: 0, cy: 0, r: r + 1.5, fill: "#38230a", stroke: "#1a0f04", "stroke-width": "1.5" }, g);
    sv("circle", { cx: 0, cy: 0, r: r - 0.5, fill: "url(#pat-bronze)", stroke: "#f3cf80", "stroke-width": "1.6" }, g);
    sv("circle", { cx: 0, cy: 0, r: r - 0.5, fill: "url(#ctp-bronze-sheen)", opacity: "0.42" }, g);

    // Recessed cast-iron spoke well
    sv("circle", { cx: 0, cy: 0, r: r * 0.68, fill: "#20150a", stroke: "#c49144", "stroke-width": "1.4" }, g);
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5 - Math.PI / 2;
      sv("line", {
        x1: 0, y1: 0,
        x2: Math.cos(a) * (r * 0.66), y2: Math.sin(a) * (r * 0.66),
        stroke: "#c49146", "stroke-width": "2.6", "stroke-linecap": "round"
      }, g);
    }

    // Forged-iron U-clevis strap hugging axle
    if (hookBottom) {
      sv("path", {
        d: `M -7 0 L -7 ${r + 14} Q 0 ${r + 22} 7 ${r + 14} L 7 0 Z`,
        fill: "url(#ctp-iron)", stroke: "#9e8e78", "stroke-width": "1.2"
      }, g);
      // Forged iron shackle eye at bottom of movable pulley 2
      sv("circle", { cx: 0, cy: r + 15, r: 5.5, fill: "#18130e", stroke: "#d4ae72", "stroke-width": "2" }, g);
    }

    // Central axle boss & brass rivet
    sv("circle", { cx: 0, cy: 0, r: 6.2, fill: "url(#ctp-iron)", stroke: "#e0ba74", "stroke-width": "1.3" }, g);
    sv("circle", { cx: 0, cy: 0, r: 2.8, fill: "#ffe8ad" }, g);

    // Compact stamped oval bronze ratio medallion (zero floating black rectangle!)
    if (badge) {
      const bx = badgePos === "left" ? -r - 26 : badgePos === "right" ? r + 26 : 0;
      const by = badgePos === "top" ? -r - 15 : badgePos === "bottom" ? r + 17 : 0;
      sv("rect", {
        x: bx - 20, y: by - 10, width: 40, height: 20, rx: 10,
        fill: "url(#pat-bronze)", stroke: "#281808", "stroke-width": "1.5"
      }, g);
      sv("rect", {
        x: bx - 18.5, y: by - 8.5, width: 37, height: 17, rx: 8.5,
        fill: "rgba(22,13,6,0.78)", stroke: "#f0c97a", "stroke-width": "1.1"
      }, g);
      const t = sv("text", {
        x: bx, y: by + 4.5, "text-anchor": "middle",
        fill: "#fff1c8", "font-family": "Marcellus,Georgia,serif",
        "font-size": "12.5", "font-weight": "700"
      }, g);
      t.textContent = badge;
    }
  }

  // Riveted Antique Brass / Verdigris Readout Plaque (replaces flat black web boxes!)
  function drawBrassPlaque(parent, cx, cy, w, h, text, opts = {}) {
    const { pat = "bronze", fontSize = 22, sub = "" } = opts;
    const pg = sv("g", { transform: `translate(${cx - w / 2}, ${cy})`, filter: "url(#f-cast-shadow)" }, parent);
    const fillPat = pat === "verdigris" ? "url(#pat-verdigris)" : "url(#pat-bronze)";
    const rimStroke = pat === "verdigris" ? "#b4e8d6" : pat === "warn" ? "#ffb86e" : "#f0cb7e";
    // Outer cast-metal plate
    sv("rect", { x: 0, y: 0, width: w, height: h, rx: 5, fill: fillPat, stroke: "#1c1208", "stroke-width": "2" }, pg);
    // Dark recessed engraved inner cartouche
    sv("rect", {
      x: 4, y: 4, width: w - 8, height: h - 8, rx: 3,
      fill: pat === "verdigris" ? "rgba(14,34,28,0.82)" : pat === "warn" ? "rgba(58,22,10,0.86)" : "rgba(18,12,7,0.84)",
      stroke: rimStroke, "stroke-width": "1.2"
    }, pg);
    // 4 sculpted brass corner rivets
    [[8.5, 8.5], [w - 8.5, 8.5], [8.5, h - 8.5], [w - 8.5, h - 8.5]].forEach(([rx, ry]) => {
      sv("circle", { cx: rx, cy: ry, r: 2.3, fill: "#f2ce82", stroke: "#281708", "stroke-width": "0.8" }, pg);
    });
    const txt = sv("text", {
      x: w / 2, y: sub ? h * 0.56 : h * 0.68,
      "text-anchor": "middle",
      fill: pat === "verdigris" ? "#d6faee" : pat === "warn" ? "#ffe3bd" : "#fff2ce",
      "font-family": "Marcellus,Georgia,serif",
      "font-size": String(fontSize),
      "font-weight": "700"
    }, pg);
    txt.textContent = text;
    if (sub) {
      const st = sv("text", {
        x: w / 2, y: h - 7,
        "text-anchor": "middle",
        fill: "#d4be92",
        "font-family": "Marcellus,Georgia,serif",
        "font-size": "9.5",
        "letter-spacing": "0.9"
      }, pg);
      st.textContent = sub;
    }
    return pg;
  }

  // Braided 3-layer realistic golden manila rope segment
  function drawBraidedStrand(parent, x1, y1, x2, y2, thick = 5.4) {
    sv("line", { x1: x1 + 1.5, y1: y1 + 2, x2: x2 + 1.5, y2: y2 + 2, stroke: "rgba(0,0,0,0.62)", "stroke-width": String(thick + 4.4), "stroke-linecap": "round" }, parent);
    sv("line", { x1, y1, x2, y2, stroke: "#3b230b", "stroke-width": String(thick + 2.4), "stroke-linecap": "round" }, parent);
    sv("line", { x1, y1, x2, y2, stroke: "#dfae54", "stroke-width": String(thick), "stroke-linecap": "round" }, parent);
    sv("line", { x1, y1, x2, y2, stroke: "#fff0be", "stroke-width": "1.7", "stroke-dasharray": "5 5", "stroke-linecap": "round" }, parent);
  }

  function renderSVG() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);

    // Clip path for interior painted shaft scene
    const cp = sv("clipPath", { id: "ctp-inner-clip" }, defs);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2 }, cp);

    const bronzeSheen = sv("radialGradient", { id: "ctp-bronze-sheen", cx: "32%", cy: "28%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0bc" }, bronzeSheen);
    sv("stop", { offset: "45%", "stop-color": "#c8903a" }, bronzeSheen);
    sv("stop", { offset: "100%", "stop-color": "#45290a" }, bronzeSheen);

    const ironGrad = sv("linearGradient", { id: "ctp-iron", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#6e655c" }, ironGrad);
    sv("stop", { offset: "48%", "stop-color": "#3d3630" }, ironGrad);
    sv("stop", { offset: "100%", "stop-color": "#1a1613" }, ironGrad);

    const ironIngot = sv("linearGradient", { id: "ctp-ingot", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#7b6c5a" }, ironIngot);
    sv("stop", { offset: "42%", "stop-color": "#493e34" }, ironIngot);
    sv("stop", { offset: "100%", "stop-color": "#231d18" }, ironIngot);

    const lanternGlow = sv("radialGradient", { id: "ctp-lan", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(255,214,124,0.56)" }, lanternGlow);
    sv("stop", { offset: "55%", "stop-color": "rgba(255,168,68,0.18)" }, lanternGlow);
    sv("stop", { offset: "100%", "stop-color": "rgba(255,148,40,0)" }, lanternGlow);

    const vig = sv("radialGradient", { id: "ctp-vig", cx: "52%", cy: "46%", r: "68%" }, defs);
    sv("stop", { offset: "52%", "stop-color": "rgba(6,5,4,0)" }, vig);
    sv("stop", { offset: "100%", "stop-color": "rgba(5,4,3,0.52)" }, vig);

    // 1. Clipped Painted Timber Elevator Shaft Backdrop (`bg-contrapeso-poco.jpg`)
    const scene = sv("g", { "clip-path": "url(#ctp-inner-clip)" }, svg);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2, fill: "#100d0a" }, scene);
    sv("image", {
      href: "./assets/puzzles-teste/bg-contrapeso-poco.jpg",
      x: FR, y: FR, width: W - FR * 2, height: H - FR * 2,
      preserveAspectRatio: "xMidYMid slice", opacity: "0.96"
    }, scene);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2, fill: "url(#ctp-vig)" }, scene);

    const dropOffset = slips * 18;
    const cabW = 224;
    const cabH = 192;
    const cabTop = 304 + dropOffset;
    const cwW = 128;
    const cwH = 160;
    const cwTop = 318;

    // 2. Plumb-Vertical Engineering Pulley Geometry (every rope strand tangent & plumb vertical!)
    const r1 = 21;
    const r2 = 19;
    const rFix = 16;
    const p1X = CAB_X + 6;              // Lower Movable Pulley 1 bolted to cabin roof
    const p1Y = cabTop - 38;
    const p2X = p1X + r1;               // Right rim of P1 drops straight up into P2's bottom shackle!
    const p2Y = BEAM_Y + 104;
    const fix1X = data.pulleys === 1 ? p1X + r1 + rFix : p2X + r2 + rFix;
    const fixCwX = CW_X - rFix;         // Right rim of CW crown pulley aligns 100% plumb over CW_X!
    const fixY = BEAM_Y + 34;

    const ropeG = sv("g", {}, scene);

    // Helper: Bolted iron dead-end eye-bolt under the main oak cross-beam
    const drawEyeBolt = (ex, ey) => {
      sv("rect", { x: ex - 7, y: ey - 10, width: 14, height: 11, rx: 2, fill: "url(#ctp-iron)", stroke: "#a89272", "stroke-width": "1.1" }, scene);
      sv("circle", { cx: ex, cy: ey + 6, r: 5.2, fill: "none", stroke: "#c4ab82", "stroke-width": "2.4" }, scene);
    };

    // OLD FRAYED HEMP ROPE (left bay)
    const oldX = CAB_X - 78;
    drawEyeBolt(oldX, BEAM_Y + 6);
    if (state.oldRope) {
      sv("line", { x1: oldX + 2, y1: BEAM_Y + 12, x2: oldX + 2, y2: cabTop + 2, stroke: "rgba(0,0,0,0.6)", "stroke-width": "9" }, ropeG);
      sv("line", { x1: oldX, y1: BEAM_Y + 12, x2: oldX, y2: cabTop + 2, stroke: "#322417", "stroke-width": "7.2" }, ropeG);
      sv("line", { x1: oldX, y1: BEAM_Y + 12, x2: oldX, y2: cabTop + 2, stroke: "#9c8566", "stroke-width": "4.6", "stroke-dasharray": "8 3" }, ropeG);
      // Frayed snapping strands warning!
      const fy = (BEAM_Y + cabTop) * 0.52;
      sv("path", {
        d: `M ${oldX - 3} ${fy - 14} Q ${oldX - 15} ${fy - 22} ${oldX - 18} ${fy - 12}
            M ${oldX + 3} ${fy - 4} Q ${oldX + 16} ${fy + 2} ${oldX + 19} ${fy + 12}
            M ${oldX - 3} ${fy + 10} Q ${oldX - 14} ${fy + 18} ${oldX - 16} ${fy + 26}`,
        fill: "none", stroke: "#dfb176", "stroke-width": "2.1", "stroke-linecap": "round"
      }, ropeG);
      // Clickable weathered riveted brass tag directly on old rope (zero web pill!)
      const oldBtn = sv("g", { id: "ctp-svg-old", style: "cursor:pointer", role: "button", tabindex: "0", "aria-label": "Soltar corda velha" }, scene);
      sv("rect", { x: oldX - 54, y: BEAM_Y + 28, width: 108, height: 34, fill: "transparent" }, oldBtn);
      drawBrassPlaque(oldBtn, oldX, BEAM_Y + 32, 92, 26, "VELHA", { pat: "warn", fontSize: 12.5 });
      oldBtn.addEventListener("click", onToggleOldRope);
    }

    // NEW BRAIDED GOLDEN MANILA ROPE (Coiled on central timber pillar OR physically rigged with 100% plumb-vertical strands!)
    if (state.newRope) {
      if (data.pulleys === 1) {
        drawEyeBolt(p1X - r1, BEAM_Y + 6);
        // Strand 1: top beam anchor straight down to left rim of movable pulley 1
        drawBraidedStrand(ropeG, p1X - r1, BEAM_Y + 12, p1X - r1, p1Y);
        // Bottom wrap around movable pulley 1
        sv("path", {
          d: `M ${p1X - r1} ${p1Y} A ${r1} ${r1} 0 0 0 ${p1X + r1} ${p1Y}`,
          fill: "none", stroke: "#dfae54", "stroke-width": "6"
        }, ropeG);
        // Strand 2: right rim of P1 straight plumb UP to left rim of fixed crown pulley
        drawBraidedStrand(ropeG, p1X + r1, p1Y, fix1X - rFix, fixY);
        // Horizontal top span across shaft over both fixed crown pulleys
        drawBraidedStrand(ropeG, fix1X, fixY - rFix, fixCwX, fixY - rFix);
        // Plumb vertical drop from right rim of CW crown pulley straight into basket shackle!
        drawBraidedStrand(ropeG, CW_X, fixY, CW_X, cwTop + 4);
      } else {
        // TRUE COMPOUND 2-MOVABLE-PULLEY BLOCK (÷2 × ÷2 = ÷4) WITH 100% PLUMB VERTICAL STRANDS!
        // Lower tackle (÷2): beam anchor -> down to P1 left rim -> under P1 -> straight UP into P2 bottom shackle!
        drawEyeBolt(p1X - r1, BEAM_Y + 6);
        drawBraidedStrand(ropeG, p1X - r1, BEAM_Y + 12, p1X - r1, p1Y);
        sv("path", {
          d: `M ${p1X - r1} ${p1Y} A ${r1} ${r1} 0 0 0 ${p1X + r1} ${p1Y}`,
          fill: "none", stroke: "#dfae54", "stroke-width": "6"
        }, ropeG);
        drawBraidedStrand(ropeG, p1X + r1, p1Y, p2X, p2Y + r2 + 15);

        // Upper tackle (÷2): beam anchor -> down to P2 left rim -> under P2 -> straight UP to Fixed Guide Pulley -> across -> plumb down to basket!
        drawEyeBolt(p2X - r2, BEAM_Y + 6);
        drawBraidedStrand(ropeG, p2X - r2, BEAM_Y + 12, p2X - r2, p2Y);
        sv("path", {
          d: `M ${p2X - r2} ${p2Y} A ${r2} ${r2} 0 0 0 ${p2X + r2} ${p2Y}`,
          fill: "none", stroke: "#dfae54", "stroke-width": "6"
        }, ropeG);
        drawBraidedStrand(ropeG, p2X + r2, p2Y, fix1X - rFix, fixY);
        drawBraidedStrand(ropeG, fix1X, fixY - rFix, fixCwX, fixY - rFix);
        drawBraidedStrand(ropeG, CW_X, fixY, CW_X, cwTop + 4);
      }
    } else {
      // Resting guide chain holding upper movable pulley before rigging
      if (data.pulleys === 2) {
        sv("line", { x1: p2X, y1: BEAM_Y + 8, x2: p2X, y2: p2Y - r2, stroke: "#6c6356", "stroke-width": "2.8", "stroke-dasharray": "5 4" }, ropeG);
      }
      // Coiled braided golden manila rope hanging on a forged-iron peg on the central oak pillar!
      const coilG = sv("g", {
        id: "ctp-svg-new",
        transform: `translate(${PILLAR_X}, 256)`,
        style: "cursor:pointer", role: "button", tabindex: "0",
        "aria-label": "Passar corda nova nas roldanas"
      }, scene);
      // Warm lantern invite halo
      sv("circle", { cx: 0, cy: 6, r: 44, fill: "url(#ctp-lan)", opacity: "0.7" }, coilG);
      // Iron wall peg
      sv("rect", { x: -7, y: -32, width: 14, height: 14, rx: 2, fill: "url(#ctp-iron)", stroke: "#c9a870", "stroke-width": "1.2" }, coilG);
      sv("circle", { cx: 0, cy: -25, r: 4.5, fill: "url(#ctp-bronze-sheen)", stroke: "#281706", "stroke-width": "1.1" }, coilG);
      // Multi-loop realistic braided coil with shadow
      sv("ellipse", { cx: 2, cy: 8, rx: 22, ry: 30, fill: "none", stroke: "rgba(0,0,0,0.65)", "stroke-width": "11" }, coilG);
      sv("ellipse", { cx: 0, cy: 6, rx: 22, ry: 30, fill: "none", stroke: "#472b0c", "stroke-width": "10" }, coilG);
      sv("ellipse", { cx: 0, cy: 6, rx: 22, ry: 30, fill: "none", stroke: "#d9a448", "stroke-width": "6.6" }, coilG);
      sv("ellipse", { cx: 0, cy: 6, rx: 14, ry: 22, fill: "none", stroke: "#f5d382", "stroke-width": "4.6" }, coilG);
      sv("ellipse", { cx: 0, cy: 6, rx: 22, ry: 30, fill: "none", stroke: "#fff2c2", "stroke-width": "1.5", "stroke-dasharray": "5 5" }, coilG);
      // Small riveted brass tag beneath coil
      drawBrassPlaque(coilG, 0, 42, 84, 26, "NOVA", { pat: "bronze", fontSize: 12.5 });
      coilG.addEventListener("click", onToggleNewRope);
    }

    // 3. Gleaming Bronze Pulley Sheaves WITH Bolted Iron Hangers (ZERO floating pulleys!)
    drawPulleyWheel(scene, fix1X, fixY, rFix, { hangerTop: BEAM_Y + 4 });
    drawPulleyWheel(scene, fixCwX, fixY, rFix, { hangerTop: BEAM_Y + 4 });

    // Lower Movable Pulley 1 bolted to cabin roof iron yoke
    sv("rect", { x: p1X - 16, y: cabTop - 9, width: 32, height: 11, rx: 2, fill: "url(#ctp-iron)", stroke: "#b89c74", "stroke-width": "1.2" }, scene);
    sv("rect", { x: p1X - 6, y: p1Y, width: 12, height: cabTop - p1Y - 4, fill: "url(#ctp-iron)", stroke: "#9c9082", "stroke-width": "1.1" }, scene);
    drawPulleyWheel(scene, p1X, p1Y, r1, { badge: "÷2", badgePos: "left" });

    // Upper Movable Pulley 2 (N2 & N3) with bottom iron clevis eye catching lower tackle!
    if (data.pulleys === 2) {
      drawPulleyWheel(scene, p2X, p2Y, r2, { badge: "÷2", badgePos: "right", hookBottom: true });
    }

    // 4. HEAVY WEATHERED-OAK & FORGED-IRON ELEVATOR CABIN (Left Bay)
    const cabG = sv("g", { transform: `translate(${CAB_X - cabW / 2}, ${cabTop})`, filter: "url(#f-cast-shadow-deep)" }, scene);
    // Dark slatted timber interior back wall
    sv("rect", { x: 10, y: 12, width: cabW - 20, height: cabH - 22, fill: "#17110b", stroke: "#3b2614", "stroke-width": "2" }, cabG);
    for (let sx = 32; sx < cabW - 20; sx += 28) {
      sv("line", { x1: sx, y1: 14, x2: sx, y2: cabH - 14, stroke: "rgba(104,70,36,0.34)", "stroke-width": "2.4" }, cabG);
    }
    // Warm hanging antique brass lantern illuminating cabin interior
    sv("circle", { cx: 66, cy: 52, r: 78, fill: "url(#ctp-lan)" }, cabG);
    sv("line", { x1: 66, y1: 14, x2: 66, y2: 24, stroke: "#8f7650", "stroke-width": "2" }, cabG);
    sv("rect", { x: 59, y: 24, width: 14, height: 19, rx: 2.5, fill: "url(#pat-bronze)", stroke: "#3c2309", "stroke-width": "1.3" }, cabG);
    sv("rect", { x: 62, y: 28, width: 8, height: 11, rx: 1.5, fill: "#fff3ba" }, cabG);

    // Textured oak cargo crates (`#pat-oak`) with diagonal iron/timber cross-bracing
    const drawCrate = (cx0, cy0, cw, ch) => {
      sv("rect", { x: cx0 + 4, y: cy0 + 5, width: cw, height: ch, rx: 2, fill: "rgba(0,0,0,0.48)" }, cabG);
      sv("rect", { x: cx0, y: cy0, width: cw, height: ch, rx: 2, fill: "url(#pat-oak)", stroke: "#c49458", "stroke-width": "1.6" }, cabG);
      sv("rect", { x: cx0, y: cy0, width: cw, height: ch, rx: 2, fill: "rgba(255,196,110,0.12)" }, cabG);
      sv("line", { x1: cx0 + 4, y1: cy0 + 4, x2: cx0 + cw - 4, y2: cy0 + ch - 4, stroke: "#321e0b", "stroke-width": "3.2" }, cabG);
      sv("line", { x1: cx0 + cw - 4, y1: cy0 + 4, x2: cx0 + 4, y2: cy0 + ch - 4, stroke: "#321e0b", "stroke-width": "2.2" }, cabG);
      sv("rect", { x: cx0 + 5, y: cy0 + 5, width: cw - 10, height: ch - 10, fill: "none", stroke: "rgba(255,226,170,0.28)", "stroke-width": "1.2" }, cabG);
      [[cx0 + 4, cy0 + 4], [cx0 + cw - 4, cy0 + 4], [cx0 + 4, cy0 + ch - 4], [cx0 + cw - 4, cy0 + ch - 4]].forEach(([rx, ry]) => {
        sv("circle", { cx: rx, cy: ry, r: 1.8, fill: "#e4c288" }, cabG);
      });
    };
    drawCrate(22, cabH - 86, 66, 68);
    drawCrate(90, cabH - 60, 48, 42);

    // N3 CLOAKED TRAVELER PASSENGER with hand-lantern standing cleanly on right half of cabin!
    if (state.passIn) {
      const pg = sv("g", { transform: `translate(${cabW - 52}, ${cabH - 134})` }, cabG);
      sv("circle", { cx: -20, cy: 68, r: 38, fill: "url(#ctp-lan)" }, pg);
      sv("path", { d: "M -23 116 L -18 48 Q -13 34 0 33 Q 13 34 18 48 L 23 116 Z", fill: "#382c20", stroke: "#c9a670", "stroke-width": "1.7" }, pg);
      // Warm lantern rim-light fold on left side of cloak
      sv("path", { d: "M -19 114 L -15 50 Q -10 38 -3 36 L -7 114 Z", fill: "rgba(240,186,102,0.16)" }, pg);
      sv("path", { d: "M -17 50 Q 0 65 17 50", fill: "none", stroke: "#b8915a", "stroke-width": "2.8" }, pg);
      sv("line", { x1: -11, y1: 42, x2: 14, y2: 96, stroke: "#6e4d26", "stroke-width": "2.8" }, pg);
      sv("circle", { cx: 0, cy: 22, r: 11.5, fill: "#dfba88", stroke: "#2b1908", "stroke-width": "1.5" }, pg);
      sv("path", { d: "M -19 18 Q 0 4 19 18 Q 0 21 -19 18 Z", fill: "#2a1e15", stroke: "#c49a62", "stroke-width": "1.5" }, pg);
      sv("path", { d: "M -11 16 Q 0 3 11 16 Z", fill: "#463424" }, pg);
      // Warm hand-lantern
      sv("rect", { x: -26, y: 62, width: 10, height: 13, rx: 2, fill: "url(#pat-bronze)", stroke: "#3b240a", "stroke-width": "1.1" }, pg);
      sv("circle", { cx: -21, cy: 68, r: 3.4, fill: "#fff7cc" }, pg);
      // Embossed terracotta-brass +kg medallion cleanly above traveler's hat!
      drawBrassPlaque(pg, 0, -25, 84, 24, `+${data.passengerWeight} kg`, { pat: "warn", fontSize: 12.5 });
    }

    // Heavy weathered oak cage frame (`#pat-oak`) + bolted forged-iron corner brackets with brass rivets
    sv("rect", { x: 0, y: 0, width: cabW, height: 17, rx: 3, fill: "url(#pat-oak)", stroke: "#c49456", "stroke-width": "1.5" }, cabG);
    sv("rect", { x: 0, y: cabH - 18, width: cabW, height: 18, rx: 3, fill: "url(#pat-oak)", stroke: "#c49456", "stroke-width": "1.5" }, cabG);
    sv("rect", { x: 0, y: 0, width: 16, height: cabH, rx: 2, fill: "url(#pat-oak)", stroke: "#a87942", "stroke-width": "1.4" }, cabG);
    sv("rect", { x: cabW - 16, y: 0, width: 16, height: cabH, rx: 2, fill: "url(#pat-oak)", stroke: "#a87942", "stroke-width": "1.4" }, cabG);
    // Forged-iron bolt receiver notch on left rail of cabin (for cabin latch!)
    sv("rect", { x: -4, y: 72, width: 10, height: 24, rx: 2, fill: "url(#ctp-iron)", stroke: "#bfa376", "stroke-width": "1.2" }, cabG);
    [[8, 8], [cabW - 8, 8], [8, cabH - 9], [cabW - 8, cabH - 9]].forEach(([rx, ry]) => {
      sv("rect", { x: rx - 8, y: ry - 8, width: 16, height: 16, rx: 2, fill: "url(#ctp-iron)", stroke: "#b39f84", "stroke-width": "1.1" }, cabG);
      sv("circle", { cx: rx, cy: ry, r: 2.5, fill: "#f0d498" }, cabG);
    });

    // RIVETED ANTIQUE BRONZE TOTAL CABIN WEIGHT PLATE bolted cleanly below cabin floor!
    drawBrassPlaque(cabG, cabW / 2, cabH + 8, 136, 38, `${currentCabinW()} kg`, {
      pat: state.passIn ? "warn" : "bronze",
      fontSize: 22
    });

    // 5. FORGED-IRON COUNTERWEIGHT BASKET & STACKED CAST-IRON INGOTS (Right Lantern-Lit Chute)
    const cwG = sv("g", { transform: `translate(${CW_X - cwW / 2}, ${cwTop})`, filter: "url(#f-cast-shadow-deep)" }, scene);
    // Heavy wrought-iron triangle bail & top ring shackle
    sv("path", {
      d: `M ${cwW / 2} 4 L 12 30 L ${cwW - 12} 30 Z`,
      fill: "none", stroke: "#8f816d", "stroke-width": "4.6", "stroke-linejoin": "round"
    }, cwG);
    sv("circle", { cx: cwW / 2, cy: 4, r: 6.5, fill: "#18130e", stroke: "#d4b480", "stroke-width": "2.4" }, cwG);

    // Forged iron cage interior & side bars
    sv("rect", { x: 0, y: 28, width: cwW, height: cwH - 28, rx: 4, fill: "rgba(16,13,10,0.72)", stroke: "#9e8f7a", "stroke-width": "3" }, cwG);
    for (let bx = 24; bx < cwW - 16; bx += 26) {
      sv("line", { x1: bx, y1: 30, x2: bx, y2: cwH - 8, stroke: "rgba(176,154,122,0.28)", "stroke-width": "2.6" }, cwG);
    }
    // Horizontal riveted iron belly strap
    sv("rect", { x: -2, y: 74, width: cwW + 4, height: 10, rx: 1.5, fill: "url(#ctp-iron)", stroke: "#b8a280", "stroke-width": "1.1", opacity: "0.78" }, cwG);
    // Forged-iron bolt receiver notch on right rail of basket (for counterweight latch!)
    sv("rect", { x: cwW - 4, y: 70, width: 10, height: 22, rx: 2, fill: "url(#ctp-iron)", stroke: "#bfa376", "stroke-width": "1.2" }, cwG);
    // Heavy bottom iron cradle base
    sv("rect", { x: -3, y: cwH - 12, width: cwW + 6, height: 13, rx: 2.5, fill: "url(#ctp-iron)", stroke: "#d4bc92", "stroke-width": "1.4" }, cwG);

    // Real beveled cast-iron & brushed-bronze weight ingots visibly stacked inside the cradle!
    const activePlates = data.weights.filter((_, i) => state.cwMask & (1 << i));
    activePlates.forEach((wVal, k) => {
      const py = cwH - 31 - k * 19;
      const pw = Math.min(cwW - 14, 70 + wVal * 1.15);
      const xL = (cwW - pw) / 2;
      // Ingot cast shadow + beveled trapezoid
      sv("polygon", {
        points: `${xL + 5},${py + 2} ${xL + pw - 5},${py + 2} ${xL + pw + 1},${py + 18} ${xL + 1},${py + 18}`,
        fill: "rgba(0,0,0,0.52)"
      }, cwG);
      sv("polygon", {
        points: `${xL + 5},${py} ${xL + pw - 5},${py} ${xL + pw},${py + 16} ${xL},${py + 16}`,
        fill: "url(#pat-bronze)", stroke: "#281808", "stroke-width": "1.5"
      }, cwG);
      sv("line", { x1: xL + 7, y1: py + 2.2, x2: xL + pw - 7, y2: py + 2.2, stroke: "rgba(255,240,192,0.55)", "stroke-width": "1.4" }, cwG);
      const wt = sv("text", {
        x: cwW / 2, y: py + 12.2, "text-anchor": "middle",
        fill: "#201104", "font-family": "Marcellus,Georgia,serif",
        "font-size": "11.5", "font-weight": "700"
      }, cwG);
      wt.textContent = `${wVal} kg`;
    });

    // Symmetrical Riveted Brass / Verdigris Counterweight Readout Plaque below basket!
    const balOk = currentBasketW() === currentCabinW() / data.ma && state.newRope;
    drawBrassPlaque(cwG, cwW / 2, cwH + 8, 124, 38, `${currentBasketW()} kg`, {
      pat: balOk ? "verdigris" : "bronze",
      fontSize: 22
    });

    // 6. FORGED-IRON MECHANICAL RAIL LATCHES (Mounted cleanly on outer timber shaft posts — ZERO neon cyan, ZERO overlap!)
    const drawForgedLatch = (id, x, y, locked, dir, lblLocked, lblOpen, handler) => {
      const lg = sv("g", {
        id, transform: `translate(${x}, ${y})`,
        style: "cursor:pointer", role: "button", tabindex: "0",
        "aria-label": `${lblLocked} / ${lblOpen}`
      }, scene);
      // Generous invisible touch zone
      sv("rect", { x: -40, y: -38, width: 80, height: 86, fill: "transparent" }, lg);

      // Heavy forged-iron ratchet housing bolted to timber shaft column
      sv("rect", {
        x: -24, y: -24, width: 48, height: 46, rx: 4,
        fill: "url(#ctp-iron)",
        stroke: locked ? "#9dd8c4" : "#b59158",
        "stroke-width": "1.8",
        filter: "url(#f-cast-shadow)"
      }, lg);
      [[-17, -17], [17, -17], [-17, 15], [17, 15]].forEach(([rx, ry]) => {
        sv("circle", { cx: rx, cy: ry, r: 2.3, fill: "#dfcba6" }, lg);
      });

      // Physical sliding forged-iron locking bolt engaging into cabin/basket rail receiver!
      const boltX = locked ? (dir > 0 ? 4 : -42) : (dir > 0 ? -18 : -18);
      const boltW = locked ? 38 : 36;
      sv("rect", {
        x: boltX, y: -6.5, width: boltW, height: 13, rx: 2,
        fill: locked ? "url(#pat-verdigris)" : "url(#ctp-ingot)",
        stroke: "#16120e", "stroke-width": "1.6"
      }, lg);
      if (locked) {
        sv("line", { x1: boltX + 3, y1: -3.5, x2: boltX + boltW - 3, y2: -3.5, stroke: "rgba(216,252,240,0.45)", "stroke-width": "1.3" }, lg);
      }

      // Sculpted brass throwing lever handle
      const ang = locked ? dir * 24 : -dir * 26;
      sv("line", {
        x1: 0, y1: 0, x2: 0, y2: -28,
        stroke: "#d9a44a", "stroke-width": "4.6", "stroke-linecap": "round",
        transform: `rotate(${ang})`
      }, lg);
      sv("circle", {
        cx: 0, cy: -28, r: 5.5,
        fill: locked ? "url(#pat-verdigris)" : "url(#ctp-bronze-sheen)",
        stroke: "#241406", "stroke-width": "1.4",
        transform: `rotate(${ang})`
      }, lg);
      sv("circle", { cx: 0, cy: 0, r: 6.2, fill: "#28221c", stroke: "#d4a65a", "stroke-width": "1.5" }, lg);

      // Compact riveted status plate cleanly below housing (verdigris when locked, dark bronze when open)
      drawBrassPlaque(lg, 0, 27, 84, 23, locked ? lblLocked : lblOpen, {
        pat: locked ? "verdigris" : "bronze",
        fontSize: 10.5
      });
      lg.addEventListener("click", handler);
    };

    drawForgedLatch("ctp-svg-cablock", CAB_X - cabW / 2 - 46, cabTop + 84, state.cabLock, 1, "TRAVADA", "SOLTA", onToggleCabLock);
    drawForgedLatch("ctp-svg-cwlock", CW_X + cwW / 2 + 46, cwTop + 81, state.cwLock, -1, "TRAVADO", "SOLTO", onToggleCwLock);

    // 7. Outer Weathered-Oak & Riveted-Iron Museum Shadowbox Frame
    drawMuseumFrame(svg);
  }

  function renderControls() {
    // 1. 3D Crimson Wax Safety Seals in Parchment Fólio (replaces black DESLIZES box on shaft!)
    if (sealsEl) {
      sealsEl.replaceChildren();
      ["I", "II", "III"].forEach((rom, k) => {
        const s = document.createElement("span");
        const isBroken = k < slips;
        s.className = "ctp-seal" + (isBroken ? " broken" : "");
        s.title = isBroken ? `Deslize ${k + 1} registrado` : `Trinco de segurança ${rom} intacto`;
        s.textContent = rom;
        sealsEl.appendChild(s);
      });
    }

    const ratioEl = $("ctp-ratio");
    if (ratioEl) {
      ratioEl.textContent = `Cabine ${currentCabinW()} kg · ÷${data.ma}`;
    }

    // 2. 2×2 Tactile Bronze/Oak/Verdigris Winch Levers
    if (actionsEl) {
      actionsEl.replaceChildren();
      const defs = [
        {
          id: "ctp-btn-cablock",
          act: "cablock",
          title: "Trava Cabine",
          sub: state.cabLock ? "Trancada ✓" : "Solta",
          cls: state.cabLock ? "on" : "",
          fn: onToggleCabLock
        },
        {
          id: "ctp-btn-cwlock",
          act: "cwlock",
          title: "Trava Cesto",
          sub: state.cwLock ? "Trancado ✓" : "Solto (puxa)",
          cls: state.cwLock ? "on" : "",
          fn: onToggleCwLock
        },
        {
          id: "ctp-btn-old",
          act: "old",
          title: "Corda Velha",
          sub: state.oldRope ? "Amarrada (soltar)" : "Removida ✓",
          cls: state.oldRope ? "warn" : "on done",
          fn: onToggleOldRope
        },
        {
          id: "ctp-btn-new",
          act: "new",
          title: "Corda Nova",
          sub: state.newRope ? `Passada (÷${data.ma}) ✓` : "Enrolada (passar)",
          cls: state.newRope ? "on done" : "",
          fn: onToggleNewRope
        }
      ];
      defs.forEach(d => {
        const b = document.createElement("button");
        b.type = "button";
        b.id = d.id;
        b.dataset.act = d.act;
        b.className = "ctp-act" + (d.cls ? " " + d.cls : "");
        const s1 = document.createElement("strong");
        s1.textContent = d.title;
        const s2 = document.createElement("small");
        s2.textContent = d.sub;
        b.append(s1, s2);
        b.addEventListener("click", d.fn);
        actionsEl.appendChild(b);
      });
    }

    // 3. 3×2 Cast-Iron / Antique Bronze Weight Ingots
    const wLbl = $("ctp-weights-lbl");
    if (wLbl) {
      wLbl.textContent = `Pesos de Ferro no Cesto · ${currentBasketW()} kg`;
    }
    if (weightsEl) {
      weightsEl.replaceChildren();
      data.weights.forEach((wVal, idx) => {
        const inBasket = !!(state.cwMask & (1 << idx));
        const b = document.createElement("button");
        b.type = "button";
        b.id = `ctp-w-${idx}`;
        b.dataset.weight = String(idx);
        b.className = "ctp-wbtn" + (inBasket ? " in" : "");
        b.setAttribute("aria-pressed", String(inBasket));
        b.textContent = `${inBasket ? "✓ " : "+"}${wVal} kg`;
        b.addEventListener("click", () => onToggleWeight(idx));
        weightsEl.appendChild(b);
      });
    }

    const st = $("ctp-stat");
    if (st) st.textContent = `Talha ÷${data.ma} · Deslizes: ${slips}/3`;
  }

  function renderAll() {
    renderSVG();
    renderControls();
    CORE.renderHints("ctp-hints", "ctp-hint", getHints(), hintCount);
  }

  function resetPuzzle(keepSlipMsg = false) {
    cfg = CORE.getConfig(KEY);
    data = generateContrapeso(cfg.seed, cfg.nivel);
    state = {
      cabLock: false,
      cwLock: true,
      oldRope: true,
      newRope: false,
      passIn: false,
      cwMask: data.startCwMask
    };
    slips = 0;
    won = false;
    touches = 0;
    hintCount = cfg.dica ? 1 : 0;
    CORE.resetPuzzleStats(KEY);
    CORE.setPuzzleStats(KEY, { touches: 0, hints: hintCount });
    const v = $("ctp-victory"); if (v) v.hidden = true;
    const br = $("ctp-brief");
    if (br) {
      br.textContent = data.hasPassenger
        ? `Troque a corda velha pela nova passando pelas ${data.pulleys} roldanas móveis (÷${data.ma}) sem deixar a cabine descer. Atenção: um viajante pode entrar no meio do trabalho!`
        : `Troque a corda velha pela nova passando ${data.pulleys === 1 ? "pela roldana móvel (÷2)" : "pelas 2 roldanas móveis (÷4)"} sem deixar a cabine descer. Solte todas as travas ao final.`;
    }
    const r1 = $("ctp-rule-1");
    if (r1) {
      r1.replaceChildren();
      const strong1 = document.createElement("strong");
      strong1.textContent = data.pulleys === 1 ? "I. Roldana Móvel: " : "I. Talha Composta: ";
      r1.append(strong1);
      r1.append(
        data.pulleys === 1
          ? "Uma roldana móvel divide o peso da cabine por 2."
          : "Duas roldanas móveis em série dividem o peso da cabine por 4 (÷2 e ÷2)."
      );
    }
    if (!keepSlipMsg) {
      CORE.setStatus("ctp-status", "info", "Trave a cabine antes de soltar a corda velha, passe a corda nova, equilibre o contrapeso e solte as travas.");
    }
    renderAll();
  }

  $("ctp-hint")?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.renderHints("ctp-hints", "ctp-hint", list, hintCount);
    }
  });
  $("ctp-reset")?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(false); });

  resetPuzzle(false);
  CORE.registerConfigHook(KEY, () => resetPuzzle(false));
})();

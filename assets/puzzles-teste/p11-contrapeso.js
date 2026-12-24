/* ============================================================================
   PUZZLE 11: O CONTRAPESO (contrapeso · Masmorras)
   Poço de elevador em madeira pintado (`bg-contrapeso-poco.jpg`).
   - Física exata de roldanas móveis:
     * N1: 1 roldana móvel (2 fios de sustentação -> MA = 2 -> contrapeso = Peso / 2)
     * N2: 2 roldanas móveis em série (talha composta -> MA = 4 -> contrapeso = Peso / 4)
     * N3: 2 roldanas móveis (MA = 4) + uma pessoa entra na cabine no meio da
       troca de corda e aumenta o peso da cabine, exigindo recalcular o contrapeso!
   - A cada passo, algo precisa segurar a cabine: a trava da cabine, a corda
     velha, OU a corda nova com contrapeso solto e exatamente equilibrado.
   - Se errar: a cabine desce um palmo e a trava de segurança agarra (3× recomeça).
   - Verificado por resolvedor BFS de espaço de estados (500 seeds × 3 níveis).
   ============================================================================ */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;

  const { $, sv, foley, mulberry32, hashSeed } = CORE;
  const KEY = "contrapeso";
  const W = 800;
  const H = 460;

  // Aligned directly onto the painted timber shaft bays of bg-contrapeso-poco.jpg
  const CAB_X = 292;
  const CW_X = 562;
  const BEAM_Y = 44;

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
    // Old rope holds initial cabin weight; once passenger enters, old rope alone can't hold extra load unless new rope is balanced
    if (st.oldRope && !st.passIn) return true;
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
      // Trigger N3 mid-work passenger entry when new rope is threaded and old rope removed!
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
      // 1. Toggle cabin lock
      tryNext(cur, { ...cur, cabLock: !cur.cabLock }, cur.cabLock ? "Solte a Trava da Cabine" : "Trave a Cabine");
      // 2. Toggle counterweight lock
      tryNext(cur, { ...cur, cwLock: !cur.cwLock }, cur.cwLock ? "Solte a Trava do Cesto" : "Trave o Cesto");
      // 3. Thread new rope
      if (!cur.newRope) {
        tryNext(cur, { ...cur, newRope: true }, "Passe e amarre a Corda Nova nas roldanas");
      }
      // 4. Untie old rope
      if (cur.oldRope) {
        tryNext(cur, { ...cur, oldRope: false }, "Solte a Corda Velha");
      }
      // 5. Add/remove counterweight plates (safe when cwLock is on OR newRope isn't tied yet OR cabLock is on)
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
    const ma = pulleys === 1 ? 2 : 4; // 1 movable pulley -> ÷2; 2 movable pulleys in compound block -> ÷4
    const hasPassenger = nivel === 3;

    // Seed cabin weight & (N3) passenger weight cleanly divisible by MA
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

    // Build a clean 5-6 piece cast-iron weight pool where reqFinal ALWAYS requires >= 2 plates (never trivial 1-click!)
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
    // Add distractor weights (never equal to reqFinal alone!) up to 6 plates total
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

    // Start counterweight basket empty & pinned by cwLock for maintenance (guarantees >= 5-step rigging sequence!)
    const startCwMask = 0;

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
      startCwMask
    };
  }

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
    state.cabLock = true; // Safety pawl slams shut!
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

    const prev = { ...state };
    const next = mutator({ ...state });
    if (!next) return;

    // Trigger N3 mid-work passenger entry when new rope is threaded & old rope removed!
    let passengerJustEntered = false;
    if (data.hasPassenger && !next.passIn && next.newRope && !next.oldRope) {
      next.passIn = true;
      passengerJustEntered = true;
    }

    state = next;

    if (!isCabinSupported(state, data)) {
      const reason = passengerJustEntered
        ? `Alguém entrou na cabine (+${data.passengerWeight} kg) com ela destravada!`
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
      CORE.setStatus("ctp-status", "info", `Atenção! Uma pessoa entrou na cabine (+${data.passengerWeight} kg → total ${currentCabinW()} kg). Recalcule o contrapeso antes de destravar!`);
    } else {
      CORE.setStatus("ctp-status", "info", okMsg);
    }
    renderAll();
  }

  function onToggleCabLock() {
    foley.ratchetClick();
    applyAction(
      s => ({ ...s, cabLock: !s.cabLock }),
      !state.cabLock ? "Trava da cabine engatada — agora a cabine está segura nos trilhos." : "Trava da cabine solta!"
    );
  }
  function onToggleCwLock() {
    foley.ratchetClick();
    applyAction(
      s => ({ ...s, cwLock: !s.cwLock }),
      !state.cwLock ? "Trava do cesto engatada — você pode ajustar os pesos sem desequilibrar a corda." : "Trava do cesto solta — o contrapeso agora puxa a corda."
    );
  }
  function onToggleOldRope() {
    if (!state.oldRope) return;
    foley.paperLift();
    applyAction(
      s => ({ ...s, oldRope: false }),
      "Corda velha desamarrada e removida."
    );
  }
  function onToggleNewRope() {
    if (state.newRope) return;
    foley.stoneGrind();
    applyAction(
      s => ({ ...s, newRope: true }),
      `Corda nova passada ${data.pulleys === 1 ? "pela roldana móvel" : "pelas duas roldanas móveis"} e amarrada ao cesto.`
    );
  }
  function onToggleWeight(idx) {
    if (won) return;
    const adding = !(state.cwMask & (1 << idx));
    foley.bronzeClink(adding ? 0.95 : 1.15);
    applyAction(
      s => ({ ...s, cwMask: s.cwMask ^ (1 << idx) }),
      `${adding ? "Peso de " + data.weights[idx] + " kg colocado no cesto" : "Peso de " + data.weights[idx] + " kg retirado do cesto"} (cesto: ${weightSum(data.weights, state.cwMask ^ (1 << idx))} kg).`
    );
  }

  function drawPulleyWheel(parent, x, y, r, label = "") {
    const g = sv("g", { transform: `translate(${x}, ${y})` }, parent);
    sv("circle", { cx: 0, cy: 2, r: r + 2, fill: "rgba(0,0,0,0.52)" }, g);
    sv("circle", { cx: 0, cy: 0, r, fill: "url(#ctp-bronze)", stroke: "#ffe29c", "stroke-width": "2" }, g);
    sv("circle", { cx: 0, cy: 0, r: r * 0.65, fill: "#2e1f0e", stroke: "#c9954c", "stroke-width": "1.6" }, g);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 4;
      sv("line", {
        x1: -Math.cos(a) * (r * 0.6), y1: -Math.sin(a) * (r * 0.6),
        x2: Math.cos(a) * (r * 0.6), y2: Math.sin(a) * (r * 0.6),
        stroke: "#b8843c", "stroke-width": "2.2"
      }, g);
    }
    sv("circle", { cx: 0, cy: 0, r: 4.5, fill: "#ffe4a0", stroke: "#3b2308", "stroke-width": "1.2" }, g);
    if (label) {
      sv("rect", { x: -24, y: -r - 22, width: 48, height: 18, rx: 4, fill: "rgba(14,11,8,0.88)", stroke: "#d4a254", "stroke-width": "1" }, g);
      const t = sv("text", { x: 0, y: -r - 9, "text-anchor": "middle", fill: "#ffe7b0", "font-family": "Marcellus,Georgia,serif", "font-size": "12", "font-weight": "700" }, g);
      t.textContent = label;
    }
  }

  function renderSVG() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);

    const bronze = sv("radialGradient", { id: "ctp-bronze", cx: "35%", cy: "30%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f5d484" }, bronze);
    sv("stop", { offset: "55%", "stop-color": "#b07c32" }, bronze);
    sv("stop", { offset: "100%", "stop-color": "#4f320d" }, bronze);

    const wood = sv("linearGradient", { id: "ctp-wood", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#8a5a2c" }, wood);
    sv("stop", { offset: "50%", "stop-color": "#5c391a" }, wood);
    sv("stop", { offset: "100%", "stop-color": "#2e1b0b" }, wood);

    const iron = sv("linearGradient", { id: "ctp-iron", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#645a4f" }, iron);
    sv("stop", { offset: "52%", "stop-color": "#38322c" }, iron);
    sv("stop", { offset: "100%", "stop-color": "#181512" }, iron);

    const lanternGlow = sv("radialGradient", { id: "ctp-lan", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(255,212,120,0.48)" }, lanternGlow);
    sv("stop", { offset: "65%", "stop-color": "rgba(255,168,66,0.14)" }, lanternGlow);
    sv("stop", { offset: "100%", "stop-color": "rgba(255,150,40,0)" }, lanternGlow);

    // 1. Custom painted wooden elevator shaft cutaway (`bg-contrapeso-poco.jpg`, 128 KB)
    sv("rect", { x: 0, y: 0, width: W, height: H, fill: "#101214" }, svg);
    sv("image", { href: "./assets/puzzles-teste/bg-contrapeso-poco.jpg", x: 0, y: 0, width: W, height: H, preserveAspectRatio: "xMidYMid slice", opacity: "0.95" }, svg);
    sv("rect", { x: 0, y: 0, width: W, height: H, fill: "rgba(8,10,12,0.18)" }, svg);

    const dropOffset = slips * 18; // Cabin visibly drops 1 palm per slip!
    const cabTop = 204 + dropOffset;
    const cabH = 148;
    const cabW = 196;
    const cwTop = 222;

    // 2. Mechanical Advantage / Pulley Rigging & Ropes!
    const ropeG = sv("g", {}, svg);

    // OLD FRAYED ROPE (left side of cabin up to anchor beam)
    if (state.oldRope) {
      const ox = CAB_X - 66;
      sv("line", { x1: ox, y1: BEAM_Y + 8, x2: ox, y2: cabTop, stroke: "#18100a", "stroke-width": "8" }, ropeG);
      sv("line", { x1: ox, y1: BEAM_Y + 8, x2: ox, y2: cabTop, stroke: "#8a7558", "stroke-width": "4.6", "stroke-dasharray": "9 3" }, ropeG);
      // Frayed warning strands right in the middle!
      sv("path", { d: `M ${ox - 4} ${cabTop - 72} L ${ox - 13} ${cabTop - 82} M ${ox + 3} ${cabTop - 64} L ${ox + 12} ${cabTop - 54} M ${ox - 3} ${cabTop - 52} L ${ox - 11} ${cabTop - 44}`, stroke: "#d99b62", "stroke-width": "1.8", "stroke-linecap": "round" }, ropeG);
      // Clickable Old Rope Knot Badge directly on the canvas!
      const oldBtn = sv("g", { id: "ctp-svg-old", style: "cursor:pointer", role: "button", tabindex: "0" }, svg);
      sv("rect", { x: ox - 56, y: BEAM_Y + 26, width: 112, height: 28, rx: 6, fill: "rgba(58,28,14,0.94)", stroke: "#e89b52", "stroke-width": "1.8" }, oldBtn);
      const ot = sv("text", { x: ox, y: BEAM_Y + 45, "text-anchor": "middle", fill: "#ffe2b5", "font-family": "Marcellus,Georgia,serif", "font-size": "13", "font-weight": "700" }, oldBtn);
      ot.textContent = "CORDA VELHA";
      oldBtn.addEventListener("click", onToggleOldRope);
    }

    // NEW BRAIDED MANILA ROPE (coiled on peg until threaded, then gleaming golden rope through pulley(s) to counterweight!)
    const p1X = CAB_X + 12;
    const p1Y = cabTop - 24;
    const p2X = CAB_X + 64;
    const p2Y = BEAM_Y + 86;
    const topFixX = CW_X;

    if (state.newRope) {
      const ropeCol = "#f2c66d";
      const ropeSh = "#2b1907";
      const drawStrand = (x1, y1, x2, y2) => {
        sv("line", { x1, y1, x2, y2, stroke: ropeSh, "stroke-width": "8.4", "stroke-linecap": "round" }, ropeG);
        sv("line", { x1, y1, x2, y2, stroke: ropeCol, "stroke-width": "5", "stroke-linecap": "round" }, ropeG);
        sv("line", { x1, y1, x2, y2, stroke: "#fff4c8", "stroke-width": "1.5", "stroke-dasharray": "6 6" }, ropeG);
      };
      if (data.pulleys === 1) {
        drawStrand(p1X - 18, BEAM_Y + 8, p1X - 18, p1Y);
        drawStrand(p1X + 18, p1Y, p1X + 18, BEAM_Y + 18);
        drawStrand(p1X + 18, BEAM_Y + 18, topFixX, BEAM_Y + 18);
        drawStrand(topFixX, BEAM_Y + 18, CW_X, cwTop);
      } else {
        drawStrand(p1X - 18, BEAM_Y + 8, p1X - 18, p1Y);
        drawStrand(p1X + 18, p1Y, p2X, p2Y + 16);
        drawStrand(p2X - 16, BEAM_Y + 8, p2X - 16, p2Y);
        drawStrand(p2X + 16, p2Y, p2X + 16, BEAM_Y + 18);
        drawStrand(p2X + 16, BEAM_Y + 18, topFixX, BEAM_Y + 18);
        drawStrand(topFixX, BEAM_Y + 18, CW_X, cwTop);
      }
    } else {
      // Coiled new golden rope hanging cleanly on the central oak pillar (ZERO pulley overlap!)
      const coilG = sv("g", { id: "ctp-svg-new", transform: `translate(454, 152)`, style: "cursor:pointer", role: "button", tabindex: "0" }, svg);
      sv("circle", { cx: 0, cy: -22, r: 5, fill: "#b8843c", stroke: "#2b1908", "stroke-width": "1.5" }, coilG);
      sv("ellipse", { cx: 0, cy: 4, rx: 20, ry: 26, fill: "none", stroke: "#1c1208", "stroke-width": "9" }, coilG);
      sv("ellipse", { cx: 0, cy: 4, rx: 20, ry: 26, fill: "none", stroke: "#d9a44a", "stroke-width": "6" }, coilG);
      sv("ellipse", { cx: 0, cy: 4, rx: 13, ry: 19, fill: "none", stroke: "#f7d484", "stroke-width": "4.2" }, coilG);
      sv("rect", { x: -54, y: 34, width: 108, height: 28, rx: 6, fill: "rgba(22,46,38,0.95)", stroke: "#7fd4be", "stroke-width": "1.8" }, coilG);
      const nt = sv("text", { x: 0, y: 52, "text-anchor": "middle", fill: "#d0faee", "font-family": "Marcellus,Georgia,serif", "font-size": "13", "font-weight": "700" }, coilG);
      nt.textContent = "CORDA NOVA";
      coilG.addEventListener("click", onToggleNewRope);
    }

    // Draw Gleaming Bronze Pulley Sheaves WITH BOLTED IRON HANGER BRACKETS (zero floating pulleys!)
    const drawFixedBracket = (px, py) => {
      sv("rect", { x: px - 9, y: BEAM_Y - 12, width: 18, height: 14, rx: 2, fill: "url(#ctp-iron)", stroke: "#b89c74", "stroke-width": "1.2" }, svg);
      sv("rect", { x: px - 5, y: BEAM_Y, width: 10, height: py - BEAM_Y + 4, fill: "url(#ctp-iron)", stroke: "#8c8276", "stroke-width": "1" }, svg);
      sv("circle", { cx: px, cy: BEAM_Y - 5, r: 2.2, fill: "#e6cfa4" }, svg);
    };
    const fix1X = data.pulleys === 1 ? p1X + 18 : p2X + 16;
    drawFixedBracket(fix1X, BEAM_Y + 18);
    drawFixedBracket(CW_X, BEAM_Y + 18);
    drawPulleyWheel(svg, fix1X, BEAM_Y + 18, 15);
    drawPulleyWheel(svg, CW_X, BEAM_Y + 18, 16);

    // Movable Pulley 1 bolted to cabin roof yoke
    sv("rect", { x: p1X - 10, y: cabTop - 6, width: 20, height: 8, rx: 2, fill: "url(#ctp-iron)", stroke: "#b89c74", "stroke-width": "1" }, svg);
    sv("rect", { x: p1X - 5, y: p1Y, width: 10, height: cabTop - p1Y, fill: "url(#ctp-iron)", stroke: "#9aa0a6", "stroke-width": "1" }, svg);
    drawPulleyWheel(svg, p1X, p1Y, 19, "÷2");

    // Movable Pulley 2 (N2 & N3) with iron clevis rod suspended from top anchor
    if (data.pulleys === 2) {
      if (!state.newRope) {
        // Resting guide hook chain holding upper movable block until rigged
        sv("line", { x1: p2X, y1: BEAM_Y + 2, x2: p2X, y2: p2Y - 16, stroke: "#6e655a", "stroke-width": "2.4", "stroke-dasharray": "4 3" }, svg);
      }
      sv("rect", { x: p2X - 4, y: p2Y, width: 8, height: 22, rx: 2, fill: "url(#ctp-iron)", stroke: "#9aa0a6", "stroke-width": "1" }, svg);
      drawPulleyWheel(svg, p2X, p2Y, 17, "÷2");
    }

    // 3. HEAVY TIMBER ELEVATOR CABIN (Left Bay — 100% OPEN INTERIOR, WEIGHT PLAQUE MOUNTED CLEANLY BELOW FLOOR!)
    const cabG = sv("g", { transform: `translate(${CAB_X - cabW / 2}, ${cabTop})` }, svg);
    // Cast shadow
    sv("rect", { x: 6, y: 8, width: cabW, height: cabH, rx: 5, fill: "rgba(0,0,0,0.58)" }, cabG);
    // Cabin dark timber back planking + vertical safety slats
    sv("rect", { x: 8, y: 12, width: cabW - 16, height: cabH - 22, fill: "#1b140e", stroke: "#3b2614", "stroke-width": "2" }, cabG);
    for (let sx = 30; sx < cabW - 20; sx += 26) {
      sv("line", { x1: sx, y1: 14, x2: sx, y2: cabH - 14, stroke: "rgba(92,62,32,0.34)", "stroke-width": "2" }, cabG);
    }
    // Warm hanging cabin ceiling lantern casting soft amber light inside
    sv("circle", { cx: 52, cy: 42, r: 44, fill: "url(#ctp-lan)" }, cabG);
    sv("rect", { x: 47, y: 14, width: 10, height: 14, rx: 2, fill: "#d4a44a", stroke: "#4f320d", "stroke-width": "1.2" }, cabG);
    sv("circle", { cx: 52, cy: 22, r: 3.6, fill: "#fff7cc" }, cabG);

    // Detailed riveted & braced oak cargo crates on left side of cabin
    const drawCrate = (cx0, cy0, cw, ch) => {
      sv("rect", { x: cx0, y: cy0, width: cw, height: ch, rx: 2, fill: "#694622", stroke: "#b5834a", "stroke-width": "1.6" }, cabG);
      sv("line", { x1: cx0 + 2, y1: cy0 + 2, x2: cx0 + cw - 2, y2: cy0 + ch - 2, stroke: "#38220d", "stroke-width": "2.4" }, cabG);
      sv("line", { x1: cx0 + cw - 2, y1: cy0 + 2, x2: cx0 + 2, y2: cy0 + ch - 2, stroke: "#38220d", "stroke-width": "1.8" }, cabG);
      sv("rect", { x: cx0 + 4, y: cy0 + 4, width: cw - 8, height: ch - 8, fill: "none", stroke: "rgba(255,222,168,0.22)", "stroke-width": "1.1" }, cabG);
    };
    drawCrate(20, cabH - 72, 56, 56);
    drawCrate(78, cabH - 50, 42, 34);

    // N3 FULL CLOAKED TRAVELER PASSENGER standing cleanly in open right half with UNOBSTRUCTED +kg badge!
    if (state.passIn) {
      const pg = sv("g", { transform: `translate(${cabW - 46}, ${cabH - 118})` }, cabG);
      // Warm hand-lantern glow beside traveler
      sv("circle", { cx: -18, cy: 62, r: 22, fill: "url(#ctp-lan)" }, pg);
      // Cloaked traveler body & mantle
      sv("path", { d: "M -19 102 L -15 44 Q -12 32 0 31 Q 12 32 15 44 L 20 102 Z", fill: "#4a3b2c", stroke: "#c9a672", "stroke-width": "1.6" }, pg);
      // Shoulder shawl & backpack strap
      sv("path", { d: "M -15 46 Q 0 58 15 46", fill: "none", stroke: "#a88352", "stroke-width": "2.6" }, pg);
      // Traveler head & brimmed hood/hat
      sv("circle", { cx: 0, cy: 20, r: 10.5, fill: "#dfba88", stroke: "#2b1908", "stroke-width": "1.4" }, pg);
      sv("path", { d: "M -16 16 Q 0 4 16 16 Q 0 19 -16 16 Z", fill: "#38291d", stroke: "#b8905c", "stroke-width": "1.4" }, pg);
      sv("path", { d: "M -10 14 Q 0 3 10 14 Z", fill: "#4a3626" }, pg);
      // Hand lantern
      sv("rect", { x: -22, y: 56, width: 8, height: 11, rx: 2, fill: "#d4a44a", stroke: "#3b240a", "stroke-width": "1" }, pg);
      sv("circle", { cx: -18, cy: 62, r: 2.8, fill: "#fff7cc" }, pg);
      // CRISP UNOBSTRUCTED +kg badge neatly above traveler's hat!
      sv("rect", { x: -34, y: -14, width: 68, height: 21, rx: 5, fill: "rgba(138,44,20,0.96)", stroke: "#ffcb82", "stroke-width": "1.5" }, pg);
      const pt = sv("text", { x: 0, y: 1, "text-anchor": "middle", fill: "#fff3d6", "font-family": "Marcellus,Georgia,serif", "font-size": "13", "font-weight": "700" }, pg);
      pt.textContent = `+${data.passengerWeight} kg`;
    }

    // Heavy oak cage frame & forged-iron corner brackets with rivets
    sv("rect", { x: 0, y: 0, width: cabW, height: 15, rx: 3, fill: "url(#ctp-wood)", stroke: "#c49154", "stroke-width": "1.5" }, cabG);
    sv("rect", { x: 0, y: cabH - 16, width: cabW, height: 16, rx: 3, fill: "url(#ctp-wood)", stroke: "#c49154", "stroke-width": "1.5" }, cabG);
    sv("rect", { x: 0, y: 0, width: 14, height: cabH, rx: 2, fill: "url(#ctp-wood)", stroke: "#9c6d38", "stroke-width": "1.3" }, cabG);
    sv("rect", { x: cabW - 14, y: 0, width: 14, height: cabH, rx: 2, fill: "url(#ctp-wood)", stroke: "#9c6d38", "stroke-width": "1.3" }, cabG);
    [[7, 7], [cabW - 7, 7], [7, cabH - 8], [cabW - 7, cabH - 8]].forEach(([rx, ry]) => {
      sv("rect", { x: rx - 7, y: ry - 7, width: 14, height: 14, rx: 2, fill: "url(#ctp-iron)", stroke: "#a89882", "stroke-width": "1" }, cabG);
      sv("circle", { cx: rx, cy: ry, r: 2, fill: "#e8d2a6" }, cabG);
    });

    // RIVETED BRASS TOTAL CABIN WEIGHT PLAQUE mounted cleanly BELOW the cabin floor (symmetrical with counterweight readout!)
    sv("rect", { x: cabW / 2 - 64, y: cabH + 8, width: 128, height: 36, rx: 6, fill: "rgba(18,13,9,0.95)", stroke: state.passIn ? "#ffad66" : "#f0c878", "stroke-width": "2" }, cabG);
    const cwTxt = sv("text", { x: cabW / 2, y: cabH + 33, "text-anchor": "middle", fill: "#fff3d0", "font-family": "Marcellus,Georgia,serif", "font-size": "23", "font-weight": "700" }, cabG);
    cwTxt.textContent = `${currentCabinW()} kg`;

    // 4. FORGED-IRON MECHANICAL SAFETY LATCH (`Trava da Cabine` — bolted housing + lever + sliding iron bolt!)
    const drawForgedLatch = (id, x, y, locked, dir, lblLocked, lblOpen, handler) => {
      const lg = sv("g", { id, transform: `translate(${x}, ${y})`, style: "cursor:pointer", role: "button", tabindex: "0" }, svg);
      // Generous invisible touch target
      sv("rect", { x: -34, y: -32, width: 68, height: 74, fill: "transparent" }, lg);
      // Heavy forged iron bracket housing bolted to timber shaft beam
      sv("rect", { x: -24, y: -22, width: 48, height: 42, rx: 4, fill: "url(#ctp-iron)", stroke: locked ? "#7fd4be" : "#a8885c", "stroke-width": "2", filter: "url(#f-cast-shadow)" }, lg);
      [[-17, -15], [17, -15], [-17, 13], [17, 13]].forEach(([rx, ry]) => {
        sv("circle", { cx: rx, cy: ry, r: 2.3, fill: "#c9baa0" }, lg);
      });
      // Sliding forged-iron bolt bar engaging physically into the cabin/basket rail when locked!
      const shiftX = locked ? dir * 18 : -dir * 4;
      sv("rect", { x: shiftX - 16, y: -6, width: 32, height: 12, rx: 2, fill: locked ? "#9be8d4" : "#786e63", stroke: "#181512", "stroke-width": "1.6" }, lg);
      // Pivoting bronze lever handle
      const ang = locked ? dir * 24 : -dir * 26;
      sv("line", { x1: 0, y1: 0, x2: 0, y2: -24, stroke: "#d9a44a", "stroke-width": "4.2", "stroke-linecap": "round", transform: `rotate(${ang})` }, lg);
      sv("circle", { cx: 0, cy: -24, r: 5, fill: locked ? "#9be8d4" : "#f0c878", stroke: "#2b1908", "stroke-width": "1.3", transform: `rotate(${ang})` }, lg);
      sv("circle", { cx: 0, cy: 0, r: 5.5, fill: "#2e2822", stroke: "#c99a52", "stroke-width": "1.5" }, lg);
      // Crisp engraved state badge below latch
      sv("rect", { x: -32, y: 24, width: 64, height: 18, rx: 4, fill: locked ? "rgba(18,46,38,0.94)" : "rgba(28,18,12,0.92)", stroke: locked ? "#7fd4be" : "#b88a52", "stroke-width": "1.2" }, lg);
      const lt = sv("text", { x: 0, y: 37, "text-anchor": "middle", fill: locked ? "#c4faec" : "#f2dbb4", "font-family": "Marcellus,Georgia,serif", "font-size": "11", "font-weight": "700" }, lg);
      lt.textContent = locked ? lblLocked : lblOpen;
      lg.addEventListener("click", handler);
    };

    drawForgedLatch("ctp-svg-cablock", CAB_X - cabW / 2 - 28, cabTop + 68, state.cabLock, 1, "TRAVADA", "SOLTA", onToggleCabLock);

    // 5. COUNTERWEIGHT WROUGHT-IRON BASKET (Right Lantern-Lit Chute)
    const cwW = 116;
    const cwH = 122;
    const cwG = sv("g", { transform: `translate(${CW_X - cwW / 2}, ${cwTop})` }, svg);
    sv("path", { d: `M ${cwW / 2} 0 L 10 24 L ${cwW - 10} 24 Z`, fill: "none", stroke: "#9c8e7a", "stroke-width": "4", "stroke-linejoin": "round" }, cwG);
    sv("rect", { x: 5, y: 28, width: cwW, height: cwH - 22, rx: 5, fill: "rgba(0,0,0,0.52)" }, cwG);
    sv("rect", { x: 0, y: 24, width: cwW, height: cwH - 24, rx: 5, fill: "rgba(20,17,14,0.74)", stroke: "#9c8d78", "stroke-width": "2.6" }, cwG);
    for (let bx = 22; bx < cwW - 14; bx += 22) {
      sv("line", { x1: bx, y1: 26, x2: bx, y2: cwH - 4, stroke: "rgba(168,148,118,0.28)", "stroke-width": "2.4" }, cwG);
    }
    sv("rect", { x: -2, y: cwH - 8, width: cwW + 4, height: 10, rx: 2, fill: "url(#ctp-iron)", stroke: "#c9b38c", "stroke-width": "1.3" }, cwG);

    // Cast-iron & bronze trapezoidal ingots stacked visibly inside basket!
    const activePlates = data.weights.filter((_, i) => state.cwMask & (1 << i));
    activePlates.forEach((wVal, k) => {
      const py = cwH - 24 - k * 17;
      const pw = Math.min(cwW - 14, 62 + wVal * 1.2);
      const xL = (cwW - pw) / 2;
      sv("polygon", {
        points: `${xL + 4},${py} ${xL + pw - 4},${py} ${xL + pw},${py + 15} ${xL},${py + 15}`,
        fill: "url(#ctp-bronze)", stroke: "#3b2308", "stroke-width": "1.4"
      }, cwG);
      const wt = sv("text", { x: cwW / 2, y: py + 11.5, "text-anchor": "middle", fill: "#241304", "font-family": "Marcellus,Georgia,serif", "font-size": "11", "font-weight": "700" }, cwG);
      wt.textContent = `${wVal} kg`;
    });

    // Symmetrical Riveted Brass Counterweight Total Readout Plaque below basket!
    const balOk = currentBasketW() === currentCabinW() / data.ma;
    sv("rect", { x: cwW / 2 - 58, y: cwH + 8, width: 116, height: 36, rx: 6, fill: "rgba(18,13,9,0.95)", stroke: balOk && state.newRope ? "#7fd4be" : "#f0c878", "stroke-width": "2" }, cwG);
    const cwt = sv("text", { x: cwW / 2, y: cwH + 33, "text-anchor": "middle", fill: balOk && state.newRope ? "#b8faea" : "#ffe8be", "font-family": "Marcellus,Georgia,serif", "font-size": "23", "font-weight": "700" }, cwG);
    cwt.textContent = `${currentBasketW()} kg`;

    // 6. FORGED-IRON COUNTERWEIGHT CLAMP (`Trava do Cesto`)
    drawForgedLatch("ctp-svg-cwlock", CW_X + cwW / 2 + 28, cwTop + 62, state.cwLock, -1, "TRAVADO", "SOLTO", onToggleCwLock);

    // 7. 3-Slip Safety Rail Gauge on bottom-left corner of shaft
    sv("rect", { x: 18, y: H - 56, width: 130, height: 38, rx: 6, fill: "rgba(14,12,10,0.88)", stroke: slips > 0 ? "#e88a52" : "rgba(196,158,104,0.45)", "stroke-width": "1.4" }, svg);
    const sLbl = sv("text", { x: 83, y: H - 41, "text-anchor": "middle", fill: "#c9baa0", "font-family": "Marcellus,Georgia,serif", "font-size": "11", "letter-spacing": "0.8" }, svg);
    sLbl.textContent = "DESLIZES";
    for (let k = 0; k < 3; k++) {
      sv("circle", { cx: 55 + k * 28, cy: H - 28, r: 6.5, fill: k < slips ? "#e65b45" : "#22201d", stroke: k < slips ? "#ffbe9e" : "#786c5c", "stroke-width": "1.4" }, svg);
    }
  }

  function renderControls() {
    if (actionsEl) {
      actionsEl.replaceChildren();
      const defs = [
        {
          id: "ctp-btn-cablock",
          title: "Trava Cabine",
          sub: state.cabLock ? "Trancada (segura)" : "Solta",
          cls: state.cabLock ? "on" : "",
          fn: onToggleCabLock
        },
        {
          id: "ctp-btn-cwlock",
          title: "Trava Cesto",
          sub: state.cwLock ? "Trancado" : "Solto (puxa)",
          cls: state.cwLock ? "on" : "",
          fn: onToggleCwLock
        },
        {
          id: "ctp-btn-old",
          title: "Corda Velha",
          sub: state.oldRope ? "Amarrada (soltar)" : "Removida ✓",
          cls: state.oldRope ? "warn" : "on",
          fn: onToggleOldRope
        },
        {
          id: "ctp-btn-new",
          title: "Corda Nova",
          sub: state.newRope ? `Passada (÷${data.ma}) ✓` : "Enrolada (passar)",
          cls: state.newRope ? "on" : "",
          fn: onToggleNewRope
        }
      ];
      defs.forEach(d => {
        const b = document.createElement("button");
        b.type = "button";
        b.id = d.id;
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

    if (weightsEl) {
      weightsEl.replaceChildren();
      const lbl = document.createElement("span");
      lbl.className = "ctp-weights-lbl";
      lbl.textContent = `Pesos no Cesto (${currentBasketW()} kg):`;
      weightsEl.appendChild(lbl);
      data.weights.forEach((wVal, idx) => {
        const inBasket = !!(state.cwMask & (1 << idx));
        const b = document.createElement("button");
        b.type = "button";
        b.id = `ctp-w-${idx}`;
        b.className = "ctp-wbtn" + (inBasket ? " in" : "");
        b.setAttribute("aria-pressed", String(inBasket));
        b.textContent = `${inBasket ? "✓ " : "+"}${wVal} kg`;
        b.addEventListener("click", () => onToggleWeight(idx));
        weightsEl.appendChild(b);
      });
    }

    const st = $("ctp-stat");
    if (st) st.textContent = `Roldanas: ${data.pulleys} (÷${data.ma}) · Deslizes: ${slips}/3`;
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
        ? `Troque a corda velha pela nova passando pelas ${data.pulleys} roldanas móveis (÷${data.ma}) sem deixar a cabine descer. Atenção: alguém pode entrar no meio do trabalho!`
        : `Troque a corda velha pela nova passando ${data.pulleys === 1 ? "pela roldana móvel (÷2)" : "pelas 2 roldanas móveis (÷4)"} sem deixar a cabine descer. Solte todas as travas ao final.`;
    }
    const rn = $("ctp-rule-note");
    if (rn) rn.textContent = `${data.pulleys} ${data.pulleys === 1 ? "roldana móvel divide" : "roldanas móveis dividem"} a força por ${data.ma}. Equilibre o cesto e solte as travas.`;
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

/* ============================================================================
   PUZZLE 12: O COFRE DAS ETIQUETAS (etiquetas · Masmorras)
   Padrão Museológico Astrolábio — Cofre Gótico Emoldurado (`bg-etiquetas-cofre.jpg`)
   - Moldura pesada de mogno/carvalho (`#pat-oak`) com cantoneiras de ferro rebitadas.
   - Prato monumental de bronze martelado (`#pat-bronze`) com filigrana de azinhavre
     (`#pat-verdigris`) encaixado no rebaixo circular de mármore verde da mesa gótica.
   - Fólio do Avaliador com recibo lacrado (sem duplicação!), lacres das regras em cera 3D
     (distinguindo Par I ◆, Par II ❖ e Desconto ✦) e bandeja de relíquias `2×5` compacta.
   - Solução estritamente única verificada sobre todos os 2^N subconjuntos (1.500 seeds).
   ============================================================================ */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, h, mulberry32, hashSeed, foley } = CORE;
  const KEY = "etiquetas";

  // 10 distinct antique collector curiosities (100% neutral, zero campaign names)
  const CATALOG = [
    { id: "calice",      name: "Cálice",      short: "Cálice",      fem: false },
    { id: "ampulheta",   name: "Ampulheta",   short: "Ampulheta",   fem: true  },
    { id: "bussola",     name: "Bússola",     short: "Bússola",     fem: true  },
    { id: "coroa",       name: "Coroa",       short: "Coroa",       fem: true  },
    { id: "camafeu",     name: "Camafeu",     short: "Camafeu",     fem: false },
    { id: "flauta",      name: "Flauta",      short: "Flauta",      fem: true  },
    { id: "escaravelho", name: "Escaravelho", short: "Escaravelho", fem: false },
    { id: "chave",       name: "Chave",       short: "Chave",       fem: true  },
    { id: "frasco",      name: "Frasco",      short: "Frasco",      fem: false },
    { id: "luneta",      name: "Luneta",      short: "Luneta",      fem: true  }
  ];

  // Crisp antique painted-metal illustration for each artifact (centered around 0,0 in ~52x48)
  function drawArtifactSVG(id, parent, scale = 1, cx = 0, cy = 0, gradPrefix = "et") {
    const g = sv("g", { transform: `translate(${cx},${cy}) scale(${scale})` }, parent);
    const gold = `url(#${gradPrefix}-gold)`;
    const silver = `url(#${gradPrefix}-silver)`;

    if (id === "calice") {
      sv("path", { d: "M-13,-18 L13,-18 L10,-4 C9,3 4,6 0,6 C-4,6 -9,3 -10,-4 Z", fill: silver, stroke: "#2b1e10", "stroke-width": 1.3 }, g);
      sv("rect", { x: -2.6, y: 6, width: 5.2, height: 11, rx: 1.5, fill: silver, stroke: "#2b1e10", "stroke-width": 1.1 }, g);
      sv("ellipse", { cx: 0, cy: 18, rx: 11, ry: 3.4, fill: gold, stroke: "#2b1e10", "stroke-width": 1.2 }, g);
      sv("ellipse", { cx: 0, cy: -18, rx: 13, ry: 3, fill: "#f2e8d4", stroke: "#5c4528", "stroke-width": 1.1 }, g);
      sv("circle", { cx: 0, cy: -6, r: 3.5, fill: "#c73530", stroke: "#f7d47c", "stroke-width": 1 }, g);
    } else if (id === "ampulheta") {
      sv("rect", { x: -13, y: -20, width: 26, height: 4, rx: 1.5, fill: gold, stroke: "#3b250b", "stroke-width": 1.1 }, g);
      sv("rect", { x: -13, y: 16, width: 26, height: 4, rx: 1.5, fill: gold, stroke: "#3b250b", "stroke-width": 1.1 }, g);
      sv("line", { x1: -10, y1: -16, x2: -10, y2: 16, stroke: "#c49448", "stroke-width": 2.2 }, g);
      sv("line", { x1: 10, y1: -16, x2: 10, y2: 16, stroke: "#c49448", "stroke-width": 2.2 }, g);
      sv("path", { d: "M-8,-16 L8,-16 C8,-6 2,-2 1.5,0 C2,2 8,6 8,16 L-8,16 C-8,6 -2,2 -1.5,0 C-2,-2 -8,-6 -8,-16 Z", fill: "rgba(210,234,242,0.28)", stroke: "#d9e6eb", "stroke-width": 1.1 }, g);
      sv("path", { d: "M-5.5,-9 L5.5,-9 L0,-1 Z", fill: "#e6b85c" }, g);
      sv("path", { d: "M-6.5,15.5 L6.5,15.5 L0,7.5 Z", fill: "#e6b85c" }, g);
    } else if (id === "bussola") {
      sv("circle", { cx: 0, cy: 2, r: 17, fill: gold, stroke: "#3b250b", "stroke-width": 1.4 }, g);
      sv("circle", { cx: 0, cy: 2, r: 13, fill: "#182829", stroke: "#b88a3c", "stroke-width": 1 }, g);
      sv("circle", { cx: 0, cy: -18, r: 3.4, fill: "none", stroke: "#e2b25c", "stroke-width": 2 }, g);
      sv("polygon", { points: "0,-8 3.2,2 0,4 -3.2,2", fill: "#d94e43" }, g);
      sv("polygon", { points: "0,12 3.2,2 0,0 -3.2,2", fill: "#e8dfc8" }, g);
      sv("circle", { cx: 0, cy: 2, r: 2, fill: "#f7d47c" }, g);
    } else if (id === "coroa") {
      sv("path", { d: "M-16,12 L-19,-8 L-8,1 L0,-14 L8,1 L19,-8 L16,12 Z", fill: gold, stroke: "#3d260a", "stroke-width": 1.3, "stroke-linejoin": "round" }, g);
      sv("rect", { x: -16, y: 10, width: 32, height: 5.5, rx: 2, fill: "#a87224", stroke: "#3d260a", "stroke-width": 1.2 }, g);
      sv("circle", { cx: 0, cy: 5, r: 3, fill: "#38a38d", stroke: "#fff0be", "stroke-width": 0.9 }, g);
      sv("circle", { cx: -10, cy: 6, r: 2.2, fill: "#cf453a" }, g);
      sv("circle", { cx: 10, cy: 6, r: 2.2, fill: "#cf453a" }, g);
    } else if (id === "camafeu") {
      sv("ellipse", { cx: 0, cy: 1, rx: 14, ry: 18, fill: gold, stroke: "#3d260a", "stroke-width": 1.4 }, g);
      sv("ellipse", { cx: 0, cy: 1, rx: 10.5, ry: 14, fill: "#28222a", stroke: "#e2b86a", "stroke-width": 0.9 }, g);
      sv("path", { d: "M-1,-8 C3,-8 5,-5 5,-2 C5,0 3.5,2 3.5,3 C5,5 6,8 5.5,11 L-5.5,11 C-5.5,7 -4,5 -3,3 C-5,1 -5.5,-3 -4,-6 C-3,-7.5 -2,-8 -1,-8 Z", fill: "#f3e5cd", stroke: "#b99c72", "stroke-width": 0.7 }, g);
    } else if (id === "flauta") {
      const fg = sv("g", { transform: "rotate(-34)" }, g);
      sv("rect", { x: -22, y: -3.6, width: 44, height: 7.2, rx: 3.4, fill: "#ece0c6", stroke: "#4a3820", "stroke-width": 1.2 }, fg);
      sv("rect", { x: -19, y: -4, width: 4, height: 8, rx: 1, fill: gold }, fg);
      sv("rect", { x: 15, y: -4, width: 4, height: 8, rx: 1, fill: gold }, fg);
      for (const hx of [-9, -3, 3, 9]) {
        sv("circle", { cx: hx, cy: 0, r: 1.7, fill: "#2a1d0f" }, fg);
      }
    } else if (id === "escaravelho") {
      sv("ellipse", { cx: 0, cy: 2, rx: 12.5, ry: 16, fill: "#28588f", stroke: "#f0c869", "stroke-width": 1.6 }, g);
      sv("path", { d: "M-12,-4 Q0,-8 12,-4", fill: "none", stroke: "#f0c869", "stroke-width": 1.4 }, g);
      sv("line", { x1: 0, y1: -6, x2: 0, y2: 18, stroke: "#f0c869", "stroke-width": 1.3 }, g);
      sv("circle", { cx: 0, cy: -14, r: 4.5, fill: gold, stroke: "#3b250b", "stroke-width": 1 }, g);
      sv("path", { d: "M-12,-2 L-17,-6 M12,-2 L17,-6 M-13,5 L-18,7 M13,5 L18,7", stroke: "#d9a94e", "stroke-width": 1.6, "stroke-linecap": "round" }, g);
    } else if (id === "chave") {
      const kg = sv("g", { transform: "rotate(-32)" }, g);
      sv("circle", { cx: -12, cy: 0, r: 8.5, fill: "none", stroke: gold, "stroke-width": 3.8 }, kg);
      sv("circle", { cx: -12, cy: 0, r: 3.5, fill: "none", stroke: "#fff0bd", "stroke-width": 1 }, kg);
      sv("rect", { x: -4, y: -2.2, width: 25, height: 4.4, rx: 1.5, fill: gold, stroke: "#3b250b", "stroke-width": 0.9 }, kg);
      sv("path", { d: "M12,2 L12,9 L15,9 L15,5 M18,2 L18,10 L21,10 L21,2", fill: "none", stroke: "#e8bc62", "stroke-width": 2.4, "stroke-linecap": "round" }, kg);
    } else if (id === "frasco") {
      sv("rect", { x: -4.5, y: -20, width: 9, height: 5.5, rx: 1.5, fill: "#7a4a24", stroke: "#2b1608", "stroke-width": 1 }, g);
      sv("rect", { x: -5.5, y: -15, width: 11, height: 6, rx: 1, fill: gold, stroke: "#3b250b", "stroke-width": 1 }, g);
      sv("path", { d: "M-5,-9 C-14,-4 -15,10 -10,16 C-6,19 6,19 10,16 C15,10 14,-4 5,-9 Z", fill: "#cf7a2a", stroke: "#f5cc7a", "stroke-width": 1.3 }, g);
      sv("ellipse", { cx: -4, cy: 4, rx: 3, ry: 6, fill: "rgba(255,235,190,0.34)", transform: "rotate(-12,-4,4)" }, g);
    } else {
      const lg = sv("g", { transform: "rotate(-26)" }, g);
      sv("rect", { x: -22, y: -4.5, width: 15, height: 9, rx: 1.5, fill: gold, stroke: "#3b250b", "stroke-width": 1.1 }, lg);
      sv("rect", { x: -7, y: -5.6, width: 14, height: 11.2, rx: 1.5, fill: "#7a4d24", stroke: "#3b250b", "stroke-width": 1.1 }, lg);
      sv("rect", { x: 7, y: -6.8, width: 15, height: 13.6, rx: 2, fill: gold, stroke: "#3b250b", "stroke-width": 1.2 }, lg);
      sv("ellipse", { cx: 22, cy: 0, rx: 2.2, ry: 6.2, fill: "#8ad4dc", stroke: "#3b250b", "stroke-width": 1 }, lg);
    }
    return g;
  }

  function evalSubset(mask, items, pairs, penalties) {
    let total = 0;
    const n = items.length;
    const pairPartner = new Array(n).fill(-1);
    for (const [a, b] of pairs) {
      pairPartner[a] = b;
      pairPartner[b] = a;
    }
    for (let i = 0; i < n; i++) {
      if (!((mask >> i) & 1)) continue;
      const p = pairPartner[i];
      if (p !== -1 && !((mask >> p) & 1)) continue;
      total += items[i].price;
    }
    for (const pen of penalties) {
      if (((mask >> pen.a) & 1) && ((mask >> pen.b) & 1)) {
        total -= pen.minus;
      }
    }
    return total;
  }

  function bitCount(m) {
    let c = 0;
    while (m) { m &= m - 1; c++; }
    return c;
  }

  function hasBrokenPair(mask, pairs) {
    for (const [a, b] of pairs) {
      const ha = !!((mask >> a) & 1);
      const hb = !!((mask >> b) & 1);
      if (ha !== hb) return true;
    }
    return false;
  }

  function solveAllValidMasks(items, pairs, penalties, target) {
    const n = items.length;
    const totalMasks = 1 << n;
    const matches = [];
    for (let m = 1; m < totalMasks; m++) {
      if (hasBrokenPair(m, pairs)) continue;
      if (evalSubset(m, items, pairs, penalties) === target) {
        matches.push(m);
      }
    }
    return matches;
  }

  // Deterministic generator with GUARANTEED UNIQUE SOLUTION verified across all 2^N subsets!
  function generateEtiquetas(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, "etiquetas-v1-" + nivel));
    const n = nivel === 1 ? 6 : (nivel === 2 ? 8 : 10);
    const numPairs = nivel === 1 ? 0 : (nivel === 2 ? 1 : 2);
    const numPenalties = 1;

    const pool = CATALOG.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const chosen = pool.slice(0, n);

    for (let attempt = 0; attempt < 500; attempt++) {
      const used = new Set();
      const items = chosen.map((cat, idx) => {
        let p = 7 + Math.floor(rng() * 35);
        while (used.has(p)) p = 7 + ((p - 7 + 1) % 35);
        used.add(p);
        return {
          idx,
          id: cat.id,
          name: cat.name,
          short: cat.short,
          fem: cat.fem,
          price: p,
          scratched: false
        };
      });

      const order = Array.from({ length: n }, (_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }

      const pairs = [];
      let cursor = 0;
      for (let k = 0; k < numPairs; k++) {
        const a = order[cursor++], b = order[cursor++];
        pairs.push(a < b ? [a, b] : [b, a]);
      }

      const penalties = [];
      for (let k = 0; k < numPenalties; k++) {
        const a = order[cursor++], b = order[cursor++];
        const minus = 3 + Math.floor(rng() * 5);
        penalties.push({ a: Math.min(a, b), b: Math.max(a, b), minus });
      }

      let solMask = 0;
      if (nivel === 1) {
        if (rng() < 0.6) {
          solMask |= (1 << penalties[0].a) | (1 << penalties[0].b);
          const rest = order.filter(x => x !== penalties[0].a && x !== penalties[0].b);
          solMask |= (1 << rest[0]);
        } else {
          solMask |= (1 << order[0]) | (1 << order[2]) | (1 << order[4]);
        }
      } else if (nivel === 2) {
        solMask |= (1 << pairs[0][0]) | (1 << pairs[0][1]);
        if (rng() < 0.55) {
          solMask |= (1 << penalties[0].a) | (1 << penalties[0].b);
        } else {
          solMask |= (1 << penalties[0].a) | (1 << order[cursor]);
        }
      } else {
        solMask |= (1 << pairs[0][0]) | (1 << pairs[0][1]);
        if (rng() < 0.5) {
          solMask |= (1 << pairs[1][0]) | (1 << pairs[1][1]);
          solMask |= (1 << order[cursor]);
        } else {
          solMask |= (1 << penalties[0].a) | (1 << penalties[0].b);
          solMask |= (1 << order[cursor]);
        }
      }

      const target = evalSubset(solMask, items, pairs, penalties);
      if (target < 24 || target > 175) continue;

      const matches = solveAllValidMasks(items, pairs, penalties, target);
      if (matches.length !== 1 || matches[0] !== solMask) continue;

      let receipt = null;
      if (nivel === 3) {
        const solIdxs = [];
        const otherIdxs = [];
        for (let i = 0; i < n; i++) {
          if ((solMask >> i) & 1) solIdxs.push(i);
          else otherIdxs.push(i);
        }
        const scratchedIdx = solIdxs[Math.floor(rng() * solIdxs.length)];
        const refPool = otherIdxs.length ? otherIdxs : solIdxs.filter(i => i !== scratchedIdx);
        const refIdx = refPool[Math.floor(rng() * refPool.length)];
        items[scratchedIdx].scratched = true;
        receipt = {
          scratchedIdx,
          refIdx,
          sum: items[scratchedIdx].price + items[refIdx].price
        };
      }

      return { nivel, n, items, pairs, penalties, target, solMask, receipt };
    }

    const fallbackPrices = [7, 13, 21, 34, 55, 89, 144, 233, 377, 610];
    const items = chosen.map((cat, idx) => ({
      idx, id: cat.id, name: cat.name, short: cat.short, fem: cat.fem,
      price: fallbackPrices[idx], scratched: false
    }));
    const pairs = nivel === 1 ? [] : (nivel === 2 ? [[0, 1]] : [[0, 1], [2, 3]]);
    const penalties = [{ a: n - 2, b: n - 1, minus: 4 }];
    const solMask = nivel === 1 ? ((1 << 0) | (1 << 2) | (1 << 4))
                  : nivel === 2 ? ((1 << 0) | (1 << 1) | (1 << 4) | (1 << 6))
                  : ((1 << 0) | (1 << 1) | (1 << 2) | (1 << 3) | (1 << 6));
    const target = evalSubset(solMask, items, pairs, penalties);
    let receipt = null;
    if (nivel === 3) {
      items[6].scratched = true;
      receipt = { scratchedIdx: 6, refIdx: 4, sum: items[6].price + items[4].price };
    }
    return { nivel, n, items, pairs, penalties, target, solMask, receipt };
  }

  // Test harness hook for test_all_seeds.mjs BEFORE DOM checks!
  window.__PUZZLE_TEST_HARNESS__ = window.__PUZZLE_TEST_HARNESS__ || {};
  window.__PUZZLE_TEST_HARNESS__[KEY] = (seed, nivel) => {
    const p = generateEtiquetas(seed, nivel);
    const matches = solveAllValidMasks(p.items, p.pairs, p.penalties, p.target);
    const unique = matches.length === 1 && matches[0] === p.solMask;
    const pairOk = !hasBrokenPair(p.solMask, p.pairs);
    let receiptOk = true;
    if (nivel === 3) {
      if (!p.receipt) receiptOk = false;
      else {
        const { scratchedIdx, refIdx, sum } = p.receipt;
        if (!p.items[scratchedIdx].scratched || p.items[refIdx].scratched) receiptOk = false;
        if (p.items[scratchedIdx].price + p.items[refIdx].price !== sum) receiptOk = false;
      }
    }
    const sig = p.items.map(it => it.id + ":" + it.price).join(",") + "|T=" + p.target;
    return { ok: unique && pairOk && receiptOk, sig };
  };

  // ==================== INTERACTIVE RUNTIME ====================
  const svg = $("eti-svg");
  const receiptBarEl = $("eti-receipt-bar");
  const sealsEl = $("eti-seals");
  const shelfEl = $("eti-shelf");
  const statEl = $("eti-stat");
  const briefEl = $("eti-brief");
  const testBtn = $("eti-test");
  const clearBtn = $("eti-clear");
  const hintBtn = $("eti-hint");
  const resetBtn = $("eti-reset");
  const vicEl = $("eti-victory");

  if (!svg || !shelfEl) return;

  let cfg = CORE.getConfig(KEY);
  let P = null;
  let placedMask = 0;
  let won = false;
  let attempts = 0;
  let touches = 0;
  let hintCount = 0;
  let plateAnim = "";
  let animTimer = null;

  function getPairInfo(idx) {
    for (let k = 0; k < P.pairs.length; k++) {
      const [a, b] = P.pairs[k];
      if (a === idx) return { pairIdx: k, partner: b };
      if (b === idx) return { pairIdx: k, partner: a };
    }
    return null;
  }
  function getPartner(idx) {
    const info = getPairInfo(idx);
    return info ? info.partner : -1;
  }
  function getPenalty(idx) {
    for (const pen of P.penalties) {
      if (pen.a === idx) return { other: pen.b, minus: pen.minus };
      if (pen.b === idx) return { other: pen.a, minus: pen.minus };
    }
    return null;
  }
  function hasScratchedOnPlate() {
    return !!(P.receipt && ((placedMask >> P.receipt.scratchedIdx) & 1));
  }

  function getPlateAnalysis() {
    const placedIdxs = [];
    for (let i = 0; i < P.n; i++) {
      if ((placedMask >> i) & 1) placedIdxs.push(i);
    }
    const sum = evalSubset(placedMask, P.items, P.pairs, P.penalties);
    const activePairs = [];
    const brokenPairs = [];
    for (let k = 0; k < P.pairs.length; k++) {
      const [a, b] = P.pairs[k];
      const ha = !!((placedMask >> a) & 1);
      const hb = !!((placedMask >> b) & 1);
      if (ha && hb) activePairs.push({ k, a, b });
      else if (ha || hb) brokenPairs.push({ k, a, b });
    }
    const activePenalties = [];
    for (const pen of P.penalties) {
      if (((placedMask >> pen.a) & 1) && ((placedMask >> pen.b) & 1)) {
        activePenalties.push(pen);
      }
    }
    return { placedIdxs, sum, activePairs, brokenPairs, activePenalties };
  }

  function getHints() {
    const solCount = bitCount(P.solMask);
    const msgs = [];

    if (P.receipt) {
      const sIt = P.items[P.receipt.scratchedIdx];
      const rIt = P.items[P.receipt.refIdx];
      msgs.push(`Pelo recibo do inventário, ${sIt.name} + ${rIt.name} (${rIt.price}) = ${P.receipt.sum}. Logo, ${sIt.name} vale ${P.receipt.sum} − ${rIt.price} = ${sIt.price}.`);
    } else if (P.pairs.length) {
      const [a, b] = P.pairs[0];
      const pen = P.penalties[0];
      msgs.push(`Lembre-se: ${P.items[a].name} e ${P.items[b].name} só somam em par (e não podem ficar separados no prato); já ${P.items[pen.a].name} + ${P.items[pen.b].name} perdem ${pen.minus} quando estão juntos.`);
    } else {
      const pen = P.penalties[0];
      msgs.push(`Fique atento à etiqueta de desconto: ${P.items[pen.a].name} e ${P.items[pen.b].name} juntos perdem ${pen.minus} pontos na soma.`);
    }

    let h2 = `A única combinação exata usa exatamente ${solCount} objetos sobre o prato.`;
    if (P.pairs.length) {
      const activeInSol = P.pairs.filter(([a]) => (P.solMask >> a) & 1);
      if (activeInSol.length) {
        const [a, b] = activeInSol[0];
        h2 += ` O par ${P.items[a].name} + ${P.items[b].name} faz parte da solução.`;
      }
    }
    msgs.push(h2);

    let wrongPlaced = -1;
    let missingCorrect = -1;
    for (let i = 0; i < P.n; i++) {
      const inSol = !!((P.solMask >> i) & 1);
      const onPl = !!((placedMask >> i) & 1);
      if (onPl && !inSol && wrongPlaced === -1) wrongPlaced = i;
      if (inSol && !onPl && missingCorrect === -1) missingCorrect = i;
    }
    if (wrongPlaced !== -1) {
      msgs.push(`Passo certo agora: retire ${P.items[wrongPlaced].name} do prato — não entra na combinação única.`);
    } else if (missingCorrect !== -1) {
      msgs.push(`Passo certo agora: coloque ${P.items[missingCorrect].name} (${P.items[missingCorrect].price}) sobre o prato.`);
    } else {
      msgs.push(`As relíquias certas já estão no prato — toque em Testar Cofre!`);
    }
    return msgs;
  }

  // Sculpted Museum Shadowbox Frame (matching Astrolábio / Pipas / Tampa / Sinos / Escoras / Contrapeso)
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
    sv("rect", { x: FR - 2.5, y: FR - 2.5, width: W - FR * 2 + 5, height: H - FR * 2 + 5, fill: "none", stroke: "rgba(218,174,104,0.34)", "stroke-width": "1.2" }, fg);

    const corners = [
      [0, 0, 1, 1],
      [W, 0, -1, 1],
      [0, H, 1, -1],
      [W, H, -1, -1]
    ];
    corners.forEach(([cx, cy, sx, sy]) => {
      const cg = sv("g", { transform: `translate(${cx},${cy}) scale(${sx},${sy})` }, fg);
      sv("path", {
        d: "M 0 0 L 54 0 L 54 22 L 22 22 L 22 54 L 0 54 Z",
        fill: "url(#et-iron)", stroke: "#14100c", "stroke-width": "1.5"
      }, cg);
      sv("path", {
        d: "M 2 2 L 52 2 L 52 20 L 20 20 L 20 52 L 2 52 Z",
        fill: "none", stroke: "rgba(216,184,132,0.28)", "stroke-width": "1.1"
      }, cg);
      [[11, 11], [41, 11], [11, 41]].forEach(([rx, ry]) => {
        sv("circle", { cx: rx + 1, cy: ry + 1.2, r: 3.9, fill: "rgba(0,0,0,0.65)" }, cg);
        sv("circle", { cx: rx, cy: ry, r: 3.6, fill: "url(#et-gold)", stroke: "#281909", "stroke-width": "1.1" }, cg);
        sv("circle", { cx: rx - 1, cy: ry - 1, r: 1.1, fill: "#fff2c6", opacity: "0.75" }, cg);
      });
    });
  }

  function renderStage() {
    svg.replaceChildren();
    const isMob = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(max-width: 540px)").matches;
    const W = 820;
    const H = isMob ? 360 : 660;
    const FR = isMob ? 18 : 24;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const defs = sv("defs", {}, svg);

    const cp = sv("clipPath", { id: "et-inner-clip" }, defs);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2 }, cp);

    const gGold = sv("linearGradient", { id: "et-gold", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0b5" }, gGold);
    sv("stop", { offset: "45%", "stop-color": "#d8a446" }, gGold);
    sv("stop", { offset: "100%", "stop-color": "#7c5316" }, gGold);

    const gSilver = sv("linearGradient", { id: "et-silver", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f6f7f5" }, gSilver);
    sv("stop", { offset: "50%", "stop-color": "#b7bec2" }, gSilver);
    sv("stop", { offset: "100%", "stop-color": "#60696e" }, gSilver);

    const gIron = sv("linearGradient", { id: "et-iron", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#6c6359" }, gIron);
    sv("stop", { offset: "50%", "stop-color": "#3a342d" }, gIron);
    sv("stop", { offset: "100%", "stop-color": "#181512" }, gIron);

    const gPlateSheen = sv("radialGradient", { id: "et-plate-sheen", cx: "48%", cy: "36%", r: "60%" }, defs);
    sv("stop", { offset: "0%", "stop-color": won ? "rgba(182,250,224,0.34)" : "rgba(255,216,138,0.28)" }, gPlateSheen);
    sv("stop", { offset: "58%", "stop-color": "rgba(42,26,10,0.38)" }, gPlateSheen);
    sv("stop", { offset: "100%", "stop-color": "rgba(12,7,4,0.72)" }, gPlateSheen);

    const gCandleGlow = sv("radialGradient", { id: "et-candle-glow", cx: "50%", cy: "48%", r: "52%" }, defs);
    sv("stop", { offset: "0%", "stop-color": won ? "#8ef0d2" : "#ffcf72", "stop-opacity": won ? "0.42" : "0.26" }, gCandleGlow);
    sv("stop", { offset: "100%", "stop-color": "#000000", "stop-opacity": "0" }, gCandleGlow);

    const gVig = sv("radialGradient", { id: "et-vig", cx: "50%", cy: "52%", r: "66%" }, defs);
    sv("stop", { offset: "56%", "stop-color": "rgba(8,6,4,0)" }, gVig);
    sv("stop", { offset: "100%", "stop-color": "rgba(6,4,3,0.48)" }, gVig);

    // 1. Clipped Painted Gothic Vault & Emerald-Marble Tabletop Backdrop (`bg-etiquetas-cofre.jpg`)
    const scene = sv("g", { "clip-path": "url(#et-inner-clip)" }, svg);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2, fill: "#100c08" }, scene);
    sv("image", {
      href: "./assets/puzzles-teste/bg-etiquetas-cofre.jpg",
      x: FR,
      y: isMob ? FR - 132 : FR,
      width: W - FR * 2,
      height: isMob ? H + 150 : H - FR * 2,
      preserveAspectRatio: "xMidYMid slice",
      opacity: "0.97"
    }, scene);
    sv("rect", { x: FR, y: FR, width: W - FR * 2, height: H - FR * 2, fill: "url(#et-vig)" }, scene);

    // 2. Monumental Hammered-Bronze & Verdigris Vault Plate seated inside the emerald marble recess!
    const basePlateY = isMob ? 204 : 444;
    const plateY = plateAnim === "sink" ? basePlateY + 14 : (plateAnim === "open" ? basePlateY - 8 : basePlateY);
    const rxOuter = isMob ? 266 : 272;
    const ryOuter = isMob ? 74 : 84;

    const plateG = sv("g", {
      id: "eti-plate-hit",
      style: "cursor:pointer",
      role: "button",
      tabindex: "0",
      "aria-label": "Testar prato do cofre"
    }, scene);

    // Warm candlelight reflection halo on emerald marble
    sv("ellipse", { cx: W / 2, cy: basePlateY + 6, rx: rxOuter + 44, ry: ryOuter + 30, fill: "url(#et-candle-glow)" }, plateG);
    // Deep recessed stone socket & cast drop shadow
    sv("ellipse", { cx: W / 2, cy: basePlateY + 14, rx: rxOuter + 14, ry: ryOuter + 11, fill: "rgba(6,4,3,0.78)", stroke: "#483820", "stroke-width": "2.4" }, plateG);
    // Sculpted thick hammered-bronze outer rim (`#pat-bronze`)
    sv("ellipse", { cx: W / 2, cy: plateY + 10, rx: rxOuter, ry: ryOuter, fill: "#281808", stroke: "#140b04", "stroke-width": "2" }, plateG);
    sv("ellipse", { cx: W / 2, cy: plateY, rx: rxOuter, ry: ryOuter, fill: "url(#pat-bronze)", stroke: won ? "#9ef0d6" : "#f4cf80", "stroke-width": "2.6", filter: "url(#f-cast-shadow)" }, plateG);
    // Oxidized verdigris inlay filigree collar (`#pat-verdigris`)
    sv("ellipse", { cx: W / 2, cy: plateY, rx: rxOuter - 15, ry: ryOuter - 8.5, fill: "url(#pat-verdigris)", stroke: "#1f1409", "stroke-width": "1.6" }, plateG);
    // Hammered-bronze inner offering platter with warm candlelight sheen
    sv("ellipse", { cx: W / 2, cy: plateY, rx: rxOuter - 28, ry: ryOuter - 15.5, fill: "url(#pat-bronze)", stroke: "#dfba72", "stroke-width": "1.6" }, plateG);
    sv("ellipse", { cx: W / 2, cy: plateY, rx: rxOuter - 28, ry: ryOuter - 15.5, fill: "url(#et-plate-sheen)" }, plateG);
    // Etched antique scale rings inside bronze platter
    sv("ellipse", { cx: W / 2, cy: plateY, rx: rxOuter - 52, ry: ryOuter - 28, fill: "none", stroke: "rgba(244,208,128,0.28)", "stroke-width": "1.1" }, plateG);

    // 16 sculpted 3D brass rivets around the bronze bezel
    for (let r = 0; r < 16; r++) {
      const ang = (r / 16) * Math.PI * 2;
      const rxp = W / 2 + Math.cos(ang) * (rxOuter - 7.5);
      const ryp = plateY + Math.sin(ang) * (ryOuter - 4.2);
      sv("circle", { cx: rxp, cy: ryp, r: 2.7, fill: "#fae09c", stroke: "#3b2308", "stroke-width": "0.9" }, plateG);
    }

    // 3. Sculpted Arch Keystone Bronze Escutcheon Crest (`ALVO DO COFRE: 151`)
    const crestY = isMob ? 26 : 54;
    const crestW = isMob ? 228 : 254;
    const crestH = isMob ? 64 : 84;
    const crestG = sv("g", { transform: `translate(${W / 2 - crestW / 2}, ${crestY})`, filter: "url(#f-cast-shadow-deep)" }, scene);
    // Outer beveled cast-bronze frame
    sv("rect", {
      x: 0, y: 0, width: crestW, height: crestH, rx: 8,
      fill: won ? "url(#pat-verdigris)" : "url(#pat-bronze)",
      stroke: "#1c1106", "stroke-width": "2.2"
    }, crestG);
    // Deep recessed dark engraved dial face
    sv("rect", {
      x: 6, y: 6, width: crestW - 12, height: crestH - 12, rx: 5,
      fill: won ? "rgba(14,36,30,0.88)" : "rgba(18,12,7,0.88)",
      stroke: won ? "#a4ecd6" : "#f2cb7a", "stroke-width": "1.3"
    }, crestG);
    [[12, 12], [crestW - 12, 12], [12, crestH - 12], [crestW - 12, crestH - 12]].forEach(([rx, ry]) => {
      sv("circle", { cx: rx, cy: ry, r: 2.6, fill: "#f6d68c", stroke: "#2c1907", "stroke-width": "0.8" }, crestG);
    });
    sv("text", {
      x: crestW / 2, y: isMob ? 23 : 29, "text-anchor": "middle",
      fill: won ? "#a6f0da" : "#e2c384",
      "font-family": "Marcellus,Georgia,serif",
      "font-size": isMob ? 11.5 : 13.5, "font-weight": "700", "letter-spacing": "2"
    }, crestG).textContent = won ? "COFRE DESTRAVADO" : "ALVO DO COFRE";
    sv("text", {
      x: crestW / 2, y: isMob ? 53 : 68, "text-anchor": "middle",
      fill: won ? "#e0fff5" : "#fff1c6",
      "font-family": "Marcellus,Georgia,serif",
      "font-size": isMob ? 31 : 40, "font-weight": "700"
    }, crestG).textContent = String(P.target);

    // 4. Placed Illustrated Relics Physically Seated on the Hammered-Bronze Platter!
    const { placedIdxs, sum, activePairs, brokenPairs, activePenalties } = getPlateAnalysis();
    const count = placedIdxs.length;

    if (count === 0) {
      sv("text", {
        x: W / 2, y: plateY + 6, "text-anchor": "middle",
        fill: "rgba(250,232,190,0.86)",
        "font-family": "Marcellus,Georgia,serif",
        "font-size": isMob ? 18 : 19, "font-weight": "700", "letter-spacing": "0.6"
      }, plateG).textContent = "Pouse as relíquias no prato";
    } else {
      const span = Math.min(396, (count - 1) * 86);
      const startX = W / 2 - span / 2;
      const stepX = count > 1 ? span / (count - 1) : 0;
      const sc = count <= 4 ? 1.18 : (count <= 6 ? 1.02 : 0.88);

      placedIdxs.forEach((idx, pos) => {
        const it = P.items[idx];
        const px = startX + pos * stepX;
        const arcY = count > 2 ? Math.sin((pos / (count - 1)) * Math.PI) * -10 : 0;
        const py = plateY - 14 + arcY;

        // Grounded contact shadow on the hammered bronze surface
        sv("ellipse", { cx: px + 2, cy: py + 22 * sc, rx: 19 * sc, ry: 5.8 * sc, fill: "rgba(0,0,0,0.62)" }, plateG);
        drawArtifactSVG(it.id, plateG, sc, px, py - 2, "et");

        // Miniature hanging ivory-parchment price tag tied below each seated relic!
        const partner = getPartner(idx);
        const unpaired = partner !== -1 && !((placedMask >> partner) & 1);
        const lbl = it.scratched ? "??" : (unpaired ? "0 · par" : String(it.price));
        const pillW = unpaired ? 56 : 38;
        const pillY = py + 23 * sc;
        sv("rect", {
          x: px - pillW / 2, y: pillY, width: pillW, height: 19, rx: 3,
          fill: unpaired ? "#823814" : (it.scratched ? "#ccb386" : "#efe0bc"),
          stroke: unpaired ? "#f5ab5a" : (it.scratched ? "#742c1e" : "#7c5722"),
          "stroke-width": 1.4
        }, plateG);
        sv("text", {
          x: px, y: pillY + 13.5, "text-anchor": "middle",
          fill: unpaired ? "#ffe8ca" : (it.scratched ? "#58180e" : "#241304"),
          "font-family": "Marcellus,Georgia,serif",
          "font-size": 12.2, "font-weight": "700"
        }, plateG).textContent = lbl;
      });
    }

    // 5. Front Riveted Bronze Scale Readout Plaque anchored cleanly along the mahogany table rim!
    const maskedSum = hasScratchedOnPlate() && !won;
    const isExactReady = count > 0 && !maskedSum && sum === P.target && brokenPairs.length === 0;
    const sumLabel = count === 0
      ? "PRATO VAZIO"
      : maskedSum
        ? `NO PRATO: ??  (${count} ${count === 1 ? "ITEM" : "ITENS"})`
        : `NO PRATO: ${sum}  /  ALVO ${P.target}`;

    const plqW = isMob ? 290 : 316;
    const plqH = isMob ? 34 : 42;
    const plqY = isMob ? H - FR - plqH - 8 : 566;
    const plqG = sv("g", { transform: `translate(${W / 2 - plqW / 2}, ${plqY})`, filter: "url(#f-cast-shadow)" }, plateG);
    sv("rect", {
      x: 0, y: 0, width: plqW, height: plqH, rx: 5,
      fill: won || isExactReady ? "url(#pat-verdigris)" : "url(#pat-bronze)",
      stroke: "#1c1106", "stroke-width": "2"
    }, plqG);
    sv("rect", {
      x: 4, y: 4, width: plqW - 8, height: plqH - 8, rx: 3,
      fill: won || isExactReady ? "rgba(14,38,32,0.88)" : "rgba(18,12,7,0.88)",
      stroke: won || isExactReady ? "#a4ecd6" : "#f0ca7a", "stroke-width": "1.2"
    }, plqG);
    [[9, 9], [plqW - 9, 9], [9, plqH - 9], [plqW - 9, plqH - 9]].forEach(([rx, ry]) => {
      sv("circle", { cx: rx, cy: ry, r: 2.2, fill: "#f4d286", stroke: "#281708", "stroke-width": "0.8" }, plqG);
    });
    sv("text", {
      x: plqW / 2, y: isMob ? 22 : 27, "text-anchor": "middle",
      fill: won || isExactReady ? "#d8fff2" : "#fff1cc",
      "font-family": "Marcellus,Georgia,serif",
      "font-size": isMob ? 14 : 16.5, "font-weight": "700", "letter-spacing": "0.6"
    }, plqG).textContent = sumLabel;

    // Subtle live rule-trigger plaques flanking the lower table rim ONLY when active on Desktop!
    if (!isMob) {
      const notes = [];
      for (const ap of activePairs) {
        notes.push({ text: `${ap.k === 0 ? "◆" : "❖"} Par ok`, pat: "verdigris" });
      }
      for (const bp of brokenPairs) {
        notes.push({ text: `⚠ Falta par`, pat: "warn" });
      }
      for (const pen of activePenalties) {
        notes.push({ text: `✦ −${pen.minus} ativo`, pat: "pen" });
      }
      notes.slice(0, 2).forEach((nt, idx) => {
        const nx = idx === 0 ? FR + 24 : W - FR - 156;
        const ng = sv("g", { transform: `translate(${nx}, ${plqY + 4})`, filter: "url(#f-cast-shadow)" }, scene);
        sv("rect", {
          x: 0, y: 0, width: 132, height: 34, rx: 4,
          fill: nt.pat === "verdigris" ? "url(#pat-verdigris)" : "url(#pat-bronze)",
          stroke: "#1c1106", "stroke-width": "1.6"
        }, ng);
        sv("rect", {
          x: 3.5, y: 3.5, width: 125, height: 27, rx: 2.5,
          fill: nt.pat === "verdigris" ? "rgba(14,40,34,0.86)" : (nt.pat === "warn" ? "rgba(78,34,12,0.88)" : "rgba(74,20,18,0.88)"),
          stroke: nt.pat === "verdigris" ? "#9de4ce" : (nt.pat === "warn" ? "#f4ac58" : "#e8887c"),
          "stroke-width": "1.1"
        }, ng);
        sv("text", {
          x: 66, y: 21.5, "text-anchor": "middle",
          fill: nt.pat === "verdigris" ? "#d6faee" : (nt.pat === "warn" ? "#ffe4be" : "#ffd8d2"),
          "font-family": "Marcellus,Georgia,serif", "font-size": 12.5, "font-weight": "700"
        }, ng).textContent = nt.text;
      });
    }

    plateG.addEventListener("click", () => testVault());
    plateG.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); testVault(); }
    });

    // 6. Outer Heavy Oak & Riveted-Iron Museum Shadowbox Frame
    drawMuseumFrame(svg, W, H, FR);
  }

  function renderSealsAndReceipt() {
    const { activePairs, brokenPairs, activePenalties } = getPlateAnalysis();

    if (sealsEl) {
      sealsEl.replaceChildren();
      P.pairs.forEach(([a, b], k) => {
        const isLit = activePairs.some(p => p.k === k);
        const isBroken = brokenPairs.some(p => p.k === k);
        const sym = k === 0 ? "◆" : "❖";
        const cls = "eti-seal " + (k === 0 ? "p1" : "p2") + (isLit ? " lit" : "") + (isBroken ? " warn" : "");
        const s = h("span", { class: cls, title: `Par obrigatório: ${P.items[a].name} + ${P.items[b].name}` }, `${sym} Par ${k === 0 ? "I" : "II"}${isLit ? " ✓" : (isBroken ? " !" : "")}`);
        sealsEl.appendChild(s);
      });
      P.penalties.forEach(pen => {
        const isAct = activePenalties.some(p => p.a === pen.a && p.b === pen.b);
        const s = h("span", { class: "eti-seal" + (isAct ? " lit" : ""), title: `Desconto de dupla: ${P.items[pen.a].name} + ${P.items[pen.b].name} perdem ${pen.minus}` }, `✦ −${pen.minus}${isAct ? " ativo" : ""}`);
        sealsEl.appendChild(s);
      });
    }

    if (receiptBarEl) {
      if (P.receipt) {
        const sIt = P.items[P.receipt.scratchedIdx];
        const rIt = P.items[P.receipt.refIdx];
        receiptBarEl.hidden = false;
        receiptBarEl.replaceChildren();
        receiptBarEl.append(
          h("span", { class: "eti-receipt-wax", "aria-hidden": "true" }, "✦"),
          h("span", { class: "eti-rb-kicker" }, "Recibo:"),
          h("strong", {}, `${sIt.short} + ${rIt.short} = ${P.receipt.sum}`)
        );
      } else {
        receiptBarEl.hidden = true;
      }
    }
  }

  function renderShelf() {
    shelfEl.replaceChildren();

    P.items.forEach((it, idx) => {
      const on = !!((placedMask >> idx) & 1);
      const pairInfo = getPairInfo(idx);
      const pen = getPenalty(idx);

      const btn = h("button", {
        type: "button",
        id: "eti-item-" + idx,
        "data-item": String(idx),
        class: "eti-card" + (on ? " on" : "") + (it.scratched ? " scratched" : ""),
        "aria-pressed": on ? "true" : "false",
        onclick: () => toggleItem(idx)
      });

      const well = h("span", { class: "eti-icon-well", "aria-hidden": "true" });
      const iconSvg = sv("svg", { viewBox: "-24 -22 48 44", class: "eti-icon" });
      drawArtifactSVG(it.id, iconSvg, 0.96, 0, 0, "et");
      well.appendChild(iconSvg);

      const info = h("span", { class: "eti-info" });
      info.appendChild(h("strong", { class: "eti-name" }, it.name));

      if (pairInfo) {
        const { pairIdx, partner } = pairInfo;
        const partnerOn = !!((placedMask >> partner) & 1);
        const sym = pairIdx === 0 ? "◆" : "❖";
        const baseCls = pairIdx === 0 ? "pair1" : "pair2";
        const cls = "eti-note " + (on && !partnerOn ? "pair-warn" : (baseCls + (on && partnerOn ? " lit" : "")));
        info.appendChild(h("span", { class: cls }, `${sym} ${P.items[partner].short}`));
      } else if (pen) {
        const bothOn = on && !!((placedMask >> pen.other) & 1);
        const cls = "eti-note pen" + (bothOn ? " active" : "");
        info.appendChild(h("span", { class: cls }, `✦ −${pen.minus} ${P.items[pen.other].short}`));
      } else if (it.scratched) {
        info.appendChild(h("span", { class: "eti-note blot-note" }, "✎ Ver recibo"));
      } else {
        info.appendChild(h("span", { class: "eti-note plain" }, on ? "No prato ✓" : "Valor livre"));
      }

      const tag = h("span", { class: "eti-tag" + (it.scratched ? " blot" : "") }, it.scratched ? "??" : String(it.price));
      if (it.scratched) tag.title = "Etiqueta borrada — descubra pelo recibo do inventário";

      btn.append(well, info, tag);
      shelfEl.appendChild(btn);
    });
  }

  function renderAll() {
    const count = bitCount(placedMask);
    if (statEl) statEl.textContent = `Alvo: ${P.target} · Prato: ${count} · Tent.: ${attempts}`;
    if (testBtn) {
      testBtn.disabled = won || count === 0;
      testBtn.replaceChildren();
      const ic = sv("svg", { viewBox: "0 0 18 18", width: "15", height: "15", "aria-hidden": "true", style: "flex-shrink:0" });
      sv("circle", { cx: 6, cy: 9, r: 4, fill: "none", stroke: "currentColor", "stroke-width": "1.8" }, ic);
      sv("path", { d: "M10,9 L17,9 M14,9 L14,12.5 M16.5,9 L16.5,11.5", fill: "none", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round" }, ic);
      testBtn.append(ic, document.createTextNode(won ? " Cofre Aberto" : " Testar Cofre"));
    }
    if (clearBtn) clearBtn.disabled = won || count === 0;
    renderStage();
    renderSealsAndReceipt();
    renderShelf();
    CORE.renderHints("eti-hints", "eti-hint", getHints(), hintCount);
  }

  function toggleItem(idx) {
    if (won) return;
    touches++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });
    const wasOn = !!((placedMask >> idx) & 1);
    placedMask ^= (1 << idx);
    if (wasOn) foley.paperLift();
    else foley.bronzeClink();
    const it = P.items[idx];
    const partner = getPartner(idx);
    const vPous = it.fem ? "pousada" : "pousado";
    const vRet = it.fem ? "retirada" : "retirado";
    if (!wasOn && partner !== -1 && !((placedMask >> partner) & 1)) {
      CORE.setStatus("eti-status", "warn", `${it.name} só vale em par com ${P.items[partner].name} — sem o par conta 0.`);
    } else {
      CORE.setStatus("eti-status", "info", wasOn
        ? `${it.name} ${vRet} do prato.`
        : `${it.name} ${vPous} no prato de bronze. Toque em Testar Cofre quando a soma bater.`);
    }
    renderAll();
  }

  function testVault() {
    if (won) return;
    if (placedMask === 0) {
      CORE.setStatus("eti-status", "warn", "Coloque pelo menos uma relíquia no prato antes de testar o cofre.");
      return;
    }
    touches++;
    attempts++;
    CORE.setPuzzleStats(KEY, { touches, hints: hintCount });

    const broken = hasBrokenPair(placedMask, P.pairs);
    const sum = evalSubset(placedMask, P.items, P.pairs, P.penalties);

    if (!broken && sum === P.target) {
      won = true;
      plateAnim = "open";
      foley.crystalChime();
      CORE.setStatus("eti-status", "ok", `Trava liberada! A combinação somou exatamente ${P.target} e o cofre abriu.`);
      CORE.markSolved(KEY);
      const chosenNames = P.items.filter((_, i) => (placedMask >> i) & 1).map(it => it.short).join(" + ");
      CORE.renderVictory(
        "eti-victory",
        KEY,
        "O Cofre das Etiquetas cedeu!",
        `Soma exata ${P.target} com ${chosenNames} em ${attempts} tentativa(s).`,
        () => resetPuzzle(),
        { touches, hints: hintCount, extraTag: `tentativas=${attempts}` }
      );
      renderAll();
      return;
    }

    foley.ratchetClick();
    setTimeout(() => foley.stoneThud(), 90);
    plateAnim = "sink";
    const reason = broken
      ? "Há um objeto de par incompleto no prato! O prato afundou e devolveu tudo com um clique seco."
      : hasScratchedOnPlate()
        ? "O prato afundou e devolveu tudo com um clique seco (a soma não fechou o alvo)."
        : `O prato afundou (${sum} ≠ ${P.target}) e devolveu todas as relíquias com um clique seco.`;
    placedMask = 0;
    CORE.setStatus("eti-status", "bad", reason);
    renderAll();
    if (animTimer) clearTimeout(animTimer);
    animTimer = setTimeout(() => {
      plateAnim = "";
      renderStage();
    }, 360);
  }

  function resetPuzzle() {
    cfg = CORE.getConfig(KEY);
    P = generateEtiquetas(cfg.seed, cfg.nivel);
    placedMask = 0;
    won = false;
    attempts = 0;
    touches = 0;
    hintCount = cfg.dica ? 1 : 0;
    plateAnim = "";
    if (animTimer) { clearTimeout(animTimer); animTimer = null; }
    CORE.resetPuzzleStats(KEY);
    CORE.setPuzzleStats(KEY, { touches: 0, hints: hintCount });
    if (vicEl) vicEl.hidden = true;

    if (briefEl) {
      if (cfg.nivel === 1) {
        briefEl.textContent = "Pouse relíquias no prato de bronze para somar exatamente o alvo (solução única). Atenção à dupla com desconto.";
      } else if (cfg.nivel === 2) {
        briefEl.textContent = "Some exatamente o alvo no prato (solução única). Um par só vale junto, e outra dupla sofre desconto juntas.";
      } else {
        briefEl.textContent = "Some exatamente o alvo com dois pares obrigatórios, um desconto de dupla e uma etiqueta borrada — deduza pelo recibo.";
      }
    }

    CORE.setStatus("eti-status", "info", "Toque nas relíquias na mesa para pousá-las sobre o prato de bronze e pressione Testar Cofre.");
    renderAll();
  }

  testBtn?.addEventListener("click", () => testVault());
  clearBtn?.addEventListener("click", () => {
    if (won || placedMask === 0) return;
    placedMask = 0;
    foley.paperLift();
    CORE.setStatus("eti-status", "info", "Prato esvaziado. Escolha as relíquias novamente.");
    renderAll();
  });
  hintBtn?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.setPuzzleStats(KEY, { touches, hints: hintCount });
      CORE.renderHints("eti-hints", "eti-hint", list, hintCount);
    }
  });
  resetBtn?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(); });

  // Re-render responsive SVG proportions smoothly if viewport crosses 540px
  if (typeof window !== "undefined" && window.matchMedia) {
    const mq = window.matchMedia("(max-width: 540px)");
    if (mq.addEventListener) mq.addEventListener("change", () => { if (P) renderStage(); });
  }

  resetPuzzle();
  CORE.registerConfigHook(KEY, () => resetPuzzle());
})();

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

  // Crisp antique vector illustration for each artifact (centered around 0,0 in ~52x48)
  function drawArtifactSVG(id, parent, scale = 1, cx = 0, cy = 0, gradPrefix = "et") {
    const g = sv("g", { transform: `translate(${cx},${cy}) scale(${scale})` }, parent);
    const gold = `url(#${gradPrefix}-gold)`;
    const silver = `url(#${gradPrefix}-silver)`;

    if (id === "calice") {
      sv("path", { d: "M-13,-18 L13,-18 L10,-4 C9,3 4,6 0,6 C-4,6 -9,3 -10,-4 Z", fill: silver, stroke: "#2b1e10", "stroke-width": 1.3 }, g);
      sv("rect", { x: -2.6, y: 6, width: 5.2, height: 11, rx: 1.5, fill: silver, stroke: "#2b1e10", "stroke-width": 1.1 }, g);
      sv("ellipse", { cx: 0, cy: 18, rx: 11, ry: 3.4, fill: gold, stroke: "#2b1e10", "stroke-width": 1.2 }, g);
      sv("ellipse", { cx: 0, cy: -18, rx: 13, ry: 3, fill: "#f2e8d4", stroke: "#5c4528", "stroke-width": 1.1 }, g);
      sv("circle", { cx: 0, cy: -6, r: 3.4, fill: "#c73530", stroke: "#f7d47c", "stroke-width": 1 }, g);
    } else if (id === "ampulheta") {
      sv("rect", { x: -13, y: -20, width: 26, height: 4, rx: 1.5, fill: gold, stroke: "#3b250b", "stroke-width": 1.1 }, g);
      sv("rect", { x: -13, y: 16, width: 26, height: 4, rx: 1.5, fill: gold, stroke: "#3b250b", "stroke-width": 1.1 }, g);
      sv("line", { x1: -10, y1: -16, x2: -10, y2: 16, stroke: "#c49448", "stroke-width": 2.2 }, g);
      sv("line", { x1: 10, y1: -16, x2: 10, y2: 16, stroke: "#c49448", "stroke-width": 2.2 }, g);
      sv("path", { d: "M-8,-16 L8,-16 C8,-6 2,-2 1.5,0 C2,2 8,6 8,16 L-8,16 C-8,6 -2,2 -1.5,0 C-2,-2 -8,-6 -8,-16 Z", fill: "rgba(210,234,242,0.26)", stroke: "#d9e6eb", "stroke-width": 1.1 }, g);
      sv("path", { d: "M-5.5,-9 L5.5,-9 L0,-1 Z", fill: "#e6b85c" }, g);
      sv("path", { d: "M-6.5,15.5 L6.5,15.5 L0,7.5 Z", fill: "#e6b85c" }, g);
    } else if (id === "bussola") {
      sv("circle", { cx: 0, cy: 2, r: 17, fill: gold, stroke: "#3b250b", "stroke-width": 1.4 }, g);
      sv("circle", { cx: 0, cy: 2, r: 13, fill: "#1b2829", stroke: "#b88a3c", "stroke-width": 1 }, g);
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

  // Exact subset value evaluator following all mandatory-pair & synergy-penalty rules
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
      if (p !== -1 && !((mask >> p) & 1)) {
        // Mandatory pair incomplete -> contributes 0
        continue;
      }
      total += items[i].price;
    }
    for (const pen of penalties) {
      if (((mask >> pen.a) & 1) && ((mask >> pen.b) & 1)) {
        total -= pen.minus;
      }
    }
    return total;
  }

  function solveAllMasks(items, pairs, penalties, target) {
    const n = items.length;
    const totalMasks = 1 << n;
    const matches = [];
    for (let m = 1; m < totalMasks; m++) {
      if (evalSubset(m, items, pairs, penalties) === target) {
        matches.push(m);
      }
    }
    return matches;
  }

  function bitCount(m) {
    let c = 0;
    while (m) { m &= m - 1; c++; }
    return c;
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

      // Build candidate solution mask (always complete pairs, never dangling 0-value pair members)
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

      // Exhaustive uniqueness check across ALL 2^N subsets!
      // Note: adding an UNPAIRED mandatory-pair member contributes 0, so also ensure NO mask
      // with ONLY valid subsets (or ANY mask at all) collides!
      // Wait: if a pair [p1,p2] is NOT in solMask, adding just p1 contributes 0 and WOULD produce the same sum!
      // Therefore, any mask where ONLY one half of a mandatory pair is placed is treated as INVALID by the vault
      // (a single half-pair triggers an unseated pair jam!), OR we enforce in the vault evaluator that
      // incomplete pairs cannot unlock the vault AND check uniqueness among all complete-pair masks!
      // Let's check BOTH: for complete-pair masks, EXACTLY ONE mask hits target!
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

    // Deterministic guaranteed fallback (super-increasing prime-spaced prices -> strictly unique sum)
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

  // Test harness hook for test_all_seeds.mjs (1,500 seeds verification!)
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

  function getPartner(idx) {
    for (const [a, b] of P.pairs) {
      if (a === idx) return b;
      if (b === idx) return a;
    }
    return -1;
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
    for (const [a, b] of P.pairs) {
      const ha = !!((placedMask >> a) & 1);
      const hb = !!((placedMask >> b) & 1);
      if (ha && hb) activePairs.push([a, b]);
      else if (ha || hb) brokenPairs.push([a, b]);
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
      msgs.push(`Passo certo agora: retire ${P.items[wrongPlaced].name} do prato — ele não entra na combinação única.`);
    } else if (missingCorrect !== -1) {
      msgs.push(`Passo certo agora: coloque ${P.items[missingCorrect].name} (${P.items[missingCorrect].price}) sobre o prato.`);
    } else {
      msgs.push(`Os objetos certos já estão no prato — toque em Testar Cofre!`);
    }
    return msgs;
  }

  function renderStage() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);

    const gGold = sv("linearGradient", { id: "et-gold", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0b5" }, gGold);
    sv("stop", { offset: "45%", "stop-color": "#d8a446" }, gGold);
    sv("stop", { offset: "100%", "stop-color": "#7c5316" }, gGold);

    const gSilver = sv("linearGradient", { id: "et-silver", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f6f7f5" }, gSilver);
    sv("stop", { offset: "50%", "stop-color": "#b7bec2" }, gSilver);
    sv("stop", { offset: "100%", "stop-color": "#60696e" }, gSilver);

    const gPlate = sv("radialGradient", { id: "et-plate", cx: "50%", cy: "38%", r: "62%" }, defs);
    sv("stop", { offset: "0%", "stop-color": won ? "#5b4a1e" : "#3a2c1c" }, gPlate);
    sv("stop", { offset: "65%", "stop-color": "#1f1710" }, gPlate);
    sv("stop", { offset: "100%", "stop-color": "#110c08" }, gPlate);

    const gGlow = sv("radialGradient", { id: "et-glow", cx: "50%", cy: "50%", r: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": won ? "#8cf0d2" : "#ffcf70", "stop-opacity": won ? "0.42" : "0.24" }, gGlow);
    sv("stop", { offset: "100%", "stop-color": "#000000", "stop-opacity": "0" }, gGlow);

    // 1. Custom painted mahogany & green-slate vault backdrop (crop aligned so stone recess sits at plateY)
    sv("image", {
      href: "./assets/puzzles-teste/bg-etiquetas-cofre.jpg",
      x: 0, y: -38, width: 800, height: 356,
      preserveAspectRatio: "xMidYMid slice"
    }, svg);
    sv("rect", { x: 0, y: 0, width: 800, height: 290, fill: "rgba(10,8,6,0.32)" }, svg);

    // 2. Central forged-brass mechanical vault plate seated right into the stone recess
    const plateY = plateAnim === "sink" ? 192 : (plateAnim === "open" ? 168 : 176);
    const plateG = sv("g", {
      id: "eti-plate-hit",
      style: "cursor:pointer",
      role: "button",
      tabindex: "0",
      "aria-label": "Testar prato do cofre"
    }, svg);

    sv("ellipse", { cx: 400, cy: 184, rx: 274, ry: 88, fill: "url(#et-glow)" }, plateG);
    sv("ellipse", { cx: 400, cy: 188, rx: 242, ry: 72, fill: "#0e0a07", stroke: "#5c4524", "stroke-width": 2.4 }, plateG);
    sv("ellipse", { cx: 400, cy: plateY + 8, rx: 228, ry: 64, fill: "#18110b", stroke: "url(#et-gold)", "stroke-width": 4.2 }, plateG);
    sv("ellipse", { cx: 400, cy: plateY, rx: 220, ry: 58, fill: "url(#et-plate)", stroke: won ? "#94f2d4" : "#c89542", "stroke-width": 2 }, plateG);
    sv("ellipse", { cx: 400, cy: plateY, rx: 202, ry: 49, fill: "none", stroke: "rgba(232,188,98,0.28)", "stroke-width": 1, "stroke-dasharray": "5 5" }, plateG);

    for (let r = 0; r < 12; r++) {
      const ang = (r / 12) * Math.PI * 2;
      sv("circle", {
        cx: (400 + Math.cos(ang) * 211).toFixed(1),
        cy: (plateY + Math.sin(ang) * 53.5).toFixed(1),
        r: 2.5, fill: "#f2cc7e", stroke: "#3b250b", "stroke-width": 0.9
      }, plateG);
    }

    // 3. Engraved Brass Target Crest at top center of the vault arch
    const crestG = sv("g", {}, svg);
    sv("rect", {
      x: 294, y: 12, width: 212, height: 64, rx: 10,
      fill: "rgba(18,13,9,0.94)", stroke: won ? "#7fd4be" : "url(#et-gold)", "stroke-width": 2.2
    }, crestG);
    sv("rect", {
      x: 300, y: 18, width: 200, height: 52, rx: 7,
      fill: "none", stroke: "rgba(235,195,112,0.28)", "stroke-width": 1
    }, crestG);
    sv("text", {
      x: 400, y: 35, "text-anchor": "middle",
      fill: won ? "#98f2d8" : "#d9be86",
      "font-family": "Marcellus,Georgia,serif", "font-size": 12.5, "letter-spacing": "2.2"
    }, crestG).textContent = won ? "COFRE DESTRAVADO" : "ALVO DO COFRE";
    sv("text", {
      x: 400, y: 63, "text-anchor": "middle",
      fill: won ? "#d6fff2" : "#ffebb8",
      "font-family": "Marcellus,Georgia,serif", "font-size": 30, "font-weight": "700"
    }, crestG).textContent = String(P.target);

    // 4. Placed miniature illustrated artifacts physically seated on the brass plate!
    const { placedIdxs, sum, activePairs, brokenPairs, activePenalties } = getPlateAnalysis();
    const count = placedIdxs.length;

    if (count === 0) {
      sv("text", {
        x: 400, y: plateY + 6, "text-anchor": "middle",
        fill: "rgba(244,226,188,0.82)",
        "font-family": "Marcellus,Georgia,serif", "font-size": 16.5, "font-weight": "600", "letter-spacing": "0.6"
      }, plateG).textContent = "Toque nos objetos abaixo";
    } else {
      const span = Math.min(344, (count - 1) * 78);
      const startX = 400 - span / 2;
      const stepX = count > 1 ? span / (count - 1) : 0;
      const sc = count <= 4 ? 1.0 : (count <= 6 ? 0.88 : 0.76);

      placedIdxs.forEach((idx, pos) => {
        const it = P.items[idx];
        const px = startX + pos * stepX;
        const arcY = count > 2 ? Math.sin((pos / (count - 1)) * Math.PI) * -7 : 0;
        const py = plateY - 12 + arcY;
        sv("ellipse", { cx: px, cy: py + 19 * sc, rx: 16 * sc, ry: 4.5 * sc, fill: "rgba(0,0,0,0.52)" }, plateG);
        drawArtifactSVG(it.id, plateG, sc, px, py - 2, "et");
        const partner = getPartner(idx);
        const unpaired = partner !== -1 && !((placedMask >> partner) & 1);
        const lbl = it.scratched ? "??" : (unpaired ? "0 (par)" : String(it.price));
        const pillW = unpaired ? 48 : 34;
        const pillY = py + 22 * sc;
        sv("rect", {
          x: px - pillW / 2, y: pillY, width: pillW, height: 17, rx: 4,
          fill: unpaired ? "rgba(104,44,18,0.96)" : "rgba(18,12,8,0.96)",
          stroke: unpaired ? "#f59d56" : "#d9a94e", "stroke-width": 1.2
        }, plateG);
        sv("text", {
          x: px, y: pillY + 12.2, "text-anchor": "middle",
          fill: unpaired ? "#ffe0ba" : "#fff3cf",
          "font-family": "Marcellus,Georgia,serif", "font-size": 11.5, "font-weight": "700"
        }, plateG).textContent = lbl;
      });
    }

    // 5. Bottom-center live reading badge on the brass plate bezel
    const maskedSum = hasScratchedOnPlate() && !won;
    const sumLabel = count === 0 ? "Prato vazio"
      : maskedSum ? `No prato: ?? (${count} itens)`
      : `No prato: ${sum}`;
    sv("rect", {
      x: 310, y: 250, width: 180, height: 30, rx: 7,
      fill: "rgba(15,11,8,0.95)",
      stroke: won ? "#7fd4be" : (count > 0 && !maskedSum && sum === P.target && brokenPairs.length === 0 ? "#f0c869" : "rgba(204,158,82,0.55)"),
      "stroke-width": 1.6
    }, plateG);
    sv("text", {
      x: 400, y: 270, "text-anchor": "middle",
      fill: won ? "#a8f7e0" : "#f7e3b5",
      "font-family": "Marcellus,Georgia,serif", "font-size": 14, "font-weight": "700"
    }, plateG).textContent = sumLabel;

    plateG.addEventListener("click", () => testVault());
    plateG.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); testVault(); }
    });

    // 6. Active rules feedback badges on upper-right arch
    const badges = [];
    for (const [a, b] of activePairs) {
      badges.push({ text: `✓ Par: ${P.items[a].short} + ${P.items[b].short}`, tone: "ok" });
    }
    for (const [a, b] of brokenPairs) {
      badges.push({ text: `⚠ Falta par de ${((placedMask >> a) & 1) ? P.items[a].short : P.items[b].short}`, tone: "warn" });
    }
    for (const pen of activePenalties) {
      badges.push({ text: `−${pen.minus} (${P.items[pen.a].short} + ${P.items[pen.b].short})`, tone: "pen" });
    }
    badges.slice(0, 3).forEach((b, idx) => {
      const bx = 556, by = 14 + idx * 30;
      const fill = b.tone === "ok" ? "rgba(18,52,42,0.94)" : (b.tone === "warn" ? "rgba(74,38,16,0.95)" : "rgba(70,26,24,0.95)");
      const stroke = b.tone === "ok" ? "#76d4b8" : (b.tone === "warn" ? "#f0a452" : "#e27266");
      const fg = b.tone === "ok" ? "#c8f8e8" : (b.tone === "warn" ? "#ffe0b6" : "#ffd2cc");
      sv("rect", { x: bx, y: by, width: 228, height: 25, rx: 6, fill, stroke, "stroke-width": 1.2 }, svg);
      sv("text", {
        x: bx + 114, y: by + 16.5, "text-anchor": "middle",
        fill: fg, "font-family": "Alegreya Sans,sans-serif", "font-size": 12.5, "font-weight": "700"
      }, svg).textContent = b.text;
    });

    // 7. Level 3 Wax-Sealed Inventory Receipt pinned at top-left (large, crisp even at 360px!)
    if (P.receipt) {
      const sItem = P.items[P.receipt.scratchedIdx];
      const rItem = P.items[P.receipt.refIdx];
      const rg = sv("g", { transform: "translate(14,12)" }, svg);
      sv("rect", {
        x: 0, y: 0, width: 266, height: 70, rx: 6,
        fill: "#f2e4c4", stroke: "#8a6330", "stroke-width": 1.8
      }, rg);
      sv("circle", { cx: 133, cy: 0, r: 5.5, fill: "#b23228", stroke: "#5c140e", "stroke-width": 1 }, rg);
      sv("text", {
        x: 133, y: 22, "text-anchor": "middle",
        fill: "#6b4316", "font-family": "Marcellus,Georgia,serif", "font-size": 12.5, "font-weight": "700", "letter-spacing": "1.2"
      }, rg).textContent = "RECIBO DO INVENTÁRIO";
      sv("line", { x1: 14, y1: 30, x2: 252, y2: 30, stroke: "rgba(107,67,22,0.36)", "stroke-width": 1 }, rg);
      sv("text", {
        x: 133, y: 55, "text-anchor": "middle",
        fill: "#241305", "font-family": "Marcellus,Georgia,serif", "font-size": 20, "font-weight": "700"
      }, rg).textContent = `${sItem.short} + ${rItem.short} = ${P.receipt.sum}`;
    }
  }

  function renderShelf() {
    shelfEl.replaceChildren();
    shelfEl.className = "eti-shelf cols-" + (P.n <= 6 ? "3" : (P.n <= 8 ? "4" : "5"));

    P.items.forEach((it, idx) => {
      const on = !!((placedMask >> idx) & 1);
      const partner = getPartner(idx);
      const pen = getPenalty(idx);

      const btn = h("button", {
        type: "button",
        id: "eti-item-" + idx,
        class: "eti-card" + (on ? " on" : "") + (it.scratched ? " scratched" : ""),
        "aria-pressed": on ? "true" : "false",
        onclick: () => toggleItem(idx)
      });

      const top = h("div", { class: "eti-card-top" });
      const iconSvg = sv("svg", { viewBox: "-24 -22 48 44", class: "eti-icon", "aria-hidden": "true" });
      drawArtifactSVG(it.id, iconSvg, 0.94, 0, 0, "et");
      top.appendChild(iconSvg);

      const tag = h("span", { class: "eti-tag" + (it.scratched ? " blot" : "") }, it.scratched ? "??" : String(it.price));
      if (it.scratched) tag.title = "Preço riscado — descubra pelo recibo do inventário";
      top.appendChild(tag);
      btn.appendChild(top);

      btn.appendChild(h("strong", { class: "eti-name" }, it.name));

      if (partner !== -1) {
        const partnerOn = !!((placedMask >> partner) & 1);
        const cls = "eti-note pair" + (on && partnerOn ? " lit" : (on && !partnerOn ? " warn" : ""));
        btn.appendChild(h("span", { class: cls }, `Par c/ ${P.items[partner].short}`));
      } else if (pen) {
        const bothOn = on && !!((placedMask >> pen.other) & 1);
        const cls = "eti-note pen" + (bothOn ? " active" : "");
        btn.appendChild(h("span", { class: cls }, `−${pen.minus} c/ ${P.items[pen.other].short}`));
      } else if (it.scratched) {
        btn.appendChild(h("span", { class: "eti-note blot-note" }, "Riscado (recibo)"));
      } else {
        btn.appendChild(h("span", { class: "eti-note plain" }, on ? "No prato ✓" : "Valor livre"));
      }

      shelfEl.appendChild(btn);
    });
  }

  function renderAll() {
    const count = bitCount(placedMask);
    if (statEl) statEl.textContent = `Alvo: ${P.target} · No prato: ${count} · Tentativas: ${attempts}`;
    if (receiptBarEl) {
      if (P.receipt) {
        const sIt = P.items[P.receipt.scratchedIdx];
        const rIt = P.items[P.receipt.refIdx];
        receiptBarEl.hidden = false;
        receiptBarEl.replaceChildren();
        receiptBarEl.append(
          h("span", { class: "eti-rb-kicker" }, "Recibo:"),
          h("strong", {}, `${sIt.short} + ${rIt.short} = ${P.receipt.sum}`),
          h("span", { class: "eti-rb-sub" }, `(${rIt.short} = ${rIt.price})`)
        );
      } else {
        receiptBarEl.hidden = true;
      }
    }
    if (testBtn) {
      testBtn.disabled = won || count === 0;
      testBtn.replaceChildren();
      const ic = sv("svg", { viewBox: "0 0 18 18", width: "16", height: "16", "aria-hidden": "true", style: "flex-shrink:0" });
      sv("circle", { cx: 6, cy: 9, r: 4, fill: "none", stroke: "currentColor", "stroke-width": "1.8" }, ic);
      sv("path", { d: "M10,9 L17,9 M14,9 L14,12.5 M16.5,9 L16.5,11.5", fill: "none", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round" }, ic);
      testBtn.append(ic, document.createTextNode(won ? " Cofre Aberto" : " Testar Cofre"));
    }
    if (clearBtn) clearBtn.disabled = won || count === 0;
    renderStage();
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
        : `${it.name} ${vPous} no prato. Toque em Testar Cofre quando a soma bater.`);
    }
    renderAll();
  }

  function testVault() {
    if (won) return;
    if (placedMask === 0) {
      CORE.setStatus("eti-status", "warn", "Coloque pelo menos um objeto no prato antes de testar o cofre.");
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

    // Error: plate sinks and returns all objects with a dry metallic click!
    foley.ratchetClick();
    setTimeout(() => foley.stoneThud(), 90);
    plateAnim = "sink";
    const reason = broken
      ? "Há um objeto de par incompleto no prato! O prato afundou e devolveu tudo com um clique seco."
      : hasScratchedOnPlate()
        ? "O prato afundou e devolveu tudo com um clique seco (a soma não fechou o alvo)."
        : `O prato afundou (${sum} ≠ ${P.target}) e devolveu todos os objetos com um clique seco.`;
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
        briefEl.textContent = "Coloque objetos no prato do cofre para somar exatamente o alvo (solução única). Atenção à dupla que vale menos quando está junta.";
      } else if (cfg.nivel === 2) {
        briefEl.textContent = "Some exatamente o alvo no prato (solução única). Um par só vale junto, e outra dupla sofre desconto se dividida no mesmo prato.";
      } else {
        briefEl.textContent = "Some exatamente o alvo com dois pares obrigatórios, um desconto de dupla e uma etiqueta riscada — descubra o valor faltante pelo recibo.";
      }
    }

    CORE.setStatus("eti-status", "info", "Toque nos objetos abaixo para pousá-los sobre o prato e pressione Testar Cofre.");
    renderAll();
  }

  testBtn?.addEventListener("click", () => testVault());
  clearBtn?.addEventListener("click", () => {
    if (won || placedMask === 0) return;
    placedMask = 0;
    foley.paperLift();
    CORE.setStatus("eti-status", "info", "Prato esvaziado. Escolha os objetos novamente.");
    renderAll();
  });
  hintBtn?.addEventListener("click", () => {
    const list = getHints();
    if (hintCount < list.length) {
      hintCount++;
      foley.paperLift();
      CORE.renderHints("eti-hints", "eti-hint", list, hintCount);
    }
  });
  resetBtn?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(); });

  resetPuzzle();
  CORE.registerConfigHook(KEY, () => resetPuzzle());
})();

/* Puzzle 8 — A Tampa Presa (Masmorras · Trilhos & Deslizamento)
 * Astrolábio-grade museum vault mechanism: carved stone surround with antique
 * bronze corner rosettes (bg-tampa-cofre.jpg), sunken obsidian-slate 6x6 track
 * pit, unmistakable material separation — warm travertine horizontal slabs
 * (pat-stone) vs. oxidized verdigris-slate vertical slabs (pat-verdigris) vs.
 * monumental hammered-bronze hero TAMPA (pat-bronze) with 3D pull-rings —
 * glowing lantern-lit stone exit chute, Fólio do Serralheiro with 5 column
 * progress wax seals & forged bronze Alavanca de Trava directional console.
 */
(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, h, foley, markSolved, setStatus, renderHints, renderVictory, registerConfigHook, getConfig, mulberry32, hashSeed } = CORE;

  const N = 6;
  const TARGET_MIN = { 1: 8, 2: 14, 3: 22 };

  /* ==================== EXACT 6x6 SLIDING-BLOCK SOLVER ==================== */
  function encodePos(pos) {
    let s = "";
    for (let i = 0; i < pos.length; i++) s += String.fromCharCode(48 + pos[i]);
    return s;
  }

  function fillOcc(blocks, pos, grid) {
    grid.fill(-1);
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const p = pos[i];
      if (b.horiz) {
        const base = b.r * N;
        for (let k = 0; k < b.len; k++) grid[base + p + k] = i;
      } else {
        for (let k = 0; k < b.len; k++) grid[(p + k) * N + b.c] = i;
      }
    }
  }

  function solveTampaForward(blocks, startPos, maxNodes = 40000) {
    if (startPos[0] === 4) return { minMoves: 0, firstMove: null };
    const startKey = encodePos(startPos);
    const dist = new Map([[startKey, 0]]);
    const firstMoveMap = new Map([[startKey, null]]);
    const queue = [startPos.slice()];
    const keys = [startKey];
    const grid = new Int8Array(N * N);
    let qi = 0;

    while (qi < queue.length && dist.size < maxNodes) {
      const cur = queue[qi];
      const curKey = keys[qi++];
      const d = dist.get(curKey);
      const fMove = firstMoveMap.get(curKey);
      fillOcc(blocks, cur, grid);

      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i];
        const p = cur[i];
        const pre = curKey.slice(0, i);
        const post = curKey.slice(i + 1);

        for (let np = p - 1; np >= 0; np--) {
          if (grid[b.horiz ? (b.r * N + np) : (np * N + b.c)] !== -1) break;
          const nk = pre + String.fromCharCode(48 + np) + post;
          if (!dist.has(nk)) {
            const fm = fMove || { id: i, toPos: np };
            if (i === 0 && np === 4) return { minMoves: d + 1, firstMove: fm };
            const next = cur.slice();
            next[i] = np;
            dist.set(nk, d + 1);
            firstMoveMap.set(nk, fm);
            queue.push(next);
            keys.push(nk);
          }
        }

        for (let np = p + 1; np + b.len <= N; np++) {
          const lead = np + b.len - 1;
          if (grid[b.horiz ? (b.r * N + lead) : (lead * N + b.c)] !== -1) break;
          const nk = pre + String.fromCharCode(48 + np) + post;
          if (!dist.has(nk)) {
            const fm = fMove || { id: i, toPos: np };
            if (i === 0 && np === 4) return { minMoves: d + 1, firstMove: fm };
            const next = cur.slice();
            next[i] = np;
            dist.set(nk, d + 1);
            firstMoveMap.set(nk, fm);
            queue.push(next);
            keys.push(nk);
          }
        }
      }
    }
    return null;
  }

  function findExactDistanceStates(blocks, seedPos, exactTargetMoves, maxNodes = 18000) {
    const comp = new Map();
    const startKey = encodePos(seedPos);
    comp.set(startKey, seedPos.slice());
    const q1 = [seedPos.slice()];
    const goals = [];
    const grid = new Int8Array(N * N);
    let qi = 0;

    while (qi < q1.length && comp.size < maxNodes) {
      const cur = q1[qi++];
      if (cur[0] === 4) goals.push(cur);
      fillOcc(blocks, cur, grid);
      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i];
        const p = cur[i];
        for (let np = p - 1; np >= 0; np--) {
          if (grid[b.horiz ? (b.r * N + np) : (np * N + b.c)] !== -1) break;
          const next = cur.slice(); next[i] = np;
          const nk = encodePos(next);
          if (!comp.has(nk)) { comp.set(nk, next); q1.push(next); }
        }
        for (let np = p + 1; np + b.len <= N; np++) {
          const lead = np + b.len - 1;
          if (grid[b.horiz ? (b.r * N + lead) : (lead * N + b.c)] !== -1) break;
          const next = cur.slice(); next[i] = np;
          const nk = encodePos(next);
          if (!comp.has(nk)) { comp.set(nk, next); q1.push(next); }
        }
      }
    }
    if (comp.size >= maxNodes || !goals.length) return [];

    const dist = new Map();
    const q2 = [];
    for (const g of goals) {
      const gk = encodePos(g);
      if (!dist.has(gk)) { dist.set(gk, 0); q2.push(g); }
    }
    const matches = [];
    qi = 0;
    while (qi < q2.length) {
      const cur = q2[qi++];
      const d = dist.get(encodePos(cur));
      if (d === exactTargetMoves && cur[0] <= 2) {
        matches.push(cur);
        if (matches.length >= 24) break;
      }
      if (d >= exactTargetMoves) continue;
      fillOcc(blocks, cur, grid);
      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i];
        const p = cur[i];
        for (let np = p - 1; np >= 0; np--) {
          if (grid[b.horiz ? (b.r * N + np) : (np * N + b.c)] !== -1) break;
          const next = cur.slice(); next[i] = np;
          const nk = encodePos(next);
          if (!dist.has(nk)) { dist.set(nk, d + 1); q2.push(next); }
        }
        for (let np = p + 1; np + b.len <= N; np++) {
          const lead = np + b.len - 1;
          if (grid[b.horiz ? (b.r * N + lead) : (lead * N + b.c)] !== -1) break;
          const next = cur.slice(); next[i] = np;
          const nk = encodePos(next);
          if (!dist.has(nk)) { dist.set(nk, d + 1); q2.push(next); }
        }
      }
    }
    return matches;
  }

  /* ==================== HIGH-DEPTH SKELETON POOL + SEEDED GENERATION ==================== */
  const SKELETONS = [
    [[1,2,4,2],[1,4,0,3],[1,5,2,2],[1,4,3,2],[1,1,1,2],[1,5,4,2],[0,0,5,2],[0,0,4,2],[0,1,0,2],[1,5,0,2],[0,3,5,2],[0,0,3,2],[1,0,1,2],[0,2,2,2]],
    [[1,2,4,2],[0,3,0,2],[1,0,0,2],[1,5,4,2],[0,1,3,2],[0,3,4,2],[1,0,3,3],[1,1,0,2],[1,4,2,2],[1,5,0,2],[1,3,1,2],[1,5,2,2],[0,1,2,2],[0,3,5,2]],
    [[1,2,4,2],[1,3,3,3],[0,1,1,2],[0,3,2,2],[0,1,3,2],[0,4,5,2],[1,4,0,2],[1,0,3,3],[0,0,2,2],[0,4,4,2]]
  ];

  const skelBucketCache = new Map();

  function getSkeletonStatesForMoves(skelIdx, flipV, exactTargetMoves) {
    const cacheKey = `${skelIdx}:${flipV ? 1 : 0}`;
    if (!skelBucketCache.has(cacheKey)) {
      const built = buildBlocksFromRaw(SKELETONS[skelIdx], flipV);
      const blocks = built.blocks;
      const seedPos = built.pos;
      const comp = new Map([[encodePos(seedPos), seedPos.slice()]]);
      const q1 = [seedPos.slice()];
      const goals = [];
      const grid = new Int8Array(N * N);
      for (let qi = 0; qi < q1.length; qi++) {
        const cur = q1[qi];
        if (cur[0] === 4) goals.push(cur);
        fillOcc(blocks, cur, grid);
        for (let i = 0; i < blocks.length; i++) {
          const b = blocks[i], p = cur[i];
          for (let np = p - 1; np >= 0; np--) {
            if (grid[b.horiz ? (b.r * N + np) : (np * N + b.c)] !== -1) break;
            const nx = cur.slice(); nx[i] = np;
            const nk = encodePos(nx);
            if (!comp.has(nk)) { comp.set(nk, nx); q1.push(nx); }
          }
          for (let np = p + 1; np + b.len <= N; np++) {
            const lead = np + b.len - 1;
            if (grid[b.horiz ? (b.r * N + lead) : (lead * N + b.c)] !== -1) break;
            const nx = cur.slice(); nx[i] = np;
            const nk = encodePos(nx);
            if (!comp.has(nk)) { comp.set(nk, nx); q1.push(nx); }
          }
        }
      }
      const dist = new Map();
      const stepBack = new Map();
      const q2 = [];
      for (const g of goals) {
        const gk = encodePos(g);
        if (!dist.has(gk)) { dist.set(gk, 0); stepBack.set(gk, null); q2.push(g); }
      }
      const buckets = { 8: [], 14: [], 22: [] };
      for (let qi = 0; qi < q2.length; qi++) {
        const cur = q2[qi];
        const ck = encodePos(cur);
        const d = dist.get(ck);
        if (buckets[d] && cur[0] <= 2) buckets[d].push({ pos: cur, firstMove: stepBack.get(ck) });
        fillOcc(blocks, cur, grid);
        for (let i = 0; i < blocks.length; i++) {
          const b = blocks[i], p = cur[i];
          const pre = ck.slice(0, i), post = ck.slice(i + 1);
          for (let np = p - 1; np >= 0; np--) {
            if (grid[b.horiz ? (b.r * N + np) : (np * N + b.c)] !== -1) break;
            const nk = pre + String.fromCharCode(48 + np) + post;
            if (!dist.has(nk)) {
              const nx = cur.slice(); nx[i] = np;
              dist.set(nk, d + 1);
              stepBack.set(nk, { id: i, toPos: p });
              q2.push(nx);
            }
          }
          for (let np = p + 1; np + b.len <= N; np++) {
            const lead = np + b.len - 1;
            if (grid[b.horiz ? (b.r * N + lead) : (lead * N + b.c)] !== -1) break;
            const nk = pre + String.fromCharCode(48 + np) + post;
            if (!dist.has(nk)) {
              const nx = cur.slice(); nx[i] = np;
              dist.set(nk, d + 1);
              stepBack.set(nk, { id: i, toPos: p });
              q2.push(nx);
            }
          }
        }
      }
      skelBucketCache.set(cacheKey, { blocks, buckets });
    }
    const entry = skelBucketCache.get(cacheKey);
    return { blocks: entry.blocks, states: entry.buckets[exactTargetMoves] || [] };
  }

  function buildBlocksFromRaw(raw, flipV) {
    const grid = new Int8Array(N * N).fill(-1);
    const blocks = [];
    const pos = [];
    for (let i = 0; i < raw.length; i++) {
      const [hFlag, r0, c0, len] = raw[i];
      const horiz = hFlag === 1;
      let r = r0, c = c0;
      if (flipV) {
        r = horiz ? (N - 1 - r0) : (N - len - r0);
      }
      let ok = true;
      for (let k = 0; k < len; k++) {
        const cr = horiz ? r : r + k;
        const cc = horiz ? c + k : c;
        if (cr < 0 || cr >= N || cc < 0 || cc >= N || grid[cr * N + cc] !== -1) { ok = false; break; }
      }
      if (!ok) return null;
      for (let k = 0; k < len; k++) {
        const cr = horiz ? r : r + k;
        const cc = horiz ? c + k : c;
        grid[cr * N + cc] = i;
      }
      blocks.push({ id: i, r, c, len, horiz, isTampa: i === 0 });
      pos.push(horiz ? c : r);
    }
    return { blocks, pos };
  }

  function makeRandomLayout(rng, count) {
    const grid = new Int8Array(N * N).fill(-1);
    const raw = [[1, 2, 4, 2]];
    grid[2 * N + 4] = 0; grid[2 * N + 5] = 0;

    for (let tries = 0; tries < 180 && raw.length < count; tries++) {
      const horiz = rng() < 0.48;
      const len = rng() < 0.72 ? 2 : 3;
      let r, c;
      if (horiz) {
        r = Math.floor(rng() * N);
        if (r === 2) continue;
        c = Math.floor(rng() * (N - len + 1));
      } else {
        r = Math.floor(rng() * (N - len + 1));
        c = Math.floor(rng() * N);
      }
      let free = true;
      for (let k = 0; k < len; k++) {
        const cr = horiz ? r : r + k;
        const cc = horiz ? c + k : c;
        if (grid[cr * N + cc] !== -1) { free = false; break; }
      }
      if (!free) continue;
      const id = raw.length;
      for (let k = 0; k < len; k++) {
        const cr = horiz ? r : r + k;
        const cc = horiz ? c + k : c;
        grid[cr * N + cc] = id;
      }
      raw.push([horiz ? 1 : 0, r, c, len]);
    }
    return raw;
  }

  function generateTampaConfig(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, `tampa:n${nivel}`));
    const targetMoves = TARGET_MIN[nivel] || 14;
    const pick = arr => arr[Math.floor(rng() * arr.length)];

    if (nivel === 1) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const raw = makeRandomLayout(rng, 10);
        const flipV = rng() < 0.5;
        const built = buildBlocksFromRaw(raw, flipV);
        if (!built) continue;
        const states = findExactDistanceStates(built.blocks, built.pos, targetMoves, 900);
        if (states.length > 0) {
          const initPos = pick(states);
          const check = solveTampaForward(built.blocks, initPos, 4000);
          if (check && check.minMoves === targetMoves) {
            return finalizeTampa(built.blocks, initPos, targetMoves, check.firstMove);
          }
        }
      }
    }

    const skelIdx = Math.floor(rng() * SKELETONS.length);
    const flipV = rng() < 0.5;
    const { blocks, states } = getSkeletonStatesForMoves(skelIdx, flipV, targetMoves);
    if (states.length > 0) {
      const chosen = pick(states);
      return finalizeTampa(blocks, chosen.pos, targetMoves, chosen.firstMove);
    }

    for (let si = 0; si < SKELETONS.length; si++) {
      const { blocks: b, states: st } = getSkeletonStatesForMoves(si, false, targetMoves);
      if (st.length > 0) {
        const chosen = st[seed % st.length];
        return finalizeTampa(b, chosen.pos, targetMoves, chosen.firstMove);
      }
    }
    return null;
  }

  function finalizeTampa(blocks, initPos, minMoves, firstMove) {
    const tampaRow = blocks[0].r + 1;
    const hints = [
      `Observe os blocos de ardósia-azinhavre (↕) que cruzam a linha ${tampaRow} à frente da Tampa de bronze: eles precisam subir ou descer antes de liberar o trilho dourado.`,
      "Blocos de arenito claro só deslizam na horizontal; blocos de ardósia só na vertical. Quando uma trava empaca, veja qual peça perpendicular bloqueia a ponta do trilho dela.",
      firstMove
        ? describeMoveHint(blocks, initPos, firstMove)
        : "Abra espaço para os blocos verticais à direita da Tampa e puxe-a até a fenda iluminada."
    ];
    return { blocks, initPos, minMoves, hints };
  }

  function describeMoveHint(blocks, curPos, fm) {
    const b = blocks[fm.id];
    const from = curPos[fm.id];
    const delta = fm.toPos - from;
    const dist = Math.abs(delta);
    const label = b.isTampa ? "a Tampa de bronze" : `o bloco ${String.fromCharCode(64 + fm.id)}`;
    const dirTxt = b.horiz
      ? (delta > 0 ? "para a direita" : "para a esquerda")
      : (delta > 0 ? "para baixo" : "para cima");
    return `Deslize ${label} ${dist} ${dist === 1 ? "casa" : "casas"} ${dirTxt}.`;
  }

  // Register test harness BEFORE DOM check so headless 1,500-seed verification always succeeds!
  if (window.__PUZZLE_TEST_HARNESS__) {
    window.__PUZZLE_TEST_HARNESS__.tampa = (seed, nivel) => {
      const g = generateTampaConfig(seed, nivel);
      if (!g) return { ok: false, sig: "null" };
      const check = solveTampaForward(g.blocks, g.initPos);
      const want = TARGET_MIN[nivel];
      return {
        ok: Boolean(check && check.minMoves === want && g.hints.length === 3),
        sig: `min=${check ? check.minMoves : -1}|blocks=${g.blocks.length}`
      };
    };
  }

  const svg = $("tam-svg");
  if (!svg) return;

  /* ==================== STATE & GEOMETRY (CELL=95 -> >=46px ON 360px MOBILE!) ==================== */
  const VW = 682;
  const VH = 682;
  const CELL = 95;
  const X0 = 56;
  const Y0 = 56;

  let activeCfg = { seed: 4821, nivel: 2, dica: 0 };
  let puzzle = null;
  let curPos = [];
  let history = [];
  let moves = 0;
  let selectedId = null;
  let hintsShown = 0;
  let won = false;
  let drag = null;
  let suppressNextClick = false;

  function selectBlockByTap(id) {
    const { minP, maxP } = getSlideRange(id);
    if (minP === maxP) {
      foley.stoneThud();
      selectedId = id;
      setStatus("tam-status", "warn", "Esse bloco está travado por outros blocos no momento.");
    } else {
      selectedId = selectedId === id ? null : id;
      foley.ratchetClick();
      if (selectedId != null) {
        setStatus("tam-status", "info", "Bloco selecionado — toque numa casa iluminada no trilho ou use a Alavanca de Trava.");
      }
    }
    renderBoard();
    syncHud();
  }

  function clientToSvg(clientX, clientY) {
    const pt = svg.createSVGPoint();
    pt.x = clientX; pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: VW / 2, y: VH / 2 };
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  function getSlideRange(id) {
    const grid = new Int8Array(N * N);
    fillOcc(puzzle.blocks, curPos, grid);
    const b = puzzle.blocks[id];
    const p = curPos[id];
    let minP = p, maxP = p;
    for (let np = p - 1; np >= 0; np--) {
      if (grid[b.horiz ? (b.r * N + np) : (np * N + b.c)] !== -1) break;
      minP = np;
    }
    for (let np = p + 1; np + b.len <= N; np++) {
      const lead = np + b.len - 1;
      if (grid[b.horiz ? (b.r * N + lead) : (lead * N + b.c)] !== -1) break;
      maxP = np;
    }
    return { minP, maxP };
  }

  function commitSlide(id, newPos, keepSelected = false) {
    if (won || newPos === curPos[id]) return;
    history.push(curPos.slice());
    if (history.length > 80) history.shift();
    curPos[id] = newPos;
    moves++;
    if (!keepSelected) selectedId = null;
    foley.stoneGrind();
    renderBoard();
    syncHud();
    if (curPos[0] === 4) {
      won = true;
      selectedId = null;
      markSolved("tampa");
      const diffTxt = moves === puzzle.minMoves
        ? "Você acertou o mínimo exato!"
        : `Mínimo possível neste arranjo: ${puzzle.minMoves} movimentos.`;
      setStatus("tam-status", "ok", `A Tampa de bronze deslizou até a fenda iluminada! ${diffTxt}`);
      renderVictory(
        "tam-victory",
        "tampa",
        "Tampa Destravada!",
        `Você liberou a passagem em ${moves} ${moves === 1 ? "movimento" : "movimentos"}.\nMínimo possível para esta seed: ${puzzle.minMoves} movimentos.`,
        resetPuzzle,
        { touches: moves, hints: hintsShown }
      );
      renderBoard();
      syncHud();
    } else {
      const b = puzzle.blocks[id];
      const nm = b.isTampa ? "A Tampa" : `Bloco ${String.fromCharCode(64 + id)}`;
      setStatus("tam-status", "info", `${nm} deslizou pelo trilho. Continue liberando o caminho dourado.`);
    }
  }

  /* ==================== FÓLIO DO SERRALHEIRO (WAX SEALS + BRONZE CONSOLE) ==================== */
  function syncHud() {
    const stat = $("tam-stat");
    if (stat) stat.textContent = `Movimentos: ${moves}`;
    CORE.setPuzzleStats("tampa", { touches: moves, hints: hintsShown });

    // 1. 5 Embossed 3D Wax Seals tracking Tampa's column advancement (col 0..4 -> Saída!)
    const sealsBox = $("tam-seals");
    if (sealsBox && puzzle) {
      sealsBox.replaceChildren();
      const tampaCol = curPos[0] || 0;
      const labels = ["Col. 1", "Col. 2", "Col. 3", "Col. 4", "Saída"];
      const nums = ["I", "II", "III", "IV", "✓"];
      for (let i = 0; i < 5; i++) {
        const lit = i <= tampaCol;
        const item = h("div", { class: `tam-seal-item${lit ? " lit" : ""}` });
        const disc = h("div", { class: "tam-seal-disc" }, nums[i]);
        const lbl = h("span", { class: "tam-seal-lbl" }, labels[i]);
        item.append(disc, lbl);
        sealsBox.appendChild(item);
      }
    }

    // 2. Active block info banner + Forged Bronze Directional Console (Alavanca de Trava)
    const activeInfo = $("tam-active-info");
    const grid = $("tam-nudge-grid");
    const hasSel = selectedId != null && puzzle && puzzle.blocks[selectedId];
    const b = hasSel ? puzzle.blocks[selectedId] : null;
    const range = hasSel ? getSlideRange(selectedId) : { minP: 0, maxP: 0 };
    const cur = hasSel ? curPos[selectedId] : 0;

    if (activeInfo) {
      if (won) {
        activeInfo.textContent = `Tampa destravada em ${moves} movimentos!`;
      } else if (b) {
        const nm = b.isTampa ? "TAMPA (↔)" : `Bloco ${String.fromCharCode(64 + selectedId)} (${b.horiz ? "↔ Arenito" : "↕ Ardósia"})`;
        const freeSpaces = (cur - range.minP) + (range.maxP - cur);
        activeInfo.textContent = freeSpaces > 0
          ? `Peça ativa: ${nm} — ${freeSpaces} ${freeSpaces === 1 ? "casa livre" : "casas livres"}`
          : `Peça ativa: ${nm} — travada nas pontas`;
      } else {
        activeInfo.textContent = "Arraste um bloco ou toque para selecionar";
      }
    }

    if (grid) {
      grid.replaceChildren();
      const canPrev = Boolean(hasSel && !won && cur > range.minP);
      const canNext = Boolean(hasSel && !won && cur < range.maxP);
      const mkBtn = (id, ico, lbl, ready, disabled, onClick) => {
        const btn = h("button", {
          type: "button",
          class: `tam-nudge-btn${ready ? " ready" : ""}`,
          "data-nudge": id,
          onclick: onClick
        });
        if (disabled) btn.disabled = true;
        btn.append(h("span", { class: "tn-ico" }, ico), h("span", { class: "tn-lbl" }, lbl));
        return btn;
      };

      const prevIco = b && !b.horiz ? "▲" : "◀";
      const prevLbl = b && !b.horiz ? "Subir" : "Recuar";
      const nextIco = b && !b.horiz ? "▼" : "▶";
      const nextLbl = b && !b.horiz ? "Descer" : "Avançar";

      grid.appendChild(mkBtn("prev", prevIco, prevLbl, canPrev, !canPrev, () => {
        if (canPrev) commitSlide(selectedId, cur - 1, true);
      }));
      grid.appendChild(mkBtn("next", nextIco, nextLbl, canNext, !canNext, () => {
        if (canNext) commitSlide(selectedId, cur + 1, true);
      }));
      grid.appendChild(mkBtn("undo", "↶", "Desfazer", false, !history.length || won, () => {
        if (!history.length || won) return;
        curPos = history.pop();
        moves = Math.max(0, moves - 1);
        selectedId = null;
        foley.stoneGrind();
        renderBoard();
        syncHud();
        setStatus("tam-status", "info", "Último movimento desfeito.");
      }));
    }
  }

  /* ==================== HELPER: SLOTTED BRASS SCREW RIVET ==================== */
  function addBrassRivet(parent, cx, cy, r = 3.6, angle = 32) {
    const g = sv("g", { transform: `translate(${cx.toFixed(1)}, ${cy.toFixed(1)})` }, parent);
    sv("circle", { cx: 0.7, cy: 1.0, r: r + 0.5, fill: "rgba(10,5,1,0.62)" }, g);
    sv("circle", { cx: 0, cy: 0, r, fill: "url(#tam-rivet-grad)", stroke: "#301806", "stroke-width": "0.9" }, g);
    const rad = (angle * Math.PI) / 180;
    const dx = Math.cos(rad) * (r * 0.7);
    const dy = Math.sin(rad) * (r * 0.7);
    sv("line", {
      x1: (-dx).toFixed(1), y1: (-dy).toFixed(1),
      x2: dx.toFixed(1), y2: dy.toFixed(1),
      stroke: "#2d1604", "stroke-width": "1.1", "stroke-linecap": "round"
    }, g);
  }

  /* ==================== ASTROLÁBIO-GRADE VAULT MECHANISM SVG ==================== */
  function renderBoard() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);
    const fw = 12;

    const innerClip = sv("clipPath", { id: "tam-inner-clip" }, defs);
    sv("rect", { x: fw, y: fw, width: VW - fw * 2, height: VH - fw * 2, rx: 3 }, innerClip);

    // Directional top-left candlelight stone sheen
    const stoneBevel = sv("linearGradient", { id: "tam-stone-bevel", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff4d8", "stop-opacity": "0.28" }, stoneBevel);
    sv("stop", { offset: "48%", "stop-color": "#8c704a", "stop-opacity": "0.04" }, stoneBevel);
    sv("stop", { offset: "100%", "stop-color": "#140d06", "stop-opacity": "0.52" }, stoneBevel);

    // Cool verdigris-slate lighting sheen for Vertical slabs (instant material separation!)
    const verdBevel = sv("linearGradient", { id: "tam-verd-bevel", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#d8f5ec", "stop-opacity": "0.22" }, verdBevel);
    sv("stop", { offset: "46%", "stop-color": "#1c4a46", "stop-opacity": "0.14" }, verdBevel);
    sv("stop", { offset: "100%", "stop-color": "#061012", "stop-opacity": "0.62" }, verdBevel);

    // Hammered antique bronze sheen for Hero TAMPA
    const tampaShade = sv("linearGradient", { id: "tam-hero", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff5c8", "stop-opacity": "0.42" }, tampaShade);
    sv("stop", { offset: "45%", "stop-color": "#c98e3a", "stop-opacity": "0.12" }, tampaShade);
    sv("stop", { offset: "100%", "stop-color": "#241204", "stop-opacity": "0.56" }, tampaShade);

    // Domed brass rivet & sculpted brass pull-ring gradients
    const rivetGrad = sv("radialGradient", { id: "tam-rivet-grad", cx: "32%", cy: "28%", r: "70%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2be" }, rivetGrad);
    sv("stop", { offset: "48%", "stop-color": "#c98b34" }, rivetGrad);
    sv("stop", { offset: "100%", "stop-color": "#502d08" }, rivetGrad);

    const brassRing = sv("linearGradient", { id: "tam-brass", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff6cc" }, brassRing);
    sv("stop", { offset: "45%", "stop-color": "#e0a548" }, brassRing);
    sv("stop", { offset: "100%", "stop-color": "#5e360c" }, brassRing);

    // Warm golden sanctuary lantern light spilling from the right-hand carved exit chute!
    const chuteLight = sv("linearGradient", { id: "tam-chute-light", x1: "100%", y1: "50%", x2: "0%", y2: "50%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffe99e", "stop-opacity": "0.86" }, chuteLight);
    sv("stop", { offset: "42%", "stop-color": "#e29834", "stop-opacity": "0.34" }, chuteLight);
    sv("stop", { offset: "100%", "stop-color": "#c4741a", "stop-opacity": "0" }, chuteLight);

    const exitRow = puzzle.blocks[0].r;
    const ey = Y0 + exitRow * CELL;
    const pitSize = N * CELL;

    // 1. PAINTED STONE VAULT SURROUND + ORNATE BRONZE CORNER ROSETTES (bg-tampa-cofre.jpg)
    const sceneG = sv("g", { "clip-path": "url(#tam-inner-clip)" }, svg);
    // Align image cleanly inside shadowbox so ornate bronze rosettes anchor all 4 corners!
    sv("image", {
      href: "./assets/puzzles-teste/bg-tampa-cofre.jpg",
      x: -14, y: -14, width: VW + 28, height: VH + 28,
      preserveAspectRatio: "xMidYMid slice"
    }, sceneG);

    // Subtle dark recessed bevel shadow around the 6x6 stone basin
    sv("rect", {
      x: X0 - 6, y: Y0 - 6, width: pitSize + 12, height: pitSize + 12, rx: 5,
      fill: "#0b0907", stroke: "#8a6838", "stroke-width": "1.6", opacity: "0.92"
    }, sceneG);

    // 2. SUNKEN CHARCOAL-SLATE 6x6 TRACK BASIN
    sv("rect", {
      x: X0, y: Y0, width: pitSize, height: pitSize, rx: 3,
      fill: "url(#pat-stone)", opacity: "0.22"
    }, sceneG);
    sv("rect", {
      x: X0, y: Y0, width: pitSize, height: pitSize, rx: 3,
      fill: "rgba(11,10,9,0.82)", stroke: "#050403", "stroke-width": "2.4"
    }, sceneG);

    // Subtle carved stone basin tiles + golden inlaid highlight along Tampa's exit row
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        sv("rect", {
          x: X0 + c * CELL + 2, y: Y0 + r * CELL + 2, width: CELL - 4, height: CELL - 4, rx: 3,
          fill: r === exitRow ? "rgba(214,154,58,0.12)" : "rgba(255,244,220,0.03)",
          stroke: r === exitRow ? "rgba(240,192,98,0.28)" : "rgba(210,190,156,0.11)",
          "stroke-width": "1"
        }, sceneG);
      }
    }

    // 3. ARCHITECTURAL CARVED GOLDEN-LIT STONE EXIT PASSAGE ON RIGHT WALL (aligned to exact exitRow!)
    const exitG = sv("g", { "pointer-events": "none" }, sceneG);
    // Warm golden lantern beam spilling leftwards across Tampa's exit lane!
    sv("rect", {
      x: X0 + pitSize - 170, y: ey + 3, width: 224, height: CELL - 6,
      fill: "url(#tam-chute-light)"
    }, exitG);
    // Carved opening breaking right masonry wall with stone lintel jambs & descending stone steps
    sv("rect", {
      x: X0 + pitSize - 2, y: ey + 2, width: VW - (X0 + pitSize) - fw + 4, height: CELL - 4,
      fill: "#1a1107", stroke: "#d9a24c", "stroke-width": "1.8"
    }, exitG);
    // Descending illuminated stone steps inside the right exit chute
    for (let st = 0; st < 3; st++) {
      const sx = X0 + pitSize + 6 + st * 14;
      sv("rect", {
        x: sx, y: ey + 8, width: 12, height: CELL - 16, rx: 1.5,
        fill: `rgba(246,194,96,${(0.28 + st * 0.16).toFixed(2)})`,
        stroke: "rgba(38,20,4,0.65)", "stroke-width": "1"
      }, exitG);
    }
    // Inlaid burnished-brass exit guide rails flanking the mouth
    sv("line", { x1: X0 + pitSize - 4, y1: ey + 11, x2: VW - fw, y2: ey + 11, stroke: "#ffe49a", "stroke-width": "2.6" }, exitG);
    sv("line", { x1: X0 + pitSize - 4, y1: ey + CELL - 11, x2: VW - fw, y2: ey + CELL - 11, stroke: "#ffe49a", "stroke-width": "2.6" }, exitG);
    // Top & bottom carved bronze-capped portal jambs framing the exit slot
    [ey - 6, ey + CELL - 2].forEach(jy => {
      sv("rect", {
        x: X0 + pitSize - 4, y: jy, width: VW - (X0 + pitSize) - fw + 4, height: 8, rx: 1.5,
        fill: "url(#pat-bronze)", stroke: "#201004", "stroke-width": "1.2"
      }, exitG);
    });

    // 4. DEEPLY RECESSED METALLIC SLIDE TRACK CHANNELS (plus burnished-brass hero track for TAMPA!)
    const tracksLayer = sv("g", { "pointer-events": "none" }, sceneG);
    puzzle.blocks.forEach(b => {
      if (b.horiz) {
        const cy = Y0 + (b.r + 0.5) * CELL;
        sv("line", { x1: X0 + 12, y1: cy, x2: X0 + pitSize - (b.isTampa ? -16 : 12), y2: cy, stroke: "#040302", "stroke-width": b.isTampa ? "15" : "9", "stroke-linecap": "round" }, tracksLayer);
        sv("line", {
          x1: X0 + 14, y1: cy, x2: X0 + pitSize - (b.isTampa ? -14 : 14), y2: cy,
          stroke: b.isTampa ? "#e6af4e" : "#5e4c36",
          "stroke-width": b.isTampa ? "4.2" : "2.4",
          "stroke-linecap": "round", opacity: b.isTampa ? "0.92" : "0.68"
        }, tracksLayer);
        if (b.isTampa) {
          sv("line", { x1: X0 + 14, y1: cy - 1, x2: X0 + pitSize + 14, y2: cy - 1, stroke: "#fff2c2", "stroke-width": "1.2", opacity: "0.7" }, tracksLayer);
        }
      } else {
        const cx = X0 + (b.c + 0.5) * CELL;
        sv("line", { x1: cx, y1: Y0 + 12, x2: cx, y2: Y0 + pitSize - 12, stroke: "#040302", "stroke-width": "9", "stroke-linecap": "round" }, tracksLayer);
        sv("line", { x1: cx, y1: Y0 + 14, x2: cx, y2: Y0 + pitSize - 14, stroke: "#325856", "stroke-width": "2.4", "stroke-linecap": "round", opacity: "0.72" }, tracksLayer);
      }
    });

    // 5. PAINTERLY REACHABLE SLIDE PADS (warm amber brass corner-brackets + golden step pin — ZERO CAD dashed lines!)
    const padsLayer = sv("g", { id: "tam-pads-layer" }, sceneG);
    if (selectedId != null && !won) {
      const b = puzzle.blocks[selectedId];
      const { minP, maxP } = getSlideRange(selectedId);
      const cur = curPos[selectedId];
      for (let np = minP; np <= maxP; np++) {
        if (np === cur) continue;
        const targetR = b.horiz ? b.r : (np < cur ? np : np + b.len - 1);
        const targetC = b.horiz ? (np < cur ? np : np + b.len - 1) : b.c;
        const px = X0 + targetC * CELL;
        const py = Y0 + targetR * CELL;
        const pad = sv("g", {
          "data-pad": `${targetR}-${targetC}`,
          cursor: "pointer", role: "button", tabindex: "0",
          "aria-label": `Mover bloco para casa ${np + 1}`
        }, padsLayer);

        sv("rect", {
          x: px + 5, y: py + 5, width: CELL - 10, height: CELL - 10, rx: 5,
          fill: "rgba(255,212,102,0.18)", stroke: "#ffe69c", "stroke-width": "1.6"
        }, pad);
        // 4 sculpted brass corner brackets
        const bl = 12;
        const xL = px + 8, xR = px + CELL - 8, yT = py + 8, yB = py + CELL - 8;
        sv("path", {
          d: `M ${xL},${yT + bl} L ${xL},${yT} L ${xL + bl},${yT} ` +
             `M ${xR - bl},${yT} L ${xR},${yT} L ${xR},${yT + bl} ` +
             `M ${xR},${yB - bl} L ${xR},${yB} L ${xR - bl},${yB} ` +
             `M ${xL + bl},${yB} L ${xL},${yB} L ${xL},${yB - bl}`,
          fill: "none", stroke: "#fff2be", "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round"
        }, pad);
        // Glowing golden bronze step-pin medallion in center
        sv("circle", {
          cx: px + CELL / 2, cy: py + CELL / 2, r: 12,
          fill: "url(#tam-rivet-grad)", stroke: "#2b1605", "stroke-width": "1.6",
          filter: "url(#f-gold-glow)"
        }, pad);
        sv("circle", { cx: px + CELL / 2, cy: py + CELL / 2, r: 4.5, fill: "#2b1605" }, pad);

        pad.addEventListener("click", () => commitSlide(selectedId, np, false));
        pad.addEventListener("keydown", ev => {
          if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); commitSlide(selectedId, np, false); }
        });
      }
    }

    // 6. SCULPTED MUSEUM SLIDING BLOCKS (Warm Travertine ↔ vs Oxidized Verdigris-Slate ↕ vs Hammered Bronze TAMPA!)
    const blocksLayer = sv("g", { id: "tam-blocks-layer" }, sceneG);
    puzzle.blocks.forEach((b, idx) => {
      const p = curPos[idx];
      const bx = X0 + (b.horiz ? p : b.c) * CELL + 4.5;
      const by = Y0 + (b.horiz ? b.r : p) * CELL + 4.5;
      const bw = (b.horiz ? b.len : 1) * CELL - 9;
      const bh = (b.horiz ? 1 : b.len) * CELL - 9;
      const isSel = selectedId === idx;

      const bg = sv("g", {
        class: "tam-block",
        "data-id": idx,
        transform: `translate(${bx.toFixed(1)},${by.toFixed(1)})`,
        cursor: won ? "default" : (b.horiz ? "ew-resize" : "ns-resize"),
        tabindex: "0",
        role: "button",
        "aria-label": b.isTampa
          ? "Tampa de bronze (desliza na horizontal até a fenda iluminada)"
          : `Bloco ${String.fromCharCode(64 + idx)} (${b.horiz ? "trilho horizontal de arenito" : "trilho vertical de ardósia"})`
      }, blocksLayer);

      // Warm torchlight selection halo (ZERO dashed borders!)
      if (isSel) {
        sv("rect", {
          x: -3, y: -3, width: bw + 6, height: bh + 6, rx: 8,
          fill: "none", stroke: "#ffea9e", "stroke-width": "3.2",
          filter: "url(#f-gold-glow)"
        }, bg);
      }

      // Deep physical cast shadow onto dark track pit
      const bodyG = sv("g", { filter: "url(#f-cast-shadow-deep)" }, bg);

      if (b.isTampa) {
        // MONUMENTAL HAMMERED-BRONZE HERO TAMPA VAULT LID
        sv("rect", {
          x: 0, y: 0, width: bw, height: bh, rx: 6,
          fill: "url(#pat-bronze)", stroke: isSel ? "#fff6cc" : "#f2ca78", "stroke-width": isSel ? "3.2" : "2.4"
        }, bodyG);
        sv("rect", { x: 0, y: 0, width: bw, height: bh, rx: 6, fill: "url(#tam-hero)", "pointer-events": "none" }, bodyG);
        // Sunlit top-left bronze bevel + dark bottom-right under-bevel
        sv("path", { d: `M 4,${bh - 5} L 4,4 L ${bw - 5},4`, fill: "none", stroke: "#fff5cf", "stroke-width": "2", opacity: "0.72" }, bodyG);
        sv("path", { d: `M ${bw - 4},6 L ${bw - 4},${bh - 4} L 6,${bh - 4}`, fill: "none", stroke: "#281304", "stroke-width": "2.8", opacity: "0.78" }, bodyG);

        // Recessed dark bronze engraved centerpiece cartouche (ample room around TAMPA!)
        sv("rect", {
          x: 44, y: 12, width: bw - 88, height: bh - 24, rx: 4,
          fill: "rgba(26,14,4,0.68)", stroke: "#f0c878", "stroke-width": "1.5"
        }, bodyG);
        sv("rect", {
          x: 48, y: 16, width: bw - 96, height: bh - 32, rx: 2.5,
          fill: "none", stroke: "rgba(255,232,174,0.34)", "stroke-width": "0.9"
        }, bodyG);

        // Twin heavy 3D sculpted forged brass pull-rings at left & right flanks (clear breathing room!)
        [20, bw - 20].forEach(rx => {
          sv("circle", { cx: rx + 1.5, cy: bh / 2 + 2.5, r: 10.5, fill: "none", stroke: "#0c0602", "stroke-width": "5", opacity: "0.65" }, bodyG);
          sv("circle", { cx: rx, cy: bh / 2, r: 10.2, fill: "none", stroke: "#291404", "stroke-width": "5.4" }, bodyG);
          sv("circle", { cx: rx, cy: bh / 2, r: 10.2, fill: "none", stroke: "url(#tam-brass)", "stroke-width": "3.2" }, bodyG);
          addBrassRivet(bodyG, rx, bh / 2 - 10, 3.8, 20);
        });

        // 4 Corner slotted brass rivets
        addBrassRivet(bodyG, 10, 10, 2.8, 30);
        addBrassRivet(bodyG, bw - 10, 10, 2.8, -20);
        addBrassRivet(bodyG, 10, bh - 10, 2.8, -35);
        addBrassRivet(bodyG, bw - 10, bh - 10, 2.8, 45);

        // Crisp centered gold-embossed TAMPA inscription
        sv("text", {
          x: bw / 2, y: bh / 2 + 6.5, "text-anchor": "middle",
          "font-family": "Marcellus, Georgia, serif", "font-size": "19", "font-weight": "700",
          fill: "#fff4d4", "letter-spacing": "0.1em"
        }, bodyG).textContent = "TAMPA";
      } else if (b.horiz) {
        // HORIZONTAL LOCKING SLAB: Warm Honey-Ochre Carved Travertine Limestone (url(#pat-stone))
        sv("rect", {
          x: 0, y: 0, width: bw, height: bh, rx: 5,
          fill: "url(#pat-stone)", stroke: isSel ? "#fff2be" : "#22160c", "stroke-width": isSel ? "3" : "2.2"
        }, bodyG);
        sv("rect", { x: 0, y: 0, width: bw, height: bh, rx: 5, fill: "rgba(86,56,22,0.16)" }, bodyG);
        sv("rect", { x: 0, y: 0, width: bw, height: bh, rx: 5, fill: "url(#tam-stone-bevel)" }, bodyG);
        // Sunlit top-left chamfer & dark bottom-right chamfer
        sv("path", { d: `M 4,${bh - 5} L 4,4 L ${bw - 5},4`, fill: "none", stroke: "#fff3d4", "stroke-width": "2", opacity: "0.52" }, bodyG);
        sv("path", { d: `M ${bw - 4},6 L ${bw - 4},${bh - 4} L 6,${bh - 4}`, fill: "none", stroke: "#181008", "stroke-width": "3", opacity: "0.78" }, bodyG);

        // Chiseled ashlar stone seam joints
        for (let seg = 1; seg < b.len; seg++) {
          const sx = seg * CELL - 4.5;
          sv("line", { x1: sx, y1: 6, x2: sx, y2: bh - 6, stroke: "#1a120a", "stroke-width": "1.6", opacity: "0.55" }, bodyG);
          sv("line", { x1: sx + 1.5, y1: 6, x2: sx + 1.5, y2: bh - 6, stroke: "rgba(255,240,206,0.22)", "stroke-width": "1" }, bodyG);
        }

        // Recessed horizontal bronze-inlaid guide channel + beveled brass arrows
        sv("rect", { x: 28, y: bh / 2 - 6, width: bw - 56, height: 12, rx: 4, fill: "#1d140c", stroke: "#c99648", "stroke-width": "1.2" }, bodyG);
        sv("polygon", { points: `11,${bh / 2} 24,${bh / 2 - 9} 24,${bh / 2 + 9}`, fill: "#edc26b", stroke: "#221204", "stroke-width": "1.3" }, bodyG);
        sv("polygon", { points: `${bw - 11},${bh / 2} ${bw - 24},${bh / 2 - 9} ${bw - 24},${bh / 2 + 9}`, fill: "#edc26b", stroke: "#221204", "stroke-width": "1.3" }, bodyG);

        // Corner brass studs
        addBrassRivet(bodyG, 10, 10, 2.4, 25);
        addBrassRivet(bodyG, bw - 10, 10, 2.4, -25);
        addBrassRivet(bodyG, 10, bh - 10, 2.4, -30);
        addBrassRivet(bodyG, bw - 10, bh - 10, 2.4, 30);

        // High-contrast circular dark-bronze mason-mark seal in center (100% legible at 360px!)
        sv("circle", { cx: bw / 2, cy: bh / 2, r: 15, fill: "#281709", stroke: "#ecc26c", "stroke-width": "1.8" }, bodyG);
        sv("text", {
          x: bw / 2, y: bh / 2 + 5.8, "text-anchor": "middle",
          "font-family": "Marcellus, Georgia, serif", "font-size": "17", "font-weight": "700",
          fill: "#fff1cb"
        }, bodyG).textContent = String.fromCharCode(64 + idx);
      } else {
        // VERTICAL LOCKING SLAB: Oxidized Verdigris-Slate Granite (url(#pat-verdigris)) — instant Astrolábio contrast!
        sv("rect", {
          x: 0, y: 0, width: bw, height: bh, rx: 5,
          fill: "url(#pat-verdigris)", stroke: isSel ? "#fff2be" : "#0e1d1e", "stroke-width": isSel ? "3" : "2.2"
        }, bodyG);
        sv("rect", { x: 0, y: 0, width: bw, height: bh, rx: 5, fill: "url(#tam-verd-bevel)" }, bodyG);
        // Sunlit top-left slate bevel & dark bottom-right shadow bevel
        sv("path", { d: `M 4,${bh - 5} L 4,4 L ${bw - 5},4`, fill: "none", stroke: "#b8e2d6", "stroke-width": "1.8", opacity: "0.42" }, bodyG);
        sv("path", { d: `M ${bw - 4},6 L ${bw - 4},${bh - 4} L 6,${bh - 4}`, fill: "none", stroke: "#071012", "stroke-width": "3", opacity: "0.82" }, bodyG);

        // Chiseled slate stone seam joints
        for (let seg = 1; seg < b.len; seg++) {
          const sy = seg * CELL - 4.5;
          sv("line", { x1: 6, y1: sy, x2: bw - 6, y2: sy, stroke: "#091314", "stroke-width": "1.6", opacity: "0.62" }, bodyG);
          sv("line", { x1: 6, y1: sy + 1.5, x2: bw - 6, y2: sy + 1.5, stroke: "rgba(184,228,214,0.18)", "stroke-width": "1" }, bodyG);
        }

        // Recessed vertical silver-bronze guide channel + beveled arrowheads
        sv("rect", { x: bw / 2 - 6, y: 28, width: 12, height: bh - 56, rx: 4, fill: "#0a1617", stroke: "#88c2b2", "stroke-width": "1.1" }, bodyG);
        sv("polygon", { points: `${bw / 2},11 ${bw / 2 - 9},24 ${bw / 2 + 9},24`, fill: "#c6e2d8", stroke: "#0b181a", "stroke-width": "1.3" }, bodyG);
        sv("polygon", { points: `${bw / 2},${bh - 11} ${bw / 2 - 9},${bh - 24} ${bw / 2 + 9},${bh - 24}`, fill: "#c6e2d8", stroke: "#0b181a", "stroke-width": "1.3" }, bodyG);

        // Corner brass studs
        addBrassRivet(bodyG, 10, 10, 2.4, 25);
        addBrassRivet(bodyG, bw - 10, 10, 2.4, -25);
        addBrassRivet(bodyG, 10, bh - 10, 2.4, -30);
        addBrassRivet(bodyG, bw - 10, bh - 10, 2.4, 30);

        // High-contrast circular dark-verdigris mason-mark seal in center (100% legible at 360px!)
        sv("circle", { cx: bw / 2, cy: bh / 2, r: 15, fill: "#0e2224", stroke: "#a8dcd0", "stroke-width": "1.8" }, bodyG);
        sv("text", {
          x: bw / 2, y: bh / 2 + 5.8, "text-anchor": "middle",
          "font-family": "Marcellus, Georgia, serif", "font-size": "17", "font-weight": "700",
          fill: "#e8faf4"
        }, bodyG).textContent = String.fromCharCode(64 + idx);
      }

      bg.addEventListener("pointerdown", e => onBlockPointerDown(e, idx, bg));
      bg.addEventListener("click", () => {
        if (won || suppressNextClick) { suppressNextClick = false; return; }
        selectBlockByTap(idx);
      });
      bg.addEventListener("keydown", e => {
        if (won) return;
        const { minP, maxP } = getSlideRange(idx);
        if (b.horiz && e.key === "ArrowLeft" && curPos[idx] > minP) { e.preventDefault(); commitSlide(idx, curPos[idx] - 1, true); }
        else if (b.horiz && e.key === "ArrowRight" && curPos[idx] < maxP) { e.preventDefault(); commitSlide(idx, curPos[idx] + 1, true); }
        else if (!b.horiz && e.key === "ArrowUp" && curPos[idx] > minP) { e.preventDefault(); commitSlide(idx, curPos[idx] - 1, true); }
        else if (!b.horiz && e.key === "ArrowDown" && curPos[idx] < maxP) { e.preventDefault(); commitSlide(idx, curPos[idx] + 1, true); }
        else if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectedId = selectedId === idx ? null : idx;
          renderBoard();
          syncHud();
        }
      });
    });

    // 7. SLEEK BEVELED OAK-AND-BRONZE OUTER MUSEUM FRAME (preserving ornate stone rosettes inside!)
    const frameG = sv("g", { id: "tam-museum-frame", "pointer-events": "none" }, svg);
    [
      { x: 0, y: 0, w: VW, h: fw },
      { x: 0, y: VH - fw, w: VW, h: fw },
      { x: 0, y: fw, w: fw, h: VH - fw * 2 },
      { x: VW - fw, y: fw, w: fw, h: VH - fw * 2 }
    ].forEach(fr => {
      sv("rect", { x: fr.x, y: fr.y, width: fr.w, height: fr.h, fill: "url(#pat-oak)" }, frameG);
      sv("rect", { x: fr.x, y: fr.y, width: fr.w, height: fr.h, fill: "rgba(32,18,7,0.34)" }, frameG);
    });
    sv("rect", { x: 1, y: 1, width: VW - 2, height: VH - 2, fill: "none", stroke: "#9c6d32", "stroke-width": "2" }, frameG);
    sv("rect", { x: fw, y: fw, width: VW - fw * 2, height: VH - fw * 2, fill: "none", stroke: "#0b0602", "stroke-width": "2.6" }, frameG);
    // Leave a glowing golden break in the right oak border right at the exit mouth!
    sv("rect", {
      x: VW - fw - 1, y: ey + 2, width: fw + 2, height: CELL - 4,
      fill: "url(#tam-chute-light)", opacity: "0.9"
    }, frameG);
    sv("line", { x1: VW - fw, y1: ey + 2, x2: VW, y2: ey + 2, stroke: "#f0c678", "stroke-width": "2" }, frameG);
    sv("line", { x1: VW - fw, y1: ey + CELL - 2, x2: VW, y2: ey + CELL - 2, stroke: "#f0c678", "stroke-width": "2" }, frameG);
  }

  /* ==================== DIRECT POINTER DRAG + TAP-TO-MOVE ==================== */
  function onBlockPointerDown(e, id, el) {
    if (won) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    const pt = clientToSvg(e.clientX, e.clientY);
    const { minP, maxP } = getSlideRange(id);
    drag = {
      pointerId: e.pointerId,
      id,
      el,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startSvgX: pt.x,
      startSvgY: pt.y,
      origPos: curPos[id],
      curFloatPos: curPos[id],
      minP,
      maxP,
      moved: false
    };
    try { svg.setPointerCapture(e.pointerId); } catch {}
  }

  svg.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
    if (dist > 6) drag.moved = true;
    if (!drag.moved) return;

    const pt = clientToSvg(e.clientX, e.clientY);
    const b = puzzle.blocks[drag.id];
    const deltaCells = b.horiz
      ? (pt.x - drag.startSvgX) / CELL
      : (pt.y - drag.startSvgY) / CELL;
    const clamped = Math.max(drag.minP, Math.min(drag.maxP, drag.origPos + deltaCells));
    drag.curFloatPos = clamped;
    const tx = X0 + (b.horiz ? clamped : b.c) * CELL + 4.5;
    const ty = Y0 + (b.horiz ? b.r : clamped) * CELL + 4.5;
    drag.el.setAttribute("transform", `translate(${tx.toFixed(1)},${ty.toFixed(1)})`);
  });

  function finishDrag(e, cancelled) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    try { svg.releasePointerCapture(e.pointerId); } catch {}

    if (cancelled) { renderBoard(); syncHud(); return; }

    if (!d.moved) {
      suppressNextClick = true;
      selectBlockByTap(d.id);
      return;
    }
    suppressNextClick = true;

    const snapped = Math.max(d.minP, Math.min(d.maxP, Math.round(d.curFloatPos)));
    if (snapped !== d.origPos) {
      commitSlide(d.id, snapped, false);
    } else {
      renderBoard();
      syncHud();
    }
  }

  svg.addEventListener("pointerup", e => finishDrag(e, false));
  svg.addEventListener("pointercancel", e => finishDrag(e, true));

  /* ==================== LIFECYCLE & CONTROLS ==================== */
  function applyConfig(cfg, playSound = false) {
    activeCfg = cfg;
    puzzle = generateTampaConfig(cfg.seed, cfg.nivel);
    curPos = puzzle.initPos.slice();
    history = [];
    moves = 0;
    selectedId = null;
    won = false;
    hintsShown = cfg.dica ? 1 : 0;

    const vBox = $("tam-victory");
    if (vBox) { vBox.hidden = true; vBox.replaceChildren(); }
    renderHints("tam-hints", "tam-hint", puzzle.hints, hintsShown);
    renderBoard();
    syncHud();
    setStatus("tam-status", "info", "Arraste um bloco pelo trilho — ou toque no bloco e depois na casa iluminada (ou nos botões de bronze).");
    if (playSound) foley.stoneGrind();
  }

  function resetPuzzle() {
    applyConfig(activeCfg, true);
  }

  const btnUndo = $("tam-undo");
  if (btnUndo) {
    btnUndo.addEventListener("click", () => {
      if (!history.length || won) return;
      curPos = history.pop();
      moves = Math.max(0, moves - 1);
      selectedId = null;
      foley.stoneGrind();
      renderBoard();
      syncHud();
      setStatus("tam-status", "info", "Último movimento desfeito.");
    });
  }

  const btnHint = $("tam-hint");
  if (btnHint) {
    btnHint.addEventListener("click", () => {
      if (hintsShown >= puzzle.hints.length) return;
      hintsShown++;
      foley.paperLift();
      const liveHints = puzzle.hints.slice();
      if (hintsShown === 3 && !won) {
        const live = solveTampaForward(puzzle.blocks, curPos);
        if (live && live.firstMove) {
          liveHints[2] = describeMoveHint(puzzle.blocks, curPos, live.firstMove);
        }
      }
      renderHints("tam-hints", "tam-hint", liveHints, hintsShown);
    });
  }

  const btnReset = $("tam-reset");
  if (btnReset) btnReset.addEventListener("click", resetPuzzle);

  registerConfigHook("tampa", cfg => applyConfig(cfg, false));
  applyConfig(getConfig("tampa"), false);
})();

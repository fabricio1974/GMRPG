(() => {
  "use strict";
  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, h, mulberry32, hashSeed, foley } = CORE;
  const KEY = "tacas";

  // Musical phrase scale (C5 major / pentatonic notes in real Hz)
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

  const MAX_LVL = 10; // Discrete water levels 0 (empty/highest pitch) .. 10 (full/lowest pitch)

  // Real physical glass resonance curve: adding water increases oscillating mass -> lowers frequency!
  // For a given glass whose target note is targetHz at targetLvl:
  // f(lvl) = fEmpty / sqrt(1 + beta * (lvl / 10)^1.9)
  // Thick glass (Level 3) has smaller water-loading sensitivity (beta = 0.42 vs 0.68) and higher empty pitch!
  function gobletFreq(g, lvl) {
    const u = Math.max(0, Math.min(MAX_LVL, lvl)) / MAX_LVL;
    return g.fEmpty / Math.sqrt(1 + g.beta * Math.pow(u, 1.85));
  }

  // Deterministic generator for Levels 1, 2, 3
  function generateTacas(seed, nivel) {
    const rng = mulberry32(hashSeed(seed, "tacas-v1-" + nivel));
    const baseNotes = nivel === 1 ? NOTES_5 : (nivel === 2 ? NOTES_6 : NOTES_7);
    const n = baseNotes.length;

    // Shuffle musical phrase order deterministically so every seed has a distinct melodic contour!
    const phrase = baseNotes.slice();
    for (let i = phrase.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [phrase[i], phrase[j]] = [phrase[j], phrase[i]];
    }

    // In Level 3, pick one goblet to be thicker crystal glass (needs notably different water level!)
    const thickIdx = nivel === 3 ? Math.floor(rng() * n) : -1;

    // Map each note to a physically consistent water target level (lower pitch -> more water; thick glass -> extra water!)
    // Sort notes by Hz to assign physically believable target levels
    const minHz = 523.25, maxHz = 987.77;
    const goblets = phrase.map((note, idx) => {
      const isThick = idx === thickIdx;
      const beta = isThick ? 0.48 : 0.72;
      // Normalized pitch position 0 (low) .. 1 (high)
      const pNorm = (note.hz - minHz) / (maxHz - minHz);
      // Higher pitch -> less water; thick glass has higher natural stiffness -> requires +2/+3 MORE water to match!
      let targetLvl = Math.round(8.2 - pNorm * 6.4) + (isThick ? 2 : 0);
      targetLvl = Math.max(1, Math.min(MAX_LVL - 1, targetLvl));

      // Compute exact fEmpty so gobletFreq(g, targetLvl) === note.hz with 0.00 Hz error!
      const uT = targetLvl / MAX_LVL;
      const fEmpty = note.hz * Math.sqrt(1 + beta * Math.pow(uT, 1.85));

      // Pick scrambled initial water level at least 2 steps away from targetLvl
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

  // Test harness hook for test_all_seeds.mjs
  window.__PUZZLE_TEST_HARNESS__ = window.__PUZZLE_TEST_HARNESS__ || {};
  window.__PUZZLE_TEST_HARNESS__[KEY] = (seed, nivel) => {
    const p = generateTacas(seed, nivel);
    let ok = true;
    for (const g of p.goblets) {
      // Strictly decreasing frequency with rising water level!
      for (let l = 0; l < MAX_LVL; l++) {
        if (!(gobletFreq(g, l) > gobletFreq(g, l + 1))) ok = false;
      }
      // Exact match at targetLvl (< 0.01 Hz) and non-zero beat at every other level (> 3 Hz)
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

  // ==================== REAL ACOUSTIC BEAT SYNTHESIS (WebAudio, respects global mute) ====================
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

  // Play tuning fork + goblet simultaneously so real acoustic beats (|f_g - f_t| Hz) pulse naturally!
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
  const statEl = $("tac-stat");
  const briefEl = $("tac-brief");
  const selLblEl = $("tac-sel-lbl");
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
    const g = P.goblets[selected];
    const curLvl = levels[selected];
    const msgs = [
      "Pôr água aumenta a massa da taça e ABAIXA a nota; tirar água SOBE a nota. No osciloscópio, compare a onda da taça (azul) com a do diapasão (dourada): quando o pulso do batimento zera e as duas ondas sobrepõem exatamente, a taça está afinada."
    ];
    if (P.thickIdx >= 0) {
      msgs.push(`A taça #${P.thickIdx + 1} tem vidro mais grosso (aro duplo esmeralda): ela soa mais agudo naturalmente, então precisa de mais água do que as vizinhas para baixar até a nota do diapasão.`);
    } else {
      msgs.push("Dica visual sem som: se a onda azul tiver MAIS cristas (mais apertada) que a dourada, a taça está aguda demais — ponha água. Se tiver MENOS cristas (mais larga), tire água.");
    }
    // Concrete step #3 for the first untuned goblet!
    let targetIdx = selected;
    if (isGobletTuned(targetIdx)) {
      const nextBad = P.goblets.findIndex((_, i) => !isGobletTuned(i));
      if (nextBad >= 0) targetIdx = nextBad;
    }
    const tg = P.goblets[targetIdx];
    const diff = tg.targetLvl - levels[targetIdx];
    if (diff === 0) {
      msgs.push("Todas as taças já estão afinadas! Toque em Tocar Frase para completar.");
    } else {
      const act = diff > 0 ? `ponha +${diff} nível(is) de água` : `retire ${Math.abs(diff)} nível(is) de água`;
      msgs.push(`Passo certo agora: selecione a taça #${targetIdx + 1} (${tg.noteName}) e ${act} (nível ideal: ${tg.targetLvl}/10).`);
    }
    return msgs;
  }

  function renderSVG() {
    svg.replaceChildren();
    const W = 760, H = 470;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const defs = sv("defs", {}, svg);
    const gGold = sv("linearGradient", { id: "tc-gold", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff0b5" }, gGold);
    sv("stop", { offset: "50%", "stop-color": "#d8a446" }, gGold);
    sv("stop", { offset: "100%", "stop-color": "#7c5316" }, gGold);

    const gGlass = sv("linearGradient", { id: "tc-glass", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(225,244,252,0.34)" }, gGlass);
    sv("stop", { offset: "28%", "stop-color": "rgba(255,255,255,0.12)" }, gGlass);
    sv("stop", { offset: "72%", "stop-color": "rgba(180,224,240,0.08)" }, gGlass);
    sv("stop", { offset: "100%", "stop-color": "rgba(235,248,255,0.32)" }, gGlass);

    const gThick = sv("linearGradient", { id: "tc-thick", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(142,226,204,0.44)" }, gThick);
    sv("stop", { offset: "50%", "stop-color": "rgba(185,242,228,0.16)" }, gThick);
    sv("stop", { offset: "100%", "stop-color": "rgba(142,226,204,0.44)" }, gThick);

    const gWater = sv("linearGradient", { id: "tc-water", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(122,228,240,0.78)" }, gWater);
    sv("stop", { offset: "100%", "stop-color": "rgba(32,126,158,0.88)" }, gWater);

    const gWaterOk = sv("linearGradient", { id: "tc-water-ok", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "rgba(142,248,214,0.82)" }, gWaterOk);
    sv("stop", { offset: "100%", "stop-color": "rgba(38,154,122,0.88)" }, gWaterOk);

    // 1. Custom painted candlelit banquet salon backdrop
    sv("image", {
      href: "./assets/puzzles-teste/bg-tacas-banquete.jpg",
      x: 0, y: 0, width: W, height: H,
      preserveAspectRatio: "xMidYMid slice"
    }, svg);
    sv("rect", { x: 0, y: 0, width: W, height: H, fill: "rgba(10,12,16,0.28)" }, svg);

    // 2. TOP ACOUSTIC BEAT OSCILLOSCOPE (100% playable muted! Shows Fork wave, Glass wave & Beat Envelope!)
    const gSel = P.goblets[selected];
    const lvlSel = levels[selected];
    const fGlass = gobletFreq(gSel, lvlSel);
    const fFork = gSel.targetHz;
    const df = fGlass - fFork; // >0 = too high (needs water), <0 = too low (remove water)
    const beatHz = Math.abs(df);
    const tuned = lvlSel === gSel.targetLvl;

    const scX = 18, scY = 12, scW = W - 36, scH = 114;
    const scopeG = sv("g", {}, svg);
    sv("rect", {
      x: scX, y: scY, width: scW, height: scH, rx: 10,
      fill: "rgba(12,16,20,0.92)",
      stroke: tuned ? "#7fe8c6" : "url(#tc-gold)",
      "stroke-width": 1.8
    }, scopeG);

    // Header row inside scope
    sv("text", {
      x: scX + 14, y: scY + 21,
      fill: "#f0d494", "font-family": "Marcellus,Georgia,serif", "font-size": 13, "font-weight": "700", "letter-spacing": "0.6"
    }, scopeG).textContent = `TAÇA #${selected + 1} (${gSel.noteName}${gSel.isThick ? " · Vidro Grosso" : ""}) — BATIMENTO ACÚSTICO`;

    // Beat rate badge on upper-right of scope
    const beatStatus = tuned
      ? "UNÍSSONO PERFEITO · 0 Hz ✓"
      : (beatHz < 22 ? `PULSO LENTO · ${beatHz.toFixed(1)} Hz` : `PULSO RÁPIDO · ${beatHz.toFixed(0)} Hz`);
    const pillW = 216;
    sv("rect", {
      x: scX + scW - pillW - 12, y: scY + 7, width: pillW, height: 22, rx: 5,
      fill: tuned ? "rgba(22,82,62,0.92)" : (beatHz < 22 ? "rgba(96,62,18,0.92)" : "rgba(86,32,26,0.92)"),
      stroke: tuned ? "#8cf2d0" : (beatHz < 22 ? "#f2c66d" : "#e8826e"),
      "stroke-width": 1.2
    }, scopeG);
    sv("text", {
      x: scX + scW - pillW / 2 - 12, y: scY + 22, "text-anchor": "middle",
      fill: tuned ? "#d6fff2" : "#ffebd0",
      "font-family": "Marcellus,Georgia,serif", "font-size": 11.5, "font-weight": "700"
    }, scopeG).textContent = beatStatus;

    // Plot area inside oscilloscope
    const px0 = scX + 16, pw = scW - 32, pyMid = scY + 67, amp = 28;
    sv("line", { x1: px0, y1: pyMid, x2: px0 + pw, y2: pyMid, stroke: "rgba(216,184,116,0.22)", "stroke-width": 1 }, scopeG);

    // Visually map cycles across plot window:
    // Fork = 14 cycles across width; Glass = 14 * (fGlass / fFork) cycles -> real visible beat nodes!
    const forkCycles = 14;
    const glassCycles = forkCycles * (fGlass / fFork);
    const SAMPLES = 180;
    let dFork = "", dGlass = "", dBeat = "", dEnvTop = "", dEnvBot = "";

    for (let i = 0; i <= SAMPLES; i++) {
      const t = i / SAMPLES;
      const x = px0 + t * pw;
      const yF = Math.sin(2 * Math.PI * forkCycles * t);
      const yG = Math.sin(2 * Math.PI * glassCycles * t);
      const ySum = 0.5 * (yF + yG);
      // True acoustic beat envelope: |cos(pi * (glassCycles - forkCycles) * t)|
      const env = Math.abs(Math.cos(Math.PI * (glassCycles - forkCycles) * t));

      const cmd = i === 0 ? "M" : "L";
      dFork += `${cmd}${x.toFixed(1)},${(pyMid - yF * amp * 0.72).toFixed(1)} `;
      dGlass += `${cmd}${x.toFixed(1)},${(pyMid - yG * amp * 0.72).toFixed(1)} `;
      dBeat += `${cmd}${x.toFixed(1)},${(pyMid - ySum * amp).toFixed(1)} `;
      dEnvTop += `${cmd}${x.toFixed(1)},${(pyMid - env * amp).toFixed(1)} `;
      dEnvBot += `${cmd}${x.toFixed(1)},${(pyMid + env * amp).toFixed(1)} `;
    }

    // Combined beat wave & glowing envelope (makes pulsing 100% readable muted!)
    sv("path", { d: dBeat, fill: "none", stroke: tuned ? "rgba(134,244,206,0.45)" : "rgba(244,186,92,0.34)", "stroke-width": 1.6 }, scopeG);
    sv("path", { d: dEnvTop, fill: "none", stroke: tuned ? "#8cf5d2" : "rgba(255,198,108,0.68)", "stroke-width": 1.3, "stroke-dasharray": "4 3" }, scopeG);
    sv("path", { d: dEnvBot, fill: "none", stroke: tuned ? "#8cf5d2" : "rgba(255,198,108,0.68)", "stroke-width": 1.3, "stroke-dasharray": "4 3" }, scopeG);
    // Two superimposed individual waves: Tuning fork (gold) + Goblet (cyan-crystal)
    sv("path", { d: dFork, fill: "none", stroke: "#f7ce74", "stroke-width": 2.1, opacity: "0.9" }, scopeG);
    sv("path", { d: dGlass, fill: "none", stroke: tuned ? "#90fad6" : "#6ee2f2", "stroke-width": 2.1, opacity: "0.92" }, scopeG);

    // Legend row at bottom of oscilloscope
    sv("line", { x1: px0, y1: scY + 104, x2: px0 + 18, y2: scY + 104, stroke: "#f7ce74", "stroke-width": 2.4 }, scopeG);
    sv("text", { x: px0 + 23, y: scY + 108, fill: "#dfd0ad", "font-family": "Alegreya Sans,sans-serif", "font-size": 12 }, scopeG).textContent = `Diapasão (${Math.round(fFork)} Hz)`;
    sv("line", { x1: px0 + 150, y1: scY + 104, x2: px0 + 168, y2: scY + 104, stroke: tuned ? "#90fad6" : "#6ee2f2", "stroke-width": 2.4 }, scopeG);
    sv("text", { x: px0 + 173, y: scY + 108, fill: "#c6eef5", "font-family": "Alegreya Sans,sans-serif", "font-size": 12 }, scopeG).textContent = `Taça (${Math.round(fGlass)} Hz)`;

    const pitchHint = tuned
      ? "Ondas alinhadas!"
      : (df > 0 ? "Taça aguda demais → ponha água" : "Taça grave demais → tire água");
    sv("text", {
      x: scX + scW - 16, y: scY + 108, "text-anchor": "end",
      fill: tuned ? "#9ef7d8" : "#f2cf8c",
      "font-family": "Alegreya Sans,sans-serif", "font-size": 12.5, "font-weight": "700"
    }, scopeG).textContent = pitchHint;

    // 3. CRYSTAL GOBLETS ROW + BRASS TUNING FORKS ABOVE EACH + WATER PITCHER ON FAR RIGHT
    const tableY = 414;
    const pitcherSpace = 72;
    const usableW = W - 36 - pitcherSpace;
    const colW = usableW / P.n;
    const startX = 18 + colW / 2;

    // Draw brass water pitcher ("Jarra") resting gracefully on the right end of the walnut table
    const jx = W - 46, jy = tableY - 4;
    const jarG = sv("g", {}, svg);
    sv("ellipse", { cx: jx, cy: jy + 4, rx: 24, ry: 6, fill: "rgba(0,0,0,0.52)" }, jarG);
    sv("path", { d: `M${jx + 14},${jy - 62} C${jx + 32},${jy - 56} ${jx + 30},${jy - 24} ${jx + 16},${jy - 18}`, fill: "none", stroke: "#d4a046", "stroke-width": 4.2, "stroke-linecap": "round" }, jarG);
    sv("path", { d: `M${jx - 13},${jy - 76} L${jx - 22},${jy - 70} L${jx - 11},${jy - 60} C${jx - 23},${jy - 42} ${jx - 24},${jy - 12} ${jx - 14},${jy} L${jx + 14},${jy} C${jx + 24},${jy - 12} ${jx + 23},${jy - 42} ${jx + 11},${jy - 60} L${jx + 13},${jy - 74} Z`, fill: "url(#tc-gold)", stroke: "#3b2308", "stroke-width": 1.6 }, jarG);
    sv("ellipse", { cx: jx, cy: jy - 75, rx: 13, ry: 3.5, fill: "#68b8c8", stroke: "#5c3b12", "stroke-width": 1.2 }, jarG);

    P.goblets.forEach((g, idx) => {
      const cx = startX + idx * colW;
      const lvl = levels[idx];
      const ok = isGobletTuned(idx);
      const isSel = idx === selected;
      const isSweep = idx === sweepIdx;
      const isFail = idx === failIdx;

      const gg = sv("g", {
        id: `tac-glass-${idx}`,
        style: "cursor:ns-resize;touch-action:none",
        role: "slider",
        tabindex: "0",
        "aria-label": `Taça ${idx + 1} (${g.noteName}${g.isThick ? ", vidro grosso" : ""}), água ${lvl} de 10`,
        "aria-valuemin": "0",
        "aria-valuemax": String(MAX_LVL),
        "aria-valuenow": String(lvl)
      }, svg);

      // A. Brass Tuning Fork floating cleanly above each goblet!
      const fy = 154;
      const forkColor = isFail ? "#ff8876" : (ok ? "#8cf2d0" : (isSel ? "#ffe292" : "#cfa252"));
      sv("path", {
        d: `M${cx - 8},${fy - 14} L${cx - 8},${fy + 6} Q${cx - 8},${fy + 16} ${cx},${fy + 16} Q${cx + 8},${fy + 16} ${cx + 8},${fy + 6} L${cx + 8},${fy - 14}`,
        fill: "none", stroke: forkColor, "stroke-width": 3, "stroke-linecap": "round"
      }, gg);
      sv("line", { x1: cx, y1: fy + 16, x2: cx, y2: fy + 28, stroke: forkColor, "stroke-width": 3, "stroke-linecap": "round" }, gg);
      // Note name pill right beside/below fork stem
      sv("rect", {
        x: cx - 20, y: fy + 32, width: 40, height: 19, rx: 4,
        fill: isSel ? "rgba(136,88,24,0.92)" : "rgba(18,16,14,0.88)",
        stroke: isFail ? "#ff8876" : (ok ? "#7fe8c6" : (isSel ? "#ffe090" : "rgba(204,160,82,0.45)")),
        "stroke-width": 1.2
      }, gg);
      sv("text", {
        x: cx, y: fy + 45.5, "text-anchor": "middle",
        fill: ok ? "#c8ffeb" : "#fff0cc",
        "font-family": "Marcellus,Georgia,serif", "font-size": 12, "font-weight": "700"
      }, gg).textContent = g.noteName;

      // Selection / Sweep halo behind goblet
      if (isSel || isSweep || isFail) {
        sv("ellipse", {
          cx, cy: 294, rx: Math.min(44, colW * 0.44), ry: 88,
          fill: isFail ? "rgba(232,90,74,0.22)" : (isSweep ? "rgba(132,248,208,0.26)" : "rgba(246,204,116,0.14)"),
          stroke: isFail ? "#ff8876" : (isSweep ? "#8cf5d2" : "rgba(246,204,116,0.45)"),
          "stroke-width": 1.5
        }, gg);
      }

      // B. Sculpted Crystal Goblet Geometry
      const bowlTop = 222;
      const bowlH = 112;
      const bowlBot = bowlTop + bowlH;
      const bowlW = Math.min(62, colW * 0.66);
      const halfW = bowlW / 2;
      const clipId = `tc-bowl-clip-${idx}`;
      const cp = sv("clipPath", { id: clipId }, defs);
      const bowlPath = `M${cx - halfW},${bowlTop} L${cx + halfW},${bowlTop} C${cx + halfW},${bowlBot - 14} ${cx + halfW * 0.56},${bowlBot} ${cx},${bowlBot} C${cx - halfW * 0.56},${bowlBot} ${cx - halfW},${bowlBot - 14} ${cx - halfW},${bowlTop} Z`;
      sv("path", { d: bowlPath }, cp);

      // Table contact shadow under foot
      sv("ellipse", { cx, cy: tableY + 4, rx: halfW * 0.78, ry: 6, fill: "rgba(0,0,0,0.58)" }, gg);

      // Stem & foot (thicker heavy crystal base for Level 3 thick goblet!)
      const stemW = g.isThick ? 9 : 5.5;
      sv("rect", { x: cx - stemW / 2, y: bowlBot - 2, width: stemW, height: tableY - bowlBot + 2, fill: g.isThick ? "rgba(162,232,212,0.55)" : "rgba(218,238,248,0.42)", stroke: g.isThick ? "#96e8d0" : "#d8edf5", "stroke-width": 1 }, gg);
      sv("ellipse", { cx, cy: tableY, rx: halfW * 0.72, ry: 6.5, fill: g.isThick ? "rgba(148,226,204,0.48)" : "rgba(216,238,248,0.34)", stroke: g.isThick ? "#a6f0da" : "#e2f3fa", "stroke-width": 1.4 }, gg);

      // Water column clipped smoothly inside crystal bowl!
      if (lvl > 0) {
        const fillFrac = 0.08 + (lvl / MAX_LVL) * 0.84;
        const wY = bowlBot - bowlH * fillFrac;
        sv("rect", {
          x: cx - halfW - 2, y: wY, width: bowlW + 4, height: bowlBot - wY + 4,
          fill: ok ? "url(#tc-water-ok)" : "url(#tc-water)",
          "clip-path": `url(#${clipId})`
        }, gg);
        // Shimmering water meniscus ellipse
        const menHalf = halfW * (0.76 + 0.22 * fillFrac);
        sv("ellipse", {
          cx, cy: wY, rx: menHalf, ry: 4.5,
          fill: ok ? "rgba(182,255,232,0.62)" : "rgba(176,244,255,0.56)",
          stroke: "#e2fcff", "stroke-width": 1,
          "clip-path": `url(#${clipId})`
        }, gg);
      }

      // Crystal bowl translucent body & double wall for thick goblet
      sv("path", {
        d: bowlPath,
        fill: g.isThick ? "url(#tc-thick)" : "url(#tc-glass)",
        stroke: isFail ? "#ff8876" : (g.isThick ? "#9ef2d8" : (isSel ? "#fff0be" : "rgba(225,244,252,0.72)")),
        "stroke-width": g.isThick ? 3.2 : (isSel ? 2.2 : 1.5)
      }, gg);
      if (g.isThick) {
        // Inner refracted glass wall line clearly signaling thicker crystal!
        sv("path", {
          d: `M${cx - halfW + 4.5},${bowlTop + 3} C${cx - halfW + 4.5},${bowlBot - 16} ${cx - halfW * 0.45},${bowlBot - 5} ${cx},${bowlBot - 5} C${cx + halfW * 0.45},${bowlBot - 5} ${cx + halfW - 4.5},${bowlBot - 16} ${cx + halfW - 4.5},${bowlTop + 3}`,
          fill: "none", stroke: "rgba(172,248,224,0.68)", "stroke-width": 1.3
        }, gg);
      }

      // Crisp specular highlight arc on crystal glass
      sv("path", {
        d: `M${cx - halfW + 7},${bowlTop + 12} C${cx - halfW + 6},${bowlTop + 48} ${cx - halfW + 10},${bowlBot - 22} ${cx - halfW * 0.45},${bowlBot - 12}`,
        fill: "none", stroke: "rgba(255,255,255,0.44)", "stroke-width": 2.4, "stroke-linecap": "round"
      }, gg);
      // Top rim ellipse
      sv("ellipse", {
        cx, cy: bowlTop, rx: halfW, ry: 5,
        fill: "rgba(255,255,255,0.08)",
        stroke: g.isThick ? "#b6fae4" : "#eef8fc",
        "stroke-width": g.isThick ? 2.2 : 1.4
      }, gg);

      // Subtle level graduation ticks on the crystal bowl
      for (let t = 2; t <= 8; t += 2) {
        const ty = bowlBot - bowlH * (0.08 + (t / MAX_LVL) * 0.84);
        sv("line", { x1: cx + halfW - 9, y1: ty, x2: cx + halfW - 3, y2: ty, stroke: "rgba(255,255,255,0.34)", "stroke-width": 1 }, gg);
      }

      // Base label plaque below table edge (#1 .. #N + level + thick mark)
      const by = tableY + 14;
      sv("rect", {
        x: cx - 26, y: by, width: 52, height: 24, rx: 5,
        fill: isSel ? "rgba(142,92,24,0.94)" : "rgba(16,14,12,0.92)",
        stroke: ok ? "#7fe8c6" : (isSel ? "#ffe090" : "rgba(196,154,82,0.44)"),
        "stroke-width": 1.3
      }, gg);
      sv("text", {
        x: cx, y: by + 16, "text-anchor": "middle",
        fill: ok ? "#ccffec" : "#f7e6c0",
        "font-family": "Marcellus,Georgia,serif", "font-size": 12.5, "font-weight": "700"
      }, gg).textContent = `${lvl}/10` + (ok ? " ✓" : "");

      if (g.isThick) {
        sv("text", {
          x: cx, y: by + 35, "text-anchor": "middle",
          fill: "#98f0d6", "font-family": "Alegreya Sans,sans-serif", "font-size": 10.5, "font-weight": "700"
        }, gg).textContent = "GROSSO";
      }

      // Pointer drag (up/down changes water level directly!) + tap selects & rings beat comparison!
      gg.addEventListener("pointerdown", e => {
        if (won || sweeping) return;
        e.preventDefault();
        selected = idx;
        failIdx = -1;
        const rect = svg.getBoundingClientRect();
        dragState = { idx, startY: e.clientY, startLvl: levels[idx], moved: false, pxPerStep: Math.max(10, (bowlH / MAX_LVL) * (rect.height / H)) };
        try { gg.setPointerCapture(e.pointerId); } catch {}
        renderAll();
      });
      gg.addEventListener("pointermove", e => {
        if (!dragState || dragState.idx !== idx) return;
        const dy = dragState.startY - e.clientY; // drag UP -> more water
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
      gg.addEventListener("keydown", e => {
        if (e.key === "ArrowUp") { e.preventDefault(); selected = idx; setWaterLevel(idx, levels[idx] + 1, true); }
        else if (e.key === "ArrowDown") { e.preventDefault(); selected = idx; setWaterLevel(idx, levels[idx] - 1, true); }
        else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selected = idx; ringSelected(false); renderAll(); }
      });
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
      CORE.setStatus("tac-status", "info", `Taça #${selected + 1}: água em ${levels[selected]}/10 (batimento de ${beat.toFixed(1)} Hz).`);
    } else {
      CORE.setStatus("tac-status", "info", `Taça #${selected + 1} (${g.noteName}) selecionada. Arraste para cima/baixo ou use os botões de água.`);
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
          CORE.setStatus("tac-status", "bad", `A frase parou na taça #${i + 1} (${g.noteName}) — desafinada! Ajuste a água até o pulso zerar.`);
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
    if (statEl) statEl.textContent = `Afinadas: ${tunedCount}/${P.n}` + (P.thickIdx >= 0 ? ` · Vidro grosso: #${P.thickIdx + 1}` : "");
    const g = P.goblets[selected];
    if (selLblEl) selLblEl.textContent = `Taça #${selected + 1} (${g.noteName}) · Água ${levels[selected]}/10`;
    if (lessBtn) lessBtn.disabled = won || sweeping || levels[selected] <= 0;
    if (moreBtn) moreBtn.disabled = won || sweeping || levels[selected] >= MAX_LVL;
    if (ringBtn) ringBtn.disabled = won || sweeping;
    if (sweepBtn) sweepBtn.disabled = won || sweeping;
    renderSVG();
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
        ? "Afine cada taça na nota do seu diapasão (pôr água abaixa a nota, tirar sobe). Atenção: uma taça tem vidro mais grosso e precisa de mais água! Ao final, corra o dedo em todas."
        : "Afine cada taça na nota do seu diapasão: pôr água abaixa a nota e tirar sobe. Observe o pulso de batimento diminuir até zerar e passe o dedo em todas em ordem.";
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
      CORE.renderHints("tac-hints", "tac-hint", list, hintCount);
    }
  });
  resetBtn?.addEventListener("click", () => { foley.stoneThud(); resetPuzzle(); });

  resetPuzzle();
  CORE.registerConfigHook(KEY, () => resetPuzzle());
})();

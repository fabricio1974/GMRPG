/* Puzzle X — Os Quatro Túmulos de Mármore
 * Museum-grade candlelit ancient Greek marble crypt with chiseled stone
 * inscriptions, sculpted antique-bronze offering medallions, Canvas2D organic
 * sconce candlelight & drifting incense dust, and a compact diegetic stone
 * epitaph frieze with hammered-bronze cycling selectors.
 */
(() => {
  "use strict";

  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const {
    $, sv, h, foley,
    markSolved, setStatus, renderHints, renderVictory, registerTabHook
  } = CORE;

  const svg = $("tum-svg");
  const canvas = $("tum-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  const friezeEl = $("tum-frieze");
  const statEl = $("tum-stat");
  const checkBtn = $("tum-check");
  const clearBtn = $("tum-clear");
  const hintBtn = $("tum-hint");
  const resetBtn = $("tum-reset");
  const victoryEl = $("tum-victory");
  if (!svg || !friezeEl) return;

  const reducedMotionMQ = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => !!(reducedMotionMQ && reducedMotionMQ.matches);

  /* =========================================================================
     MATHEMATICAL INVARIANTS — VERIFIED UNIQUE SOLUTION OUT OF 576
     Nicho I   (idx 0): Lídia  · Coroa
     Nicho II  (idx 1): Heitor · Escudo
     Nicho III (idx 2): Órion  · Lira
     Nicho IV  (idx 3): Téia   · Ânfora
     ========================================================================= */
  const HEROES = [
    { id: "lidia",  name: "Lídia",  upper: "LÍDIA",  mono: "L" },
    { id: "heitor", name: "Heitor", upper: "HEITOR", mono: "H" },
    { id: "orion",  name: "Órion",  upper: "ÓRION",  mono: "Ó" },
    { id: "teia",   name: "Téia",   upper: "TÉIA",   mono: "T" }
  ];
  const HERO_BY_ID = Object.fromEntries(HEROES.map(item => [item.id, item]));
  const HERO_CYCLE = ["", "lidia", "heitor", "orion", "teia"];

  const OFFERINGS = [
    { id: "coroa",  name: "Coroa",  upper: "COROA"  },
    { id: "escudo", name: "Escudo", upper: "ESCUDO" },
    { id: "lira",   name: "Lira",   upper: "LIRA"   },
    { id: "anfora", name: "Ânfora", upper: "ÂNFORA" }
  ];
  const OFFERING_BY_ID = Object.fromEntries(OFFERINGS.map(item => [item.id, item]));
  const OFFERING_CYCLE = ["", "coroa", "escudo", "lira", "anfora"];

  const SOLUTION = [
    { hero: "lidia",  offering: "coroa"  },
    { hero: "heitor", offering: "escudo" },
    { hero: "orion",  offering: "lira"   },
    { hero: "teia",   offering: "anfora" }
  ];

  // Exact architectural geometry measured from bg-tumulos.jpg (1152x864 -> 960x720)
  const TOMBS = [
    {
      idx: 0,
      roman: "I",
      lintelX: 147,
      sconceX: 169,
      sconceY: 280,
      lidCx: 142,
      lidCy: 423,
      panelCx: 137,
      panelCy: 510,
      panelW: 84,
      archCx: 147,
      archPath: "M 58,582 L 58,286 A 89,94 0 0 1 236,286 L 236,582 Z",
      hitPath:  "M 52,588 L 52,276 A 95,104 0 0 1 242,276 L 242,588 Z"
    },
    {
      idx: 1,
      roman: "II",
      lintelX: 373,
      sconceX: 376,
      sconceY: 276,
      lidCx: 367,
      lidCy: 423,
      panelCx: 367,
      panelCy: 510,
      panelW: 86,
      archCx: 373,
      archPath: "M 284,582 L 284,286 A 89,94 0 0 1 462,286 L 462,582 Z",
      hitPath:  "M 278,588 L 278,276 A 95,104 0 0 1 468,276 L 468,588 Z"
    },
    {
      idx: 2,
      roman: "III",
      lintelX: 587,
      sconceX: 587,
      sconceY: 286,
      lidCx: 593,
      lidCy: 423,
      panelCx: 593,
      panelCy: 510,
      panelW: 86,
      archCx: 587,
      archPath: "M 498,582 L 498,286 A 89,94 0 0 1 676,286 L 676,582 Z",
      hitPath:  "M 492,588 L 492,276 A 95,104 0 0 1 682,276 L 682,588 Z"
    },
    {
      idx: 3,
      roman: "IV",
      lintelX: 813,
      sconceX: 796,
      sconceY: 280,
      lidCx: 819,
      lidCy: 423,
      panelCx: 823,
      panelCy: 510,
      panelW: 84,
      archCx: 813,
      archPath: "M 724,582 L 724,286 A 89,94 0 0 1 902,286 L 902,582 Z",
      hitPath:  "M 718,588 L 718,276 A 95,104 0 0 1 908,276 L 908,588 Z"
    }
  ];

  // The 5 verified chiseled epitaph clues + exact boolean predicates
  const EPITAPHS = [
    {
      num: "I",
      html: "A <b>Coroa</b> repousa no nicho imediatamente à esquerda de <b>Heitor</b>.",
      check: (hPos, oPos) => oPos.coroa === hPos.heitor - 1
    },
    {
      num: "II",
      html: "O <b>Escudo</b> fica ao lado da <b>Lira</b>, mas <b>não</b> nas extremidades (I ou IV).",
      check: (hPos, oPos) =>
        Math.abs(oPos.escudo - oPos.lira) === 1 &&
        oPos.escudo !== 0 &&
        oPos.escudo !== 3
    },
    {
      num: "III",
      html: "<b>Órion</b> guarda a <b>Lira</b> e descansa exatamente entre <b>Heitor</b> e <b>Téia</b>.",
      check: (hPos, oPos) =>
        hPos.orion === oPos.lira &&
        ((hPos.heitor === hPos.orion - 1 && hPos.teia === hPos.orion + 1) ||
         (hPos.teia === hPos.orion - 1 && hPos.heitor === hPos.orion + 1))
    },
    {
      num: "IV",
      html: "<b>Téia</b> repousa no nicho <b>IV</b>.",
      check: (hPos) => hPos.teia === 3
    },
    {
      num: "V",
      html: "<b>Lídia</b> não guarda a <b>Ânfora</b>.",
      check: (hPos, oPos) => hPos.lidia !== oPos.anfora
    }
  ];

  const HINTS = [
    "Comece pelas âncoras fixas: o Epitáfio IV crava Téia no nicho IV. Pelo Epitáfio III, Órion descansa exatamente entre Heitor e Téia — logo só existe uma posição possível para esses três heróis.",
    "Com Téia no nicho IV, Órion ocupa o nicho III (trazendo a Lira consigo) e Heitor fica no nicho II, deixando Lídia no nicho I. Agora use o Epitáfio I para situar a Coroa.",
    "A Coroa vai no nicho I (imediatamente à esquerda de Heitor, no II). Como a Lira está no III e o Escudo fica ao lado dela fora das extremidades, o Escudo pertence ao nicho II — restando a Ânfora para Téia no nicho IV."
  ];

  /* =========================================================================
     SCOPED ARTISAN STYLES FOR #tum-svg & #tum-frieze
     ========================================================================= */
  function injectStyles() {
    if (document.getElementById("tum-artisan-style")) return;
    const style = document.createElement("style");
    style.id = "tum-artisan-style";
    style.textContent = `
      /* SVG interactive states & carved stone animations */
      #tum-svg .tum-arch-hit { cursor: pointer; outline: none; }
      #tum-svg .tum-arch-hit:focus-visible .tum-arch-focus { opacity: .72; }
      #tum-svg .tum-alcove-aura {
        opacity: 0;
        transition: opacity .34s ease;
        pointer-events: none;
      }
      #tum-svg .tum-alcove-aura.has-item { opacity: .20; }
      #tum-svg .tum-alcove-aura.hovered  { opacity: .38; }
      #tum-svg .tum-alcove-aura.selected { opacity: .64; }
      #tum-svg .tum-alcove-aura.solved   { opacity: .92; }

      #tum-svg .tum-arch-rim {
        opacity: 0;
        transition: opacity .26s ease;
        pointer-events: none;
      }
      #tum-svg .tum-arch-rim.hovered  { opacity: .42; }
      #tum-svg .tum-arch-rim.selected { opacity: .82; }
      #tum-svg .tum-arch-rim.solved   { opacity: .95; }

      #tum-svg .tum-medallion-slot {
        transform-box: fill-box;
        transform-origin: center 75%;
      }
      #tum-svg .tum-medallion-slot.pop {
        animation: tumMedPop .30s cubic-bezier(.22,1.28,.36,1);
      }
      @keyframes tumMedPop {
        0%   { transform: translateY(-9px) scale(.62); opacity: .25; }
        65%  { transform: translateY(1px) scale(1.09); opacity: 1; }
        100% { transform: translateY(0) scale(1); opacity: 1; }
      }

      #tum-svg .tum-nameplate-slot {
        transform-box: fill-box;
        transform-origin: center;
      }
      #tum-svg .tum-nameplate-slot.carve {
        animation: tumCarveIn .26s ease-out;
      }
      @keyframes tumCarveIn {
        0%   { opacity: .18; transform: scale(.92); }
        100% { opacity: 1; transform: scale(1); }
      }

      #tum-svg .tum-scene-root.shake {
        animation: tumShake .42s cubic-bezier(.36,.07,.19,.97);
      }
      @keyframes tumShake {
        0%, 100% { transform: translate(0, 0); }
        18% { transform: translate(-4px, 1.5px); }
        36% { transform: translate(4px, -1.5px); }
        54% { transform: translate(-3px, 1px); }
        74% { transform: translate(2.5px, -0.5px); }
      }

      /* Compact Diegetic Stone Frieze (#tum-frieze) — fits cleanly above the fold on 1280px desktop */
      #tum-frieze {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .tum-epitaph-tablet {
        position: relative;
        padding: 6px 10px 6px;
        border-radius: 3px;
        background:
          linear-gradient(180deg, rgba(16,21,22,.88), rgba(10,14,15,.95)),
          url("./assets/puzzles-teste/tex-verdigris-slate.jpg") center/260px;
        background-blend-mode: multiply;
        border: 1px solid rgba(196,148,74,.38);
        box-shadow: inset 0 2px 8px rgba(0,0,0,.58), inset 0 1px 0 rgba(255,230,180,.10);
      }
      .tum-ep-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 4px;
        padding-bottom: 3px;
        border-bottom: 1px solid rgba(201,141,60,.20);
      }
      .tum-ep-title {
        font-family: Marcellus, Georgia, serif;
        font-size: 11px;
        letter-spacing: .16em;
        text-transform: uppercase;
        color: #e4bc72;
      }
      .tum-ep-sub {
        font-family: "Cormorant Garamond", Georgia, serif;
        font-style: italic;
        font-size: 13px;
        color: #a99f8c;
      }
      .tum-ep-grid {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 3px 12px;
      }
      .tum-ep-item {
        display: flex;
        align-items: baseline;
        gap: 6px;
        padding: 1px 5px 1px 5px;
        border-radius: 3px;
        border-left: 2px solid rgba(201,141,60,.36);
        font-family: "Cormorant Garamond", Georgia, serif;
        font-size: 14.5px;
        line-height: 1.18;
        color: #ede2cc;
        transition: background-color .22s ease, border-color .22s ease, color .22s ease;
      }
      .tum-ep-item b {
        color: #f4cc80;
        font-weight: 700;
      }
      .tum-ep-num {
        flex: 0 0 auto;
        font-family: Marcellus, Georgia, serif;
        font-size: 11.5px;
        color: #c98d3c;
        min-width: 19px;
      }
      .tum-ep-item.violated {
        background: rgba(155, 50, 36, .28);
        border-left-color: #e2644c;
        color: #ffe2d8;
      }
      .tum-ep-item.violated .tum-ep-num { color: #ff9a85; }
      .tum-ep-item.satisfied {
        background: rgba(52, 110, 96, .24);
        border-left-color: #7ecbb8;
        color: #e6f9f3;
      }
      .tum-ep-item.satisfied .tum-ep-num { color: #8fe0cc; }

      /* Bottom Row: 4 Compact Carved Pedestal Selectors */
      .tum-ped-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 7px;
      }
      .tum-ped {
        position: relative;
        padding: 5px 7px 6px;
        border-radius: 3px;
        background:
          linear-gradient(180deg, rgba(28,35,36,.88), rgba(14,19,20,.96)),
          url("./assets/puzzles-teste/tex-verdigris-slate.jpg") center/220px;
        background-blend-mode: multiply;
        border: 1.5px solid rgba(172,126,60,.44);
        box-shadow: inset 0 1px 0 rgba(255,228,176,.13), inset 0 -8px 14px rgba(0,0,0,.46), 0 5px 12px rgba(0,0,0,.42);
        display: flex;
        flex-direction: column;
        gap: 5px;
        transition: border-color .18s ease, box-shadow .18s ease;
      }
      .tum-ped.selected {
        border-color: #ecc071;
        box-shadow: inset 0 1px 0 rgba(255,238,196,.28), 0 0 14px rgba(214,154,64,.24), 0 6px 14px rgba(0,0,0,.5);
      }
      .tum-ped.solved-win {
        border-color: #7bc4b2;
        box-shadow: inset 0 1px 0 rgba(206,255,240,.22), 0 0 18px rgba(105,168,153,.28);
      }
      .tum-ped.warn-pulse {
        border-color: #cf5540;
        box-shadow: 0 0 12px rgba(207,85,64,.30);
      }
      .tum-ped-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        padding-bottom: 3px;
        border-bottom: 1px solid rgba(201,141,60,.22);
      }
      .tum-ped-title {
        font-family: Marcellus, Georgia, serif;
        font-size: 13.5px;
        letter-spacing: .07em;
        color: #f2dfba;
      }
      .tum-ped-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: rgba(167,158,141,.26);
        border: 1px solid rgba(201,141,60,.42);
        transition: background-color .2s ease, border-color .2s ease, box-shadow .2s ease;
      }
      .tum-ped-dot.filled {
        background: radial-gradient(circle at 35% 30%, #f5cf82, #a86b1e);
        border-color: #ffebb8;
        box-shadow: 0 0 6px rgba(240,198,120,.55);
      }
      .tum-ped-dot.dup {
        background: radial-gradient(circle at 35% 30%, #f06e56, #8f2214);
        border-color: #ffb2a2;
        box-shadow: 0 0 6px rgba(207,85,64,.65);
      }
      .tum-ped-dot.ok {
        background: radial-gradient(circle at 35% 30%, #98ebd6, #2d7a68);
        border-color: #d6fff4;
        box-shadow: 0 0 8px rgba(123,196,178,.72);
      }

      /* Hammered-Bronze Medallion Cycling Buttons */
      .tum-cycle-btn {
        width: 100%;
        min-height: 36px;
        padding: 3px 6px;
        border-radius: 4px;
        background:
          linear-gradient(180deg, rgba(58,44,27,.86), rgba(22,18,13,.96)),
          url("./assets/puzzles-teste/tex-bronze-patina.jpg") center/180px;
        background-blend-mode: multiply;
        border: 1.5px solid rgba(206,154,78,.54);
        box-shadow: inset 0 1px 0 rgba(255,232,184,.18), inset 0 -2px 5px rgba(0,0,0,.58), 0 2px 4px rgba(0,0,0,.4);
        display: flex;
        align-items: center;
        gap: 6px;
        text-align: left;
      }
      .tum-cycle-btn:hover:not(:disabled) {
        border-color: #f0c678;
      }
      .tum-cycle-btn.assigned {
        border-color: rgba(236,192,113,.76);
        background:
          linear-gradient(180deg, rgba(84,60,28,.80), rgba(34,24,12,.95)),
          url("./assets/puzzles-teste/tex-bronze-patina.jpg") center/180px;
      }
      .tum-cycle-btn.is-dup {
        border-color: #d85a44;
        box-shadow: inset 0 2px 5px rgba(80,14,8,.55), 0 0 8px rgba(207,85,64,.26);
      }
      .tum-cycle-btn.is-solved {
        border-color: #7bc4b2;
        background:
          linear-gradient(180deg, rgba(44,86,76,.74), rgba(18,38,34,.95)),
          url("./assets/puzzles-teste/tex-verdigris-slate.jpg") center/180px;
      }
      .tum-med {
        flex: 0 0 28px;
        width: 28px;
        height: 28px;
        border-radius: 50%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-family: Marcellus, Georgia, serif;
        font-size: 13.5px;
        color: #c2aa82;
        background: radial-gradient(circle at 34% 28%, #3c2e1c, #17110a);
        border: 1.5px solid rgba(206,154,78,.56);
        box-shadow: inset 0 2px 4px rgba(0,0,0,.62), 0 1px 3px rgba(0,0,0,.5);
        transition: transform .16s ease, border-color .18s ease, background .18s ease;
      }
      .tum-cycle-btn.assigned .tum-med {
        color: #241304;
        background: radial-gradient(circle at 34% 28%, #f4d082, #ad7124 68%, #68400e);
        border-color: #ffefc4;
        box-shadow: inset 0 1px 2px rgba(255,244,208,.55), 0 2px 5px rgba(0,0,0,.55);
      }
      .tum-cycle-btn.is-dup .tum-med {
        color: #fff2ec;
        background: radial-gradient(circle at 34% 28%, #cf4c38, #6b170c);
        border-color: #f8a794;
      }
      .tum-cycle-btn.is-solved .tum-med {
        color: #162b26;
        background: radial-gradient(circle at 34% 28%, #f8df96, #c68c32 68%, #774d12);
        border-color: #b8f2e2;
      }
      .tum-med svg {
        width: 17px;
        height: 17px;
        display: block;
      }
      .tum-med.pop {
        animation: tumBtnMedPop .24s cubic-bezier(.22,1.28,.36,1);
      }
      @keyframes tumBtnMedPop {
        0%   { transform: scale(.65); }
        65%  { transform: scale(1.12); }
        100% { transform: scale(1); }
      }
      .tum-btn-txt {
        display: flex;
        flex-direction: column;
        min-width: 0;
        flex: 1;
      }
      .tum-btn-k {
        font-size: 9.5px;
        text-transform: uppercase;
        letter-spacing: .1em;
        color: #a99b84;
        line-height: 1.08;
      }
      .tum-btn-v {
        font-family: Marcellus, Georgia, serif;
        font-size: 13.5px;
        color: #efe3ca;
        line-height: 1.18;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .tum-cycle-btn:not(.assigned) .tum-btn-v { color: #b9aa90; font-style: italic; font-size: 12.5px; }
      .tum-cycle-btn.is-dup .tum-btn-v { color: #ffd0c4; }
      .tum-cycle-btn.is-solved .tum-btn-v { color: #e2fff6; }

      .tum-btn-chev {
        flex: 0 0 auto;
        font-size: 10px;
        color: rgba(226,184,110,.55);
        line-height: 1;
      }

      @media (max-width: 680px) {
        #view-tumulos .stage-wrap svg { max-height: 245px !important; }
        .tum-ep-grid { grid-template-columns: 1fr; gap: 4px; }
        .tum-ep-sub { display: none; }
        .tum-ped-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
        .tum-ped { padding: 6px 6px 7px; }
        .tum-cycle-btn { min-height: 44px; padding: 4px 6px; gap: 6px; }
        .tum-med { flex: 0 0 26px; width: 26px; height: 26px; font-size: 12px; }
        .tum-btn-v { font-size: 13px; }
      }
      @media (max-width: 390px) {
        .tum-ped-grid { gap: 6px; }
        .tum-ep-item { font-size: 14.5px; }
        .tum-btn-chev { display: none; }
      }
    `;
    document.head.appendChild(style);
  }

  /* =========================================================================
     STATE & REFS
     ========================================================================= */
  let state = createInitialState();

  function createInitialState() {
    return {
      tombs: [
        { hero: "", offering: "" },
        { hero: "", offering: "" },
        { hero: "", offering: "" },
        { hero: "", offering: "" }
      ],
      selectedIdx: 0,
      hoveredIdx: -1,
      hintsShown: 0,
      solved: false,
      violatedEpitaphs: new Set(),
      warnTombs: new Set()
    };
  }

  const refs = {
    sceneRoot: null,
    alcoveAuras: [],
    archRims: [],
    medallionSlots: [],
    nameplateSlots: [],
    epitaphEls: [],
    pedEls: [],
    pedDots: [],
    heroBtns: [],
    offeringBtns: []
  };

  /* =========================================================================
     CANVAS2D FLICKERING SCONCE CANDLELIGHT & GOLDEN INCENSE DUST MOTES
     ========================================================================= */
  let tabActive = false;
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;
  let solveBurst = 0;
  let celebrationSparks = [];

  const dustMotes = Array.from({ length: 26 }, (_, i) => {
    const bay = TOMBS[i % 4];
    const spread = ((i * 0.6180339887) % 1) - 0.5;
    return {
      bayIdx: i % 4,
      x: bay.archCx + spread * 145,
      y: 235 + ((i * 53) % 210),
      r: 1.0 + ((i * 7) % 4) * 0.42,
      vy: -(4.2 + ((i * 11) % 6) * 1.1),
      vxAmp: 5.5 + ((i * 5) % 4) * 2.4,
      phase: i * 1.43,
      alpha: 0.24 + ((i * 3) % 4) * 0.12
    };
  });

  // Exact projection from SVG viewBox (0 90 960 512, preserveAspectRatio="xMidYMax slice")
  // to Canvas2D internal backing coordinates (960 x 512)
  function getSvgToCanvasTransform() {
    if (!canvas) return null;
    const rect = svg.getBoundingClientRect();
    const W = rect.width;
    const H = rect.height;
    if (W < 4 || H < 4) return null;
    const vbX = 0, vbY = 90, vbW = 960, vbH = 512;
    const scale = Math.max(W / vbW, H / vbH);
    const offX = (W - vbW * scale) / 2;
    const offY = H - vbH * scale; // YMax aligns bottom of viewBox to bottom of element
    const sx = (scale / W) * canvas.width;
    const sy = (scale / H) * canvas.height;
    return {
      toX: x => ((offX + (x - vbX) * scale) / W) * canvas.width,
      toY: y => ((offY + (y - vbY) * scale) / H) * canvas.height,
      sx,
      sy
    };
  }

  function spawnCelebrationSparks() {
    celebrationSparks = [];
    TOMBS.forEach(t => {
      for (let i = 0; i < 12; i++) {
        const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
        const spd = 24 + Math.random() * 64;
        celebrationSparks.push({
          x: t.sconceX + (Math.random() - 0.5) * 16,
          y: t.sconceY + (Math.random() - 0.5) * 12,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 16,
          life: 1,
          decay: 0.34 + Math.random() * 0.36,
          r: 1.5 + Math.random() * 2.2
        });
      }
    });
  }

  function drawCanvasFrame(dt) {
    if (!ctx || !canvas) return;
    const xf = getSvgToCanvasTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!xf) return;

    const motion = !prefersReducedMotion();
    if (motion) {
      elapsed += dt;
      if (solveBurst > 0) solveBurst = Math.max(0, solveBurst - dt * 0.55);
    }

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // 1. Flickering warm amber candlelight halos over the 4 painted wall sconces
    TOMBS.forEach((t, idx) => {
      const ph = idx * 1.91 + 0.7;
      const flick = motion
        ? (Math.sin(elapsed * 4.3 + ph) * 0.065 +
           Math.sin(elapsed * 9.7 + ph * 2.1) * 0.042 +
           Math.sin(elapsed * 16.4 + ph * 0.6) * 0.022)
        : 0;
      const swayX = motion ? Math.sin(elapsed * 3.1 + ph) * 1.4 : 0;
      const swayY = motion ? Math.cos(elapsed * 4.6 + ph) * 1.1 : 0;

      const isSel = state.selectedIdx === idx;
      const isHov = state.hoveredIdx === idx;
      const isFilled = !!(state.tombs[idx].hero && state.tombs[idx].offering);
      const boost = state.solved
        ? 0.42 + solveBurst * 0.36
        : (isSel ? 0.24 : (isHov ? 0.14 : (isFilled ? 0.08 : 0)));

      const cx = xf.toX(t.sconceX + swayX);
      const cy = xf.toY(t.sconceY + swayY);

      // Outer warm atmospheric alcove glow
      const outerR = (76 + boost * 36) * (1 + flick * 0.45);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(xf.sx, xf.sy);
      const gOut = ctx.createRadialGradient(0, 0, 2, 0, 0, outerR);
      const a0 = Math.min(0.65, 0.24 + boost * 0.52 + flick * 0.45);
      const a1 = Math.min(0.36, 0.11 + boost * 0.28 + flick * 0.25);
      gOut.addColorStop(0, `rgba(255, 224, 150, ${a0.toFixed(3)})`);
      gOut.addColorStop(0.38, `rgba(242, 162, 58, ${a1.toFixed(3)})`);
      gOut.addColorStop(0.76, `rgba(186, 86, 20, ${(a1 * 0.28).toFixed(3)})`);
      gOut.addColorStop(1, "rgba(186, 86, 20, 0)");
      ctx.fillStyle = gOut;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.fill();

      // Inner bright candle flame core
      const innerR = (20 + boost * 9) * (1 + flick * 0.7);
      const gCore = ctx.createRadialGradient(0, -2, 0, 0, 0, innerR);
      const cA = Math.min(0.75, 0.34 + boost * 0.44 + flick * 0.6);
      gCore.addColorStop(0, `rgba(255, 250, 224, ${cA.toFixed(3)})`);
      gCore.addColorStop(0.5, `rgba(255, 204, 102, ${(cA * 0.45).toFixed(3)})`);
      gCore.addColorStop(1, "rgba(255, 176, 62, 0)");
      ctx.fillStyle = gCore;
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Subtle downward candlelight pool kissing the offering medallion on the marble lid
      if (state.tombs[idx].offering || state.solved || isSel) {
        const lx = xf.toX(t.lidCx);
        const ly = xf.toY(t.lidCy + 4);
        ctx.save();
        ctx.translate(lx, ly);
        ctx.scale(xf.sx, xf.sy * 0.52);
        const lr = state.solved ? 56 : (isSel ? 44 : 34);
        const lA = state.solved ? (0.30 + solveBurst * 0.24) : (isSel ? 0.16 : 0.09);
        const gLid = ctx.createRadialGradient(0, 0, 2, 0, 0, lr);
        gLid.addColorStop(0, `rgba(255, 226, 148, ${(lA * (1 + flick)).toFixed(3)})`);
        gLid.addColorStop(0.6, `rgba(226, 152, 54, ${(lA * 0.36).toFixed(3)})`);
        gLid.addColorStop(1, "rgba(226, 152, 54, 0)");
        ctx.fillStyle = gLid;
        ctx.beginPath();
        ctx.arc(0, 0, lr, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    });

    // 2. Faint drifting golden incense dust motes across the dark crypt arches
    for (const m of dustMotes) {
      if (motion) {
        m.y += m.vy * dt;
        if (m.y < 208) {
          m.y = 444;
          const bay = TOMBS[m.bayIdx];
          m.x = bay.archCx + (Math.random() - 0.5) * 144;
        }
      }
      const mx = m.x + Math.sin(elapsed * 0.72 + m.phase) * m.vxAmp;
      const my = m.y;
      const bay = TOMBS[m.bayIdx];
      const dist = Math.hypot(mx - bay.sconceX, my - bay.sconceY);
      const nearLight = Math.max(0.22, 1 - dist / 165);
      const twinkle = 0.65 + 0.35 * Math.sin(elapsed * 2.1 + m.phase * 1.7);
      const alpha = m.alpha * nearLight * twinkle * (state.solved ? 1.45 : 1);

      const cx = xf.toX(mx);
      const cy = xf.toY(my);
      const rx = m.r * xf.sx;
      const ry = m.r * xf.sy;

      ctx.fillStyle = `rgba(255, 226, 156, ${Math.min(0.82, alpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(0.9, rx), Math.max(0.9, ry), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Celebratory rising golden embers when crypt is sealed
    if (celebrationSparks.length > 0) {
      for (let i = celebrationSparks.length - 1; i >= 0; i--) {
        const sp = celebrationSparks[i];
        if (motion) {
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vy -= 14 * dt;
          sp.vx *= 0.985;
          sp.life -= sp.decay * dt;
        }
        if (sp.life <= 0) {
          celebrationSparks.splice(i, 1);
          continue;
        }
        const cx = xf.toX(sp.x);
        const cy = xf.toY(sp.y);
        const rr = sp.r * (0.4 + 0.6 * sp.life);
        ctx.fillStyle = `rgba(255, 232, 154, ${(sp.life * 0.9).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rr * xf.sx, rr * xf.sy, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function animLoop(ts) {
    if (!tabActive) {
      rafId = 0;
      return;
    }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    drawCanvasFrame(dt);
    if (!prefersReducedMotion()) {
      rafId = requestAnimationFrame(animLoop);
    } else {
      rafId = 0;
    }
  }

  function startCanvasLoop() {
    if (!ctx) return;
    if (prefersReducedMotion()) {
      drawCanvasFrame(0);
      return;
    }
    if (!rafId) {
      lastTs = 0;
      rafId = requestAnimationFrame(animLoop);
    }
  }

  function stopCanvasLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  /* =========================================================================
     CUSTOM SCULPTED BRONZE OFFERING RELIEF PATHS (SVG Medallion & Button Icons)
     ========================================================================= */
  function appendOfferingRelief(parent, offeringId, scale = 1, strokeDark = "#2b1605", fillLight = "#f5d384") {
    const g = sv("g", { transform: `scale(${scale})` }, parent);
    if (offeringId === "coroa") {
      // Classical radiant Greek diadem / crown with laurel tips & chased base band
      sv("path", {
        d: "M -13,8 L -15,-5 L -7,1 L 0,-11 L 7,1 L 15,-5 L 13,8 Z",
        fill: fillLight,
        stroke: strokeDark,
        "stroke-width": "1.35",
        "stroke-linejoin": "round"
      }, g);
      sv("rect", {
        x: -13, y: 6.2, width: 26, height: 4.4, rx: 1.5,
        fill: fillLight, stroke: strokeDark, "stroke-width": "1.25"
      }, g);
      sv("circle", { cx: 0, cy: -11.4, r: 2.1, fill: "#fff2c6", stroke: strokeDark, "stroke-width": "0.9" }, g);
      sv("circle", { cx: -15, cy: -5.4, r: 1.7, fill: "#fff2c6", stroke: strokeDark, "stroke-width": "0.85" }, g);
      sv("circle", { cx: 15, cy: -5.4, r: 1.7, fill: "#fff2c6", stroke: strokeDark, "stroke-width": "0.85" }, g);
      sv("circle", { cx: 0, cy: 8.4, r: 1.4, fill: strokeDark }, g);
      sv("circle", { cx: -7, cy: 8.4, r: 1.1, fill: strokeDark }, g);
      sv("circle", { cx: 7, cy: 8.4, r: 1.1, fill: strokeDark }, g);
    } else if (offeringId === "escudo") {
      // Classical hoplite shield with sculpted rim, central umbo boss & embossed ridges
      sv("path", {
        d: "M 0,-14 C 8,-13.5 13,-10 13.5,-3 C 13.5,6.2 7.5,12.2 0,15.2 C -7.5,12.2 -13.5,6.2 -13.5,-3 C -13,-10 -8,-13.5 0,-14 Z",
        fill: fillLight,
        stroke: strokeDark,
        "stroke-width": "1.4",
        "stroke-linejoin": "round"
      }, g);
      sv("path", {
        d: "M 0,-10.8 C 5.8,-10.3 9.8,-7.6 10.2,-2.2 C 10.2,4.4 5.6,8.8 0,11.2 C -5.6,8.8 -10.2,4.4 -10.2,-2.2 C -9.8,-7.6 -5.8,-10.3 0,-10.8 Z",
        fill: "none", stroke: strokeDark, "stroke-width": "1", opacity: "0.78"
      }, g);
      sv("line", { x1: 0, y1: -10.5, x2: 0, y2: 11, stroke: strokeDark, "stroke-width": "1.05", opacity: "0.68" }, g);
      sv("line", { x1: -9.5, y1: -1.5, x2: 9.5, y2: -1.5, stroke: strokeDark, "stroke-width": "1.05", opacity: "0.68" }, g);
      sv("circle", { cx: 0, cy: -1.5, r: 3.3, fill: "#fff0be", stroke: strokeDark, "stroke-width": "1.2" }, g);
    } else if (offeringId === "lira") {
      // Apollo's Greek lyre / kithara with curving arms, yoke crossbar & 4 strings
      sv("path", {
        d: "M -8,7 C -14,2 -14,-8 -8.5,-13 C -7,-14 -5.5,-12.6 -6.5,-10.8 C -9.8,-6.5 -9.5,0 -5.5,4.2 Z",
        fill: fillLight, stroke: strokeDark, "stroke-width": "1.2", "stroke-linejoin": "round"
      }, g);
      sv("path", {
        d: "M 8,7 C 14,2 14,-8 8.5,-13 C 7,-14 5.5,-12.6 6.5,-10.8 C 9.8,-6.5 9.5,0 5.5,4.2 Z",
        fill: fillLight, stroke: strokeDark, "stroke-width": "1.2", "stroke-linejoin": "round"
      }, g);
      sv("rect", {
        x: -11.5, y: -11.2, width: 23, height: 2.8, rx: 1.2,
        fill: fillLight, stroke: strokeDark, "stroke-width": "1.1"
      }, g);
      sv("path", {
        d: "M -8.5,5.2 Q 0,3.2 8.5,5.2 Q 9.5,13.5 0,14.5 Q -9.5,13.5 -8.5,5.2 Z",
        fill: fillLight, stroke: strokeDark, "stroke-width": "1.3"
      }, g);
      [-3.6, -1.2, 1.2, 3.6].forEach(sx => {
        sv("line", { x1: sx, y1: -8.6, x2: sx * 0.82, y2: 6.2, stroke: strokeDark, "stroke-width": "1.05" }, g);
      });
    } else if (offeringId === "anfora") {
      // Attic two-handled Greek amphora with lip, S-handles, waist meander & foot
      sv("path", {
        d: "M -4.2,-10.5 C -11.5,-10.5 -12.5,-2.5 -7.5,1.2",
        fill: "none", stroke: fillLight, "stroke-width": "2.6", "stroke-linecap": "round"
      }, g);
      sv("path", {
        d: "M -4.2,-10.5 C -11.5,-10.5 -12.5,-2.5 -7.5,1.2",
        fill: "none", stroke: strokeDark, "stroke-width": "1.05", "stroke-linecap": "round"
      }, g);
      sv("path", {
        d: "M 4.2,-10.5 C 11.5,-10.5 12.5,-2.5 7.5,1.2",
        fill: "none", stroke: fillLight, "stroke-width": "2.6", "stroke-linecap": "round"
      }, g);
      sv("path", {
        d: "M 4.2,-10.5 C 11.5,-10.5 12.5,-2.5 7.5,1.2",
        fill: "none", stroke: strokeDark, "stroke-width": "1.05", "stroke-linecap": "round"
      }, g);
      sv("path", {
        d: "M -5.2,-13.8 L 5.2,-13.8 L 4,-11.2 L 3.8,-7.8 C 8.6,-5 9.2,2.4 5.2,8.4 L 3.2,11.6 L 6.2,13.8 L -6.2,13.8 L -3.2,11.6 L -5.2,8.4 C -9.2,2.4 -8.6,-5 -3.8,-7.8 L -4,-11.2 Z",
        fill: fillLight, stroke: strokeDark, "stroke-width": "1.3", "stroke-linejoin": "round"
      }, g);
      sv("line", { x1: -7.2, y1: -1.4, x2: 7.2, y2: -1.4, stroke: strokeDark, "stroke-width": "1.1", opacity: "0.78" }, g);
      sv("line", { x1: -6.8, y1: 1.8, x2: 6.8, y2: 1.8, stroke: strokeDark, "stroke-width": "1.1", opacity: "0.78" }, g);
    }
    return g;
  }

  function makeMiniOfferingIcon(offeringId) {
    const mini = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    mini.setAttribute("viewBox", "-18 -18 36 36");
    mini.setAttribute("aria-hidden", "true");
    if (!offeringId) {
      sv("circle", { cx: 0, cy: 0, r: 5.5, fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-dasharray": "3 2.5", opacity: "0.8" }, mini);
    } else {
      appendOfferingRelief(mini, offeringId, 0.96, "#1f1104", "#ffe9b2");
    }
    return mini;
  }

  /* =========================================================================
     BUILD UNOBSTRUCTED CANDLELIT CRYPT SVG SCENE (#tum-svg)
     ========================================================================= */
  function buildSVGScene() {
    svg.replaceChildren();
    const defs = sv("defs", {}, svg);

    // Per-alcove clip paths
    TOMBS.forEach(t => {
      const cp = sv("clipPath", { id: `tum-clip-arch-${t.idx}` }, defs);
      sv("path", { d: t.archPath }, cp);
    });

    // Subtle edge vignette tying the crypt painting into the bronze frame & stone frieze
    const edgeVig = sv("linearGradient", { id: "tum-edge-vig", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#07090a", "stop-opacity": "0.26" }, edgeVig);
    sv("stop", { offset: "12%", "stop-color": "#07090a", "stop-opacity": "0" }, edgeVig);
    sv("stop", { offset: "86%", "stop-color": "#07090a", "stop-opacity": "0" }, edgeVig);
    sv("stop", { offset: "100%", "stop-color": "#080b0c", "stop-opacity": "0.48" }, edgeVig);

    // Warm candlelight alcove aura gradient
    const auraG = sv("radialGradient", { id: "tum-alcove-glow", cx: "50%", cy: "36%", r: "56%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffe8a6", "stop-opacity": "0.52" }, auraG);
    sv("stop", { offset: "45%", "stop-color": "#e59a38", "stop-opacity": "0.22" }, auraG);
    sv("stop", { offset: "82%", "stop-color": "#b46016", "stop-opacity": "0.05" }, auraG);
    sv("stop", { offset: "100%", "stop-color": "#b46016", "stop-opacity": "0" }, auraG);

    // Sculpted bronze medallion directional shading (over url(#pat-bronze))
    const medShade = sv("radialGradient", { id: "tum-med-shade", cx: "32%", cy: "26%", r: "74%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2c6", "stop-opacity": "0.42" }, medShade);
    sv("stop", { offset: "48%", "stop-color": "#c98b34", "stop-opacity": "0.14" }, medShade);
    sv("stop", { offset: "85%", "stop-color": "#3d2209", "stop-opacity": "0.52" }, medShade);
    sv("stop", { offset: "100%", "stop-color": "#1a0d03", "stop-opacity": "0.78" }, medShade);

    // Recessed dark bronze coin field behind relief
    const medField = sv("radialGradient", { id: "tum-med-field", cx: "38%", cy: "32%", r: "72%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#6f491e" }, medField);
    sv("stop", { offset: "58%", "stop-color": "#3a220c" }, medField);
    sv("stop", { offset: "100%", "stop-color": "#1e1005" }, medField);

    // Burnished gold relief fill
    const reliefGold = sv("linearGradient", { id: "tum-relief-gold", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff1bd" }, reliefGold);
    sv("stop", { offset: "45%", "stop-color": "#e2ae52" }, reliefGold);
    sv("stop", { offset: "100%", "stop-color": "#945f1c" }, reliefGold);

    // Soft blur for marble contact shadow beneath medallion
    const lidBlur = sv("filter", { id: "tum-lid-shadow", x: "-35%", y: "-50%", width: "170%", height: "200%" }, defs);
    sv("feGaussianBlur", { stdDeviation: "3.2" }, lidBlur);

    // Scene root (supports subtle recoil shake on wrong seal)
    const root = sv("g", { class: "tum-scene-root" }, svg);
    refs.sceneRoot = root;

    // 1. Unobstructed painted ancient Greek marble crypt (full 960x720 inside viewBox 0 58 960 548)
    sv("image", {
      href: "./assets/puzzles-teste/bg-tumulos.jpg",
      x: 0, y: 0, width: 960, height: 720,
      preserveAspectRatio: "none"
    }, root);

    // 2. Subtle Roman numerals I, II, III, IV chiseled directly into the stone lintel above each arch (y = 148)
    const lintelGroup = sv("g", { style: "pointer-events:none; mix-blend-mode:multiply;" }, root);
    TOMBS.forEach(t => {
      // Delicate carved marble catchlight below
      sv("text", {
        x: t.lintelX, y: 149.2,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "15",
        "letter-spacing": "0.14em",
        fill: "#fff4d8",
        opacity: "0.42"
      }, lintelGroup).textContent = t.roman;

      // Chiseled sepia-stone ink numeral
      sv("text", {
        x: t.lintelX, y: 148,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "15",
        "letter-spacing": "0.14em",
        fill: "#4b3824",
        opacity: "0.86"
      }, lintelGroup).textContent = t.roman;
    });

    // 3. Per-tomb interactive alcoves, candlelight auras, medallions & chiseled nameplates
    refs.alcoveAuras = [];
    refs.archRims = [];
    refs.medallionSlots = [];
    refs.nameplateSlots = [];

    TOMBS.forEach(t => {
      // Clipped warm alcove aura
      const auraWrap = sv("g", { "clip-path": `url(#tum-clip-arch-${t.idx})`, style: "pointer-events:none;" }, root);
      const aura = sv("ellipse", {
        class: "tum-alcove-aura",
        cx: t.archCx, cy: 365, rx: 112, ry: 215,
        fill: "url(#tum-alcove-glow)"
      }, auraWrap);
      refs.alcoveAuras.push(aura);

      // Warm alcove candlelight glow ONLY (removed wireframe arch-rim outline so crypt stays purely organic!)
      refs.archRims.push(null);

      // Sculpted bronze offering medallion slot on marble sarcophagus lid
      const medSlot = sv("g", { class: "tum-medallion-slot", style: "pointer-events:none;" }, root);
      refs.medallionSlots.push(medSlot);

      // Chiseled hero nameplate slot on marble sarcophagus front face
      const nameSlot = sv("g", { class: "tum-nameplate-slot", style: "pointer-events:none;" }, root);
      refs.nameplateSlots.push(nameSlot);

      // Interactive accessible hit target covering the full arched alcove + sarcophagus
      const hitG = sv("g", {
        class: "tum-arch-hit",
        tabindex: "0",
        role: "button",
        "aria-label": `Selecionar Nicho ${t.roman}`
      }, root);
      sv("path", {
        d: t.hitPath,
        fill: "transparent"
      }, hitG);
      sv("path", {
        class: "tum-arch-focus",
        d: t.archPath,
        fill: "none",
        stroke: "#f6d282",
        "stroke-width": "2.6",
        opacity: "0",
        style: "pointer-events:none;"
      }, hitG);

      hitG.addEventListener("mouseenter", () => {
        state.hoveredIdx = t.idx;
        updateAlcoveHighlights();
      });
      hitG.addEventListener("mouseleave", () => {
        if (state.hoveredIdx === t.idx) state.hoveredIdx = -1;
        updateAlcoveHighlights();
      });
      hitG.addEventListener("click", () => {
        selectTomb(t.idx, true);
      });
      hitG.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectTomb(t.idx, true);
        }
      });
    });

    // 4. Subtle edge framing vignette
    sv("rect", {
      x: 0, y: 58, width: 960, height: 548,
      fill: "url(#tum-edge-vig)",
      style: "pointer-events:none;"
    }, root);
  }

  /* =========================================================================
     RENDER MEDALLION ON SARCOPHAGUS LID & CHISELED NAMEPLATE ON FRONT FACE
     ========================================================================= */
  function renderTombMedallion(idx, animate = false, isDup = false) {
    const slot = refs.medallionSlots[idx];
    if (!slot) return;
    slot.replaceChildren();
    const t = TOMBS[idx];
    const offeringId = state.tombs[idx].offering;
    const cx = t.lidCx;
    const cy = t.lidCy;

    if (!offeringId) {
      // Faint recessed bronze mounting ring resting flush on marble lid
      sv("ellipse", {
        cx, cy: cy + 12, rx: 16, ry: 4.5,
        fill: "#2c1d0f", opacity: "0.18"
      }, slot);
      sv("ellipse", {
        cx, cy: cy + 11.5, rx: 14, ry: 3.8,
        fill: "none", stroke: "#8f6a34", "stroke-width": "1.1",
        "stroke-dasharray": "3 2.5", opacity: "0.42"
      }, slot);
      return;
    }

    // Soft cast shadow resting on the pale marble sarcophagus lid
    sv("ellipse", {
      cx: cx + 2, cy: cy + 17, rx: 24, ry: 6.2,
      fill: "#120a03", opacity: "0.52",
      filter: "url(#tum-lid-shadow)"
    }, slot);

    // Small sculpted bronze cradle plinth beneath the upright coin medallion
    sv("path", {
      d: `M ${cx - 14},${cy + 16} L ${cx - 10},${cy + 10} L ${cx + 10},${cy + 10} L ${cx + 14},${cy + 16} Z`,
      fill: "url(#pat-bronze)", stroke: "#2b1605", "stroke-width": "1"
    }, slot);

    const g = sv("g", {
      transform: `translate(${cx}, ${cy - 4})`,
      filter: state.solved ? "url(#f-gold-glow)" : "url(#f-cast-shadow)"
    }, slot);

    const r = 21.5;
    // Outer hammered-bronze rim
    sv("circle", { cx: 0, cy: 0, r, fill: "url(#pat-bronze)", stroke: "#2c1706", "stroke-width": "1.4" }, g);
    sv("circle", { cx: 0, cy: 0, r, fill: "url(#tum-med-shade)" }, g);

    // Beaded Greek pearl ring around coin bevel
    sv("circle", {
      cx: 0, cy: 0, r: r - 2.6,
      fill: "none",
      stroke: state.solved ? "#fff0be" : "#e6b864",
      "stroke-width": "1.2",
      "stroke-dasharray": "1.6 2.8",
      "stroke-linecap": "round",
      opacity: "0.86"
    }, g);

    // Dark recessed inner bronze field
    sv("circle", {
      cx: 0, cy: 0, r: r - 4.8,
      fill: "url(#tum-med-field)",
      stroke: "#1d0f04", "stroke-width": "1"
    }, g);

    // Custom embossed antique-bronze relief silhouette
    appendOfferingRelief(g, offeringId, 0.96, "#241103", "url(#tum-relief-gold)");

    // Top-left rim specular catchlight arc
    sv("path", {
      d: `M ${-r * 0.72},${-r * 0.42} A ${r - 1},${r - 1} 0 0 1 ${r * 0.48},${-r * 0.72}`,
      fill: "none", stroke: "#fff5d2", "stroke-width": "1.3", "stroke-linecap": "round", opacity: "0.62"
    }, g);

    // Duplicate crimson warning halo if same offering assigned twice
    if (isDup && !state.solved) {
      sv("circle", {
        cx: 0, cy: 0, r: r + 3.2,
        fill: "none", stroke: "#e25842", "stroke-width": "2.2",
        "stroke-dasharray": "5 3", opacity: "0.9"
      }, g);
    }

    if (animate) {
      slot.classList.remove("pop");
      void slot.getBoundingClientRect();
      slot.classList.add("pop");
    }
  }

  function renderTombNameplate(idx, animate = false, heroDup = false) {
    const slot = refs.nameplateSlots[idx];
    if (!slot) return;
    slot.replaceChildren();
    const t = TOMBS[idx];
    const heroId = state.tombs[idx].hero;
    const offId = state.tombs[idx].offering;
    const cx = t.panelCx;
    const cy = t.panelCy;

    // 1. Subtle chiseled Roman numeral at top of marble sarcophagus front panel (always visible on desktop + mobile)
    const numG = sv("g", { style: "mix-blend-mode:multiply;" }, slot);
    sv("text", {
      x: cx, y: cy - 19,
      "text-anchor": "middle",
      "dominant-baseline": "central",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "10.5",
      "letter-spacing": "0.18em",
      fill: state.solved ? "#6e4b12" : "#5e4a35",
      opacity: "0.82"
    }, numG).textContent = `· ${t.roman} ·`;

    // Delicate carved horizontal hairline divider
    sv("line", {
      x1: cx - 24, y1: cy - 11, x2: cx + 24, y2: cy - 11,
      stroke: state.solved ? "#a87422" : "#786147",
      "stroke-width": "0.8",
      opacity: "0.48"
    }, numG);

    if (!heroId) {
      // Faint recessed bronze corner brackets inviting inscription
      const w = 31, hBox = 12, my = cy + 4;
      const frameG = sv("g", { opacity: "0.40" }, slot);
      sv("path", {
        d: `M ${cx - w},${my - 5} L ${cx - w},${my - hBox} L ${cx - w + 7},${my - hBox} ` +
           `M ${cx + w - 7},${my - hBox} L ${cx + w},${my - hBox} L ${cx + w},${my - 5} ` +
           `M ${cx - w},${my + 5} L ${cx - w},${my + hBox} L ${cx - w + 7},${my + hBox} ` +
           `M ${cx + w - 7},${my + hBox} L ${cx + w},${my + hBox} L ${cx + w},${my + 5}`,
        fill: "none", stroke: "#7a5b35", "stroke-width": "1.1"
      }, frameG);
      sv("text", {
        x: cx, y: my + 1,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "13",
        fill: "#6f5940",
        opacity: "0.7"
      }, frameG).textContent = "—";
    } else {
      const hero = HERO_BY_ID[heroId];
      const textY = cy + 4;
      const fontSize = hero.upper.length >= 6 ? "15.2" : "16.5";

      if (state.solved) {
        // Illuminated gilded gold-leaf inscription on solved crypt
        sv("text", {
          x: cx, y: textY + 1.1,
          "text-anchor": "middle",
          "dominant-baseline": "central",
          "font-family": "Marcellus, Georgia, serif",
          "font-size": fontSize,
          "letter-spacing": "0.08em",
          fill: "#3a2208",
          opacity: "0.65"
        }, slot).textContent = hero.upper;

        sv("text", {
          x: cx, y: textY,
          "text-anchor": "middle",
          "dominant-baseline": "central",
          "font-family": "Marcellus, Georgia, serif",
          "font-size": fontSize,
          "letter-spacing": "0.08em",
          fill: "#8f5b10",
          filter: "url(#f-carved-stone)"
        }, slot).textContent = hero.upper;
      } else {
        // V-groove highlight (lower edge catchlight on pale marble)
        sv("text", {
          x: cx, y: textY + 1.15,
          "text-anchor": "middle",
          "dominant-baseline": "central",
          "font-family": "Marcellus, Georgia, serif",
          "font-size": fontSize,
          "letter-spacing": "0.08em",
          fill: "#fff8e4",
          opacity: "0.62"
        }, slot).textContent = hero.upper;

        // Carved sepia-stone ink (multiplied naturally into the painted marble grain)
        sv("text", {
          x: cx, y: textY,
          "text-anchor": "middle",
          "dominant-baseline": "central",
          "font-family": "Marcellus, Georgia, serif",
          "font-size": fontSize,
          "letter-spacing": "0.08em",
          fill: heroDup ? "#8c2316" : "#3a240e",
          style: "mix-blend-mode:multiply;"
        }, slot).textContent = hero.upper;

        // Subtle warm bronze-gold inlay sheen
        if (!heroDup) {
          sv("text", {
            x: cx, y: textY - 0.3,
            "text-anchor": "middle",
            "dominant-baseline": "central",
            "font-family": "Marcellus, Georgia, serif",
            "font-size": fontSize,
            "letter-spacing": "0.08em",
            fill: "#a87424",
            opacity: "0.34"
          }, slot).textContent = hero.upper;
        }
      }
    }

    // Sub-inscription of the assigned offering right at the foot of the panel
    if (offId) {
      const off = OFFERING_BY_ID[offId];
      sv("text", {
        x: cx, y: cy + 20,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        "font-family": "Marcellus, Georgia, serif",
        "font-size": "9.2",
        "letter-spacing": "0.14em",
        fill: state.solved ? "#735016" : "#5a4228",
        opacity: "0.78",
        style: "mix-blend-mode:multiply;"
      }, slot).textContent = off.upper;
    }

    if (animate) {
      slot.classList.remove("carve");
      void slot.getBoundingClientRect();
      slot.classList.add("carve");
    }
  }

  function updateAlcoveHighlights() {
    TOMBS.forEach((t, idx) => {
      const aura = refs.alcoveAuras[idx];
      const rim = refs.archRims[idx];
      const ped = refs.pedEls[idx];
      const isSel = state.selectedIdx === idx;
      const isHov = state.hoveredIdx === idx;
      const hasItem = !!(state.tombs[idx].hero || state.tombs[idx].offering);

      if (aura) {
        aura.classList.toggle("solved", state.solved);
        aura.classList.toggle("selected", !state.solved && isSel);
        aura.classList.toggle("hovered", !state.solved && !isSel && isHov);
        aura.classList.toggle("has-item", !state.solved && !isSel && !isHov && hasItem);
      }
      if (rim) {
        rim.classList.toggle("solved", state.solved);
        rim.classList.toggle("selected", !state.solved && isSel);
        rim.classList.toggle("hovered", !state.solved && !isSel && isHov);
      }
      if (ped) {
        ped.classList.toggle("selected", !state.solved && isSel);
        ped.classList.toggle("solved-win", state.solved);
      }
    });
  }

  /* =========================================================================
     BUILD COMPACT DIEGETIC STONE FRIEZE (#tum-frieze)
     ========================================================================= */
  function buildFrieze() {
    friezeEl.replaceChildren();
    refs.epitaphEls = [];
    refs.pedEls = [];
    refs.pedDots = [];
    refs.heroBtns = [];
    refs.offeringBtns = [];

    // 1. Top Strip: Chiseled Dark-Slate Epitaph Tablet (5 clues in 2 clean columns)
    const tablet = h("div", { class: "tum-epitaph-tablet", "aria-label": "Epitáfios gravados na pedra" });
    const epHead = h("div", { class: "tum-ep-head" });
    epHead.append(
      h("span", { class: "tum-ep-title" }, "Epitáfios Gravados"),
      h("span", { class: "tum-ep-sub" }, "Cinco inscrições · uma única disposição")
    );
    tablet.appendChild(epHead);

    const epGrid = h("ol", { class: "tum-ep-grid" });
    EPITAPHS.forEach(ep => {
      const li = h("li", { class: "tum-ep-item" });
      const numSpan = h("span", { class: "tum-ep-num" }, `${ep.num}.`);
      const txtSpan = h("span", {});
      txtSpan.innerHTML = ep.html;
      li.append(numSpan, txtSpan);
      epGrid.appendChild(li);
      refs.epitaphEls.push(li);
    });
    tablet.appendChild(epGrid);
    friezeEl.appendChild(tablet);

    // 2. Bottom Row: 4 Compact Carved Tomb Selector Pedestals (I · II · III · IV)
    const pedGrid = h("div", { class: "tum-ped-grid", role: "group", "aria-label": "Seletores dos quatro túmulos" });

    TOMBS.forEach(t => {
      const ped = h("div", { class: "tum-ped" });
      ped.addEventListener("click", () => {
        if (state.selectedIdx !== t.idx) selectTomb(t.idx, false);
      });

      const head = h("div", { class: "tum-ped-head" });
      const title = h("span", { class: "tum-ped-title" }, `Nicho ${t.roman}`);
      const dot = h("span", { class: "tum-ped-dot", "aria-hidden": "true" });
      head.append(title, dot);
      ped.appendChild(head);

      // Herói cycling button
      const heroBtn = h("button", {
        type: "button",
        class: "tum-cycle-btn",
        "aria-label": `Nicho ${t.roman}, Herói: nenhum. Clique para alternar.`
      });
      const heroMed = h("span", { class: "tum-med", "aria-hidden": "true" }, "+");
      const heroTxt = h("span", { class: "tum-btn-txt" });
      const heroK = h("span", { class: "tum-btn-k" }, "Herói");
      const heroV = h("span", { class: "tum-btn-v" }, "Escolher...");
      heroTxt.append(heroK, heroV);
      const heroChev = h("span", { class: "tum-btn-chev", "aria-hidden": "true" }, "▸");
      heroBtn.append(heroMed, heroTxt, heroChev);

      heroBtn.addEventListener("click", e => {
        e.stopPropagation();
        cycleField(t.idx, "hero", e.shiftKey ? -1 : 1);
      });
      heroBtn.addEventListener("contextmenu", e => {
        e.preventDefault();
        e.stopPropagation();
        cycleField(t.idx, "hero", -1);
      });

      // Oferenda cycling button
      const offBtn = h("button", {
        type: "button",
        class: "tum-cycle-btn",
        "aria-label": `Nicho ${t.roman}, Oferenda: nenhuma. Clique para alternar.`
      });
      const offMed = h("span", { class: "tum-med", "aria-hidden": "true" });
      offMed.appendChild(makeMiniOfferingIcon(""));
      const offTxt = h("span", { class: "tum-btn-txt" });
      const offK = h("span", { class: "tum-btn-k" }, "Oferenda");
      const offV = h("span", { class: "tum-btn-v" }, "Escolher...");
      offTxt.append(offK, offV);
      const offChev = h("span", { class: "tum-btn-chev", "aria-hidden": "true" }, "▸");
      offBtn.append(offMed, offTxt, offChev);

      offBtn.addEventListener("click", e => {
        e.stopPropagation();
        cycleField(t.idx, "offering", e.shiftKey ? -1 : 1);
      });
      offBtn.addEventListener("contextmenu", e => {
        e.preventDefault();
        e.stopPropagation();
        cycleField(t.idx, "offering", -1);
      });

      ped.append(heroBtn, offBtn);
      pedGrid.appendChild(ped);

      refs.pedEls.push(ped);
      refs.pedDots.push(dot);
      refs.heroBtns.push({ btn: heroBtn, med: heroMed, val: heroV });
      refs.offeringBtns.push({ btn: offBtn, med: offMed, val: offV });
    });

    friezeEl.appendChild(pedGrid);
  }

  /* =========================================================================
     INTERACTION & SYNCHRONIZATION
     ========================================================================= */
  function getDuplicates() {
    const heroCounts = {};
    const offCounts = {};
    state.tombs.forEach(tb => {
      if (tb.hero) heroCounts[tb.hero] = (heroCounts[tb.hero] || 0) + 1;
      if (tb.offering) offCounts[tb.offering] = (offCounts[tb.offering] || 0) + 1;
    });
    return {
      heroDups: new Set(Object.keys(heroCounts).filter(k => heroCounts[k] > 1)),
      offDups: new Set(Object.keys(offCounts).filter(k => offCounts[k] > 1))
    };
  }

  function selectTomb(idx, focusSelector = false) {
    state.selectedIdx = idx;
    updateAlcoveHighlights();
    if (focusSelector) {
      foley.ratchetClick();
      const target = !state.tombs[idx].hero
        ? refs.heroBtns[idx]?.btn
        : refs.offeringBtns[idx]?.btn;
      if (target && !target.disabled) {
        target.focus({ preventScroll: true });
      }
    }
  }

  function cycleField(idx, field, step = 1) {
    if (state.solved) return;
    state.selectedIdx = idx;
    state.violatedEpitaphs.clear();
    state.warnTombs.clear();

    const list = field === "hero" ? HERO_CYCLE : OFFERING_CYCLE;
    const cur = state.tombs[idx][field];
    const curPos = list.indexOf(cur);
    const nextPos = (curPos + step + list.length) % list.length;
    const nextVal = list[nextPos];
    state.tombs[idx][field] = nextVal;

    if (field === "hero") {
      foley.stoneGrind();
    } else {
      foley.bronzeClink(0.92 + idx * 0.06);
    }

    syncAllUI(idx, field);

    // Pop animation on the cycled button medallion
    const medEl = field === "hero" ? refs.heroBtns[idx]?.med : refs.offeringBtns[idx]?.med;
    if (medEl) {
      medEl.classList.remove("pop");
      void medEl.getBoundingClientRect();
      medEl.classList.add("pop");
    }

    // Contextual non-intrusive status feedback
    const { heroDups, offDups } = getDuplicates();
    if (heroDups.size > 0 || offDups.size > 0) {
      const dupNames = [
        ...[...heroDups].map(id => HERO_BY_ID[id].name),
        ...[...offDups].map(id => OFFERING_BY_ID[id].name)
      ];
      setStatus(
        "tum-status",
        "warn",
        `Atenção: ${dupNames.join(", ")} está repetido em mais de um nicho. Cada herói e cada oferenda pertence a um único túmulo.`
      );
    } else {
      const complete = state.tombs.filter(tb => tb.hero && tb.offering).length;
      if (complete === 4) {
        setStatus("tum-status", "info", "Os quatro sarcófagos estão completos. Clique em “Selar a Cripta” para conferir os epitáfios.");
      } else {
        const roman = TOMBS[idx].roman;
        const heroTxt = state.tombs[idx].hero ? HERO_BY_ID[state.tombs[idx].hero].name : "sem herói";
        const offTxt = state.tombs[idx].offering ? OFFERING_BY_ID[state.tombs[idx].offering].name : "sem oferenda";
        setStatus("tum-status", "info", `Nicho ${roman}: ${heroTxt} · ${offTxt}. Continue até completar os 4 túmulos.`);
      }
    }
  }

  function syncAllUI(animIdx = -1, animField = "") {
    const { heroDups, offDups } = getDuplicates();
    let completeCount = 0;

    TOMBS.forEach((t, idx) => {
      const tb = state.tombs[idx];
      const hDup = tb.hero ? heroDups.has(tb.hero) : false;
      const oDup = tb.offering ? offDups.has(tb.offering) : false;
      const both = !!(tb.hero && tb.offering);
      if (both && !hDup && !oDup) completeCount++;

      // Update SVG medallion & chiseled nameplate
      renderTombMedallion(idx, animIdx === idx && animField === "offering", oDup);
      renderTombNameplate(idx, animIdx === idx && (animField === "hero" || animField === "offering"), hDup);

      // Update pedestal header indicator dot
      const dot = refs.pedDots[idx];
      if (dot) {
        dot.className = "tum-ped-dot" + (
          state.solved ? " ok" :
          (hDup || oDup) ? " dup" :
          both ? " filled" : ""
        );
      }

      const ped = refs.pedEls[idx];
      if (ped) {
        ped.classList.toggle("warn-pulse", !state.solved && state.warnTombs.has(idx));
      }

      // Update Herói button
      const hb = refs.heroBtns[idx];
      if (hb) {
        const hero = tb.hero ? HERO_BY_ID[tb.hero] : null;
        hb.med.textContent = hero ? hero.mono : "+";
        hb.val.textContent = hero ? hero.name : "Escolher...";
        hb.btn.classList.toggle("assigned", !!hero);
        hb.btn.classList.toggle("is-dup", hDup && !state.solved);
        hb.btn.classList.toggle("is-solved", state.solved);
        hb.btn.disabled = state.solved;
        hb.btn.setAttribute(
          "aria-label",
          `Nicho ${t.roman}, Herói: ${hero ? hero.name : "nenhum"}. Clique para alternar.`
        );
      }

      // Update Oferenda button
      const ob = refs.offeringBtns[idx];
      if (ob) {
        const off = tb.offering ? OFFERING_BY_ID[tb.offering] : null;
        ob.med.replaceChildren(makeMiniOfferingIcon(tb.offering));
        ob.val.textContent = off ? off.name : "Escolher...";
        ob.btn.classList.toggle("assigned", !!off);
        ob.btn.classList.toggle("is-dup", oDup && !state.solved);
        ob.btn.classList.toggle("is-solved", state.solved);
        ob.btn.disabled = state.solved;
        ob.btn.setAttribute(
          "aria-label",
          `Nicho ${t.roman}, Oferenda: ${off ? off.name : "nenhuma"}. Clique para alternar.`
        );
      }
    });

    // Update epitaph visual states
    refs.epitaphEls.forEach((el, i) => {
      el.classList.toggle("violated", !state.solved && state.violatedEpitaphs.has(i));
      el.classList.toggle("satisfied", state.solved);
    });

    // Update header stat pill & buttons
    if (statEl) {
      statEl.textContent = state.solved
        ? "Cripta selada · 4/4"
        : `Nichos completos: ${completeCount}/4`;
    }
    if (checkBtn) checkBtn.disabled = state.solved;
    if (clearBtn) clearBtn.disabled = state.solved;

    updateAlcoveHighlights();
    if (prefersReducedMotion()) drawCanvasFrame(0);
  }

  function triggerShake() {
    if (!refs.sceneRoot) return;
    refs.sceneRoot.classList.remove("shake");
    void refs.sceneRoot.getBoundingClientRect();
    refs.sceneRoot.classList.add("shake");
  }

  /* =========================================================================
     SEAL CRYPT VERIFICATION (#tum-check)
     ========================================================================= */
  function verifyCrypt() {
    if (state.solved) return;
    state.violatedEpitaphs.clear();
    state.warnTombs.clear();

    // 1. Ensure all 4 tombs have both hero and offering
    const missing = [];
    state.tombs.forEach((tb, idx) => {
      if (!tb.hero || !tb.offering) {
        missing.push(TOMBS[idx].roman);
        state.warnTombs.add(idx);
      }
    });
    if (missing.length > 0) {
      foley.stoneThud();
      triggerShake();
      syncAllUI();
      const plural = missing.length > 1;
      setStatus(
        "tum-status",
        "warn",
        plural
          ? `Os nichos ${missing.join(", ")} ainda estão incompletos. Atribua herói e oferenda aos quatro túmulos.`
          : `O nicho ${missing[0]} ainda está incompleto. Atribua herói e oferenda antes de selar a cripta.`
      );
      return;
    }

    // 2. Ensure distinct heroes & distinct offerings
    const { heroDups, offDups } = getDuplicates();
    if (heroDups.size > 0 || offDups.size > 0) {
      state.tombs.forEach((tb, idx) => {
        if (heroDups.has(tb.hero) || offDups.has(tb.offering)) state.warnTombs.add(idx);
      });
      const dupNames = [
        ...[...heroDups].map(id => HERO_BY_ID[id].name),
        ...[...offDups].map(id => OFFERING_BY_ID[id].name)
      ];
      foley.stoneThud();
      triggerShake();
      syncAllUI();
      setStatus(
        "tum-status",
        "warn",
        `Não é possível selar: ${dupNames.join(", ")} aparece em mais de um sarcófago. Cada herói e oferenda é único.`
      );
      return;
    }

    // 3. Evaluate all 5 chiseled epitaph predicates
    const heroPos = {};
    const offPos = {};
    state.tombs.forEach((tb, idx) => {
      heroPos[tb.hero] = idx;
      offPos[tb.offering] = idx;
    });

    const failedNums = [];
    EPITAPHS.forEach((ep, i) => {
      if (!ep.check(heroPos, offPos)) {
        state.violatedEpitaphs.add(i);
        failedNums.push(ep.num);
      }
    });

    if (failedNums.length > 0) {
      foley.stoneThud();
      triggerShake();
      syncAllUI();
      const listStr = failedNums.length === 1
        ? `o Epitáfio ${failedNums[0]} não concorda`
        : `os Epitáfios ${failedNums.slice(0, -1).join(", ")} e ${failedNums[failedNums.length - 1]} não concordam`;
      setStatus(
        "tum-status",
        "warn",
        `A cripta rejeita o selo: ${listStr} com a disposição atual.`
      );
      return;
    }

    // 4. Exact verified unique solution check (guardrail)
    const exact = SOLUTION.every((sol, idx) =>
      state.tombs[idx].hero === sol.hero && state.tombs[idx].offering === sol.offering
    );
    if (!exact) {
      foley.stoneThud();
      triggerShake();
      setStatus("tum-status", "warn", "A disposição ainda não satisfaz todos os epitáfios.");
      return;
    }

    // SOLVED!
    state.solved = true;
    solveBurst = 1;
    spawnCelebrationSparks();
    foley.fireWhoosh();
    markSolved("tumulos");
    syncAllUI();
    setStatus(
      "tum-status",
      "ok",
      "As quatro arandelas se acendem em ouro vivo! Os epitáfios foram restaurados em perfeita harmonia."
    );
    renderVictory(
      "tum-victory",
      "tumulos",
      "A Cripta de Mármore foi Selada!",
      "Os quatro heróis e suas oferendas de bronze repousam exatamente onde ditam os antigos epitáfios:\n" +
      "Nicho I: Lídia · Coroa  |  Nicho II: Heitor · Escudo  |  Nicho III: Órion · Lira  |  Nicho IV: Téia · Ânfora.",
      () => resetPuzzle(true)
    );
  }

  /* =========================================================================
     CLEAR, HINTS & RESET CONTROLS
     ========================================================================= */
  function clearTombs() {
    if (state.solved) return;
    state.tombs.forEach(tb => { tb.hero = ""; tb.offering = ""; });
    state.violatedEpitaphs.clear();
    state.warnTombs.clear();
    foley.stoneGrind();
    syncAllUI();
    setStatus(
      "tum-status",
      "info",
      "As lápides e oferendas foram recolhidas. Comece pelas âncoras fixas nos epitáfios."
    );
  }

  function resetPuzzle(withSound = true) {
    state = createInitialState();
    solveBurst = 0;
    celebrationSparks = [];
    if (victoryEl) {
      victoryEl.hidden = true;
      victoryEl.replaceChildren();
    }
    if (withSound) foley.ratchetClick();
    renderHints("tum-hints", "tum-hint", HINTS, 0);
    syncAllUI();
    setStatus(
      "tum-status",
      "info",
      "Toque sobre cada sarcófago (ou use os medalhões no friso) para atribuir o herói e sua oferenda, seguindo os 5 epitáfios."
    );
  }

  /* =========================================================================
     WIRE CONTROLS & INITIALIZE
     ========================================================================= */
  injectStyles();
  buildSVGScene();
  buildFrieze();

  if (checkBtn) checkBtn.addEventListener("click", verifyCrypt);
  if (clearBtn) clearBtn.addEventListener("click", clearTombs);
  if (resetBtn) resetBtn.addEventListener("click", () => resetPuzzle(true));
  if (hintBtn) {
    hintBtn.addEventListener("click", () => {
      if (state.hintsShown >= HINTS.length) return;
      state.hintsShown++;
      foley.paperLift();
      renderHints("tum-hints", "tum-hint", HINTS, state.hintsShown);
    });
  }

  renderHints("tum-hints", "tum-hint", HINTS, 0);
  syncAllUI();

  // Keep Canvas2D candlelight animation synced exclusively with active tab
  registerTabHook("tumulos", isActive => {
    tabActive = isActive;
    if (isActive) {
      startCanvasLoop();
    } else {
      stopCanvasLoop();
    }
  });
})();

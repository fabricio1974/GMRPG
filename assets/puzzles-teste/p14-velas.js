/* Puzzle XIV — As Velas do Oráculo
 * Museum-grade twilight Greek oracle sanctuary with dual-ended beeswax candles
 * on forged hammered-bronze cradles, a Sun-Ring Chronometer with a 7-minute
 * ruby target notch, real-time wax-shortening physics, and Canvas2D flickering
 * candlelight, dancing flames, embers, and smoke wisps.
 */
(() => {
  "use strict";

  const CORE = window.PUZZLE_CORE;
  if (!CORE) return;
  const { $, sv, h, foley, markSolved, setStatus, renderHints, renderVictory, registerTabHook } = CORE;

  const svg = $("vel-svg");
  const canvas = $("vel-canvas");
  const controlsBox = $("vel-controls");
  const ctx = canvas ? canvas.getContext("2d") : null;
  if (!svg || !controlsBox) return;

  const reducedMotionMQ = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = () => !!(reducedMotionMQ && reducedMotionMQ.matches);

  /* ==================== MATHEMATICAL INVARIANTS ==================== */
  // Vela I:  12 min single-ended (6 min double-ended)
  // Vela II:  8 min single-ended (4 min double-ended)
  // Target:  exact elapsedTime === 7 min via discrete candle-burnout events.
  // Unique winning strategy (up to L/R symmetry on Vela II):
  //   t = 0: Light BOTH ends of Vela I + ONE end of Vela II -> advance 6 min (Vela I burns out; Vela II has 2 min left).
  //   t = 6: Light SECOND end of Vela II -> advance 1 min (2 min wax at 2x rate = 1 min) -> t = 7 min VICTORY!
  const TARGET_MIN = 7;
  const DIAL_MAX_MIN = 12;
  const EPS = 1e-6;

  // Proportional candle geometry inside 960x540 viewBox (centered at x = 480)
  const CENTER_X = 480;
  const PX_PER_MIN = 34; // 12 min = 408px, 8 min = 272px

  const CANDLE_SPECS = [
    {
      id: 0,
      roman: "I",
      name: "Vela I",
      cap: 12,
      cy: 239,
      halfH: 17,
      cradleY: 258,
      baseLeftX: CENTER_X - (12 * PX_PER_MIN) / 2,  // 276
      baseRightX: CENTER_X + (12 * PX_PER_MIN) / 2, // 684
      stanchionLeftX: 288,
      stanchionRightX: 672,
      footY: 424
    },
    {
      id: 1,
      roman: "II",
      name: "Vela II",
      cap: 8,
      cy: 356,
      halfH: 17,
      cradleY: 375,
      baseLeftX: CENTER_X - (8 * PX_PER_MIN) / 2,   // 344
      baseRightX: CENTER_X + (8 * PX_PER_MIN) / 2,  // 616
      stanchionLeftX: 354,
      stanchionRightX: 606,
      footY: 440
    }
  ];

  // Chronometer geometry (upper center, safely inside desktop 948x430 slice window y=[52..488])
  const CLOCK_CX = 480;
  const CLOCK_CY = 109;
  const CLOCK_R = 47;

  const HINTS = [
    "Acender as duas pontas de uma vela dobra a taxa de queima: a Vela I (12 min) apaga em exatos 6 min e a Vela II (8 min) apaga em 4 min. Qual desses marcos deixa você a apenas 1 minuto do alvo?",
    "Se medir 6 minutos primeiro com a Vela I acesa nas duas pontas, faltará exatamente 1 minuto. Como obter um pedaço restante de 2 minutos na Vela II para depois fazê-lo queimar pela metade do tempo?",
    "No início (0 min), acenda as DUAS pontas da Vela I e UMA ponta da Vela II, depois avance até a Vela I apagar (6 min). Restarão exatos 2 min na Vela II: acenda imediatamente a outra ponta dela para que queime em dobro (1 min) e complete exatos 7 min!"
  ];

  /* ==================== PUZZLE & ANIMATION STATE ==================== */
  let candles = [];
  let elapsedTime = 0;
  let displayTime = 0;
  let stepCount = 0;
  let hintsShown = 0;
  let solvedNow = false;
  let failedState = null; // null | "over" | "short"
  let anim = null;
  // anim: { startTs, durMs, dt, startElapsed, startStates: [{leftPos, rightPos, litL, litR}] }

  // Canvas & atmospheric loop state
  let tabActive = false;
  let rafId = 0;
  let lastFrameTs = 0;
  let clockSec = 0;
  let solveBurst = 0; // 1 -> 0 decaying radiance on solve
  let embers = [];
  let smokeWisps = [];

  // Twinkling stars inside the left arched window (in SVG coords)
  const WINDOW_STARS = [
    { x: 68, y: 82, r: 1.4, phase: 0.2, speed: 1.9, cross: true },
    { x: 87, y: 98, r: 1.0, phase: 1.7, speed: 2.5, cross: false },
    { x: 64, y: 128, r: 1.1, phase: 3.1, speed: 1.6, cross: false },
    { x: 90, y: 146, r: 1.5, phase: 4.4, speed: 2.1, cross: true },
    { x: 74, y: 174, r: 0.9, phase: 0.9, speed: 2.8, cross: false },
    { x: 86, y: 206, r: 1.2, phase: 2.3, speed: 1.7, cross: false },
    { x: 66, y: 234, r: 1.0, phase: 5.1, speed: 2.4, cross: false },
    { x: 91, y: 268, r: 1.3, phase: 1.1, speed: 2.0, cross: true },
    { x: 73, y: 312, r: 0.9, phase: 3.8, speed: 2.3, cross: false }
  ];

  /* ==================== SVG & DOM HANDLES ==================== */
  let alcoveWarmGlow = null;
  let clockHandGroup = null;
  let clockProgressArc = null;
  let clockTimeLabel = null;
  let clockRubyGlow = null;
  let clockRubyGem = null;
  let clockWinRays = null;
  const candleEls = []; // per candle SVG sub-element references
  const ctrlEls = { candles: [], advanceBtn: null, advanceTitle: null, advanceSub: null };

  /* ==================== HELPERS ==================== */
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function cleanNum(v) {
    const r = Math.round(v * 1000) / 1000;
    return Math.abs(r - Math.round(r)) < 1e-4 ? Math.round(r) : r;
  }

  function fmtMin(v) {
    const c = cleanNum(v);
    if (Number.isInteger(c)) return String(c);
    return c.toFixed(1).replace(".", ",");
  }

  function candleRem(c) {
    return Math.max(0, c.rightPos - c.leftPos);
  }

  function candleRate(c) {
    if (c.burnedOut || candleRem(c) <= EPS) return 0;
    return (c.litL ? 1 : 0) + (c.litR ? 1 : 0);
  }

  function totalLitWicks() {
    let n = 0;
    for (const c of candles) {
      if (!c.burnedOut) {
        if (c.litL) n++;
        if (c.litR) n++;
      }
    }
    return n;
  }

  function nextBurnoutDt() {
    let best = Infinity;
    for (const c of candles) {
      const rem = candleRem(c);
      const rate = candleRate(c);
      if (rem > EPS && rate > 0) {
        const t = rem / rate;
        if (t < best) best = t;
      }
    }
    return Number.isFinite(best) ? best : 0;
  }

  function wickTipSvgCoords(idx, side) {
    const spec = CANDLE_SPECS[idx];
    const c = candles[idx];
    const wx = side === "L"
      ? spec.baseLeftX + c.leftPos * PX_PER_MIN - 15
      : spec.baseLeftX + c.rightPos * PX_PER_MIN + 15;
    const wy = spec.cy - 4;
    return { x: wx, y: wy };
  }

  function makeInitialCandles() {
    return CANDLE_SPECS.map(spec => ({
      id: spec.id,
      cap: spec.cap,
      leftPos: 0,
      rightPos: spec.cap,
      litL: false,
      litR: false,
      burnedOut: false,
      burnoutX: CENTER_X
    }));
  }

  /* ==================== SCOPED DIEGETIC CSS ==================== */
  function injectStyles() {
    if (document.getElementById("vel-artisan-style")) return;
    const style = document.createElement("style");
    style.id = "vel-artisan-style";
    style.textContent = `
      #view-velas .stage-wrap {
        background: #070b18;
      }
      #vel-svg .vel-wick-hit {
        cursor: pointer;
        outline: none;
      }
      #vel-svg .vel-wick-hit.disabled {
        cursor: default;
        pointer-events: none;
      }
      #vel-svg .vel-wick-ring {
        transition: opacity .22s ease, transform .22s ease;
        transform-box: fill-box;
        transform-origin: center;
      }
      #vel-svg .vel-wick-hit:hover .vel-wick-ring,
      #vel-svg .vel-wick-hit:focus-visible .vel-wick-ring {
        opacity: 1 !important;
        transform: scale(1.14);
      }
      #vel-svg .vel-wick-hit:focus-visible .vel-wick-focus {
        opacity: .9;
      }

      /* Diegetic hammered-bronze ritual control frieze */
      #vel-controls {
        padding: 9px 11px 10px;
      }
      .vel-frieze-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(225px, 1.04fr);
        gap: 9px;
        align-items: stretch;
      }
      .vel-card {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 6px;
        padding: 7px 9px 8px;
        border-radius: 4px;
        background:
          linear-gradient(180deg, rgba(44, 34, 22, 0.86), rgba(18, 16, 15, 0.95)),
          url("./assets/puzzles-teste/tex-bronze-patina.jpg") center/220px;
        background-blend-mode: multiply;
        border: 1px solid rgba(206, 154, 76, 0.44);
        box-shadow:
          inset 0 1px 0 rgba(255, 232, 184, 0.2),
          inset 0 -8px 14px rgba(0, 0, 0, 0.45),
          0 4px 10px rgba(0, 0, 0, 0.38);
      }
      .vel-card.burning {
        border-color: rgba(246, 174, 72, 0.82);
        box-shadow:
          inset 0 1px 0 rgba(255, 224, 156, 0.35),
          0 0 14px rgba(235, 134, 34, 0.22),
          0 4px 10px rgba(0, 0, 0, 0.42);
      }
      .vel-card.out {
        opacity: 0.68;
        border-color: rgba(126, 118, 106, 0.32);
      }
      .vel-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        border-bottom: 1px solid rgba(206, 154, 76, 0.22);
        padding-bottom: 4px;
      }
      .vel-card-title {
        font-family: Marcellus, Georgia, serif;
        font-size: 14px;
        color: #f4e2bc;
        letter-spacing: 0.03em;
        white-space: nowrap;
      }
      .vel-card-meta {
        font-size: 12px;
        font-weight: 700;
        color: #d6b67c;
        background: rgba(10, 12, 16, 0.68);
        border: 1px solid rgba(201, 141, 60, 0.32);
        border-radius: 3px;
        padding: 1px 6px;
        white-space: nowrap;
      }
      .vel-card.burning .vel-card-meta {
        color: #ffd685;
        border-color: rgba(246, 168, 62, 0.6);
      }
      .vel-card.out .vel-card-meta {
        color: #9e978b;
        border-color: rgba(130, 122, 112, 0.3);
      }
      .vel-wick-btns {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
      }
      .vel-wick-btn {
        min-height: 44px;
        padding: 5px 7px;
        border-radius: 4px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        font-family: Marcellus, Georgia, serif;
        font-size: 13px;
        line-height: 1.15;
        color: #efe2c6;
        background: linear-gradient(180deg, rgba(58, 42, 23, 0.92), rgba(28, 20, 12, 0.96));
        border: 1px solid rgba(214, 162, 82, 0.5);
        box-shadow: inset 0 1px 0 rgba(255, 232, 184, 0.22), 0 2px 6px rgba(0, 0, 0, 0.42);
      }
      .vel-wick-btn:hover:not(:disabled) {
        border-color: #f5cc7d;
        background: linear-gradient(180deg, rgba(84, 56, 26, 0.95), rgba(40, 26, 12, 0.98));
      }
      .vel-wick-btn .v-flame-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        flex: 0 0 auto;
        background: radial-gradient(circle at 35% 30%, #7d6d56, #32291e);
        border: 1px solid rgba(214, 168, 96, 0.55);
      }
      .vel-wick-btn.is-lit {
        opacity: 1 !important;
        cursor: default;
        color: #fff6df;
        border-color: #ffbe55;
        background:
          linear-gradient(180deg, rgba(164, 78, 22, 0.92), rgba(92, 36, 10, 0.96));
        box-shadow:
          inset 0 1px 0 rgba(255, 224, 152, 0.45),
          0 0 12px rgba(255, 136, 30, 0.34);
      }
      .vel-wick-btn.is-lit .v-flame-dot {
        background: radial-gradient(circle at 40% 35%, #fff8cf 0%, #ffb732 52%, #e04a0c 100%);
        border-color: #fff0b8;
        box-shadow: 0 0 8px rgba(255, 164, 38, 0.95);
      }
      .vel-advance-btn {
        min-height: 54px;
        width: 100%;
        height: 100%;
        padding: 8px 12px;
        border-radius: 4px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        text-align: center;
        background:
          linear-gradient(180deg, rgba(214, 154, 68, 0.94) 0%, rgba(142, 86, 24, 0.96) 58%, rgba(88, 50, 12, 0.99) 100%),
          url("./assets/puzzles-teste/tex-bronze-patina.jpg") center/200px;
        background-blend-mode: multiply;
        border: 1.5px solid #f4cc80;
        color: #fff6e0;
        text-shadow: 0 1px 3px rgba(24, 12, 2, 0.85);
        box-shadow:
          inset 0 1px 0 rgba(255, 240, 200, 0.52),
          0 4px 12px rgba(0, 0, 0, 0.5);
      }
      .vel-advance-btn:hover:not(:disabled) {
        border-color: #fff0c2;
        filter: brightness(1.09);
      }
      .vel-advance-btn.retry-mode {
        background:
          linear-gradient(180deg, rgba(186, 68, 46, 0.95) 0%, rgba(124, 34, 22, 0.97) 60%, rgba(76, 18, 12, 0.99) 100%),
          url("./assets/puzzles-teste/tex-bronze-patina.jpg") center/200px;
        border-color: #f4a48c;
      }
      .vel-advance-btn.solved-mode {
        background:
          linear-gradient(180deg, rgba(64, 134, 118, 0.92) 0%, rgba(32, 78, 68, 0.96) 100%);
        border-color: #9de2d1;
      }
      .vel-adv-title {
        font-family: Marcellus, Georgia, serif;
        font-size: 14.5px;
        letter-spacing: 0.03em;
        line-height: 1.18;
      }
      .vel-adv-sub {
        font-size: 12px;
        opacity: 0.88;
        font-family: "Alegreya Sans", sans-serif;
        line-height: 1.15;
      }

      @media (max-width: 760px) {
        #vel-controls {
          padding: 8px 8px 9px;
        }
        .vel-frieze-grid {
          grid-template-columns: 1fr;
          gap: 7px;
        }
        .vel-card {
          flex-direction: row;
          align-items: center;
          gap: 8px;
          padding: 5px 8px;
        }
        .vel-card-head {
          flex-direction: column;
          align-items: flex-start;
          border-bottom: none;
          padding-bottom: 0;
          gap: 2px;
          min-width: 82px;
        }
        .vel-card-title {
          font-size: 13px;
        }
        .vel-card-meta {
          font-size: 11px;
          padding: 0 5px;
        }
        .vel-wick-btns {
          flex: 1;
          gap: 6px;
        }
        .vel-wick-btn {
          min-height: 44px;
          font-size: 12.5px;
          padding: 4px 6px;
        }
        .vel-advance-btn {
          min-height: 48px;
          padding: 6px 10px;
        }
        .vel-adv-title {
          font-size: 14px;
        }
      }
      @media (max-width: 390px) {
        .vel-card-head {
          min-width: 72px;
        }
        .vel-wick-btn {
          font-size: 12px;
          padding: 4px 4px;
          gap: 4px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  /* ==================== SVG DEFS & TWILIGHT SANCTUARY ==================== */
  function buildDefs(defs) {
    // 1. Nocturnal starry twilight color-matrix filter for camara-balanca.jpg
    const twFilter = sv("filter", {
      id: "vel-twilight-matrix",
      x: "0%", y: "0%", width: "100%", height: "100%",
      "color-interpolation-filters": "sRGB"
    }, defs);
    sv("feColorMatrix", {
      type: "matrix",
      values:
        "0.22 0.06 0.04 0 -0.035 " +
        "0.08 0.24 0.10 0 -0.020 " +
        "0.12 0.19 0.46 0  0.030 " +
        "0    0    0    1  0"
    }, twFilter);

    // 2. Deep starry night sky gradient for left arched window
    const skyGrad = sv("linearGradient", { id: "vel-night-sky", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#050919" }, skyGrad);
    sv("stop", { offset: "48%", "stop-color": "#0f1c42" }, skyGrad);
    sv("stop", { offset: "86%", "stop-color": "#1c2d5c" }, skyGrad);
    sv("stop", { offset: "100%", "stop-color": "#263864" }, skyGrad);

    // 3. Arched window opening clipPath (matched to camara-balanca.jpg at y=-84, h=720)
    const winClip = sv("clipPath", { id: "vel-win-clip" }, defs);
    sv("path", {
      d: "M 59,384 L 59,106 C 63,56 76,46 86,52 C 95,58 98,86 98,128 L 96,374 Z"
    }, winClip);

    // 4. Cool moonlight beam through left window
    const moonBeam = sv("linearGradient", { id: "vel-moon-beam", x1: "0%", y1: "0%", x2: "100%", y2: "85%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#9ec2ff", "stop-opacity": "0.24" }, moonBeam);
    sv("stop", { offset: "55%", "stop-color": "#6f96e8", "stop-opacity": "0.08" }, moonBeam);
    sv("stop", { offset: "100%", "stop-color": "#4f74cc", "stop-opacity": "0" }, moonBeam);

    // 5. Sanctuary twilight vignette
    const vig = sv("radialGradient", { id: "vel-vignette", cx: "50%", cy: "50%", r: "68%" }, defs);
    sv("stop", { offset: "38%", "stop-color": "#060a18", "stop-opacity": "0" }, vig);
    sv("stop", { offset: "82%", "stop-color": "#060916", "stop-opacity": "0.38" }, vig);
    sv("stop", { offset: "100%", "stop-color": "#03050d", "stop-opacity": "0.74" }, vig);

    // 6. Warm candlelight wash on central stone alcove & altar
    const warmPool = sv("radialGradient", { id: "vel-warm-pool", cx: "50%", cy: "56%", r: "48%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffb954", "stop-opacity": "0.52" }, warmPool);
    sv("stop", { offset: "46%", "stop-color": "#d67222", "stop-opacity": "0.22" }, warmPool);
    sv("stop", { offset: "100%", "stop-color": "#5c2508", "stop-opacity": "0" }, warmPool);

    // 7. Authentic hand-dipped honey-ivory beeswax vertical shading (creamy organic wax, NOT smooth copper pipe!)
    const waxGrad = sv("linearGradient", { id: "vel-wax-cyl", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fffbeb" }, waxGrad);
    sv("stop", { offset: "18%", "stop-color": "#f9e8b8" }, waxGrad);
    sv("stop", { offset: "48%", "stop-color": "#e5be6e" }, waxGrad);
    sv("stop", { offset: "80%", "stop-color": "#bc8736" }, waxGrad);
    sv("stop", { offset: "100%", "stop-color": "#7b4e16" }, waxGrad);

    // 8. Beeswax melted-end subsurface translucency glow (left & right)
    const subL = sv("linearGradient", { id: "vel-subsurf-l", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2b2", "stop-opacity": "0.92" }, subL);
    sv("stop", { offset: "34%", "stop-color": "#ff9e2c", "stop-opacity": "0.55" }, subL);
    sv("stop", { offset: "100%", "stop-color": "#ff7812", "stop-opacity": "0" }, subL);

    const subR = sv("linearGradient", { id: "vel-subsurf-r", x1: "100%", y1: "0%", x2: "0%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2b2", "stop-opacity": "0.92" }, subR);
    sv("stop", { offset: "34%", "stop-color": "#ff9e2c", "stop-opacity": "0.55" }, subR);
    sv("stop", { offset: "100%", "stop-color": "#ff7812", "stop-opacity": "0" }, subR);

    // 9. Rich organic hand-dipped beeswax granular stipple texture filter
    const waxTex = sv("filter", { id: "vel-wax-grain", x: "-5%", y: "-5%", width: "110%", height: "110%" }, defs);
    sv("feTurbulence", { type: "fractalNoise", baseFrequency: "0.09 0.22", numOctaves: "3", seed: "14", result: "n" }, waxTex);
    sv("feColorMatrix", {
      in: "n", type: "matrix",
      values: "0 0 0 0 0.72  0 0 0 0 0.48  0 0 0 0 0.14  0 0 0 0.26 0",
      result: "tinted"
    }, waxTex);
    sv("feComposite", { in: "tinted", in2: "SourceGraphic", operator: "atop", result: "ov" }, waxTex);
    sv("feBlend", { in: "SourceGraphic", in2: "ov", mode: "multiply" }, waxTex);

    // 10. Bronze cradle metallic shading
    const brRail = sv("linearGradient", { id: "vel-bronze-rail", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#f4cb7c" }, brRail);
    sv("stop", { offset: "32%", "stop-color": "#b87c2f" }, brRail);
    sv("stop", { offset: "72%", "stop-color": "#6a4214" }, brRail);
    sv("stop", { offset: "100%", "stop-color": "#341e07" }, brRail);

    // 11. Chronometer dark dial face
    const dialBg = sv("radialGradient", { id: "vel-dial-face", cx: "45%", cy: "38%", r: "65%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#1e2e36" }, dialBg);
    sv("stop", { offset: "62%", "stop-color": "#101822" }, dialBg);
    sv("stop", { offset: "100%", "stop-color": "#070b12" }, dialBg);

    // 12. Faceted crimson-gold ruby cabochon at 7 min
    const rubyGrad = sv("radialGradient", { id: "vel-ruby-gem", cx: "35%", cy: "30%", r: "68%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#ffd2c2" }, rubyGrad);
    sv("stop", { offset: "28%", "stop-color": "#e83c28" }, rubyGrad);
    sv("stop", { offset: "72%", "stop-color": "#94140d" }, rubyGrad);
    sv("stop", { offset: "100%", "stop-color": "#450604" }, rubyGrad);

    // 13. Brass clock hand metallic gradient
    const handGrad = sv("linearGradient", { id: "vel-hand-grad", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    sv("stop", { offset: "0%", "stop-color": "#fff2c2" }, handGrad);
    sv("stop", { offset: "50%", "stop-color": "#e0a545" }, handGrad);
    sv("stop", { offset: "100%", "stop-color": "#8c5718" }, handGrad);

    // 14. Dynamic clipPaths for each candle's graduation notches (updated in sync with waxLeftX/waxRightX)
    CANDLE_SPECS.forEach(spec => {
      const cp = sv("clipPath", { id: `vel-wax-clip-${spec.id}` }, defs);
      sv("rect", {
        id: `vel-wax-clip-rect-${spec.id}`,
        x: spec.baseLeftX,
        y: spec.cy - spec.halfH - 2,
        width: spec.baseRightX - spec.baseLeftX,
        height: spec.halfH * 2 + 4,
        rx: 5
      }, cp);
    });
  }

  function buildBackdrop(root) {
    // Deep indigo sky base
    sv("rect", { x: 0, y: 0, width: 960, height: 540, fill: "#070b18" }, root);

    // Transformed camara-balanca.jpg -> nocturnal starry twilight oracle chamber
    sv("image", {
      href: "./assets/puzzles-teste/camara-balanca.jpg",
      x: 0,
      y: -84,
      width: 960,
      height: 720,
      preserveAspectRatio: "xMidYMid slice",
      filter: "url(#vel-twilight-matrix)"
    }, root);

    // Painted starry night sky inside the left arched window opening
    const winG = sv("g", { "clip-path": "url(#vel-win-clip)" }, root);
    sv("rect", { x: 54, y: 42, width: 52, height: 348, fill: "url(#vel-night-sky)" }, winG);

    // Slender silver-gold crescent moon in upper window arch
    const moonG = sv("g", { transform: "translate(77, 108) rotate(-18)" }, winG);
    sv("circle", { cx: 0, cy: 0, r: 10.5, fill: "#c6dbff", opacity: "0.14" }, moonG);
    sv("path", {
      d: "M 2,-7.5 A 7.5,7.5 0 1,0 2,7.5 A 5.6,5.6 0 1,1 2,-7.5 Z",
      fill: "#f2e8c8",
      opacity: "0.92"
    }, moonG);

    // Painted stars & subtle constellation threads
    sv("path", {
      d: "M 68,82 L 87,98 L 90,146 L 74,174 L 86,206",
      fill: "none",
      stroke: "#9ab8f5",
      "stroke-width": "0.55",
      opacity: "0.24",
      "stroke-dasharray": "2 2"
    }, winG);
    WINDOW_STARS.forEach(st => {
      sv("circle", { cx: st.x, cy: st.y, r: st.r, fill: "#f7f3df", opacity: "0.88" }, winG);
      if (st.cross) {
        sv("path", {
          d: `M ${st.x - 3.6},${st.y} L ${st.x + 3.6},${st.y} M ${st.x},${st.y - 3.6} L ${st.x},${st.y + 3.6}`,
          stroke: "#dce8ff",
          "stroke-width": "0.6",
          opacity: "0.65"
        }, winG);
      }
    });

    // Subtle twilight olive branch silhouettes crossing the lower window (harmonizing with photo)
    sv("path", {
      d: "M 58,342 Q 72,306 89,264 M 72,306 Q 66,282 78,256 M 78,288 Q 88,282 95,274 M 69,324 Q 82,318 92,308",
      fill: "none",
      stroke: "#0a1124",
      "stroke-width": "2.2",
      "stroke-linecap": "round",
      opacity: "0.72"
    }, winG);
    [[74, 294], [83, 278], [67, 276], [85, 312], [79, 256], [64, 316]].forEach(([lx, ly], i) => {
      sv("ellipse", {
        cx: lx, cy: ly, rx: 5.5, ry: 2.3,
        transform: `rotate(${i % 2 === 0 ? -36 : 24} ${lx} ${ly})`,
        fill: "#0d172e",
        opacity: "0.78"
      }, winG);
    });

    // Soft cool moonbeam spilling diagonally from the arched window
    sv("polygon", {
      points: "96,118 278,342 222,494 60,384",
      fill: "url(#vel-moon-beam)",
      style: "pointer-events:none"
    }, root);

    // Subtle engraved zodiac/oracle arch ring motif faintly chiseled on the alcove back wall
    const wallSigil = sv("g", { opacity: "0.22", style: "pointer-events:none" }, root);
    sv("circle", { cx: 480, cy: 256, r: 196, fill: "none", stroke: "#8aa5db", "stroke-width": "1", "stroke-dasharray": "4 7" }, wallSigil);
    sv("circle", { cx: 480, cy: 256, r: 162, fill: "none", stroke: "#c49d5a", "stroke-width": "0.8", opacity: "0.65" }, wallSigil);

    // Warm dynamic candlelight pool on the stone alcove & altar (opacity reacts to lit wicks)
    alcoveWarmGlow = sv("ellipse", {
      cx: 480,
      cy: 306,
      rx: 325,
      ry: 215,
      fill: "url(#vel-warm-pool)",
      opacity: "0.18",
      style: "mix-blend-mode:screen;transition:opacity .35s ease;pointer-events:none"
    }, root);

    // Dark twilight vignette framing the sanctuary
    sv("rect", {
      x: 0, y: 0, width: 960, height: 540,
      fill: "url(#vel-vignette)",
      style: "pointer-events:none"
    }, root);
  }

  /* ==================== RITUAL SUN-RING CHRONOMETER ==================== */
  function buildChronometer(root) {
    const g = sv("g", { id: "vel-chronometer", transform: `translate(${CLOCK_CX}, ${CLOCK_CY})` }, root);

    // Celebratory golden sunburst behind chronometer on victory
    clockWinRays = sv("g", { opacity: "0", style: "transition:opacity .55s ease;pointer-events:none" }, g);
    for (let i = 0; i < 16; i++) {
      const ang = (i * 22.5 * Math.PI) / 180;
      const x1 = Math.cos(ang) * 48;
      const y1 = Math.sin(ang) * 48;
      const x2 = Math.cos(ang) * (i % 2 === 0 ? 78 : 66);
      const y2 = Math.sin(ang) * (i % 2 === 0 ? 78 : 66);
      sv("line", {
        x1, y1, x2, y2,
        stroke: "#ffd97d",
        "stroke-width": i % 2 === 0 ? "2.4" : "1.2",
        "stroke-linecap": "round",
        opacity: i % 2 === 0 ? "0.78" : "0.45",
        filter: "url(#f-gold-glow)"
      }, clockWinRays);
    }

    // Cast-bronze mounting bracket & sun-crest ears
    sv("path", {
      d: "M -66,-6 L -48,-16 L -48,16 L -66,6 Z M 66,-6 L 48,-16 L 48,16 L 66,6 Z",
      fill: "url(#pat-bronze)",
      stroke: "#d8a452",
      "stroke-width": "1",
      filter: "url(#f-cast-shadow)"
    }, g);

    // Outer hammered-bronze bezel ring
    sv("circle", {
      cx: 0, cy: 0, r: CLOCK_R + 4,
      fill: "url(#pat-bronze)",
      stroke: "#f0c678",
      "stroke-width": "1.6",
      filter: "url(#f-bronze-bevel)"
    }, g);
    sv("circle", {
      cx: 0, cy: 0, r: CLOCK_R + 4,
      fill: "none",
      stroke: "#2d1a07",
      "stroke-width": "2.4",
      opacity: "0.55"
    }, g);

    // Inner recessed obsidian-verdigris dial face
    sv("circle", {
      cx: 0, cy: 0, r: CLOCK_R - 6,
      fill: "url(#vel-dial-face)",
      stroke: "#8f6224",
      "stroke-width": "1.4"
    }, g);
    sv("circle", {
      cx: 0, cy: 0, r: CLOCK_R - 11,
      fill: "none",
      stroke: "#c98d3c",
      "stroke-width": "0.7",
      opacity: "0.38"
    }, g);

    // Glowing elapsed-time golden progress arc (r = 35)
    clockProgressArc = sv("path", {
      d: "",
      fill: "none",
      stroke: "#f2b749",
      "stroke-width": "5",
      "stroke-linecap": "round",
      opacity: "0.86",
      filter: "url(#f-gold-glow)"
    }, g);

    // 12 minute graduation marks + numerals around dial
    for (let m = 0; m < DIAL_MAX_MIN; m++) {
      const deg = (m / DIAL_MAX_MIN) * 360 - 90;
      const rad = (deg * Math.PI) / 180;
      const isMajor = m % 3 === 0;
      const isTarget = m === TARGET_MIN;

      // Outer bronze bezel stud
      const studR = CLOCK_R - 1;
      sv("circle", {
        cx: Math.cos(rad) * studR,
        cy: Math.sin(rad) * studR,
        r: isTarget ? 2.4 : isMajor ? 1.9 : 1.15,
        fill: isTarget ? "#ff9270" : "#f4d38c",
        opacity: isTarget ? "1" : "0.75"
      }, g);

      // Dial tick mark
      const rIn = isTarget ? CLOCK_R - 18 : isMajor ? CLOCK_R - 15 : CLOCK_R - 12;
      const rOut = CLOCK_R - 7.5;
      sv("line", {
        x1: Math.cos(rad) * rIn,
        y1: Math.sin(rad) * rIn,
        x2: Math.cos(rad) * rOut,
        y2: Math.sin(rad) * rOut,
        stroke: isTarget ? "#ff7754" : isMajor ? "#f2cc7c" : "#9c8868",
        "stroke-width": isTarget ? "2.4" : isMajor ? "1.6" : "1"
      }, g);

      // Crisp numeral labels at 0, 3, 6, 7 (ruby target!), 9
      if (m === 0 || m === 3 || m === 6 || m === 9 || m === TARGET_MIN) {
        const lblR = isTarget ? CLOCK_R - 23.5 : CLOCK_R - 22.5;
        const txt = sv("text", {
          x: Math.cos(rad) * lblR,
          y: Math.sin(rad) * lblR + 3.5,
          "text-anchor": "middle",
          "font-family": "Marcellus, Georgia, serif",
          "font-size": isTarget ? "12.5" : "10",
          "font-weight": isTarget ? "700" : "400",
          fill: isTarget ? "#ffbd82" : "#dfd0b0"
        }, g);
        txt.textContent = String(m);
      }
    }

    // Target Ruby Cabochon Gem mounted directly at the 7-min notch (210 deg clockwise from top)
    const tRad = ((TARGET_MIN / DIAL_MAX_MIN) * 360 - 90) * (Math.PI / 180);
    const rx = Math.cos(tRad) * (CLOCK_R + 2);
    const ry = Math.sin(tRad) * (CLOCK_R + 2);
    clockRubyGlow = sv("circle", {
      cx: rx, cy: ry, r: 12,
      fill: "#ff4c2e",
      opacity: "0.32",
      filter: "url(#f-gold-glow)"
    }, g);
    // Gold bezel collar around ruby
    sv("circle", {
      cx: rx, cy: ry, r: 7.4,
      fill: "url(#pat-bronze)",
      stroke: "#ffe09a",
      "stroke-width": "1.2"
    }, g);
    clockRubyGem = sv("circle", {
      cx: rx, cy: ry, r: 5.2,
      fill: "url(#vel-ruby-gem)",
      stroke: "#ffcfba",
      "stroke-width": "0.7"
    }, g);
    // Tiny specular gleam on ruby
    sv("circle", { cx: rx - 1.6, cy: ry - 1.6, r: 1.4, fill: "#fff2eb", opacity: "0.85" }, g);

    // Enlarged "ALVO 7m" bronze side-ear tag pointing to the ruby notch (crisp on 375px mobile)
    const tagG = sv("g", { transform: "translate(-104, 26)" }, g);
    sv("rect", {
      x: -46, y: -13.5, width: 92, height: 27, rx: 4,
      fill: "rgba(18, 12, 10, 0.92)",
      stroke: "#e27552",
      "stroke-width": "1.4"
    }, tagG);
    sv("path", {
      d: "M 46,0 L 58,2",
      stroke: "#ef8e6c",
      "stroke-width": "1.5",
      "stroke-dasharray": "3 2"
    }, tagG);
    const tagTxt = sv("text", {
      x: 0, y: 5.5,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "14.5",
      "font-weight": "700",
      "letter-spacing": "0.05em",
      fill: "#ffd4c2"
    }, tagG);
    tagTxt.textContent = "ALVO 7m";

    // Sweeping sculpted brass clock-hand (rotates smoothly around 0,0)
    clockHandGroup = sv("g", { id: "vel-clock-hand", transform: "rotate(0)" }, g);
    // Subtle hand shadow
    sv("path", {
      d: "M -2.5,11 L -1.2,-31 L 0,-36 L 1.2,-31 L 2.5,11 Z",
      fill: "#000",
      opacity: "0.42",
      transform: "translate(1.5, 2)"
    }, clockHandGroup);
    // Tapered brass needle + crescent counterweight
    sv("path", {
      d: "M -2.4,10 L -1.3,-29 L 0,-36 L 1.3,-29 L 2.4,10 Z",
      fill: "url(#vel-hand-grad)",
      stroke: "#5c340b",
      "stroke-width": "0.6"
    }, clockHandGroup);
    sv("circle", { cx: 0, cy: 11, r: 3.2, fill: "#d89d42", stroke: "#5c340b", "stroke-width": "0.8" }, clockHandGroup);

    // Central brass pivot boss
    sv("circle", { cx: 0, cy: 0, r: 5.5, fill: "url(#pat-bronze)", stroke: "#fce0a2", "stroke-width": "1.1" }, g);
    sv("circle", { cx: 0, cy: 0, r: 2.1, fill: "#fff2c6" }, g);

    // Enlarged engraved bronze time readout cartouche right below the chronometer (crisp on 375px mobile)
    const plateG = sv("g", { transform: "translate(0, 62)" }, g);
    sv("rect", {
      x: -92, y: -14.5, width: 184, height: 29, rx: 4,
      fill: "rgba(12, 16, 22, 0.94)",
      stroke: "#d89c46",
      "stroke-width": "1.4",
      filter: "url(#f-cast-shadow)"
    }, plateG);
    sv("circle", { cx: -82, cy: 0, r: 2.1, fill: "#f2ca7c" }, plateG);
    sv("circle", { cx: 82, cy: 0, r: 2.1, fill: "#f2ca7c" }, plateG);
    clockTimeLabel = sv("text", {
      x: 0, y: 5.5,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "16",
      "font-weight": "700",
      "letter-spacing": "0.04em",
      fill: "#f9ebd0"
    }, plateG);
    clockTimeLabel.textContent = "TEMPO: 0 min";
  }

  /* ==================== FORGED BRONZE CRADLES & DOUBLE-ENDED CANDLES ==================== */
  function buildCandleRig(root, spec) {
    const idx = spec.id;
    const g = sv("g", { id: `vel-candle-rig-${idx}` }, root);

    // 1. Anchored shadows on the stone altar slab
    sv("ellipse", {
      cx: spec.stanchionLeftX, cy: spec.footY + 4, rx: 28, ry: 6,
      fill: "#04060d", opacity: "0.58"
    }, g);
    sv("ellipse", {
      cx: spec.stanchionRightX, cy: spec.footY + 4, rx: 28, ry: 6,
      fill: "#04060d", opacity: "0.58"
    }, g);

    // 2. Forged Hammered-Bronze Stanchions descending all the way down to the stone altar!
    const standG = sv("g", { filter: "url(#f-cast-shadow)" }, g);
    [spec.stanchionLeftX, spec.stanchionRightX].forEach((sx, sIdx) => {
      const dir = sIdx === 0 ? -1 : 1;
      // Fluted vertical bronze column leg
      sv("path", {
        d: `M ${sx - 6},${spec.cradleY + 4} L ${sx - 9},${spec.footY - 6} L ${sx + 9},${spec.footY - 6} L ${sx + 6},${spec.cradleY + 4} Z`,
        fill: "url(#pat-bronze)",
        stroke: "#d8a452",
        "stroke-width": "0.9"
      }, standG);
      // Center vertical highlight groove
      sv("line", {
        x1: sx - 1.5, y1: spec.cradleY + 8, x2: sx - 2.5, y2: spec.footY - 9,
        stroke: "#fae0a8", "stroke-width": "1", opacity: "0.42"
      }, standG);
      // Decorative scrolled volute bracket under cradle rail
      sv("path", {
        d: `M ${sx},${spec.cradleY + 12} Q ${sx + dir * 24},${spec.cradleY + 12} ${sx + dir * 22},${spec.cradleY + 26} Q ${sx + dir * 14},${spec.cradleY + 34} ${sx + dir * 7},${spec.cradleY + 26}`,
        fill: "none",
        stroke: "#c98d3c",
        "stroke-width": "3.2",
        "stroke-linecap": "round"
      }, standG);
      // Clawed/stepped bronze altar foot bolted onto limestone slab
      sv("path", {
        d: `M ${sx - 20},${spec.footY + 3} Q ${sx - 18},${spec.footY - 8} ${sx - 10},${spec.footY - 9} L ${sx + 10},${spec.footY - 9} Q ${sx + 18},${spec.footY - 8} ${sx + 20},${spec.footY + 3} Z`,
        fill: "url(#pat-bronze)",
        stroke: "#ecc071",
        "stroke-width": "1"
      }, standG);
    });

    // Horizontal bronze cradle trough rail + flared drip-catch pans at both ends
    const railLeft = spec.baseLeftX - 30;
    const railRight = spec.baseRightX + 30;
    const railW = railRight - railLeft;
    sv("rect", {
      x: railLeft,
      y: spec.cradleY,
      width: railW,
      height: 11,
      rx: 4,
      fill: "url(#vel-bronze-rail)",
      stroke: "#ecc071",
      "stroke-width": "1"
    }, standG);
    // Left & right sculpted bronze drip-catch bowls under the wick overhangs
    [railLeft + 4, railRight - 4].forEach((px, pIdx) => {
      const sign = pIdx === 0 ? -1 : 1;
      sv("path", {
        d: `M ${px - 14},${spec.cradleY + 1} Q ${px},${spec.cradleY + 14} ${px + 14},${spec.cradleY + 1} L ${px + sign * 8},${spec.cradleY - 4} L ${px - sign * 8},${spec.cradleY - 4} Z`,
        fill: "url(#pat-bronze)",
        stroke: "#e2b262",
        "stroke-width": "0.9"
      }, standG);
    });

    // Subtle engraved millimeter/minute bronze ruler scale along the rail top
    for (let m = 0; m <= spec.cap; m++) {
      const tx = spec.baseLeftX + m * PX_PER_MIN;
      sv("line", {
        x1: tx, y1: spec.cradleY + 1, x2: tx, y2: spec.cradleY + (m % 2 === 0 ? 6 : 4),
        stroke: "#fae0a4", "stroke-width": m % 2 === 0 ? "1.1" : "0.7", opacity: "0.52"
      }, standG);
    }

    // Small tasteful Roman numeral bronze clasp centered under rail (redundant long black text banner removed!)
    const claspG = sv("g", { transform: `translate(${CENTER_X}, ${spec.cradleY + 11})` }, standG);
    sv("circle", {
      cx: 0, cy: 0, r: 13,
      fill: "url(#pat-bronze)",
      stroke: "#ecc071",
      "stroke-width": "1.3"
    }, claspG);
    sv("circle", { cx: 0, cy: 0, r: 9.8, fill: "#181410", stroke: "#b88234", "stroke-width": "0.9" }, claspG);
    const plaqueText = sv("text", {
      x: 0, y: 4.5,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "13.5",
      "font-weight": "700",
      fill: "#f5e3be"
    }, claspG);
    plaqueText.textContent = spec.roman;

    // 3. Ghost melted-wax droplets trace along the bronze rail (revealed as wax burns away!)
    const traceRect = sv("rect", {
      x: spec.baseLeftX,
      y: spec.cradleY - 2,
      width: spec.baseRightX - spec.baseLeftX,
      height: 3.5,
      rx: 1.5,
      fill: "#d4983a",
      opacity: "0.22"
    }, g);

    // 4. Dynamic Sculpted Beeswax Candle Assembly
    const waxGroup = sv("g", { id: `vel-wax-group-${idx}` }, g);

    // Soft cast shadow of candle onto cradle rail
    const waxShadow = sv("rect", {
      x: spec.baseLeftX,
      y: spec.cy + spec.halfH - 3,
      width: spec.baseRightX - spec.baseLeftX,
      height: 6,
      rx: 3,
      fill: "#120902",
      opacity: "0.55"
    }, waxGroup);

    // Main translucent honey-amber beeswax cylinder
    const waxBody = sv("rect", {
      x: spec.baseLeftX,
      y: spec.cy - spec.halfH,
      width: spec.baseRightX - spec.baseLeftX,
      height: spec.halfH * 2,
      rx: 6,
      fill: "url(#vel-wax-cyl)",
      stroke: "#8d5518",
      "stroke-width": "1",
      filter: "url(#vel-wax-grain)"
    }, waxGroup);

    // Top specular wax highlight ridge
    const waxGloss = sv("rect", {
      x: spec.baseLeftX + 4,
      y: spec.cy - spec.halfH + 3,
      width: spec.baseRightX - spec.baseLeftX - 8,
      height: 4.5,
      rx: 2.2,
      fill: "#fff9e2",
      opacity: "0.42",
      style: "pointer-events:none"
    }, waxGroup);

    // Subsurface warm orange-gold glows inside melting left & right ends
    const subGlowL = sv("rect", {
      x: spec.baseLeftX,
      y: spec.cy - spec.halfH,
      width: 48,
      height: spec.halfH * 2,
      rx: 6,
      fill: "url(#vel-subsurf-l)",
      opacity: "0",
      style: "mix-blend-mode:screen;pointer-events:none;transition:opacity .25s ease"
    }, waxGroup);
    const subGlowR = sv("rect", {
      x: spec.baseRightX - 48,
      y: spec.cy - spec.halfH,
      width: 48,
      height: spec.halfH * 2,
      rx: 6,
      fill: "url(#vel-subsurf-r)",
      opacity: "0",
      style: "mix-blend-mode:screen;pointer-events:none;transition:opacity .25s ease"
    }, waxGroup);

    // Engraved minute graduation notches on the beeswax (clipped to live wax length!)
    const notchLayer = sv("g", {
      "clip-path": `url(#vel-wax-clip-${idx})`,
      style: "pointer-events:none"
    }, waxGroup);
    for (let m = 1; m < spec.cap; m++) {
      const nx = spec.baseLeftX + m * PX_PER_MIN;
      const major = m % 2 === 0;
      sv("line", {
        x1: nx, y1: spec.cy - spec.halfH + 1,
        x2: nx, y2: spec.cy - spec.halfH + (major ? 10 : 6),
        stroke: "#6a3a0e", "stroke-width": major ? "1.3" : "0.9", opacity: "0.52"
      }, notchLayer);
      sv("line", {
        x1: nx + 0.8, y1: spec.cy - spec.halfH + 1,
        x2: nx + 0.8, y2: spec.cy - spec.halfH + (major ? 10 : 6),
        stroke: "#fff2c6", "stroke-width": "0.7", opacity: "0.42"
      }, notchLayer);
      sv("line", {
        x1: nx, y1: spec.cy + spec.halfH - (major ? 9 : 5),
        x2: nx, y2: spec.cy + spec.halfH - 1,
        stroke: "#4c2606", "stroke-width": major ? "1.2" : "0.8", opacity: "0.48"
      }, notchLayer);
    }

    // Center live remaining-wax carved embossing on the candle body (bold & crisp even on 375px mobile)
    const waxCenterLbl = sv("text", {
      x: CENTER_X,
      y: spec.cy + 5.5,
      "text-anchor": "middle",
      "font-family": "Marcellus, Georgia, serif",
      "font-size": "16.5",
      "font-weight": "700",
      fill: "#3a1b04",
      opacity: "0.86",
      style: "pointer-events:none"
    }, waxGroup);
    waxCenterLbl.textContent = `${spec.cap} min`;

    // Sculpted organic hand-dipped wax end-caps + permanent honey-wax bead drips near both ends (intensify when lit!)
    const endCapL = sv("g", { style: "pointer-events:none" }, waxGroup);
    sv("ellipse", { cx: 0, cy: 0, rx: 5.5, ry: spec.halfH - 0.5, fill: "#e8c47a", stroke: "#8f591c", "stroke-width": "1" }, endCapL);
    sv("ellipse", { cx: -0.6, cy: 0, rx: 2.8, ry: spec.halfH - 5, fill: "#fff3cc", opacity: "0.82" }, endCapL);
    // Subtle hand-dipped organic wax collar tear visible even when unlit
    sv("path", {
      d: `M 6,${spec.halfH - 3} Q 3,${spec.halfH + 4} 6,${spec.halfH + 7} Q 10,${spec.halfH + 4} 11,${spec.halfH - 2} Z`,
      fill: "#f5dc9b", stroke: "#a87028", "stroke-width": "0.7", opacity: "0.85"
    }, endCapL);
    const dripL = sv("path", {
      d: `M 2,${spec.halfH - 4} Q -3,${spec.halfH + 6} 0,${spec.halfH + 13} Q 4.5,${spec.halfH + 7} 5.5,${spec.halfH - 2} Z`,
      fill: "#ffe096", stroke: "#a8681c", "stroke-width": "0.8", opacity: "0.42"
    }, endCapL);

    const endCapR = sv("g", { style: "pointer-events:none" }, waxGroup);
    sv("ellipse", { cx: 0, cy: 0, rx: 5.5, ry: spec.halfH - 0.5, fill: "#e8c47a", stroke: "#8f591c", "stroke-width": "1" }, endCapR);
    sv("ellipse", { cx: 0.6, cy: 0, rx: 2.8, ry: spec.halfH - 5, fill: "#fff3cc", opacity: "0.82" }, endCapR);
    sv("path", {
      d: `M -6,${spec.halfH - 3} Q -3,${spec.halfH + 4} -6,${spec.halfH + 7} Q -10,${spec.halfH + 4} -11,${spec.halfH - 2} Z`,
      fill: "#f5dc9b", stroke: "#a87028", "stroke-width": "0.7", opacity: "0.85"
    }, endCapR);
    const dripR = sv("path", {
      d: `M -2,${spec.halfH - 4} Q 3,${spec.halfH + 6} 0,${spec.halfH + 13} Q -4.5,${spec.halfH + 7} -5.5,${spec.halfH - 2} Z`,
      fill: "#ffe096", stroke: "#a8681c", "stroke-width": "0.8", opacity: "0.42"
    }, endCapR);

    // 5. Braided Cotton Wicks + Generous Interactive Click/Tap Targets (>= 52x52 SVG units!)
    const makeWick = (side) => {
      const isL = side === "L";
      const sign = isL ? -1 : 1;
      const hitG = sv("g", {
        class: "vel-wick-hit",
        role: "button",
        tabindex: "0",
        "aria-label": `Acender ponta ${isL ? "esquerda" : "direita"} da ${spec.name}`
      }, g);

      // Subtle inviting ember ring around unlit wick tip
      const ring = sv("circle", {
        class: "vel-wick-ring",
        cx: sign * 15,
        cy: -4,
        r: 14,
        fill: "rgba(255, 168, 52, 0.14)",
        stroke: "#f0b858",
        "stroke-width": "1.2",
        "stroke-dasharray": "3 3",
        opacity: "0.78"
      }, hitG);

      // Keyboard focus halo
      sv("circle", {
        class: "vel-wick-focus",
        cx: sign * 15,
        cy: -4,
        r: 19,
        fill: "none",
        stroke: "#fff0b8",
        "stroke-width": "2",
        opacity: "0"
      }, hitG);

      // Braided cotton cord curving slightly upward
      const cord = sv("path", {
        d: `M 0,0 Q ${sign * 10},1 ${sign * 15},-4`,
        fill: "none",
        stroke: "#d8cbb0",
        "stroke-width": "3",
        "stroke-linecap": "round"
      }, hitG);
      // Glowing charred tip dot
      const tip = sv("circle", {
        cx: sign * 15,
        cy: -4,
        r: 2.3,
        fill: "#3a2a1c"
      }, hitG);

      // Invisible generous touch hit area (56x56)
      sv("circle", { cx: sign * 14, cy: -3, r: 28, fill: "transparent" }, hitG);

      const activate = (ev) => {
        ev.preventDefault();
        igniteWick(idx, side);
      };
      hitG.addEventListener("click", activate);
      hitG.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") activate(ev);
      });

      return { hitG, ring, cord, tip };
    };

    const wickL = makeWick("L");
    const wickR = makeWick("R");

    // 6. Small burned-out ash stub emblem (shown only when candle finishes)
    const ashGroup = sv("g", { opacity: "0", style: "pointer-events:none;transition:opacity .35s ease" }, g);
    sv("ellipse", { cx: 0, cy: spec.cradleY - 1, rx: 18, ry: 4.5, fill: "#d6a44e", opacity: "0.52" }, ashGroup);
    sv("ellipse", { cx: 0, cy: spec.cradleY - 2, rx: 7, ry: 2.5, fill: "#382c24", opacity: "0.85" }, ashGroup);

    candleEls[idx] = {
      spec,
      waxGroup,
      waxShadow,
      waxBody,
      waxGloss,
      subGlowL,
      subGlowR,
      waxCenterLbl,
      endCapL,
      endCapR,
      dripL,
      dripR,
      wickL,
      wickR,
      ashGroup,
      plaqueText,
      traceRect,
      clipRect: $(`vel-wax-clip-rect-${idx}`)
    };
  }

  function buildScene() {
    svg.replaceChildren();
    // Keep exact 1:1 960x540 ratio matching #vel-canvas (no cropping, zero pillarboxes)
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");

    const defs = sv("defs", {}, svg);
    buildDefs(defs);
    buildBackdrop(svg);
    buildChronometer(svg);
    CANDLE_SPECS.forEach(spec => buildCandleRig(svg, spec));
  }

  /* ==================== DIEGETIC CONTROL FRIEZE (#vel-controls) ==================== */
  function buildControlsFrieze() {
    controlsBox.replaceChildren();
    const grid = h("div", { class: "vel-frieze-grid" });

    CANDLE_SPECS.forEach(spec => {
      const card = h("div", { class: "vel-card" });
      const head = h("div", { class: "vel-card-head" });
      const title = h("span", { class: "vel-card-title" }, `${spec.name} · ${spec.cap}m`);
      const meta = h("span", { class: "vel-card-meta" }, `${spec.cap} min`);
      head.append(title, meta);

      const btnRow = h("div", { class: "vel-wick-btns" });
      const makeBtn = (side, label) => {
        const btn = h("button", {
          type: "button",
          class: "vel-wick-btn",
          "aria-label": `${label} da ${spec.name}`,
          onclick: () => igniteWick(spec.id, side)
        });
        const dot = h("span", { class: "v-flame-dot", "aria-hidden": "true" });
        const txt = h("span", {}, label);
        btn.append(dot, txt);
        return { btn, txt };
      };
      const btnL = makeBtn("L", "Acender Esq.");
      const btnR = makeBtn("R", "Acender Dir.");
      btnRow.append(btnL.btn, btnR.btn);

      card.append(head, btnRow);
      grid.appendChild(card);

      ctrlEls.candles[spec.id] = { card, meta, btnL, btnR };
    });

    const advBtn = h("button", {
      type: "button",
      class: "vel-advance-btn",
      onclick: () => {
        if (failedState || solvedNow) {
          foley.ratchetClick();
          resetPuzzle();
        } else {
          startAdvanceBurn();
        }
      }
    });
    const advTitle = h("span", { class: "vel-adv-title" }, "⏳ Avançar até a próxima vela apagar");
    const advSub = h("span", { class: "vel-adv-sub" }, "Acenda ao menos 1 pavio para iniciar");
    advBtn.append(advTitle, advSub);
    grid.appendChild(advBtn);

    ctrlEls.advanceBtn = advBtn;
    ctrlEls.advanceTitle = advTitle;
    ctrlEls.advanceSub = advSub;

    controlsBox.appendChild(grid);
  }

  /* ==================== VISUAL SYNC (SVG + FRIEZE + STAT) ==================== */
  function describeArc(cx, cy, r, startDeg, endDeg) {
    const span = Math.min(359.5, Math.max(0, endDeg - startDeg));
    if (span < 0.4) return "";
    const a0 = ((startDeg - 90) * Math.PI) / 180;
    const a1 = ((startDeg + span - 90) * Math.PI) / 180;
    const x0 = cx + r * Math.cos(a0);
    const y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1);
    const y1 = cy + r * Math.sin(a1);
    const large = span > 180 ? 1 : 0;
    return `M ${x0.toFixed(2)},${y0.toFixed(2)} A ${r},${r} 0 ${large},1 ${x1.toFixed(2)},${y1.toFixed(2)}`;
  }

  function syncVisuals() {
    // 1. Chronometer dial & hand
    const tShown = displayTime;
    const handDeg = (tShown / DIAL_MAX_MIN) * 360;
    if (clockHandGroup) {
      clockHandGroup.setAttribute("transform", `rotate(${handDeg.toFixed(2)})`);
    }
    if (clockProgressArc) {
      const arcDeg = Math.min(359.5, (tShown / DIAL_MAX_MIN) * 360);
      clockProgressArc.setAttribute("d", describeArc(0, 0, CLOCK_R - 12, 0, arcDeg));
      const arcColor = solvedNow
        ? "#7fe6c8"
        : failedState
          ? "#e05a42"
          : "#f2b749";
      clockProgressArc.setAttribute("stroke", arcColor);
    }
    if (clockTimeLabel) {
      clockTimeLabel.textContent = solvedNow
        ? "TEMPO: 7 min · EXATO!"
        : `TEMPO: ${fmtMin(tShown)} min`;
      clockTimeLabel.setAttribute("fill", solvedNow ? "#b9f7e4" : failedState ? "#ffc0b2" : "#f5e3be");
    }
    if (clockRubyGlow) {
      clockRubyGlow.setAttribute("opacity", solvedNow ? "0.95" : Math.abs(tShown - TARGET_MIN) < 0.6 ? "0.65" : "0.32");
      clockRubyGlow.setAttribute("r", solvedNow ? "17" : "12");
    }
    if (clockWinRays) {
      clockWinRays.setAttribute("opacity", solvedNow ? "1" : "0");
    }

    // 2. Ambient warm candlelight pool on alcove stone
    const litTotal = totalLitWicks();
    if (alcoveWarmGlow) {
      const glowOp = solvedNow ? 0.68 : 0.16 + litTotal * 0.14;
      alcoveWarmGlow.setAttribute("opacity", glowOp.toFixed(2));
    }

    // 3. Candles SVG + Control Frieze cards
    candles.forEach((c, idx) => {
      const spec = CANDLE_SPECS[idx];
      const el = candleEls[idx];
      const ctrl = ctrlEls.candles[idx];
      const rem = candleRem(c);
      const rate = candleRate(c);
      const alive = !c.burnedOut && rem > EPS;

      const leftX = spec.baseLeftX + c.leftPos * PX_PER_MIN;
      const rightX = spec.baseLeftX + c.rightPos * PX_PER_MIN;
      const waxW = Math.max(0, rightX - leftX);
      const midX = (leftX + rightX) / 2;

      // Wax cylinder visibility & dynamic dimensions
      el.waxGroup.setAttribute("opacity", alive ? "1" : "0");
      if (alive) {
        el.waxShadow.setAttribute("x", leftX.toFixed(2));
        el.waxShadow.setAttribute("width", waxW.toFixed(2));

        el.waxBody.setAttribute("x", leftX.toFixed(2));
        el.waxBody.setAttribute("width", waxW.toFixed(2));

        const glossW = Math.max(0, waxW - 8);
        el.waxGloss.setAttribute("x", (leftX + 4).toFixed(2));
        el.waxGloss.setAttribute("width", glossW.toFixed(2));

        // Subsurface melting glow at each lit end
        const subW = Math.min(50, waxW);
        el.subGlowL.setAttribute("x", leftX.toFixed(2));
        el.subGlowL.setAttribute("width", subW.toFixed(2));
        el.subGlowL.setAttribute("opacity", c.litL ? "0.88" : "0");

        el.subGlowR.setAttribute("x", (rightX - subW).toFixed(2));
        el.subGlowR.setAttribute("width", subW.toFixed(2));
        el.subGlowR.setAttribute("opacity", c.litR ? "0.88" : "0");

        // Clip graduation ticks strictly to current wax span
        if (el.clipRect) {
          el.clipRect.setAttribute("x", leftX.toFixed(2));
          el.clipRect.setAttribute("width", waxW.toFixed(2));
        }

        // Centered wax remaining readout on the cylinder (hide only if tiny sliver)
        el.waxCenterLbl.setAttribute("x", midX.toFixed(2));
        el.waxCenterLbl.setAttribute("opacity", waxW >= 46 ? "0.78" : "0");
        el.waxCenterLbl.textContent = `${fmtMin(rem)} min`;

        // Sculpted end caps + melted wax tear drips
        el.endCapL.setAttribute("transform", `translate(${leftX.toFixed(2)}, ${spec.cy})`);
        el.endCapR.setAttribute("transform", `translate(${rightX.toFixed(2)}, ${spec.cy})`);
        el.dripL.setAttribute("opacity", c.litL ? "0.96" : "0.42");
        el.dripR.setAttribute("opacity", c.litR ? "0.96" : "0.42");
      }

      // Wicks positioning & interactive state
      const canLightL = alive && !c.litL && !anim && !solvedNow && !failedState;
      const canLightR = alive && !c.litR && !anim && !solvedNow && !failedState;

      el.wickL.hitG.setAttribute("transform", `translate(${leftX.toFixed(2)}, ${spec.cy})`);
      el.wickL.hitG.setAttribute("opacity", alive ? "1" : "0");
      el.wickL.hitG.classList.toggle("disabled", !canLightL);
      el.wickL.hitG.setAttribute("tabindex", canLightL ? "0" : "-1");
      el.wickL.ring.setAttribute("opacity", canLightL ? "0.72" : "0");
      el.wickL.cord.setAttribute("stroke", c.litL ? "#2c1e16" : "#ded0b4");
      el.wickL.tip.setAttribute("fill", c.litL ? "#ff922b" : "#3a2a1c");

      el.wickR.hitG.setAttribute("transform", `translate(${rightX.toFixed(2)}, ${spec.cy})`);
      el.wickR.hitG.setAttribute("opacity", alive ? "1" : "0");
      el.wickR.hitG.classList.toggle("disabled", !canLightR);
      el.wickR.hitG.setAttribute("tabindex", canLightR ? "0" : "-1");
      el.wickR.ring.setAttribute("opacity", canLightR ? "0.72" : "0");
      el.wickR.cord.setAttribute("stroke", c.litR ? "#2c1e16" : "#ded0b4");
      el.wickR.tip.setAttribute("fill", c.litR ? "#ff922b" : "#3a2a1c");

      // Burned-out ash pool emblem
      el.ashGroup.setAttribute("transform", `translate(${c.burnoutX.toFixed(2)}, 0)`);
      el.ashGroup.setAttribute("opacity", !alive ? "1" : "0");

      // Bronze clasp Roman numeral tint
      el.plaqueText.textContent = spec.roman;
      el.plaqueText.setAttribute("fill", !alive ? "#8b8274" : rate > 0 ? "#ffe096" : "#f5e3be");

      // Sync diegetic frieze card
      ctrl.card.classList.toggle("burning", alive && rate > 0);
      ctrl.card.classList.toggle("out", !alive);
      ctrl.meta.textContent = !alive
        ? "Apagada"
        : rate > 0
          ? `${rate}× · ${fmtMin(rem)}m`
          : `${fmtMin(rem)} min`;

      // Left wick button
      ctrl.btnL.btn.classList.toggle("is-lit", alive && c.litL);
      ctrl.btnL.btn.disabled = !canLightL;
      ctrl.btnL.txt.textContent = !alive ? "Apagada" : c.litL ? "Esq. Acesa" : "Acender Esq.";

      // Right wick button
      ctrl.btnR.btn.classList.toggle("is-lit", alive && c.litR);
      ctrl.btnR.btn.disabled = !canLightR;
      ctrl.btnR.txt.textContent = !alive ? "Apagada" : c.litR ? "Dir. Acesa" : "Acender Dir.";
    });

    // 4. Primary Advance / Retry action button
    const advBtn = ctrlEls.advanceBtn;
    advBtn.classList.remove("retry-mode", "solved-mode");
    if (solvedNow) {
      advBtn.disabled = false;
      advBtn.classList.add("solved-mode");
      ctrlEls.advanceTitle.textContent = "✦ Ritual Completo · 7 min";
      ctrlEls.advanceSub.textContent = "Toque para repetir o ritual";
    } else if (failedState) {
      advBtn.disabled = false;
      advBtn.classList.add("retry-mode");
      ctrlEls.advanceTitle.textContent = "↺ Tentar de novo";
      ctrlEls.advanceSub.textContent = "Reiniciar as duas velas em 0 min";
    } else if (anim) {
      advBtn.disabled = true;
      ctrlEls.advanceTitle.textContent = "⏳ Queimando cera...";
      ctrlEls.advanceSub.textContent = "Aguarde a próxima vela apagar";
    } else {
      const canAdv = nextBurnoutDt() > EPS;
      advBtn.disabled = !canAdv;
      ctrlEls.advanceTitle.textContent = "⏳ Avançar até a próxima vela apagar";
      ctrlEls.advanceSub.textContent = canAdv
        ? `${litTotal} ${litTotal === 1 ? "pavio aceso" : "pavios acesos"} · queima simultânea`
        : "Acenda ao menos 1 pavio para avançar";
    }

    // 5. Top stat pill
    const statEl = $("vel-stat");
    if (statEl) {
      statEl.textContent = solvedNow
        ? "Tempo: 7 min · Alvo atingido! ✦"
        : `Tempo: ${fmtMin(tShown)} min · Alvo: ${TARGET_MIN} min`;
    }
  }

  /* ==================== RITUAL ACTIONS ==================== */
  function igniteWick(candleIdx, side) {
    if (anim || solvedNow || failedState) return;
    const c = candles[candleIdx];
    if (!c || c.burnedOut || candleRem(c) <= EPS) return;
    if (side === "L" && c.litL) return;
    if (side === "R" && c.litR) return;

    if (side === "L") c.litL = true;
    else c.litR = true;

    foley.fireWhoosh();

    // Burst a few instant ignition sparks from the newly lit wick
    const tip = wickTipSvgCoords(candleIdx, side);
    for (let i = 0; i < 6; i++) {
      embers.push({
        x: tip.x + (Math.random() - 0.5) * 6,
        y: tip.y - 4 - Math.random() * 6,
        vx: (Math.random() - 0.5) * 18,
        vy: -24 - Math.random() * 26,
        life: 0.45 + Math.random() * 0.4,
        maxLife: 0.85,
        r: 1.4 + Math.random() * 1.4
      });
    }

    const spec = CANDLE_SPECS[candleIdx];
    const rate = candleRate(c);
    const sideLabel = side === "L" ? "esquerda" : "direita";
    setStatus(
      "vel-status",
      "info",
      `Ponta ${sideLabel} da ${spec.name} acesa (${rate === 2 ? "queima em dobro: 2×" : "taxa normal: 1×"}). Acenda outros pavios ou avance o tempo até a próxima vela apagar.`
    );
    syncVisuals();
  }

  function startAdvanceBurn() {
    if (anim || solvedNow || failedState) return;
    const dt = nextBurnoutDt();
    if (dt <= EPS) return;

    stepCount++;
    foley.bronzeClink(0.92);

    const startStates = candles.map(c => ({
      leftPos: c.leftPos,
      rightPos: c.rightPos,
      litL: c.litL,
      litR: c.litR
    }));

    if (prefersReducedMotion()) {
      applyBurnStep(startStates, elapsedTime, dt);
      finishBurnStep(dt);
      return;
    }

    const durMs = clamp(950 + dt * 210, 1050, 2350);
    anim = {
      startTs: performance.now(),
      durMs,
      dt,
      startElapsed: elapsedTime,
      startStates
    };
    setStatus("vel-status", "info", "As chamas consomem a cera de abelha enquanto o ponteiro de latão percorre o mostrador...");
    syncVisuals();
  }

  function applyBurnStep(startStates, startElapsed, curDt) {
    displayTime = startElapsed + curDt;
    candles.forEach((c, idx) => {
      const s = startStates[idx];
      if (c.burnedOut) return;
      c.leftPos = s.leftPos + (s.litL ? curDt : 0);
      c.rightPos = s.rightPos - (s.litR ? curDt : 0);
      if (c.rightPos < c.leftPos) {
        const mid = (c.leftPos + c.rightPos) / 2;
        c.leftPos = mid;
        c.rightPos = mid;
      }
    });
  }

  function finishBurnStep(dt) {
    elapsedTime = cleanNum(elapsedTime + dt);
    displayTime = elapsedTime;
    anim = null;

    const justOutNames = [];
    candles.forEach((c, idx) => {
      if (c.burnedOut) return;
      c.leftPos = cleanNum(c.leftPos);
      c.rightPos = cleanNum(c.rightPos);
      const rem = candleRem(c);
      if (rem <= EPS) {
        const spec = CANDLE_SPECS[idx];
        const midPos = (c.leftPos + c.rightPos) / 2;
        c.leftPos = midPos;
        c.rightPos = midPos;
        c.burnoutX = spec.baseLeftX + midPos * PX_PER_MIN;
        c.litL = false;
        c.litR = false;
        c.burnedOut = true;
        justOutNames.push(spec.name);

        // Spawn curling silver smoke wisps at the exact burnout spot
        for (let k = 0; k < 7; k++) {
          smokeWisps.push({
            x: c.burnoutX + (Math.random() - 0.5) * 8,
            y: spec.cy - 4 - k * 3,
            vx: (Math.random() - 0.5) * 6,
            vy: -14 - Math.random() * 10,
            r: 5 + Math.random() * 5,
            phase: Math.random() * Math.PI * 2,
            life: 2.4 + Math.random() * 1.1,
            maxLife: 3.5
          });
        }
      }
    });

    // Evaluate ritual outcome
    const allOut = candles.every(c => c.burnedOut);

    if (Math.abs(elapsedTime - TARGET_MIN) <= EPS) {
      solvedNow = true;
      solveBurst = 1.0;
      markSolved("velas");
      setStatus(
        "vel-status",
        "ok",
        "Exatamente 7 minutos! A gema rubi do Oráculo incendeia em ouro e o mecanismo do altar se destrava."
      );
      renderVictory(
        "vel-victory",
        "velas",
        "Oráculo Destravado — Exatos 7 Minutos!",
        "Ao acender as duas pontas da Vela I (12 min → 6 min) junto com uma ponta da Vela II (8 min), você isolou exatamente 2 minutos de cera restantes na segunda vela no marco de 6 minutos.\nAcender imediatamente a outra ponta da Vela II dobrou sua taxa de queima (2 min ÷ 2 = 1 min), completando o intervalo exato de 7 minutos sem qualquer relógio!",
        resetPuzzle
      );
      syncVisuals();
      return;
    }

    if (elapsedTime > TARGET_MIN + EPS) {
      failedState = "over";
      foley.stoneThud();
      const over = fmtMin(elapsedTime - TARGET_MIN);
      setStatus(
        "vel-status",
        "warn",
        `Você mediu ${fmtMin(elapsedTime)} min — passou ${over} min do alvo de ${TARGET_MIN} min! Reinicie o ritual para tentar outra combinação de pavios.`
      );
      syncVisuals();
      return;
    }

    if (allOut) {
      failedState = "short";
      foley.stoneThud();
      const miss = fmtMin(TARGET_MIN - elapsedTime);
      setStatus(
        "vel-status",
        "warn",
        `As duas velas se apagaram aos ${fmtMin(elapsedTime)} min — faltou ${miss} min para alcançar ${TARGET_MIN} min! Reinicie o ritual para tentar outra combinação de pavios.`
      );
      syncVisuals();
      return;
    }

    // Still under 7 min with wax remaining — report crisp physical status!
    foley.bronzeClink(1.16);
    const outTxt = justOutNames.length > 1
      ? `${justOutNames.join(" e ")} se apagaram`
      : `A ${justOutNames[0]} se apagou`;
    const aliveList = candles
      .filter(c => !c.burnedOut)
      .map(c => {
        const sp = CANDLE_SPECS[c.id];
        const r = candleRate(c);
        const wDesc = r === 0 ? "apagada" : r === 1 ? "1 pavio aceso" : "2 pavios acesos";
        return `${sp.name} resta ${fmtMin(candleRem(c))} min (${wDesc})`;
      })
      .join("; ");
    setStatus(
      "vel-status",
      "info",
      `${fmtMin(elapsedTime)} min decorridos! ${outTxt}. ${aliveList}. Acenda outro pavio ou avance o tempo.`
    );
    syncVisuals();
  }

  function resetPuzzle() {
    anim = null;
    candles = makeInitialCandles();
    elapsedTime = 0;
    displayTime = 0;
    stepCount = 0;
    solvedNow = false;
    failedState = null;
    solveBurst = 0;
    embers = [];
    smokeWisps = [];
    const vBox = $("vel-victory");
    if (vBox) vBox.hidden = true;
    setStatus(
      "vel-status",
      "info",
      "Toque nos pavios das velas (ou nos botões de bronze abaixo) para acender as pontas e avance o tempo até a próxima vela apagar."
    );
    syncVisuals();
  }

  /* ==================== CANVAS2D FLICKERING CANDLELIGHT & FLAMES ==================== */
  function makeSvgToCanvasProjector() {
    if (!canvas || !svg) return null;
    const ctm = svg.getScreenCTM();
    const rect = canvas.getBoundingClientRect();
    if (!ctm || rect.width < 1 || rect.height < 1) return null;
    const pt = svg.createSVGPoint();
    const proj = (sx, sy) => {
      pt.x = sx;
      pt.y = sy;
      const sp = pt.matrixTransform(ctm);
      return {
        x: ((sp.x - rect.left) / rect.width) * canvas.width,
        y: ((sp.y - rect.top) / rect.height) * canvas.height
      };
    };
    const p0 = proj(0, 0);
    const p1 = proj(100, 100);
    const scaleX = (p1.x - p0.x) / 100;
    const scaleY = (p1.y - p0.y) / 100;
    return { proj, scaleX, scaleY };
  }

  function drawFlame(x, y, sx, sy, t, phase, flare) {
    const rm = prefersReducedMotion();
    const sway = rm ? 0 : (Math.sin(t * 7.8 + phase) * 2.1 + Math.sin(t * 14.3 + phase * 1.7) * 0.9);
    const breathe = rm ? 1 : (1 + Math.sin(t * 9.5 + phase * 0.9) * 0.075 + Math.cos(t * 16.1 + phase) * 0.04);
    const hPx = 30 * sy * breathe * flare;
    const wPx = 9.8 * sx * (0.94 + (breathe - 1) * 0.6) * flare;

    ctx.save();
    ctx.globalCompositeOperation = "screen";

    // 1. Wide warm ambient illumination halo bathing nearby stone & beeswax
    const haloR = (135 + 22 * (breathe - 1) * 8) * sx * flare;
    const halo = ctx.createRadialGradient(x, y - hPx * 0.3, 2, x, y - hPx * 0.2, haloR);
    halo.addColorStop(0, "rgba(255, 198, 92, 0.34)");
    halo.addColorStop(0.32, "rgba(255, 134, 34, 0.16)");
    halo.addColorStop(0.68, "rgba(204, 78, 16, 0.055)");
    halo.addColorStop(1, "rgba(120, 38, 6, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y - hPx * 0.2, haloR, 0, Math.PI * 2);
    ctx.fill();

    // 2. Tight golden-orange flame aura
    const auraR = 32 * sx * flare;
    const aura = ctx.createRadialGradient(x + sway * 0.25, y - hPx * 0.38, 1, x, y - hPx * 0.35, auraR);
    aura.addColorStop(0, "rgba(255, 224, 130, 0.72)");
    aura.addColorStop(0.45, "rgba(255, 128, 22, 0.30)");
    aura.addColorStop(1, "rgba(255, 80, 10, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(x, y - hPx * 0.35, auraR, 0, Math.PI * 2);
    ctx.fill();

    // 3. Outer teardrop orange-amber flame tongue
    ctx.globalCompositeOperation = "source-over";
    const outerGrad = ctx.createLinearGradient(x, y + 2, x + sway, y - hPx);
    outerGrad.addColorStop(0, "rgba(255, 112, 16, 0.92)");
    outerGrad.addColorStop(0.45, "rgba(255, 174, 38, 0.95)");
    outerGrad.addColorStop(0.85, "rgba(255, 224, 114, 0.88)");
    outerGrad.addColorStop(1, "rgba(255, 244, 188, 0.18)");
    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.moveTo(x, y + 3 * sy);
    ctx.bezierCurveTo(
      x - wPx * 1.15, y - hPx * 0.16,
      x - wPx * 0.72 + sway * 0.45, y - hPx * 0.72,
      x + sway, y - hPx
    );
    ctx.bezierCurveTo(
      x + wPx * 0.72 + sway * 0.45, y - hPx * 0.72,
      x + wPx * 1.15, y - hPx * 0.16,
      x, y + 3 * sy
    );
    ctx.closePath();
    ctx.fill();

    // 4. Inner incandescent cream-white core
    const coreH = hPx * 0.56;
    const coreW = wPx * 0.48;
    const coreGrad = ctx.createLinearGradient(x, y, x + sway * 0.4, y - coreH);
    coreGrad.addColorStop(0, "rgba(255, 244, 200, 0.95)");
    coreGrad.addColorStop(0.6, "rgba(255, 253, 236, 0.98)");
    coreGrad.addColorStop(1, "rgba(255, 226, 134, 0.45)");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.moveTo(x, y + 1 * sy);
    ctx.bezierCurveTo(
      x - coreW, y - coreH * 0.22,
      x - coreW * 0.55 + sway * 0.25, y - coreH * 0.78,
      x + sway * 0.45, y - coreH
    );
    ctx.bezierCurveTo(
      x + coreW * 0.55 + sway * 0.25, y - coreH * 0.78,
      x + coreW, y - coreH * 0.22,
      x, y + 1 * sy
    );
    ctx.closePath();
    ctx.fill();

    // 5. Realistic blue-violet combustion base right at the wick tip
    const blueGrad = ctx.createRadialGradient(x, y + 1, 0.5, x, y + 1, 5.4 * sx);
    blueGrad.addColorStop(0, "rgba(130, 184, 255, 0.85)");
    blueGrad.addColorStop(0.65, "rgba(74, 122, 245, 0.48)");
    blueGrad.addColorStop(1, "rgba(42, 72, 200, 0)");
    ctx.fillStyle = blueGrad;
    ctx.beginPath();
    ctx.arc(x, y + 1, 5.4 * sx, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function renderCanvas(dtSec) {
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const mapper = makeSvgToCanvasProjector();
    if (!mapper) return;
    const { proj, scaleX, scaleY } = mapper;
    const rm = prefersReducedMotion();

    // 1. Subtle right-wall hanging bronze oil lamp flame (from camara-balanca.jpg at x=820, y=214)
    const lampPt = proj(818, 212);
    const lampFlick = rm ? 1 : (0.9 + Math.sin(clockSec * 6.4) * 0.08 + Math.cos(clockSec * 11.2) * 0.05);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const lGlow = ctx.createRadialGradient(lampPt.x, lampPt.y, 1, lampPt.x, lampPt.y, 46 * scaleX * lampFlick);
    lGlow.addColorStop(0, "rgba(255, 208, 114, 0.42)");
    lGlow.addColorStop(0.45, "rgba(244, 128, 30, 0.16)");
    lGlow.addColorStop(1, "rgba(180, 62, 10, 0)");
    ctx.fillStyle = lGlow;
    ctx.beginPath();
    ctx.arc(lampPt.x, lampPt.y, 46 * scaleX * lampFlick, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Twinkling starlight sparkles in the left arched window
    if (!rm) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      WINDOW_STARS.forEach(st => {
        const tw = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(clockSec * st.speed + st.phase));
        const p = proj(st.x, st.y);
        const r = st.r * 3.1 * scaleX * tw;
        const g = ctx.createRadialGradient(p.x, p.y, 0.2, p.x, p.y, r);
        g.addColorStop(0, `rgba(255, 250, 224, ${(0.7 * tw).toFixed(2)})`);
        g.addColorStop(1, "rgba(150, 192, 255, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    // 3. Collect all active lit wick tips
    const activeTips = [];
    candles.forEach((c, idx) => {
      if (c.burnedOut || candleRem(c) <= EPS) return;
      if (c.litL) activeTips.push({ ...wickTipSvgCoords(idx, "L"), phase: idx * 2.7 + 0.4 });
      if (c.litR) activeTips.push({ ...wickTipSvgCoords(idx, "R"), phase: idx * 2.7 + 3.9 });
    });

    // 4. Broad altar candlelight bounce illumination when flames are burning
    if (activeTips.length > 0) {
      const bouncePt = proj(CENTER_X, 345);
      const flick = rm ? 1 : (1 + Math.sin(clockSec * 8.2) * 0.045 + Math.cos(clockSec * 13.7) * 0.025);
      const strength = Math.min(0.42, (0.12 + activeTips.length * 0.085) * flick);
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const bg = ctx.createRadialGradient(
        bouncePt.x, bouncePt.y, 12 * scaleX,
        bouncePt.x, bouncePt.y, 380 * scaleX
      );
      bg.addColorStop(0, `rgba(255, 174, 70, ${strength.toFixed(3)})`);
      bg.addColorStop(0.55, `rgba(224, 108, 26, ${(strength * 0.42).toFixed(3)})`);
      bg.addColorStop(1, "rgba(92, 34, 8, 0)");
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bouncePt.x, bouncePt.y, 380 * scaleX, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. Render organic multi-layered dancing flames & emit occasional ember sparks
    const flare = anim ? 1.15 : 1.0;
    activeTips.forEach(tip => {
      const p = proj(tip.x, tip.y);
      drawFlame(p.x, p.y, scaleX, scaleY, clockSec, tip.phase, flare);

      if (!rm && Math.random() < (anim ? 0.16 : 0.055)) {
        embers.push({
          x: tip.x + (Math.random() - 0.5) * 4,
          y: tip.y - 14 - Math.random() * 10,
          vx: (Math.random() - 0.5) * 10,
          vy: -18 - Math.random() * 20,
          life: 0.7 + Math.random() * 0.85,
          maxLife: 1.55,
          r: 1.0 + Math.random() * 1.35
        });
      }
    });

    // 6. Update & render drifting golden ember sparks
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i];
      e.life -= dtSec;
      if (e.life <= 0) {
        embers.splice(i, 1);
        continue;
      }
      e.x += (e.vx + Math.sin(clockSec * 5 + i) * 5) * dtSec;
      e.y += e.vy * dtSec;
      const a = clamp(e.life / e.maxLife, 0, 1);
      const p = proj(e.x, e.y);
      const rad = e.r * scaleX * (0.6 + 0.4 * a);
      const g = ctx.createRadialGradient(p.x, p.y, 0.2, p.x, p.y, rad * 2.4);
      g.addColorStop(0, `rgba(255, 245, 196, ${(0.92 * a).toFixed(2)})`);
      g.addColorStop(0.5, `rgba(255, 152, 34, ${(0.58 * a).toFixed(2)})`);
      g.addColorStop(1, "rgba(255, 86, 12, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 7. Update & render curling silver smoke wisps when a candle burns out
    if (smokeWisps.length > 0) {
      ctx.save();
      for (let i = smokeWisps.length - 1; i >= 0; i--) {
        const s = smokeWisps[i];
        s.life -= dtSec;
        if (s.life <= 0) {
          smokeWisps.splice(i, 1);
          continue;
        }
        s.x += (s.vx + Math.sin(clockSec * 2.4 + s.phase) * 7) * dtSec;
        s.y += s.vy * dtSec;
        s.r += 4.2 * dtSec;
        const a = clamp(s.life / s.maxLife, 0, 1) * 0.24;
        const p = proj(s.x, s.y);
        const grd = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, s.r * scaleX);
        grd.addColorStop(0, `rgba(212, 220, 236, ${a.toFixed(3)})`);
        grd.addColorStop(1, "rgba(160, 175, 205, 0)");
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(p.x, p.y, s.r * scaleX, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 8. Victory oracle golden-ruby aura burst around the chronometer
    if (solvedNow || solveBurst > 0.01) {
      solveBurst = Math.max(0, solveBurst - dtSec * 0.45);
      const cPt = proj(CLOCK_CX, CLOCK_CY);
      const pulse = 0.24 + solveBurst * 0.48 + (rm ? 0 : Math.sin(clockSec * 2.8) * 0.06);
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const vg = ctx.createRadialGradient(cPt.x, cPt.y, 18 * scaleX, cPt.x, cPt.y, (118 + solveBurst * 75) * scaleX);
      vg.addColorStop(0, `rgba(255, 224, 134, ${pulse.toFixed(3)})`);
      vg.addColorStop(0.5, `rgba(255, 136, 62, ${(pulse * 0.45).toFixed(3)})`);
      vg.addColorStop(1, "rgba(180, 62, 24, 0)");
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.arc(cPt.x, cPt.y, (118 + solveBurst * 75) * scaleX, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /* ==================== MAIN ANIMATION LOOP ==================== */
  function tick(ts) {
    if (!tabActive) {
      rafId = 0;
      return;
    }
    const dtSec = lastFrameTs ? Math.min(0.06, (ts - lastFrameTs) / 1000) : 0.016;
    lastFrameTs = ts;
    clockSec += dtSec;

    // Advance smooth wax-burning animation if active
    if (anim) {
      const raw = clamp((ts - anim.startTs) / anim.durMs, 0, 1);
      // Gentle ease-in/out while keeping middle burn steady and physical
      const eased = raw < 0.5
        ? 2 * raw * raw * 0.22 + raw * 0.78
        : (1 - Math.pow(-2 * raw + 2, 2) / 2) * 0.22 + raw * 0.78;
      applyBurnStep(anim.startStates, anim.startElapsed, anim.dt * eased);
      syncVisuals();
      if (raw >= 1) {
        applyBurnStep(anim.startStates, anim.startElapsed, anim.dt);
        finishBurnStep(anim.dt);
      }
    }

    renderCanvas(dtSec);
    rafId = requestAnimationFrame(tick);
  }

  function ensureLoop() {
    if (tabActive && !rafId) {
      lastFrameTs = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  /* ==================== WIRE CONTROLS & BOOT ==================== */
  injectStyles();
  candles = makeInitialCandles();
  buildScene();
  buildControlsFrieze();

  $("vel-hint").addEventListener("click", () => {
    if (hintsShown < HINTS.length) {
      hintsShown++;
      foley.paperLift();
      renderHints("vel-hints", "vel-hint", HINTS, hintsShown);
    }
  });

  $("vel-reset").addEventListener("click", () => {
    foley.ratchetClick();
    resetPuzzle();
  });

  renderHints("vel-hints", "vel-hint", HINTS, 0);
  syncVisuals();

  registerTabHook("velas", active => {
    tabActive = active;
    if (active) {
      ensureLoop();
    } else if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  });
})();

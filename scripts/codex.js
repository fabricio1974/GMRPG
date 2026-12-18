/* ===== FAROL DE TÊNARO — INTERAÇÕES, SPRITES, CHUVA NAVAL & GAME-ICONS ===== */
(() => {
  const root = document.documentElement;
  const KEY = "codex-theme";
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (_) {}
  root.setAttribute("data-theme", saved === "light" ? "light" : "dark");

  const GI = (name, cls = "gi") => `<svg class="${cls}" aria-hidden="true"><use href="#gi-${name}"/></svg>`;
  const SP = (name, cls = "") => `<svg class="${cls}" aria-hidden="true"><use href="#sp-${name}"/></svg>`;

  /* 1. Canvas Vivo Naval: chuva fina diagonal + reflexos suaves de farol */
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches && !document.getElementById("cx-amb")) {
    const cv = document.createElement("canvas");
    cv.id = "cx-amb";
    cv.setAttribute("aria-hidden", "true");
    document.body.prepend(cv);
    const ctx = cv.getContext("2d");
    let W = 0, H = 0, raf = 0;
    const resize = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
    resize(); addEventListener("resize", resize);
    const drops = Array.from({ length: 42 }, () => ({
      x: Math.random() * innerWidth,
      y: Math.random() * innerHeight,
      s: 0.55 + Math.random() * 0.85,
      l: 12 + Math.random() * 12
    }));
    const motes = Array.from({ length: 16 }, () => ({
      x: Math.random() * innerWidth,
      y: Math.random() * innerHeight,
      r: 0.9 + Math.random() * 1.4,
      p: Math.random() * 6.28
    }));
    const loop = () => {
      if (document.hidden || root.classList.contains("rv-off")) { raf = 0; return; }
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(130, 200, 212, 0.16)";
      ctx.lineWidth = 1;
      for (const d of drops) {
        d.y += 7.5 * d.s;
        d.x -= 1.4 * d.s;
        if (d.y > H + 20) { d.y = -20; d.x = Math.random() * (W + 140); }
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + 2.6, d.y - d.l);
        ctx.stroke();
      }
      for (const m of motes) {
        m.p += 0.015;
        m.y -= 0.18;
        m.x += Math.sin(m.p) * 0.2;
        if (m.y < -8) { m.y = H + 8; m.x = Math.random() * W; }
        const a = 0.15 + 0.25 * Math.abs(Math.sin(m.p));
        ctx.fillStyle = `rgba(240, 170, 74, ${a.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.283); ctx.fill();
      }
      raf = requestAnimationFrame(loop);
    };
    const start = () => { if (!raf && !document.hidden) raf = requestAnimationFrame(loop); };
    document.addEventListener("visibilitychange", start);
    start();
  }

  /* 2. Cabeçalho Diegético Limpo (Brasão + Título + Controles + Abas com game-icons) */
  const topWrap = document.querySelector("#top .wrap");
  const h1 = topWrap && topWrap.querySelector("h1");
  const sub = document.getElementById("where");
  const mn = document.getElementById("mn");
  const nvb = document.getElementById("nvb");
  const srb = document.getElementById("srb");
  const tabs = document.getElementById("tabs");

  if (mn) {
    const b = mn.querySelector("b");
    if (b) b.innerHTML = GI("music");
  }

  const themeBtn = document.createElement("button");
  themeBtn.type = "button";
  themeBtn.id = "cx-theme";
  const paintTheme = () => {
    const dark = root.getAttribute("data-theme") !== "light";
    themeBtn.innerHTML = GI(dark ? "sun" : "moon") + "<span>" + (dark ? "Pergaminho" : "Farol") + "</span>";
    themeBtn.title = dark ? "Alternar para modo Pergaminho (claro)" : "Alternar para modo Farol de Tênaro (escuro)";
    themeBtn.setAttribute("aria-label", themeBtn.title);
  };
  themeBtn.addEventListener("click", () => {
    const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
    root.setAttribute("data-theme", next);
    try { localStorage.setItem(KEY, next); } catch (_) {}
    paintTheme();
  });
  paintTheme();

  if (topWrap && h1) {
    const row = document.createElement("div");
    row.className = "cx-head-row";
    const idBox = document.createElement("div");
    idBox.className = "cx-head-id";
    const crest = document.createElement("img");
    crest.src = "./assets/crest-icaro.jpg";
    crest.alt = "Brasão de Ícaro";
    crest.className = "cx-head-crest";
    const txtBox = document.createElement("div");
    txtBox.appendChild(h1);
    if (sub) txtBox.appendChild(sub);
    idBox.appendChild(crest);
    idBox.appendChild(txtBox);

    const actions = document.createElement("div");
    actions.id = "cx-top-actions";
    if (srb) actions.appendChild(srb);
    if (mn) actions.appendChild(mn);
    if (nvb) actions.appendChild(nvb);
    actions.appendChild(themeBtn);

    row.appendChild(idBox);
    row.appendChild(actions);
    topWrap.prepend(row);
  }

  /* Ícones game-icons.net nas 10 abas + scroll-to-top ao trocar */
  if (tabs) {
    const TAB_GI = {
      agora: "campfire",
      ficha: "helmet",
      cronica: "quill",
      mapa: "map",
      familia: "family",
      conhecidos: "village",
      pistas: "magnify",
      documentos: "seal",
      calendario: "calendar",
      almanaque: "book"
    };
    [...tabs.querySelectorAll("button[data-v]")].forEach(b => {
      const k = b.dataset.v;
      if (TAB_GI[k] && !b.querySelector(".gi")) {
        b.insertAdjacentHTML("afterbegin", GI(TAB_GI[k]));
      }
      b.addEventListener("click", () => scrollTo({ top: 0, behavior: "instant" }));
    });
  }

  /* 3. Hero Farol de Tênaro com Rosa dos Ventos animada + Botão Torto */
  const ag = document.getElementById("v-agora");
  if (ag && !document.getElementById("cx-hero")) {
    const hero = document.createElement("section");
    hero.id = "cx-hero";
    hero.setAttribute("aria-label", "Painel da campanha");
    hero.innerHTML =
      '<img class="cx-hero-bg" src="./assets/hero-mani.jpg" alt="" decoding="async">' +
      SP("corner", "cx-corner tl") + SP("corner", "cx-corner tr") +
      SP("corner", "cx-corner bl") + SP("corner", "cx-corner br") +
      '<div class="cx-hero-in">' +
        (window.__DEMO_MODE__ ? `<div id="cx-demo-pill">${GI("lighthouse")}<span>Prévia interativa · Dados ilustrativos</span></div>` : "") +
        `<span class="cx-hero-eyebrow">${GI("wing")}<span>Península da Mani · Mar Egeu</span></span>` +
        '<h2>Os Trabalhos de Ícaro</h2>' +
        '<p id="cx-hero-sub">Torres de pedra, bronze verdete e mar noturno.</p>' +
        '<div class="cx-hero-btns">' +
          `<button type="button" class="cx-torn-btn" id="cx-h-dice">${GI("d20")}<span>Rolar d20 na Mesa</span></button>` +
          `<button type="button" class="cx-sec" id="cx-h-msg">${GI("scroll")}<span>Falar com o Mestre</span></button>` +
        '</div>' +
      '</div>' +
      `<div class="cx-hero-sprite">${SP("compass")}<span>Rosa de Tênaro</span></div>`;
    ag.prepend(hero);
    document.getElementById("cx-h-dice").onclick = () => document.getElementById("dt-fab")?.click();
    document.getElementById("cx-h-msg").onclick = () => document.getElementById("ms-fab")?.click();

    const syncWhere = () => {
      const el = document.getElementById("cx-hero-sub");
      if (!el || !sub) return;
      const t = (sub.textContent || "").trim();
      el.textContent = (!t || /Carregando/.test(t)) ? "Península da Mani · Peloponeso · Códice da Campanha" : t;
    };
    syncWhere();
    if (sub && window.MutationObserver) {
      new MutationObserver(syncWhere).observe(sub, { childList: true, characterData: true, subtree: true });
    }
  }

  /* 4. Ícones game-icons nos cabeçalhos dos cards principais + Botão da Trilha */
  const trGo = document.getElementById("tr-go");
  if (trGo) trGo.innerHTML = GI("music") + "<span>Abrir Trilha do Mestre</span>";

  const scen = document.getElementById("scen");
  const scnCard = scen && scen.closest(".card");
  if (scnCard && !scnCard.querySelector(".cx-card-art")) {
    scnCard.classList.add("ag-scn");
    const art = document.createElement("div");
    art.className = "cx-card-art";
    art.innerHTML = '<img src="./assets/card-cenario.jpg" alt="" decoding="async"><span>Mesa &amp; Ambiente</span>';
    scnCard.prepend(art);
    const h2 = scnCard.querySelector("h2");
    if (h2 && !h2.querySelector(".gi")) h2.insertAdjacentHTML("afterbegin", GI("sail"));
  }
  const pvc = document.getElementById("pvc");
  if (pvc && !pvc.querySelector(".cx-icaro-av")) {
    const h2 = pvc.querySelector(":scope > h2");
    if (h2) {
      const av = document.createElement("img");
      av.src = "./assets/portrait-icaro.jpg";
      av.alt = "Ícaro";
      av.className = "cx-icaro-av";
      h2.prepend(av);
    }
  }

  /* 5. Banners pintados nas abas internas com cantos ornamentados */
  const BANNERS = [
    ["v-ficha", "./assets/art-ficha.jpg", "Herói & Arsenal", "Ficha de Ícaro", "Atributos clicáveis, equipamentos de bronze, recursos e traços de viagem."],
    ["v-cronica", "./assets/art-cronica.jpg", "Memória da Jornada", "Crônica da Campanha", "Os acontecimentos marcantes registrados ao longo das sessões."],
    ["v-conhecidos", "./assets/art-conhecidos.jpg", "Rostos & Rumores", "Conhecidos", "Pessoas, lugares e lendas que cruzaram o caminho de Ícaro."],
    ["v-familia", "./assets/art-conhecidos.jpg", "Sangue & Torres", "Família", "Os laços, anciãos e gerações ligados à casa de Ícaro."],
    ["v-pistas", "./assets/art-pistas.jpg", "Mesa de Investigação", "Quadro de Pistas", "Arraste cartas, amarre fios vermelhos e ligue os mistérios da Mani."],
    ["v-documentos", "./assets/art-pistas.jpg", "Arquivos & Selos", "Documentos", "Cartas lacradas, bilhetes e cartazes interativos com frente e verso."],
    ["v-almanaque", "./assets/art-cronica.jpg", "Saber do Egeu", "Almanaque", "Costumes, geografia, histórias e segredos da Península da Mani."]
  ];
  BANNERS.forEach(([id, img, k, title, subTxt]) => {
    const sec = document.getElementById(id);
    if (!sec || sec.querySelector(".cx-tab-banner")) return;
    const b = document.createElement("header");
    b.className = "cx-tab-banner";
    b.innerHTML =
      `<img src="${img}" alt="" decoding="async">` +
      SP("corner", "cx-corner tl") + SP("corner", "cx-corner tr") +
      `<div class="cx-tb-in"><span>${k}</span><h2>${title}</h2><p>${subTxt}</p></div>`;
    sec.prepend(b);
  });

  /* Remove texto residual de outra campanha em Família */
  const famMut = document.querySelector("#v-familia > p.mut");
  if (famMut && /Bellacord/i.test(famMut.textContent)) famMut.remove();

  /* 6. Ficha: Grid clicável de 6 atributos RPG */
  const sheetEl = document.getElementById("sheet");
  function enhanceSheet() {
    if (!sheetEl || sheetEl.dataset.cxDone === sheetEl.textContent.slice(0, 120)) return;
    const divs = [...sheetEl.querySelectorAll(":scope > div")];
    const statRe = /(Força|Destreza|Constituição|Inteligência|Sabedoria|Carisma)\s+(\d+)\s*\(([+-]\d+)\)/gi;
    const found = [], matchedDivs = [];
    divs.forEach(d => {
      const m = [...d.textContent.matchAll(statRe)];
      if (m.length >= 2) { m.forEach(x => found.push({ name: x[1], val: x[2], mod: x[3] })); matchedDivs.push(d); }
    });
    if (found.length) {
      const grid = document.createElement("div");
      grid.className = "cx-stats-grid";
      found.forEach(s => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "cx-stat";
        b.title = `Rolar teste de ${s.name} (1d20${s.mod})`;
        b.innerHTML = `<span class="cx-stat-k">${s.name.slice(0, 3)}</span><span class="cx-stat-mod">${s.mod}</span><span class="cx-stat-val">${s.val}</span>`;
        b.onclick = () => {
          document.getElementById("dt-fab")?.click();
          const lab = document.getElementById("dt-lab-in");
          const inp = document.getElementById("dt-expr");
          const mod = document.getElementById("dt-mod");
          if (lab) { lab.value = `Teste de ${s.name}`; lab.dispatchEvent(new Event("input", { bubbles: true })); }
          if (mod) { mod.value = "0"; }
          if (inp) { inp.value = "1d20" + s.mod; inp.dispatchEvent(new Event("input", { bubbles: true })); }
        };
        grid.appendChild(b);
      });
      matchedDivs[0].replaceWith(grid);
      matchedDivs.slice(1).forEach(d => d.remove());
    }
    sheetEl.dataset.cxDone = sheetEl.textContent.slice(0, 120);
  }
  if (sheetEl && window.MutationObserver) {
    new MutationObserver(enhanceSheet).observe(sheetEl, { childList: true, subtree: true });
    enhanceSheet();
  }

  /* 7. Mapa Náutico com Rosa dos Ventos + links limpos */
  const mapSvg = document.getElementById("map");
  function enhanceMap() {
    if (mapSvg && !mapSvg.querySelector("#cx-compass")) {
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.id = "cx-compass";
      g.setAttribute("opacity", "0.4");
      g.innerHTML =
        '<g stroke="#52b29e" stroke-width="0.9" stroke-dasharray="4 6">' +
          '<line x1="150" y1="740" x2="960" y2="740"/>' +
          '<line x1="150" y1="740" x2="150" y2="40"/>' +
          '<line x1="150" y1="740" x2="720" y2="170"/>' +
          '<line x1="150" y1="740" x2="920" y2="480"/>' +
        '</g>' +
        '<g transform="translate(150,740)" fill="none" stroke="#f0aa4a">' +
          '<circle r="44" stroke-width="1.2"/><circle r="36" stroke-width="0.7" stroke-dasharray="2 3"/>' +
          '<polygon points="0,-54 8,-10 0,-18 -8,-10" fill="#f0aa4a"/>' +
          '<polygon points="0,54 8,10 0,18 -8,10" fill="rgba(82,178,158,.5)"/>' +
          '<polygon points="54,0 10,8 18,0 10,-8" fill="rgba(82,178,158,.5)"/>' +
          '<polygon points="-54,0 -10,8 -18,0 -10,-8" fill="rgba(82,178,158,.5)"/>' +
          '<text x="0" y="-60" text-anchor="middle" fill="#f0aa4a" font-family="Marcellus,serif" font-size="16" stroke="none">N</text>' +
        '</g>';
      mapSvg.prepend(g);
    }
    document.querySelectorAll("#places a").forEach(a => {
      if (a.textContent.trim() === "Google Maps") a.innerHTML = GI("pin") + "<span>Coordenadas</span>";
      else if (a.textContent.includes("♪")) a.innerHTML = GI("music") + "<span>Trilha</span>";
    });
  }
  const placesEl = document.getElementById("places");
  if (placesEl && window.MutationObserver) { new MutationObserver(enhanceMap).observe(placesEl, { childList: true, subtree: true }); enhanceMap(); }
  if (mapSvg && window.MutationObserver) { new MutationObserver(enhanceMap).observe(mapSvg, { childList: true }); }

  /* 8. Ícones d20 reais na Bandeja de Dados */
  const dt = document.getElementById("dt");
  if (dt) {
    dt.querySelectorAll("button[data-d]").forEach(b => {
      if (!b.querySelector(".gi")) b.insertAdjacentHTML("afterbegin", GI("d20"));
    });
  }
})();

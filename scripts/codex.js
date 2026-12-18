/* ===== CÓDICE DO EGEU v3 — SHELL, CANVAS VIVO, SVG UNIFICADO & COMPONENTES RPG ===== */
(() => {
  const root = document.documentElement;
  const KEY = "codex-theme";
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (_) {}
  root.setAttribute("data-theme", saved === "light" ? "light" : "dark");

  const SVG = (path, cls = "cx-ic") =>
    `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;

  const IC = {
    d20: '<path d="M12 2 20.5 7v10L12 22 3.5 17V7z"/><path d="M12 2v6.5L20.5 7M12 8.5 3.5 7M12 8.5 17 16H7zM7 16 3.5 17M17 16l3.5 1M12 22l-5-6m5 6 5-6"/>',
    msg: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 13h5"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
    play: '<polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/>',
    pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.2"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .8-1 1.5v.5M12 17h.01"/>'
  };

  /* 1. Canvas Vivo de Poeira Dourada & Névoa do Egeu (leve e pausado fora de foco) */
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches && !document.getElementById("cx-amb")) {
    const cv = document.createElement("canvas");
    cv.id = "cx-amb";
    cv.setAttribute("aria-hidden", "true");
    document.body.prepend(cv);
    const ctx = cv.getContext("2d");
    let W = 0, H = 0, raf = 0;
    const resize = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
    resize();
    addEventListener("resize", resize);
    const pts = Array.from({ length: 34 }, () => ({
      x: Math.random() * innerWidth,
      y: Math.random() * innerHeight,
      r: 0.7 + Math.random() * 1.6,
      vx: (Math.random() - 0.45) * 0.22,
      vy: -0.08 - Math.random() * 0.24,
      p: Math.random() * 6.28
    }));
    const loop = () => {
      if (document.hidden || root.classList.contains("rv-off")) { raf = 0; return; }
      ctx.clearRect(0, 0, W, H);
      for (const m of pts) {
        m.p += 0.012;
        m.x += m.vx + Math.sin(m.p) * 0.14;
        m.y += m.vy;
        if (m.y < -8) { m.y = H + 8; m.x = Math.random() * W; }
        if (m.x < -8) m.x = W + 8;
        if (m.x > W + 8) m.x = -8;
        const a = 0.18 + 0.28 * (0.5 + 0.5 * Math.sin(m.p * 1.4));
        ctx.fillStyle = `rgba(230, 190, 134, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, 6.283);
        ctx.fill();
      }
      raf = requestAnimationFrame(loop);
    };
    const start = () => { if (!raf && !document.hidden) raf = requestAnimationFrame(loop); };
    document.addEventListener("visibilitychange", start);
    start();
  }

  /* 2. Topbar limpa + troca do ♪ Unicode por SVG no botão de trilha */
  const topWrap = document.querySelector("#top .wrap");
  const mn = document.getElementById("mn");
  const nvb = document.getElementById("nvb");
  const srb = document.getElementById("srb");

  if (mn) {
    const b = mn.querySelector("b");
    if (b) b.innerHTML = SVG(IC.music);
  }

  const themeBtn = document.createElement("button");
  themeBtn.type = "button";
  themeBtn.id = "cx-theme";
  const paintTheme = () => {
    const dark = root.getAttribute("data-theme") !== "light";
    themeBtn.innerHTML = SVG(dark ? IC.sun : IC.moon) + "<span>" + (dark ? "Pergaminho" : "Noturno") + "</span>";
    themeBtn.title = dark ? "Alternar para modo Pergaminho (claro)" : "Alternar para modo Noturno (escuro)";
    themeBtn.setAttribute("aria-label", themeBtn.title);
  };
  themeBtn.addEventListener("click", () => {
    const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
    root.setAttribute("data-theme", next);
    try { localStorage.setItem(KEY, next); } catch (_) {}
    paintTheme();
  });
  paintTheme();

  if (topWrap) {
    const box = document.createElement("div");
    box.id = "cx-top-actions";
    if (srb) box.appendChild(srb);
    if (mn) box.appendChild(mn);
    if (nvb) box.appendChild(nvb);
    box.appendChild(themeBtn);
    topWrap.appendChild(box);
  }

  /* 3. Sidebar Desktop (#tabs reparentada no body em >=960px) */
  const tabs = document.getElementById("tabs");
  if (tabs) {
    const syncTabsHost = () => {
      if (matchMedia("(min-width: 960px)").matches) {
        if (tabs.parentElement !== document.body) document.body.prepend(tabs);
      } else if (topWrap && tabs.parentElement !== topWrap) {
        topWrap.appendChild(tabs);
      }
    };
    syncTabsHost();
    addEventListener("resize", syncTabsHost);

    const NAV_IC = {
      agora: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
      ficha: '<path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6z"/><path d="M9 12h6M12 9v6"/>',
      cronica: '<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z"/><path d="M12 6v14"/>',
      mapa: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
      familia: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.5V12M5 16.5V12h14v4.5"/>',
      conhecidos: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.9.8 3.1 2.5 3.5 5.2"/>',
      pistas: '<circle cx="12" cy="7" r="4"/><path d="M12 11v10"/><path d="M4 21h16" opacity=".5"/>',
      documentos: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/>',
      calendario: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
      almanaque: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>'
    };

    const brand = document.createElement("div");
    brand.className = "cx-brand";
    brand.innerHTML =
      '<img class="cx-crest" src="./assets/crest-icaro.jpg" alt="Brasão de Ícaro" decoding="async">' +
      '<span class="cx-brand-k">Códice da Campanha</span>' +
      '<span class="cx-brand-t">Os Trabalhos de Ícaro</span>';
    tabs.prepend(brand);

    [...tabs.querySelectorAll("button[data-v]")].forEach(b => {
      const k = b.dataset.v;
      if (NAV_IC[k] && !b.querySelector("svg.cx-ni")) {
        b.insertAdjacentHTML("afterbegin", SVG(NAV_IC[k], "cx-ni"));
      }
      b.addEventListener("click", () => scrollTo({ top: 0, behavior: "instant" }));
    });

    const insertGrp = (beforeKey, label) => {
      const target = tabs.querySelector(`button[data-v="${beforeKey}"]`);
      if (!target) return;
      const g = document.createElement("div");
      g.className = "cx-nav-grp";
      g.textContent = label;
      tabs.insertBefore(g, target);
    };
    insertGrp("agora", "Mesa");
    insertGrp("mapa", "Mundo & Investigação");
    insertGrp("calendario", "Arquivo");

    const foot = document.createElement("div");
    foot.className = "cx-rail-foot";
    const mkQuick = (label, icon, onClick) => {
      const b = document.createElement("button");
      b.type = "button";
      b.innerHTML = SVG(icon, "cx-ni") + `<span>${label}</span>`;
      b.addEventListener("click", onClick);
      return b;
    };
    foot.appendChild(mkQuick("Para o Mestre", IC.msg, () => document.getElementById("ms-fab")?.click()));
    foot.appendChild(mkQuick("Bandeja de Dados", IC.d20, () => document.getElementById("dt-fab")?.click()));
    foot.appendChild(mkQuick("Guia de uso", IC.help, () => window.__tour && window.__tour()));
    tabs.appendChild(foot);
  }

  /* 4. Hero da Mani (com SVGs limpos — ZERO Unicode bruto!) */
  const ag = document.getElementById("v-agora");
  const where = document.getElementById("where");
  if (ag && !document.getElementById("cx-hero")) {
    const hero = document.createElement("section");
    hero.id = "cx-hero";
    hero.setAttribute("aria-label", "Painel da campanha");
    hero.innerHTML =
      '<img class="cx-hero-bg" src="./assets/hero-mani.jpg" alt="" decoding="async">' +
      '<div class="cx-hero-in">' +
        (window.__DEMO_MODE__ ? `<div id="cx-demo-pill">${SVG(IC.spark)}<span>Prévia interativa · Dados ilustrativos</span></div>` : "") +
        '<span class="cx-hero-eyebrow">Península da Mani · Mar Egeu</span>' +
        '<h2>Os Trabalhos de Ícaro</h2>' +
        '<p id="cx-hero-sub">Torres de pedra, bronze e mar aberto.</p>' +
        '<div class="cx-hero-btns">' +
          `<button type="button" class="cx-prim" id="cx-h-dice">${SVG(IC.d20)}<span>Bandeja de Dados</span></button>` +
          `<button type="button" class="cx-sec" id="cx-h-msg">${SVG(IC.msg)}<span>Falar com o Mestre</span></button>` +
        '</div>' +
      '</div>';
    ag.prepend(hero);
    document.getElementById("cx-h-dice").onclick = () => document.getElementById("dt-fab")?.click();
    document.getElementById("cx-h-msg").onclick = () => document.getElementById("ms-fab")?.click();

    const syncWhere = () => {
      const el = document.getElementById("cx-hero-sub");
      if (!el || !where) return;
      const t = (where.textContent || "").trim();
      el.textContent = (!t || /Carregando/.test(t)) ? "Península da Mani · Peloponeso · Códice da Campanha" : t;
    };
    syncWhere();
    if (where && window.MutationObserver) {
      new MutationObserver(syncWhere).observe(where, { childList: true, characterData: true, subtree: true });
    }
  }

  /* 5. Botão da Trilha sem ▶ Unicode */
  const trGo = document.getElementById("tr-go");
  if (trGo) trGo.innerHTML = SVG(IC.play) + "<span>Abrir Trilha do Mestre</span>";

  /* 6. Retrato de Ícaro no #pvc + arte no card Cenário */
  const scen = document.getElementById("scen");
  const scnCard = scen && scen.closest(".card");
  if (scnCard && !scnCard.querySelector(".cx-card-art")) {
    scnCard.classList.add("ag-scn");
    const art = document.createElement("div");
    art.className = "cx-card-art";
    art.innerHTML = '<img src="./assets/card-cenario.jpg" alt="" decoding="async"><span>Mesa &amp; Ambiente</span>';
    scnCard.prepend(art);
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

  /* 7. Banners pintados para as abas internas */
  const BANNERS = [
    ["v-ficha", "./assets/art-ficha.jpg", "Herói & Arsenal", "Ficha de Ícaro", "Atributos clicáveis, equipamentos de bronze, recursos e traços de viagem."],
    ["v-cronica", "./assets/art-cronica.jpg", "Memória da Jornada", "Crônica da Campanha", "Os acontecimentos marcantes registrados ao longo das sessões."],
    ["v-conhecidos", "./assets/art-conhecidos.jpg", "Rostos & Rumores", "Conhecidos", "Pessoas, lugares e lendas que cruzaram o caminho de Ícaro."],
    ["v-familia", "./assets/art-conhecidos.jpg", "Sangue & Torres", "Família", "Os laços, anciãos e gerações ligados à casa de Ícaro."],
    ["v-pistas", "./assets/art-pistas.jpg", "Mesa de Investigação", "Quadro de Pistas", "Arraste cartas, amarre fios vermelhos e ligue os mistérios da Mani."],
    ["v-documentos", "./assets/art-pistas.jpg", "Arquivos & Selos", "Documentos", "Cartas lacradas, bilhetes e cartazes interativos com frente e verso."],
    ["v-almanaque", "./assets/art-cronica.jpg", "Saber do Egeu", "Almanaque", "Costumes, geografia, histórias e segredos da Península da Mani."]
  ];
  BANNERS.forEach(([id, img, k, title, sub]) => {
    const sec = document.getElementById(id);
    if (!sec || sec.querySelector(".cx-tab-banner")) return;
    const b = document.createElement("header");
    b.className = "cx-tab-banner";
    b.innerHTML = `<img src="${img}" alt="" decoding="async"><div class="cx-tb-in"><span>${k}</span><h2>${title}</h2><p>${sub}</p></div>`;
    sec.prepend(b);
  });

  /* 8. UPGRADE ESTRUTURAL DA FICHA: converte texto corrido de atributos em Grid RPG clicável! */
  const sheetEl = document.getElementById("sheet");
  function enhanceSheet() {
    if (!sheetEl || sheetEl.dataset.cxDone === sheetEl.textContent.slice(0, 120)) return;
    const divs = [...sheetEl.querySelectorAll(":scope > div")];
    const statRe = /(Força|Destreza|Constituição|Inteligência|Sabedoria|Carisma)\s+(\d+)\s*\(([+-]\d+)\)/gi;
    const found = [];
    const matchedDivs = [];
    divs.forEach(d => {
      const matches = [...d.textContent.matchAll(statRe)];
      if (matches.length >= 2) {
        matches.forEach(m => found.push({ name: m[1], val: m[2], mod: m[3] }));
        matchedDivs.push(d);
      }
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
          const inp = document.getElementById("dt-expr");
          const lab = document.getElementById("dt-lab");
          if (lab) { lab.value = `Teste de ${s.name}`; lab.dispatchEvent(new Event("input", { bubbles: true })); }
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

  /* 9. UPGRADE ESTRUTURAL DO MAPA: injeta Rosa dos Ventos + Linhas de Rumo + remove texto "Google Maps" */
  const mapSvg = document.getElementById("map");
  function enhanceMap() {
    if (mapSvg && !mapSvg.querySelector("#cx-compass")) {
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.id = "cx-compass";
      g.setAttribute("opacity", "0.35");
      g.innerHTML =
        '<g stroke="#e6be86" stroke-width="0.9" stroke-dasharray="4 6">' +
          '<line x1="150" y1="740" x2="960" y2="740"/>' +
          '<line x1="150" y1="740" x2="150" y2="40"/>' +
          '<line x1="150" y1="740" x2="720" y2="170"/>' +
          '<line x1="150" y1="740" x2="920" y2="480"/>' +
        '</g>' +
        '<g transform="translate(150,740)" fill="none" stroke="#e6be86">' +
          '<circle r="44" stroke-width="1.2"/><circle r="36" stroke-width="0.7" stroke-dasharray="2 3"/>' +
          '<polygon points="0,-54 8,-10 0,-18 -8,-10" fill="#e6be86"/>' +
          '<polygon points="0,54 8,10 0,18 -8,10" fill="rgba(230,190,134,.45)"/>' +
          '<polygon points="54,0 10,8 18,0 10,-8" fill="rgba(230,190,134,.45)"/>' +
          '<polygon points="-54,0 -10,8 -18,0 -10,-8" fill="rgba(230,190,134,.45)"/>' +
          '<text x="0" y="-60" text-anchor="middle" fill="#e6be86" font-family="Marcellus,serif" font-size="16" stroke="none">N</text>' +
        '</g>';
      mapSvg.prepend(g);
    }
    document.querySelectorAll("#places a").forEach(a => {
      if (a.textContent.trim() === "Google Maps") {
        a.innerHTML = SVG(IC.pin) + "<span>Coordenadas</span>";
      } else if (a.textContent.includes("♪")) {
        a.innerHTML = SVG(IC.music) + "<span>Trilha</span>";
      }
    });
  }
  const placesEl = document.getElementById("places");
  if (placesEl && window.MutationObserver) {
    new MutationObserver(enhanceMap).observe(placesEl, { childList: true, subtree: true });
    enhanceMap();
  }
  if (mapSvg && window.MutationObserver) {
    new MutationObserver(enhanceMap).observe(mapSvg, { childList: true });
  }

  /* 10. Ícones geométricos de dados na Bandeja de Dados */
  const dt = document.getElementById("dt");
  if (dt) {
    dt.querySelectorAll("button[data-d]").forEach(b => {
      if (!b.querySelector(".cx-die-ic")) {
        b.insertAdjacentHTML("afterbegin", SVG(IC.d20, "cx-die-ic"));
      }
    });
  }
})();

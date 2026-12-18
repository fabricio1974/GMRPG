(() => {
  const root = document.documentElement;
  const KEY = "codex-theme";
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (_) {}
  const initial = saved === "light" ? "light" : "dark";
  root.setAttribute("data-theme", initial);

  /* 1. Botão de alternância Claro / Escuro + agrupamento limpo no topo */
  const topWrap = document.querySelector("#top .wrap");
  const mn = document.getElementById("mn");
  const nvb = document.getElementById("nvb");
  const srb = document.getElementById("srb");

  const themeBtn = document.createElement("button");
  themeBtn.type = "button";
  themeBtn.id = "cx-theme";
  const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>';
  function paintTheme() {
    const dark = root.getAttribute("data-theme") !== "light";
    themeBtn.innerHTML = (dark ? SUN : MOON) + "<span>" + (dark ? "Pergaminho" : "Noturno") + "</span>";
    themeBtn.title = dark ? "Mudar para modo Pergaminho (claro)" : "Mudar para modo Noturno (escuro)";
    themeBtn.setAttribute("aria-label", themeBtn.title);
  }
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
    const sub = document.getElementById("where");
    if (sub && sub.nextSibling) topWrap.insertBefore(box, sub.nextSibling);
    else topWrap.appendChild(box);
  }

  /* 2. Sidebar Desktop (#tabs reparentada para o body em >=960px) com Brasão pintado */
  const tabs = document.getElementById("tabs");
  if (tabs) {
    const syncTabsHost = () => {
      if (window.matchMedia("(min-width: 960px)").matches) {
        if (tabs.parentElement !== document.body) document.body.prepend(tabs);
      } else {
        if (topWrap && tabs.parentElement !== topWrap) topWrap.appendChild(tabs);
      }
    };
    syncTabsHost();
    window.addEventListener("resize", syncTabsHost);

    const ICONS = {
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
      if (ICONS[k] && !b.querySelector("svg.cx-ni")) {
        const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        s.setAttribute("viewBox", "0 0 24 24");
        s.setAttribute("fill", "none");
        s.setAttribute("stroke", "currentColor");
        s.setAttribute("stroke-width", "1.8");
        s.setAttribute("stroke-linecap", "round");
        s.setAttribute("stroke-linejoin", "round");
        s.setAttribute("aria-hidden", "true");
        s.setAttribute("class", "cx-ni");
        s.innerHTML = ICONS[k];
        b.prepend(s);
      }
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
      b.innerHTML = `<svg class="cx-ni" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg><span>${label}</span>`;
      b.addEventListener("click", onClick);
      return b;
    };
    foot.appendChild(mkQuick("Para o Mestre", '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12.5h5"/>', () => {
      const f = document.getElementById("ms-fab"); if (f) f.click();
    }));
    foot.appendChild(mkQuick("Bandeja de Dados", '<path d="M12 2 21 7v10l-9 5-9-5V7z"/><path d="M12 7l4.5 7.5h-9z"/>', () => {
      const f = document.getElementById("dt-fab"); if (f) f.click();
    }));
    foot.appendChild(mkQuick("Guia de uso", '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .8-1 1.5v.5M12 17h.01"/>', () => {
      if (window.__tour) window.__tour();
    }));
    tabs.appendChild(foot);
  }

  /* 3. Banner Hero Cinematográfico da Mani no topo da aba Agora */
  const ag = document.getElementById("v-agora");
  const where = document.getElementById("where");
  if (ag && !document.getElementById("cx-hero")) {
    const hero = document.createElement("section");
    hero.id = "cx-hero";
    hero.setAttribute("aria-label", "Painel da campanha");
    hero.innerHTML =
      '<img class="cx-hero-bg" src="./assets/hero-mani.jpg" alt="" decoding="async">' +
      '<div class="cx-hero-in">' +
        '<span class="cx-hero-eyebrow">Península da Mani · Mar Egeu</span>' +
        '<h2>Os Trabalhos de Ícaro</h2>' +
        '<p id="cx-hero-sub">Torres de pedra, bronze e mar aberto.</p>' +
        '<div class="cx-hero-btns">' +
          '<button type="button" class="cx-prim" id="cx-h-dice">⚄ Bandeja de Dados</button>' +
          '<button type="button" class="cx-sec" id="cx-h-msg">✉ Falar com o Mestre</button>' +
        '</div>' +
      '</div>';
    ag.prepend(hero);

    document.getElementById("cx-h-dice").onclick = () => { const f = document.getElementById("dt-fab"); if (f) f.click(); };
    document.getElementById("cx-h-msg").onclick = () => { const f = document.getElementById("ms-fab"); if (f) f.click(); };

    /* Espelha a linha de data/local no hero automaticamente */
    const syncWhere = () => {
      const el = document.getElementById("cx-hero-sub");
      if (!el || !where) return;
      const t = (where.textContent || "").trim();
      el.textContent = (!t || /Carregando/.test(t))
        ? "Península da Mani · Peloponeso · Códice da Campanha"
        : t;
    };
    syncWhere();
    if (where && window.MutationObserver) {
      new MutationObserver(syncWhere).observe(where, { childList: true, characterData: true, subtree: true });
    }
  }

  /* 4. Ilustração pintada no cabeçalho do card Cenário + retrato no card Ícaro */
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

  /* 5. Banners pintados para todas as outras abas */
  const BANNERS = [
    ["v-ficha", "./assets/art-ficha.jpg", "Herói & Arsenal", "Ficha de Ícaro", "Atributos, equipamentos de bronze, recursos e traços de viagem."],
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
    b.innerHTML =
      `<img src="${img}" alt="" decoding="async">` +
      `<div class="cx-tb-in"><span>${k}</span><h2>${title}</h2><p>${sub}</p></div>`;
    sec.prepend(b);
  });

  if (window.__DEMO_MODE__ && ag && !document.getElementById("cx-demo-pill")) {
    const p = document.createElement("div");
    p.id = "cx-demo-pill";
    p.innerHTML = '<span>✦ Prévia interativa · Dados ilustrativos</span>';
    const heroIn = document.querySelector("#cx-hero .cx-hero-in");
    if (heroIn) heroIn.prepend(p);
  }

  if ((!window.claude || !window.claude.use) && where && /Carregando/.test(where.textContent)) {
    where.textContent = "Península da Mani · Peloponeso · Códice da Campanha";
  }
})();
